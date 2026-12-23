import type { Metadata } from 'next'
import Link from 'next/link'
import { isAiEnabled } from '@/lib/ai/feature-flag'

const AI_ENABLED = isAiEnabled()

export const metadata: Metadata = {
  title: 'Quadro Sites — Crea tu portafolio de artista',
  description:
    AI_ENABLED
      ? 'Crea tu sitio web y catálogo de obras con editor visual, asistente de IA y venta directa por WhatsApp en tu propio subdominio .quadro-nt.com.'
      : 'Crea tu sitio web y catálogo de obras con editor visual y venta directa por WhatsApp en tu propio subdominio .quadro-nt.com.',
}

interface StepItem {
  number: string
  title: string
  description: string
}

interface TemplateItem {
  id: 'minimal-gallery' | 'editorial' | 'immersive'
  name: string
  subtitle: string
  description: string
  demoHref: string
  signupHref: string
  previewSurface: 'light' | 'warm' | 'dark'
  accentLabel: string
}

const STEPS: StepItem[] = [
  {
    number: '01',
    title: 'Entra en 1 clic con Qatalog y sincroniza tus obras al instante.',
    description:
      'Sin volver a subir fotos ni precios: tus piezas, medidas, series y disponibilidad vienen directo de Qatalog a tu propio subdominio .quadro-nt.com.',
  },
  {
    number: '02',
    title: 'Amplía tu biografía curatorial, exposiciones o diseña con el Chat IA.',
    description:
      'Agrega un ensayo biográfico extenso, cronología de exposiciones, prensa, pídele al Arquitecto IA que arme tu web desde cero o carga tu propio Front HTML (estilo Cargo / Claude) conectado en vivo a tu inventario.',
  },
  {
    number: '03',
    title: 'Publica tu Viewing Room con escala en sala y consultas a tu WhatsApp.',
    description:
      'Tus coleccionistas exploran cada obra a escala real en pared (260 × 185 cm) y te escriben directo sin comisiones, mientras tus precios y estados se mantienen al día.',
  },
]

const TEMPLATES: TemplateItem[] = [
  {
    id: 'minimal-gallery',
    name: 'Minimal Gallery',
    subtitle: 'Luminosa y atemporal',
    description: 'Blanca, silenciosa, foco absoluto en cada obra.',
    demoHref: '/sites/luna-vega',
    signupHref: '/signup?template=minimal-gallery',
    previewSurface: 'light',
    accentLabel: 'luna-vega.quadro-nt.com',
  },
  {
    id: 'editorial',
    name: 'Editorial',
    subtitle: 'Ritmo de publicación',
    description: 'Narrativa curatorial y tipografía expresiva.',
    demoHref: '/sites/marco-torres',
    signupHref: '/signup?template=editorial',
    previewSurface: 'warm',
    accentLabel: 'marco-torres.quadro-nt.com',
  },
  {
    id: 'immersive',
    name: 'Immersive',
    subtitle: 'Atmósfera nocturna',
    description: 'Galería oscura de alto impacto visual.',
    demoHref: '/sites/sofia-rios',
    signupHref: '/signup?template=immersive',
    previewSurface: 'dark',
    accentLabel: 'sofia-rios.quadro-nt.com',
  },
]

function TemplateMiniPreview({ template }: { template: TemplateItem }) {
  if (template.previewSurface === 'dark') {
    return (
      <div className="relative overflow-hidden rounded-lg border border-[#2A2422] bg-[#0E0706] p-5 text-white">
        <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-2.5 text-[10px] uppercase tracking-[0.2em] text-white/60">
          <span>{template.accentLabel}</span>
          <span className="h-1.5 w-1.5 rounded-full bg-[#AF7D96]" />
        </div>
        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-7 flex flex-col justify-between">
            <div className="font-serif text-lg leading-tight text-white">
              Luz y materia
            </div>
            <div className="mt-2 h-1.5 w-16 rounded-full bg-[#AF7D96]" />
          </div>
          <div className="col-span-5 space-y-2">
            <div className="aspect-[4/5] rounded bg-gradient-to-br from-[#3F3836] via-[#2A2422] to-[#AF7D96]/40 p-2">
              <div className="h-full w-full rounded-sm border border-white/10" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (template.previewSurface === 'warm') {
    return (
      <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#F5EFE6] p-5 text-[#0E0706]">
        <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E7] pb-2.5 text-[10px] uppercase tracking-[0.2em] text-[#58585F]">
          <span>{template.accentLabel}</span>
          <span className="font-serif italic text-[#7A4E65]">N.º 02</span>
        </div>
        <div className="grid grid-cols-12 items-end gap-3">
          <div className="col-span-6 space-y-2">
            <div className="font-serif text-lg italic leading-tight text-[#0E0706]">
              Cuaderno de taller
            </div>
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-[#D8CFC2]" />
              <div className="h-1.5 w-4/5 rounded-full bg-[#D8CFC2]" />
            </div>
          </div>
          <div className="col-span-6">
            <div className="aspect-[4/3] rounded border border-[#E4E4E7] bg-gradient-to-tr from-[#E4D5C3] via-[#F9F9F9] to-[#AF7D96]/30" />
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-5 text-[#0E0706]">
      <div className="mb-4 flex items-center justify-between border-b border-[#E4E4E7] pb-2.5 text-[10px] uppercase tracking-[0.2em] text-[#58585F]">
        <span>{template.accentLabel}</span>
        <span>03 obras</span>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div className="aspect-[3/4] rounded border border-[#E4E4E7] bg-[#F9F9F9] p-1.5">
          <div className="h-full w-full rounded-sm bg-gradient-to-b from-[#ECECEE] to-[#D4D4D8]" />
        </div>
        <div className="aspect-[3/4] rounded border border-[#E4E4E7] bg-[#F9F9F9] p-1.5">
          <div className="h-full w-full rounded-sm bg-gradient-to-b from-[#E5E5EA] to-[#C8C8D0]" />
        </div>
        <div className="aspect-[3/4] rounded border border-[#E4E4E7] bg-[#F9F9F9] p-1.5">
          <div className="h-full w-full rounded-sm bg-gradient-to-b from-[#F7F1F4] to-[#DFC8D4]" />
        </div>
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] font-sans text-[#0E0706] antialiased selection:bg-[#AF7D96]/25 selection:text-[#0E0706]">
      <a href="#main-content" className="qs-skip-link">
        Saltar al contenido principal
      </a>

      {/* Navbar fija/limpia */}
      <header className="sticky top-0 z-40 border-b border-[#E4E4E7] bg-[#FFFFFF]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-[0.24em] text-[#0E0706] transition-colors hover:text-[#7A4E65] sm:text-sm"
          >
            Quadro Sites
          </Link>

          <nav
            aria-label="Navegación principal"
            className="hidden items-center gap-8 text-sm text-[#58585F] md:flex"
          >
            <a
              href="#como-funciona"
              className="transition-colors hover:text-[#0E0706]"
            >
              Cómo funciona
            </a>
            <a
              href="#plantillas"
              className="transition-colors hover:text-[#0E0706]"
            >
              Plantillas
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/login"
              className="rounded-full border border-[#E4E4E7] bg-[#FFFFFF] px-3.5 py-2 text-xs font-medium text-[#0E0706] transition-colors hover:border-[#0E0706] sm:px-4 sm:text-sm"
            >
              Iniciar sesión
            </Link>
            <Link
              href="/signup"
              className="rounded-full bg-[#0E0706] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2A2422] sm:px-5 sm:text-sm"
            >
              Crear mi sitio
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero principal */}
        <section className="border-b border-[#E4E4E7]">
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-12 lg:items-center lg:gap-14">
            <div className="lg:col-span-6">
              <p className="inline-flex items-center gap-2 rounded-full border border-[#DFC8D4] bg-[#F7F1F4] px-3.5 py-1.5 text-xs font-medium uppercase tracking-[0.16em] text-[#7A4E65]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#AF7D96]" />
                Portafolios para artistas de Quadro
              </p>

              <h1 className="mt-6 font-serif text-4xl font-normal leading-[1.12] tracking-tight text-[#0E0706] sm:text-5xl lg:text-[3.4rem]">
                Tu obra merece un espacio propio en internet.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[#58585F] sm:text-lg">
                Crea tu web y catálogo de obras en minutos con un editor visual
                pensado para artistas,{' '}
                {AI_ENABLED ? 'asistente de IA para tus textos curatoriales y ' : ''}
                venta directa por WhatsApp desde tu propio
                subdominio{' '}
                <span className="font-medium text-[#0E0706]">
                  tu-nombre.quadro-nt.com
                </span>
                .
              </p>

              <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:flex-wrap sm:items-center">
                <a
                  href="https://quadro-nt.com/api/sso/sites_handoff.php?next=%2Fonboarding"
                  className="inline-flex items-center justify-center rounded-full bg-[#0E0706] px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#2A2422]"
                >
                  Entrar con Qatalog →
                </a>
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center rounded-full border border-[#E4E4E7] bg-[#FFFFFF] px-6 py-3.5 text-sm font-medium text-[#0E0706] transition-colors hover:border-[#0E0706]"
                >
                  Crear con correo
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center px-3 py-2 text-sm font-medium text-[#58585F] transition-colors hover:text-[#0E0706]"
                >
                  Ya tengo cuenta
                </Link>
              </div>

              <div className="mt-10 grid grid-cols-3 gap-4 border-t border-[#E4E4E7] pt-6 text-xs text-[#58585F] sm:text-sm">
                <div>
                  <p className="font-serif text-lg text-[#0E0706]">3 estilos</p>
                  <p className="mt-0.5">Plantillas curadas</p>
                </div>
                {AI_ENABLED ? (
                  <div>
                    <p className="font-serif text-lg text-[#0E0706]">Con IA</p>
                    <p className="mt-0.5">Textos de obra y bio</p>
                  </div>
                ) : (
                  <div>
                    <p className="font-serif text-lg text-[#0E0706]">Tu dominio</p>
                    <p className="mt-0.5">tu-nombre.quadro-nt.com</p>
                  </div>
                )}
                <div>
                  <p className="font-serif text-lg text-[#0E0706]">Sin comisiones</p>
                  <p className="mt-0.5">Directo a WhatsApp</p>
                </div>
              </div>
            </div>

            {/* Columna visual derecha: mockup estilizado del estudio */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-5 shadow-[0_24px_60px_-32px_rgba(14,7,6,0.16)] sm:p-7">
                {/* Barra superior del navegador / subdominio */}
                <div className="flex items-center justify-between border-b border-[#E4E4E7] pb-4">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E4E4E7]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E4E4E7]" />
                    <span className="h-2.5 w-2.5 rounded-full bg-[#E4E4E7]" />
                  </div>
                  <div className="rounded-full border border-[#E4E4E7] bg-[#F9F9F9] px-3.5 py-1 text-xs font-medium text-[#58585F]">
                    https://tu-nombre.quadro-nt.com
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#7A4E65]">
                    Publicado
                  </span>
                </div>

                {/* Cuerpo del mockup de estudio */}
                <div className="mt-5 grid gap-5 sm:grid-cols-12">
                  {/* Panel izquierdo del editor */}
                  <div className="space-y-3 rounded-xl border border-[#E4E4E7] bg-[#F9F9F9] p-4 sm:col-span-5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#58585F]">
                      Estudio visual
                    </p>
                    <div className="space-y-2">
                      <div className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] px-3 py-2">
                        <p className="text-xs font-medium text-[#0E0706]">
                          Editor visual en vivo
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#58585F]">
                          Tipografía, portada y catálogo
                        </p>
                      </div>
                      {AI_ENABLED && (
                        <div className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] px-3 py-2">
                          <p className="text-xs font-medium text-[#0E0706]">
                            Asistente curatorial IA
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#58585F]">
                            Descripción y ficha técnica
                          </p>
                        </div>
                      )}
                      <div className="rounded-lg border border-[#DFC8D4] bg-[#F7F1F4] px-3 py-2">
                        <p className="text-xs font-medium text-[#7A4E65]">
                          Consulta por WhatsApp
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#58585F]">
                          Enlace directo en cada obra
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Vista previa de galería */}
                  <div className="flex flex-col justify-between rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] p-4 sm:col-span-7">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#58585F]">
                        Serie reciente · 2026
                      </p>
                      <h2 className="mt-1 font-serif text-2xl leading-snug text-[#0E0706]">
                        Atelier &amp; Archivo
                      </h2>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#58585F]">
                        Óleos sobre lino, piezas en papel y obra disponible para
                        colección privada.
                      </p>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      <div className="rounded-lg border border-[#E4E4E7] bg-[#F9F9F9] p-2.5">
                        <div className="aspect-[4/3] rounded bg-gradient-to-br from-[#F7F1F4] via-[#EFEFF2] to-[#DFC8D4]" />
                        <p className="mt-2 font-serif text-xs text-[#0E0706]">
                          Horizonte suave
                        </p>
                        <p className="text-[11px] text-[#58585F]">
                          120 × 90 cm · Disponible
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E4E4E7] bg-[#F9F9F9] p-2.5">
                        <div className="aspect-[4/3] rounded bg-gradient-to-tr from-[#2A2422] via-[#534A47] to-[#AF7D96]/60" />
                        <p className="mt-2 font-serif text-xs text-[#0E0706]">
                          Estudio nocturno
                        </p>
                        <p className="text-[11px] text-[#58585F]">
                          80 × 60 cm · Consultar
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-[#E4E4E7] pt-3">
                      <span className="text-[11px] text-[#58585F]">
                        Subdominio propio activo
                      </span>
                      <span className="rounded-full bg-[#0E0706] px-3 py-1 text-[11px] font-medium text-white">
                        Consultar por WhatsApp
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Garantías de confianza y propiedad para artistas */}
        <section
          aria-label="Garantías para artistas"
          className="border-b border-[#E4E4E7] bg-[#F9F9F9]"
        >
          <div className="mx-auto grid max-w-6xl gap-4 px-5 py-6 text-xs sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] font-bold text-[#1A7A4A]">
                ✓
              </span>
              <div>
                <p className="font-semibold text-[#0E0706]">100% tuyo</p>
                <p className="mt-0.5 text-[#58585F]">Tu obra, tus textos y tus contactos te pertenecen.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] font-bold text-[#1A7A4A]">
                ✓
              </span>
              <div>
                <p className="font-semibold text-[#0E0706]">Sin comisiones por venta</p>
                <p className="mt-0.5 text-[#58585F]">Cada consulta llega directo a tu WhatsApp.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#ECFDF5] font-bold text-[#1A7A4A]">
                ✓
              </span>
              <div>
                <p className="font-semibold text-[#0E0706]">Editas o borras cuando quieras</p>
                <p className="mt-0.5 text-[#58585F]">Sin ataduras ni cambios irreversibles por sorpresa.</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span aria-hidden="true" className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F7F1F4] font-bold text-[#7A4E65]">
                ✓
              </span>
              <div>
                <p className="font-semibold text-[#0E0706]">Conectado con Quadro / Qatalog</p>
                <p className="mt-0.5 text-[#58585F]">Una sola cuenta para todo tu ecosistema artístico.</p>
              </div>
            </div>
          </div>
        </section>

        {/* Sección #como-funciona */}
        <section
          id="como-funciona"
          className="border-b border-[#E4E4E7] py-16 sm:py-24"
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7A4E65]">
                Cómo funciona
              </p>
              <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-[#0E0706] sm:text-4xl">
                De tu taller a tu propia galería online en tres pasos.
              </h2>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {STEPS.map((step) => (
                <article
                  key={step.number}
                  className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-7"
                >
                  <div>
                    <span className="font-serif text-3xl text-[#7A4E65]">
                      {step.number}
                    </span>
                    <h3 className="mt-4 font-serif text-xl leading-snug text-[#0E0706]">
                      {step.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#58585F]">
                      {step.description}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Sección #plantillas */}
        <section id="plantillas" className="border-b border-[#E4E4E7] py-16 sm:py-24">
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7A4E65]">
                  Plantillas curadas
                </p>
                <h2 className="mt-3 font-serif text-3xl font-normal tracking-tight text-[#0E0706] sm:text-4xl">
                  Elige una arquitectura editorial para tu obra.
                </h2>
              </div>
              <p className="max-w-md text-sm leading-relaxed text-[#58585F]">
                Cada plantilla se adapta a tu catálogo y puedes personalizarla o
                cambiarla cuando quieras desde tu editor.
              </p>
            </div>

            <div className="mt-12 grid gap-7 lg:grid-cols-3">
              {TEMPLATES.map((template) => (
                <article
                  key={template.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E4E4E7] bg-[#FFFFFF] p-6 transition-shadow hover:shadow-[0_18px_45px_-28px_rgba(14,7,6,0.2)]"
                >
                  <div>
                    <TemplateMiniPreview template={template} />

                    <div className="mt-6">
                      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#7A4E65]">
                        {template.subtitle}
                      </p>
                      <h3 className="mt-1.5 font-serif text-2xl text-[#0E0706]">
                        {template.name}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#58585F]">
                        {template.description}
                      </p>
                    </div>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-3 border-t border-[#E4E4E7] pt-5">
                    <Link
                      href={template.demoHref}
                      className="inline-flex flex-1 items-center justify-center rounded-full border border-[#E4E4E7] bg-[#F9F9F9] px-4 py-2.5 text-xs font-medium text-[#0E0706] transition-colors hover:border-[#0E0706] sm:text-sm"
                    >
                      Ver demo en vivo ↗
                    </Link>
                    <Link
                      href={template.signupHref}
                      className="inline-flex flex-1 items-center justify-center rounded-full bg-[#0E0706] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#2A2422] sm:text-sm"
                    >
                      Usar esta plantilla
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="py-16 sm:py-24">
          <div className="mx-auto max-w-4xl px-5 text-center sm:px-8">
            <div className="rounded-3xl border border-[#E4E4E7] bg-[#F9F9F9] px-6 py-12 sm:px-12 sm:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#7A4E65]">
                Tu galería independiente
              </p>
              <h2 className="mt-4 font-serif text-3xl font-normal tracking-tight text-[#0E0706] sm:text-4xl">
                Empieza hoy tu portafolio en Quadro Sites.
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-[#58585F] sm:text-base">
                Crea tu cuenta gratuita, sube tus primeras obras y publica en tu
                propio subdominio <span className="text-[#0E0706]">.quadro-nt.com</span>.
              </p>
              <div className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row">
                <Link
                  href="/signup"
                  className="inline-flex w-full items-center justify-center rounded-full bg-[#0E0706] px-8 py-3.5 text-sm font-medium text-white transition-colors hover:bg-[#2A2422] sm:w-auto"
                >
                  Crear mi cuenta gratis
                </Link>
                <Link
                  href="/login"
                  className="inline-flex w-full items-center justify-center rounded-full border border-[#E4E4E7] bg-[#FFFFFF] px-8 py-3.5 text-sm font-medium text-[#0E0706] transition-colors hover:border-[#0E0706] sm:w-auto"
                >
                  Iniciar sesión
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer limpio */}
      <footer className="border-t border-[#E4E4E7] bg-[#F9F9F9]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-5 py-10 text-sm text-[#58585F] sm:flex-row sm:items-center sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#0E0706]">
              Quadro Sites
            </p>
            <p className="mt-1 text-xs text-[#58585F]">
              Portafolios editoriales y catálogos para artistas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs sm:text-sm">
            <a href="#como-funciona" className="hover:text-[#0E0706]">
              Cómo funciona
            </a>
            <a href="#plantillas" className="hover:text-[#0E0706]">
              Plantillas
            </a>
            <Link href="/login" className="hover:text-[#0E0706]">
              Iniciar sesión
            </Link>
            <Link
              href="/signup"
              className="font-medium text-[#7A4E65] hover:text-[#5E3B4D]"
            >
              Crear mi sitio
            </Link>
          </div>
        </div>
      </footer>
    </div>
  )
}
