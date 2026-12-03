import assert from "node:assert/strict";
import test from "node:test";
import { classifyPath, evaluateRiskGate, OPT_OUT_LABEL } from "./risk-gate.mjs";

test("allows normal Web-creator UI/templates/docs changes", () => {
  const res = evaluateRiskGate({
    files: [
      "app/sites/[artist]/page.tsx",
      "components/editor/EditorClient.tsx",
      "lib/tokens/token-engine.ts",
      "PROYECTO.md",
      ".env.example",
    ],
  });
  assert.equal(res.eligible, true);
  assert.deepEqual(res.redFiles, []);
});

test("blocks Web-creator red-zone paths", () => {
  const redPaths = [
    "data/artists/luna-vega/token.txt",
    "supabase/migrations/2026-11-26-multi-sitio.sql",
    "middleware.ts",
    "lib/auth/session.ts",
    "app/api/auth/refresh/route.ts",
    "hooks/pre-commit",
    "vercel.json",
    ".github/workflows/ci-auto-merge.yml",
    ".github/scripts/risk-gate.mjs",
    ".squad/CONSTITUCION.md",
    ".env.local",
  ];
  for (const p of redPaths) {
    assert.ok(classifyPath(p), `expected ${p} to be red-zone`);
    assert.equal(evaluateRiskGate({ files: ["PROYECTO.md", p] }).eligible, false);
  }
});

test("blocks draft, fork, empty diff, and opt-out label", () => {
  assert.equal(evaluateRiskGate({ files: ["PROYECTO.md"], isDraft: true }).eligible, false);
  assert.equal(evaluateRiskGate({ files: ["PROYECTO.md"], isSameRepo: false }).eligible, false);
  assert.equal(evaluateRiskGate({ files: ["PROYECTO.md"], labels: [OPT_OUT_LABEL] }).eligible, false);
  assert.equal(evaluateRiskGate({ files: [] }).eligible, false);
});
