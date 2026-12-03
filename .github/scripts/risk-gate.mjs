#!/usr/bin/env node
/**
 * GitHub Actions risk-gate & auto-merge helper for Quadro/Web-creator (Quadro Sites).
 * Zero external dependencies (Node 22+ built-ins only).
 */

import fs from "node:fs";
import { pathToFileURL } from "node:url";

export const STICKY_MARKER = "<!-- quadro-risk-gate -->";
export const BLOCK_LABEL = "needs-human-review";
export const OPT_OUT_LABEL = "no-automerge";

export const RED_ZONE_RULES = [
  { reason: "Artist editor secret tokens", pattern: /^data\/artists\/[^/]+\/token\.txt$/i },
  { reason: "Supabase DB migrations", pattern: /^supabase\/migrations\//i },
  { reason: "Next.js routing/auth middleware", pattern: /^(src\/)?middleware\.ts$/i },
  { reason: "Auth module", pattern: /^(src\/)?(lib\/auth\/|app\/api\/auth\/)/i },
  { reason: "Git/squad hooks & config", pattern: /^(hooks\/|\.squad\/|\.claude\/)/i },
  { reason: "Vercel deployment config", pattern: /^(vercel\.json|\.vercel\/)/i },
  { reason: "GitHub workflows/scripts", pattern: /^\.github\/(workflows|scripts)\//i },
  { reason: "Docker build/compose", pattern: /(^|\/)(Dockerfile(\.|$)|docker-compose.*\.ya?ml$)/i },
  { reason: "Environment file (non-example)", pattern: /(^|\/)\.env(?!(\.[^/]+)?\.example$)/i },
  {
    reason: "Payments/billing/checkout",
    pattern: /(^|\/)(payments?|billing|checkout|mercadopago|stripe)(\/|\.|$)/i,
  },
];

export function classifyPath(filePath) {
  const normalized = String(filePath || "").replace(/\\/g, "/").replace(/^\.\//, "");
  for (const rule of RED_ZONE_RULES) {
    if (rule.pattern.test(normalized)) {
      return { path: normalized, reason: rule.reason };
    }
  }
  return null;
}

export function evaluateRiskGate({ files = [], labels = [], isDraft = false, isSameRepo = true } = {}) {
  const reasons = [];
  const labelSet = new Set(labels.map((l) => String(l).toLowerCase()));

  if (!isSameRepo) reasons.push("PR proveniente de un fork externo (auto-merge deshabilitado).");
  if (isDraft) reasons.push("PR en estado Draft.");
  if (labelSet.has(OPT_OUT_LABEL)) reasons.push(`PR marcado manualmente con etiqueta \`${OPT_OUT_LABEL}\`.`);
  if (!Array.isArray(files) || files.length === 0) reasons.push("No se detectaron archivos modificados en el PR.");

  const redFiles = [];
  for (const file of files || []) {
    const match = classifyPath(file);
    if (match) redFiles.push(match);
  }
  if (redFiles.length > 0) reasons.push(`Toca ${redFiles.length} archivo(s) en zona roja.`);

  return { eligible: reasons.length === 0, reasons, redFiles };
}

export function formatRiskComment(result) {
  if (result.eligible) {
    return [
      STICKY_MARKER,
      "### Risk Gate: Aprobado para auto-merge",
      "",
      "No se detectaron archivos en zona roja ni fugas de secretos. Si el CI termina en verde, este PR se mergeara automaticamente a `main`.",
    ].join("\n");
  }

  const lines = [
    STICKY_MARKER,
    "### Risk Gate: Auto-merge bloqueado — requiere revision humana",
    "",
    "**Motivos:**",
    ...result.reasons.map((r) => `- ${r}`),
  ];
  if (result.redFiles.length > 0) {
    lines.push("", "**Archivos en zona roja detectados:**");
    for (const item of result.redFiles) {
      lines.push(`- \`${item.path}\` — *${item.reason}*`);
    }
  }
  lines.push("", "El CI seguira corriendo normalmente. Revisa el diff y haz merge manual a `main` cuando apruebes.");
  return lines.join("\n");
}

function appendOutput(key, value) {
  const outputPath = process.env.GITHUB_OUTPUT;
  const cleanVal = String(value ?? "").replace(/\r?\n/g, " ");
  if (outputPath) fs.appendFileSync(outputPath, `${key}=${cleanVal}\n`, "utf8");
  else console.log(`[output] ${key}=${cleanVal}`);
}

async function ghRequest(method, apiPath, body) {
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error("GITHUB_TOKEN is required");
  const res = await fetch(`https://api.github.com${apiPath}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = { raw: text }; }
  }
  return { ok: res.ok, status: res.status, data };
}

async function listAllPrFiles(repo, prNumber) {
  const paths = [];
  let page = 1;
  while (true) {
    const res = await ghRequest("GET", `/repos/${repo}/pulls/${prNumber}/files?per_page=100&page=${page}`);
    if (!res.ok) throw new Error(`Failed to list PR files (HTTP ${res.status})`);
    const items = Array.isArray(res.data) ? res.data : [];
    for (const item of items) {
      if (item.filename) paths.push(item.filename);
      if (item.previous_filename) paths.push(item.previous_filename);
    }
    if (items.length < 100) break;
    page += 1;
  }
  return [...new Set(paths)];
}

async function ensureLabelExists(repo, name, color, description) {
  const res = await ghRequest("POST", `/repos/${repo}/labels`, { name, color, description });
  if (!res.ok && res.status !== 422) console.warn(`Warning: label '${name}' HTTP ${res.status}`);
}

async function upsertStickyComment(repo, prNumber, body, onlyIfExisting = false) {
  const listRes = await ghRequest("GET", `/repos/${repo}/issues/${prNumber}/comments?per_page=100`);
  if (!listRes.ok) return;
  const existing = (Array.isArray(listRes.data) ? listRes.data : []).find(
    (c) => typeof c.body === "string" && c.body.includes(STICKY_MARKER)
  );
  if (existing) await ghRequest("PATCH", `/repos/${repo}/issues/comments/${existing.id}`, { body });
  else if (!onlyIfExisting) await ghRequest("POST", `/repos/${repo}/issues/${prNumber}/comments`, { body });
}

async function runEvaluate() {
  const repo = process.env.GITHUB_REPOSITORY;
  const prNumber = process.env.PR_NUMBER;
  if (!repo || !prNumber) throw new Error("GITHUB_REPOSITORY and PR_NUMBER are required");

  const prRes = await ghRequest("GET", `/repos/${repo}/pulls/${prNumber}`);
  if (!prRes.ok) throw new Error(`Failed to fetch PR #${prNumber} (HTTP ${prRes.status})`);
  const pr = prRes.data;
  const files = await listAllPrFiles(repo, prNumber);
  const labels = (pr.labels || []).map((l) => l.name);
  const isSameRepo = Boolean(pr.head?.repo?.full_name) && pr.head.repo.full_name.toLowerCase() === repo.toLowerCase();

  const result = evaluateRiskGate({ files, labels, isDraft: Boolean(pr.draft), isSameRepo });
  console.log(`Risk Gate PR #${prNumber}: eligible=${result.eligible}`);
  if (result.reasons.length > 0) console.log("Reasons:", result.reasons.join(" | "));

  if (!result.eligible) {
    await ensureLabelExists(repo, BLOCK_LABEL, "d93f0b", "Auto-merge bloqueado por risk-gate");
    await ghRequest("POST", `/repos/${repo}/issues/${prNumber}/labels`, { labels: [BLOCK_LABEL] });
    await upsertStickyComment(repo, prNumber, formatRiskComment(result), false);
  } else {
    if (labels.some((l) => l.toLowerCase() === BLOCK_LABEL)) {
      await ghRequest("DELETE", `/repos/${repo}/issues/${prNumber}/labels/${encodeURIComponent(BLOCK_LABEL)}`);
    }
    await upsertStickyComment(repo, prNumber, formatRiskComment(result), true);
  }

  appendOutput("eligible", result.eligible ? "true" : "false");
  appendOutput("summary", result.eligible ? "clean" : result.reasons.join("; "));
}

async function runMerge() {
  const repo = process.env.GITHUB_REPOSITORY;
  const prNumber = process.env.PR_NUMBER;
  const expectedSha = process.env.EXPECTED_HEAD_SHA;
  if (!repo || !prNumber || !expectedSha) throw new Error("GITHUB_REPOSITORY, PR_NUMBER and EXPECTED_HEAD_SHA are required");

  const prRes = await ghRequest("GET", `/repos/${repo}/pulls/${prNumber}`);
  if (!prRes.ok) throw new Error(`Failed to fetch PR #${prNumber} (HTTP ${prRes.status})`);
  const pr = prRes.data;
  const labels = (pr.labels || []).map((l) => String(l.name).toLowerCase());

  if (pr.state !== "open" || pr.draft || labels.includes(OPT_OUT_LABEL) || labels.includes(BLOCK_LABEL) || pr.head?.sha !== expectedSha) {
    console.log(`Skipping auto-merge for PR #${prNumber} (state=${pr.state}, draft=${pr.draft}).`);
    appendOutput("merged", "false");
    return;
  }

  const mergeRes = await ghRequest("PUT", `/repos/${repo}/pulls/${prNumber}/merge`, {
    merge_method: "squash",
    sha: expectedSha,
    commit_title: `${pr.title} (#${prNumber})`,
  });
  if (!mergeRes.ok) {
    const msg = mergeRes.data?.message || `HTTP ${mergeRes.status}`;
    await ghRequest("POST", `/repos/${repo}/issues/${prNumber}/comments`, {
      body: `Auto-merge no pudo completarse (${msg}). Revisa si hay conflictos con \`main\`.`,
    });
    throw new Error(`Auto-merge failed: ${msg}`);
  }

  const mergeSha = mergeRes.data?.sha || "";
  console.log(`Auto-merged PR #${prNumber} at ${mergeSha}`);
  await ghRequest("POST", `/repos/${repo}/issues/${prNumber}/comments`, {
    body: `Auto-merge ejecutado en \`main\` (\`${mergeSha.slice(0, 7)}\`) tras pasar \`risk-gate\` y \`Quality Checks & Tests\`.`,
  });
  appendOutput("merged", "true");
  appendOutput("merge_sha", mergeSha);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const mode = process.argv[2];
  const fn = mode === "evaluate" ? runEvaluate : mode === "merge" ? runMerge : null;
  if (!fn) { console.error("Usage: node .github/scripts/risk-gate.mjs <evaluate|merge>"); process.exit(2); }
  fn().catch((err) => { console.error(err?.message || err); process.exit(1); });
}
