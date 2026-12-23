import { NextResponse } from 'next/server'
import { z } from 'zod'
import { architectSiteFromPrompt } from '@/lib/ai/architect'
import { checkLimit, incrementCount } from '@/lib/ai/rate-limiter'
import { verifyEditorRequest } from '@/lib/auth/verify-api-request'
import { normalizeSiteConfig, SiteConfigSchema } from '@/lib/schemas/site-config.schema'
import { ArtworkSchema } from '@/lib/schemas/works.schema'

const BodySchema = z.object({
  artistSlug: z.string().min(1),
  prompt: z.string().trim().min(1).max(2000),
  currentConfig: z.unknown(),
  works: z.array(ArtworkSchema).optional(),
  selectedSectionId: z.string().optional(),
})

export async function POST(request: Request) {
  let rawBody: unknown
  try {
    rawBody = await request.json()
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 })
  }

  const parsed = BodySchema.safeParse(rawBody)
  if (!parsed.success) {
    return NextResponse.json({ error: 'artistSlug y prompt requeridos' }, { status: 400 })
  }

  const auth = await verifyEditorRequest(request, parsed.data.artistSlug)
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status })
  }

  const configParsed = SiteConfigSchema.safeParse(normalizeSiteConfig(parsed.data.currentConfig))
  if (!configParsed.success) {
    return NextResponse.json({ error: 'Configuración inválida' }, { status: 400 })
  }

  const limit = await checkLimit(auth.artistSlug)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Límite diario de IA alcanzado. Intenta mañana.', remaining: 0 },
      { status: 429 }
    )
  }

  try {
    const result = await architectSiteFromPrompt({
      currentConfig: configParsed.data,
      prompt: parsed.data.prompt,
      works: parsed.data.works ?? [],
      selectedSectionId: parsed.data.selectedSectionId,
    })
    await incrementCount(auth.artistSlug)
    return NextResponse.json({ ok: true, result })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'No se pudo generar el diseño'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
