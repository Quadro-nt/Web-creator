# PROYECTO.md — Quadro Sites

## Qué es

App Next.js multi-sitio donde cada artista de Quadro diseña su web con un editor visual y la publica en su subdominio (`nombre.quadro-nt.com`). En local se sirve por ruta (`/_sites/nombre`). Piloto para validar con 3-5 artistas del marketplace de arte emergente Quadro.

## Stack

- **Framework**: Next.js 16 App Router + React 19 + TypeScript
- **Estilos**: Tailwind CSS + CSS custom properties (tokens de diseño generados desde config)
- **Validación**: Zod (schema de configuración de sitio y de obras)
- **Tests unitarios**: Jest + React Testing Library
- **Tests E2E**: Playwright
- **Almacenamiento**: dev/tests con archivos JSON locales en `data/artists/<slug>/`; producción con PostgreSQL (`STORAGE_BACKEND=postgres`) e imágenes en disco (`UPLOADS_DIR`)
- **Cuentas**: tabla `users` en Postgres (scrypt + cookie de sesión HMAC), confirmación de correo y recuperación de contraseña por SMTP (nodemailer), SSO con el Hub de Quadro (JWT HS256)
- **IA**: interfaz `AIProvider` con MockProvider para tests y ClientProvider (Anthropic) para prod
- **Servicios externos**: WhatsApp deeplink (solo URL construida, sin SDK); relay SMTP de Google Workspace; despliegue en contenedores en la VPS de Elástika (ver `DEPLOY_VPS.md`)

## Cómo correr localmente

```bash
npm install
npm run dev        # levanta en localhost:3000
# Artistas de prueba: /_sites/luna-vega, /_sites/marco-torres, /_sites/sofia-rios
# Editor: /editor/token-luna-vega-dev
```

## Verificación — comandos que deben pasar antes de worker_done

```bash
# Tests unitarios
npm test -- --passWithNoTests

# Linter
npm run lint

# Tipos
npx tsc --noEmit

# Build
npm run build
```

## Verificación E2E (solo en T7 y en integración final)

```bash
npx playwright test
```

## Publicación y despliegue

- Auto-deploy en main: No (despliegue en Docker sobre VPS Elástika; ver `DEPLOY_VPS.md`)
- Auto-merge con risk-gate: Sí
- Preview / CI: GitHub Actions `ci-auto-merge.yml`. Los agentes publican en `squad/<ticket>/integracion` y abren el PR hacia `main` (`gh pr create`).
  - **Sin zona roja (S, M y L):** cuando `risk-gate` (incluye `escanear-fugas.py`) y `Quality Checks & Tests` (`npm test`, `npm run lint`, `tsc --noEmit`, `npm run build`) pasan en verde, GitHub Actions hace squash-merge automático a `main` y borra la rama. El despliegue productivo a `crea.quadro-nt.com` se hace explícitamente en Docker sobre la VPS de Elástika (`/opt/quadro-sites`, ver `DEPLOY_VPS.md`).
  - **Con zona roja** (`data/artists/*/token.txt`, `supabase/migrations/**`, `middleware.ts`, `lib/auth/**`, `app/api/auth/**`, `hooks/**`, `.github/{workflows,scripts}/`, `.squad/`, `.claude/`, `.env*` no-example, pagos/billing) o etiqueta `no-automerge`: `risk-gate` bloquea el auto-merge, etiqueta `needs-human-review` y escala a Lionel.

## Zonas que no tocar sin aprobación de Lionel

- `.env*` y `data/artists/*/token.txt` — tokens secretos de acceso al editor
- `.squad/`, `.claude/`, `hooks/` — configuración del squad
- Llamadas reales a WhatsApp o proveedor de IA en producción

## Variables de entorno

```
AI_PROVIDER              # 'anthropic' | 'openai'
AI_API_KEY               # clave de API del proveedor
AI_DAILY_LIMIT_PER_ARTIST  # tope diario por artista (default: 20)
NEXT_PUBLIC_BASE_URL     # URL base (ej: https://quadro-nt.com)
STORAGE_BACKEND          # 'file' (default, dev/tests) | 'postgres' (producción)
DATABASE_URL             # conexión a Postgres (con STORAGE_BACKEND=postgres)
UPLOADS_DIR              # carpeta de imágenes subidas (volumen en producción)
SESSION_SECRET           # secreto de las cookies de sesión (obligatorio con postgres)
APP_BASE_URL             # URL pública para los enlaces de los correos (ej: https://crea.quadro-nt.com)
SMTP_HOST / SMTP_PORT / SMTP_EHLO_NAME / MAIL_FROM  # correo saliente
QUADRO_COMMERCIAL_SSO_SECRET  # secreto HS256 compartido con la tienda para el pase SSO
QUADRO_SSO_AUDIENCE      # audiencia esperada del pase SSO (default: sites)
NEXT_PUBLIC_AI_ENABLED   # 'true' para mostrar la IA (se fija al construir)
QUADRO_SSO_ALLOWED_ORIGINS  # orígenes permitidos para handoff SSO
QUADRO_HUB_URL           # URL del Hub comercial (default: https://quadro-nt.com)
QUADRO_QATALOG_URL       # URL de retorno a Qatalog (default: https://quadro-nt.com/qatalog)
ALLOW_LEGACY_EDITOR_TOKEN_URL  # 'true' para habilitar /editor/[token] en prod (deprecado por defecto)
NEXT_OUTPUT_STANDALONE   # 'true' para compilar standalone en Docker/Elástika
```

## Artistas de prueba (dev)

| Slug | Template | Token de editor |
|------|----------|-----------------|
| luna-vega | minimal-gallery | token-luna-vega-dev |
| marco-torres | editorial | token-marco-torres-dev |
| sofia-rios | immersive | token-sofia-rios-dev |

## Lo que el escuadrón ha aprendido

<!-- El planificador actualiza esta sección al cerrar cada ticket (Art. 10 Constitución) -->

- En Next.js 14 App Router las rutas activas de artistas están en `app/sites/[artist]/` (en local: `http://<slug>.localhost:3000` o `/sites/<slug>`), no en `app/_sites/`.
- En Next.js 14 `next build` falla si un `route.ts` exporta funciones que no sean handlers HTTP o metadata de segmento; los helpers de rate limit y reset de pruebas deben vivir en `lib/`.
- Con `@jest/globals` y `next/jest`, los `import` estáticos se evalúan antes de mocks dinámicos; usar `await import(...)` tras `jest.mock(...)` cuando se mockeen módulos en tests de rutas API.
- `jsdom` imprime `Error: Could not parse CSS stylesheet` al encontrar `@container qs-canvas` en `<style>` inyectados, pero las 24 suites pasan sin fallo.
- En Windows con sandbox de Antigravity: `.git/` solo tiene permiso de lectura/ejecución en sandbox (los comandos git que escriben requieren `BypassSandbox: true`), y `run_workflow` evalúa las regex `Deny` de Terminal Commands contra el texto fuente completo de `.agents/workflows/squad_ticket.py`.
- `STORAGE_BACKEND=postgres` activa los adaptadores de Postgres vía factories (`getStorageAdapter`, `getWorksRepository`) y las ramas Postgres de newsletter, onboarding, IA y `token-validator.ts`; el default `file` mantiene intactos dev, Jest y Playwright. Las migraciones viven en `lib/db/migrations.ts` (versionadas, se aplican solas al arrancar); nunca editar una ya publicada, agregar otra.
- Las pruebas de Postgres corren en pg-mem por defecto y contra un Postgres real si se define `TEST_DATABASE_URL` (se borra el schema `public` en cada prueba: usar una base desechable).
- Next solo sirve lo que estaba en `public/` al construir: las imágenes subidas se sirven con `app/uploads/[slug]/[file]/route.ts` desde `UPLOADS_DIR`.
- `jest.setup.ts` agrega `TextEncoder` a jsdom porque el driver `pg` lo necesita cuando una prueba de página importa un store.
- Verificación final de `design-system-museo` en Linux (Lenovo) reveló que `__tests__/backwards-compat.test.ts` fallaba `tsc` por ausencia de tipos globales de Jest; patrón obligatorio en este repo: **todo test nuevo debe importar explícitamente `{ describe, it, expect }` de `@jest/globals`**.
- Unificación de tokens `--color-*` / `--qs-*` + `--color-on-accent` (Fase 1): `generateTokenStyles` (`lib/tokens/token-engine.ts`) y `SectionSurface` (`QS_BRIDGE`) unifican las variables CSS de los templates (`--qs-bg`, `--qs-text`, `--qs-accent`, `--qs-on-accent`, `--qs-secondary-bg`, `--qs-font-heading`, `--qs-font-body`) y emiten `--color-on-accent` calculado con `pickReadableOnColor(adjustedAccent)` (`#ffffff` o `#111111`, `>= 4.5:1`) para botones rellenos y `.qs-scheme-accent`.
- Contraste bidireccional y dialecto oscuro en `ImmersiveTemplate` (Fases 1 y 4): `adjustForContrast` (`lib/tokens/contrast.ts`) oscurece sobre fondos claros (`lBg >= 0.5`) y aclara sobre fondos oscuros (`lBg < 0.5`) preservando el matiz. Como `ImmersiveTemplate` (`.qs-immersive-dialect`) fuerza `--color-bg: #0a0a0a` y `--color-text: #f5f5f5`, también recalcula `--color-accent` y `--color-on-accent` contra `#0a0a0a` (evitando que un acento válido en claro como `#8b4513` en `sofia-rios` caiga a `2.79:1` sobre `#0a0a0a`).
- Experiencia museográfica pública, Lightbox y escala en sala (Fases 2 y 4): `InteractiveArtworksGrid` renderiza miniaturas `4/5` con `object-fit: contain` (salvo `bleed`), `SafeLink` y catálogo razonado 2 columnas en Editorial; `ImageGallery` incorpora Lightbox (`role="dialog"`, `Escape`, flechas, retorno de foco) y toggle `"Ver en sala"` (`parseDimensionsCm`, pared de referencia `260 × 185 cm`). Landing, sitios públicos y `ArtworkDetail` (`/sites/[artist]/obras/[slug]`) exponen `.qs-skip-link` hacia `<main>` + JSON-LD (`Person` / `VisualArtwork`). En `data/artists/luna-vega/works.json`, la obra «Amanecer en el patio» usa slug `formas-01`.
- Estudio Atelier unificado y accesibilidad de UI (Fases 3 y 4): `studio-styles.ts`, `StudioTopBar`, `EditorClient`, `ThemePanel` y `WorksManager` adoptan la paleta Atelier (`#FAF8F5`, `#161616`, `#9A5220`, botones icono `32px`); `useModalAccessibility` dota a `PageModal` y `MediaPickerModal` de foco inicial, trampa circular `Tab`/`Shift+Tab`, cierre con `Escape` y restauración de foco al disparador; `CanvasSectionWrapper` soporta `Enter`/`Space` y `Alt+ArrowUp`/`Alt+ArrowDown`. Todo `<input>` en inspectores (`ImageField` en `SectionInspector` y entradas hex junto a `<input type="color">` en `ControlPanel`/`ThemePanel`) necesita `<label htmlFor>` propio o `aria-label` porque un `<label>` envolvente solo asocia al primer control.
- Suite automática WCAG 2.2 AA (`e2e/a11y-wcag.spec.ts`) y estabilidad de snapshots visuales (Fase 4): audita en Chromium real (`/`, `/login`, `/signup`, `/sites/*`, `/sites/luna-vega/obras/formas-01` con Lightbox y `"Ver en sala"`, `/editor/token-luna-vega-dev` con `PageModal`) sin dependencias externas: cero controles visibles sin nombre accesible, presencia de `.qs-skip-link` y `<main>`, y contraste efectivo sobre cadena de ancestros (`>= 4.5:1` normal, `>= 3.0:1` grande `>= 24px` o `>= 18.66px` bold). En `tests/e2e/visual/museum-dialects.spec.ts`, `waitForImages` fuerza `img.loading = 'eager'` antes de esperar `decode()`, evitando que imágenes `loading="lazy"` fuera del viewport disparen descargas durante `toHaveScreenshot({ fullPage: true })`.
- Assets demo locales y `seed-demo.ts` (T-A): `public/demo/<slug>/*.jpg` (44 imágenes originales listadas en `data/attributions.json`) reemplazan a `picsum.photos` en los 3 sitios publicados y `data/demo-seed/*`; `isAllowedMediaUrl` y `sanitizeExternalUrl` permiten `/demo/<slug>/<file>` con la misma protección contra path traversal que `/uploads/`. `VideoSection` soporta `posterUrl` mediante `VideoPlayerClient` (carga diferida del iframe al hacer clic) para mantener determinismo en Playwright. `scripts/seed-demo.ts` requiere `--compiler-options '{"module":"commonjs"}'` al invocarse con `npx ts-node`.
- Multi-sitio (1 usuario → N sitios): la tabla `artists` tiene `artists_owner_user_id_idx` sin restricción única (en dev local, los seeds se editan vía `/editor/<token>` y `/studio` gestiona los sitios creados desde `/signup` + `/onboarding`). `/studio` sirve `StudioDashboard` (más reciente destacado, otros sitios, `DeleteSiteModal` conectado a `DELETE /api/artists/[slug]`) y `/studio/[slug]` monta `StudioTopBar` con switcher + `EditorClient`, validando siempre propiedad en `getArtistBySlugAndUserId` y `verifyEditorRequest`. Correr `npm test` aislado del build/tsc en servidores con poca holgura de CPU evita falsos timeouts de 5s en `EditorClient.test.tsx`.
- Handoff SSO desde Qatalog y deprecación de tokens en URL (`commercial-sso-f5`): `/sso` (`app/sso/page.tsx` + `SsoHandoffClient.tsx`) lee el pase del Hub en `#sso_token=` y lo canjea vía `POST /api/auth/sso-exchange` (rate-limited, JWT HS256 con `QUADRO_COMMERCIAL_SSO_SECRET`, `aud` `sites`, igual que StoreFront, helper separado en `lib/auth/sso.ts` para respetar la regla de exports en `route.ts` de Next.js), `middleware.ts` excluye `sites` en `APP_SUBDOMAINS` y `sso` en `matcher`, `/editor/[token]` redirige en producción cuando `ALLOW_LEGACY_EDITOR_TOKEN_URL` no es `'true'`, y `NEXT_OUTPUT_STANDALONE=true` habilita builds standalone para Elástika.
- Puente híbrido Qatalog ↔ Quadro Sites (Mix A+B), Arquitecto Web IA y Front HTML Personalizado (`web-creator-v2`): `lib/qatalog/sync.ts` y `app/api/qatalog/sync/route.ts` sincronizan perfil, obras, series (`projects`) y exposiciones vía S2S firmado (`GET /api/free/sites_sync.php` con `X-Quadro-Sites-Signature`), llave personal `qtk_*` (`/api/free/assistant.php`) o handle público, espejando imágenes firmadas temporales a `/uploads/<slug>/` para evitar caducidad de 7 días y preservando enriquecimientos exclusivos web (`curatorialNote`, `hiddenFromWeb`, `featured`, bio larga y orden). `lib/demo/demo-fallback.ts` sirve `luna-vega`, `marco-torres` y `sofia-rios` en solo lectura cuando no existen en Postgres (evita `404` en demos de la portada). `lib/ai/architect.ts` + `AIStudioChat.tsx` habilitan diseño conversacional desde cero y `CustomFrontRenderer.tsx` ejecuta fronts HTML/CSS propios o de Claude en `<iframe sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox">` (sin `allow-same-origin`) con `window.QUADRO_SITE` en vivo.

## Historial de tiempos

| Fecha | Ticket | Tamaño | N° tareas | ETA inicial | Fin real | Desvío |
|-------|--------|--------|-----------|-------------|----------|--------|
| 2026-11-24 | pilot-hardening-and-fixes | M | 3 | 09:45 | 09:36 | -9 min (0 rondas compuerta / 0 rondas verificación) |
| 2026-11-24 | prod-adapters-and-ai | L | 7 | 10:35 | 10:49 | +14 min (0 rondas compuerta / 1 ronda verificación; incl. 2 pausas manuales npm) |
| 2026-11-24 | artist-auth-and-home | L | 5 | 12:15 | 12:14 | -1 min (0 rondas compuerta / 1 ronda verificación) |
| 2026-11-24 | design-system-museo | M | 5 | 19:30 | 2026-11-25 10:45 | overnight + 1 FIX3 por tsc en Lenovo (0 rondas compuerta / 3 rondas verificación: local OK, Lenovo descubrió tsc fail por `@jest/globals` faltante + jest fail por Node<22 documentado) |
| 2026-11-28 | wc-next-1 (tokens, contraste bidireccional y a11y pública) | — | — | — | 12:40 | Commit `62ce95e` (22 archivos; tokens unificados + `--color-on-accent` + contraste bidireccional + skip-links) |
| 2026-11-28 | wc-next-2 (museografía pública, Lightbox, escala en sala y JSON-LD) | — | — | — | 12:54 | Commit `b416bf6` (37 archivos; Lightbox + `"Ver en sala"` + `InteractiveArtworksGrid` + `EditorialContactForm` + JSON-LD) |
| 2026-11-28 | wc-next-3 (estudio Atelier, modales con foco y teclado en lienzo) | — | — | — | 16:17 | Commit `385634c` (24 archivos; paleta Atelier + `useModalAccessibility` + `CanvasSectionWrapper` teclado) |
| 2026-11-28 | wc-next-4 (suite WCAG 2.2 AA, snapshots visuales y cierre) | — | — | — | 2026-11-28 | Fase 4/4 cerrada en verde (añadió ajuste de contraste de acento en `ImmersiveTemplate`, `.qs-skip-link` en `ArtworkDetail`, labels en inspectores y `loading='eager'` en `waitForImages`) |
| 2026-11-30 | env-lenovo-green | S | 1 | 12:53 | 12:56 | Directo (60 suites / 422 tests + lint + tsc + build verdes en Node 20) |
| 2026-11-30 | t-a-demo-content | M | 1 | 12:57 | 13:33 | Directo + verificador pro (44 JPEGs locales en `public/demo/`, `seed-demo.ts`, `VideoPlayerClient`, 61 suites / 425 tests + 3/3 visual snapshots verdes) |
| 2026-11-30 | multi-sitio | L | 2 | 13:34 | 13:49 | Directo + verificador pro (67 suites / 437 tests + lint + tsc + build verdes; 1 paso SQL manual en prod) |
| 2026-12-16 | commercial-sso-f5 | M | 2 | 17:20 | 17:13 | -7 min (Swarm F5: `/sso`, `/api/auth/sso-exchange`, `?next=`, deprecación `/editor/[token]` en prod, `sites` subdomain) |
