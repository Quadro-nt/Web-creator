import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { getSessionUserFromRequest } from '@/lib/auth/session'
import { deleteArtistSiteForUser } from '@/lib/onboarding/artist-onboarding'

/** Permanently deletes an artist site owned by the authenticated session user. */
export async function DELETE(request: Request, props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const user = await getSessionUserFromRequest(request)
  if (!user) {
    return NextResponse.json(
      { error: 'Debes iniciar sesión para eliminar un sitio.' },
      { status: 401 }
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 })
  }

  const confirmSlug =
    body && typeof body === 'object' && typeof (body as { confirmSlug?: unknown }).confirmSlug === 'string'
      ? (body as { confirmSlug: string }).confirmSlug
      : ''

  if (confirmSlug.trim() !== params.slug) {
    return NextResponse.json(
      { error: 'El slug de confirmación no coincide.' },
      { status: 400 }
    )
  }

  const result = await deleteArtistSiteForUser({
    slug: params.slug,
    userId: user.id,
    confirmSlug,
  })

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status })
  }

  revalidatePath(`/sites/${params.slug}`, 'layout')
  revalidatePath('/studio')
  return NextResponse.json({ ok: true })
}
