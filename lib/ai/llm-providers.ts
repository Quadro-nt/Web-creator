import {
  normalizeSiteConfig,
  SiteConfigSchema,
  type SiteConfig,
} from '@/lib/schemas/site-config.schema'
import type { Artwork } from '@/lib/schemas/works.schema'
import { extractJsonPayload } from './anthropic-provider'
import { getSiteConfigJsonSchema } from './ask-ai'

export type ActiveLLMProvider =
  | { kind: 'gemini'; label: 'Gemini'; apiKey: string; model: string }
  | { kind: 'anthropic'; label: 'Claude'; apiKey: string; model: string }
  | { kind: 'openai'; label: 'OpenAI'; apiKey: string; model: string }

export type LLMArchitectOutput = {
  newConfig: SiteConfig
  reply: string
  highlights: string[]
  providerLabel: string
}

const DEFAULT_TIMEOUT_MS = 35_000

/**
 * Detects which real LLM provider is configured via environment variables.
 * Priority: Gemini -> Anthropic -> OpenAI. Never returns a provider during Jest runs.
 */
export function detectActiveLLMProvider(): ActiveLLMProvider | null {
  if (process.env.NODE_ENV === 'test') return null

  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  if (geminiKey) {
    return {
      kind: 'gemini',
      label: 'Gemini',
      apiKey: geminiKey,
      model: (process.env.GEMINI_MODEL || 'gemini-3.5-flash').trim(),
    }
  }

  const anthropicKey = (process.env.AI_API_KEY || process.env.ANTHROPIC_API_KEY || '').trim()
  if (anthropicKey) {
    return {
      kind: 'anthropic',
      label: 'Claude',
      apiKey: anthropicKey,
      model: (process.env.AI_MODEL || 'claude-sonnet-4-5').trim(),
    }
  }

  const openaiKey = (process.env.OPENAI_API_KEY || '').trim()
  if (openaiKey) {
    return {
      kind: 'openai',
      label: 'OpenAI',
      apiKey: openaiKey,
      model: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
    }
  }

  return null
}

function buildArchitectSystemPrompt(): string {
  return [
    'Eres el Arquitecto Web IA de Quadro Studio para artistas visuales contemporáneos.',
    'Tu trabajo es transformar la configuración JSON completa (`SiteConfig`) del sitio del artista siguiendo EXACTAMENTE su pedido.',
    '',
    'REGLAS ESTRICTAS:',
    '1. Devuelve EXCLUSIVAMENTE un JSON válido con las claves exactas: "newConfig", "reply", "highlights".',
    '   - "newConfig": objeto SiteConfig completo y válido según el JSON Schema entregado.',
    '   - "reply": respuesta concisa y útil en español explicando lo que construiste.',
    '   - "highlights": arreglo de 2 a 5 bullets cortos en español con los cambios concretos.',
    '2. Respeta al pie de la letra la estética pedida:',
    '   - Si pide "minimalista" o "solo blanco y negro": usa template "minimal-gallery", background "#FFFFFF", text "#0A0A0A", accent "#111111", announcementBar.enabled = false, header.layout = "left", header.backgroundColor = "#FFFFFF", header.textColor = "#0A0A0A", footer.backgroundColor = "#FFFFFF", footer.textColor = "#0A0A0A".',
    '   - Si pide modo oscuro / nocturno: usa template "immersive" o colores oscuros y apaga announcementBar salvo que pida barra de anuncios.',
    '3. Estructura de páginas (`pages[]`):',
    '   - Siempre debe existir exactamente UNA página con `isHome: true`.',
    '   - Si el artista pide "pestañas aparte" o páginas específicas (ej. Bio, Futuros, Exposiciones, Contacto), crea páginas dedicadas en `pages[]` con `showInNav: true`, `isHome: false`, `slug` en minúsculas con guiones (`bio`, `futuros`, etc.) y `navLabel` corto; y elimina pestañas sobrantes viejas que contradigan el pedido.',
    '   - Usa `header.layout = "left"` o `"centered"` cuando haya pestañas visibles en el menú (NUNCA `"minimal"` si el usuario quiere ver las pestañas directamente en la barra superior).',
    '4. Contenido original de nivel curatorial:',
    '   - Si el artista pide "inventa" o redactar bio / proyectos futuros / exposiciones, redacta textos en español elegantes, creíbles y conectados con las obras y nombre real del artista.',
    '   - Para las secciones usa ÚNICAMENTE los tipos válidos del esquema: cover, artworks, bio, exhibitions, contact, featured-work, statement, gallery, press, video, cta, divider, marquee, category-grid, feature-split, social-strip, reviews, newsletter, custom-code.',
    '   - En `cover` con imagen grande usa `variant: "full-bleed"`, `content.headline` = nombre del artista, `content.imageUrl` = coverImageUrl existente o la primera imagen disponible de `works`.',
    '   - Si pide un "Front HTML propio" o "estilo Cargo" desde cero, activa `customFront: { enabled: true, title, html, css }` leyendo `window.QUADRO_SITE` en vivo.',
    '   - Nunca inventes URLs de imágenes externas (no unsplash ni picsum); reutiliza solo las URLs presentes en `currentConfig` o `works`.',
  ].join('\n')
}

function buildArchitectUserMessage(params: {
  currentConfig: SiteConfig
  prompt: string
  works: Artwork[]
  selectedSectionId?: string
}): string {
  const visibleWorks = params.works.filter((w) => !w.hiddenFromWeb).slice(0, 12)
  const worksSummary = visibleWorks.map((w) => ({
    slug: w.slug,
    title: w.title,
    year: w.year,
    medium: w.medium,
    dimensions: w.dimensions,
    series: w.series,
    sold: w.sold,
    price: w.price,
    currency: w.currency,
    image: w.images[0] ?? null,
  }))

  return [
    'JSON Schema de SiteConfig:',
    getSiteConfigJsonSchema(),
    '',
    'Catálogo real de obras del artista (Qatalog):',
    JSON.stringify(worksSummary, null, 2),
    '',
    'Configuración actual del sitio:',
    JSON.stringify(params.currentConfig, null, 2),
    '',
    params.selectedSectionId ? `Sección enfocada actualmente: ${params.selectedSectionId}` : '',
    'Pedido del artista:',
    params.prompt,
  ]
    .filter(Boolean)
    .join('\n')
}

async function callGemini(
  provider: Extract<ActiveLLMProvider, { kind: 'gemini' }>,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent?key=${encodeURIComponent(provider.apiKey)}`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    }),
  })
  if (!res.ok) {
    throw new Error(`Gemini HTTP ${res.status}`)
  }
  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string; thought?: boolean }> }
    }>
  }
  const text =
    data.candidates?.[0]?.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('') ?? ''
  if (!text.trim()) throw new Error('Gemini devolvió respuesta vacía')
  return text
}

async function callAnthropic(
  provider: Extract<ActiveLLMProvider, { kind: 'anthropic' }>,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': provider.apiKey,
      'anthropic-version': '2023-06-01',
    },
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 8192,
      system: systemPrompt,
      messages: [{ role: 'user', content: userMessage }],
    }),
  })
  if (!res.ok) {
    throw new Error(`Anthropic HTTP ${res.status}`)
  }
  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>
  }
  const text = data.content?.find((b) => b.type === 'text')?.text ?? ''
  if (!text.trim()) throw new Error('Anthropic devolvió respuesta vacía')
  return text
}

async function callOpenAI(
  provider: Extract<ActiveLLMProvider, { kind: 'openai' }>,
  systemPrompt: string,
  userMessage: string
): Promise<string> {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${provider.apiKey}`,
    },
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    body: JSON.stringify({
      model: provider.model,
      temperature: 0.4,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userMessage },
      ],
    }),
  })
  if (!res.ok) {
    throw new Error(`OpenAI HTTP ${res.status}`)
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const text = data.choices?.[0]?.message?.content ?? ''
  if (!text.trim()) throw new Error('OpenAI devolvió respuesta vacía')
  return text
}

/**
 * Runs a real LLM call (Gemini, Claude, or OpenAI) to architect or modify a SiteConfig.
 * Returns null if no provider key is configured or if validation fails.
 */
export async function runLLMArchitect(params: {
  currentConfig: SiteConfig
  prompt: string
  works: Artwork[]
  selectedSectionId?: string
}): Promise<LLMArchitectOutput | null> {
  const provider = detectActiveLLMProvider()
  if (!provider) return null

  const systemPrompt = buildArchitectSystemPrompt()
  const userMessage = buildArchitectUserMessage(params)

  let rawText: string
  if (provider.kind === 'gemini') {
    rawText = await callGemini(provider, systemPrompt, userMessage)
  } else if (provider.kind === 'anthropic') {
    rawText = await callAnthropic(provider, systemPrompt, userMessage)
  } else {
    rawText = await callOpenAI(provider, systemPrompt, userMessage)
  }

  const parsedPayload = extractJsonPayload(rawText) as {
    newConfig?: unknown
    reply?: unknown
    explanation?: unknown
    highlights?: unknown
  }

  const candidateConfig = parsedPayload?.newConfig ?? parsedPayload
  const validated = SiteConfigSchema.safeParse(normalizeSiteConfig(candidateConfig))
  if (!validated.success) {
    throw new Error(
      `SiteConfig inválido devuelto por ${provider.label}: ${validated.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ')}`
    )
  }

  const reply =
    typeof parsedPayload?.reply === 'string' && parsedPayload.reply.trim()
      ? parsedPayload.reply.trim()
      : typeof parsedPayload?.explanation === 'string' && parsedPayload.explanation.trim()
        ? parsedPayload.explanation.trim()
        : 'Listo, armé una propuesta nueva en el lienzo. Revisa cada pestaña y pulsa «Aplicar cambio» si te convence.'

  const highlights = Array.isArray(parsedPayload?.highlights)
    ? parsedPayload.highlights
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .slice(0, 6)
    : [`Sitio rediseñado con ${provider.label}`]

  return {
    newConfig: validated.data,
    reply,
    highlights,
    providerLabel: provider.label,
  }
}
