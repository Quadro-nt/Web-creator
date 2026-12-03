<!-- Copia de quadro-squad (commit af1210c). No editar aqui: se edita en quadro-squad. -->

# Ruteo de modelos y motores

> Versión 1.1 — Ruteo dinámico multi-bolsa (Gemini + Claude + GPT-OSS) en Antigravity nativo (`/swarm`, `/teamwork`, `run_workflow`) + autonomía de `commit`/`push` con escaneo de secretos.
> `scripts/cuota.py` aplica la tabla de modelos: si cambia una, cambia la otra. Los slugs de `agy` se confirman con `agy models`.

## Tamaño del ticket y Gates

| Tamaño | Ejemplos | Spec | Gate previo | Verificación final independiente |
|---|---|---|---|---|
| **S** | cambiar un texto, arreglar un bug obvio, ajustar estilos | 2-3 líneas | **No** *(salvo si es sensible o ambiguo)* | **No** *(salvo sensible)* |
| **M** | un feature acotado, un endpoint, una pantalla | corto en `.agents/tickets/` (o en el plan) | **No** *(salvo si es sensible o ambiguo)* | **Sí** |
| **L** | arquitectura, integraciones, pagos, datos de clientes | completo | **Sí** *(o lanzar directo con `/teamwork`)* | **Sí** |

## Modelo por rol

La selección concreta sale en tiempo real de `python .squad/scripts/cuota.py` (o `scripts/cuota.py`): elige el modelo de **menor costo capaz** cuya bolsa tenga cuota saludable, desempatando por **mayor `%` restante**.

| Rol | Por defecto (dinámico vía `cuota.py`) | Alternativa / fallback |
|---|---|---|
| Coordinador (UI `/squad-ag` / `/swarm`) | **Orchestrator** (`Neon` en Pro; `Carbon` en Ultra) | CLI `agy`: `gemini-4-neon-medium` / `claude-sonnet-5-5-medium` (S/M) y `gemini-4-carbon-high` / `claude-opus-5-5-high` (L) |
| Ejecutor S | Tier `flash` o dinámico `/swarm`: `gpt-oss-120b-medium` (`Claude and GPT >= 45%`) / `gemini-4-hydrogen-low` (`Gemini >= 30%`) | `claude-sonnet-5-5-low` → `gemini-4-neon-low` |
| Ejecutor M | Tier `flash` o dinámico `/swarm`: `gemini-4-hydrogen-medium` (`>= 30%`) | `claude-sonnet-5-5-low` → `claude-sonnet-5-5-medium` (`>= 35%`) → `gemini-4-neon-medium` |
| Ejecutor sensible* | `gemini-4-hydrogen-medium` (`>= 30%`; **prohibido `gpt-oss-120b`**) | `claude-sonnet-5-5-medium` → `gemini-4-neon-medium` |
| Ejecutor difícil | `gemini-4-neon-medium` o `claude-sonnet-5-5-medium` (`>= 40%`), por mayor `%` restante | `gemini-4-hydrogen-high` → `claude-sonnet-5-5-high` (`>= 35%`) |
| Compuerta por tarea | Sin modelo: comandos de `PROYECTO.md` + `escanear-fugas.py` | — |
| Verificador final (M, L y todo ticket sensible) | **Familia cruzada** al ejecutor (`cuota.py --rol verificador --ejecutor-usado <slug>`): `claude-sonnet-5-5-high` o `gemini-4-neon-high` | `claude-opus-5-5-medium` (`>= 50%`) → `gemini-4-carbon-high` |

### Salvaguardas para tickets sensibles

*Sensible: toca datos de clientes, pagos/precios, esquema de base de datos, auth/permisos, integraciones críticas (Meta/WhatsApp/Gmail) o zonas sensibles declaradas en `PROYECTO.md`.*

Todo ticket sensible activa estas 5 capas:
1. **Gate previo obligatorio** (incluso si es tamaño S o M).
2. **Verificación final obligatoria** (`"sensible": true` fuerza verificador `pro` / `Neon` / `Carbon` / `Claude` distinto al ejecutor).
3. **Worktrees/ramas sin `.env`** (los `.env` reales no están en git y están excluidos del sandbox).
4. **Revisión de secretos antes de publicar**: `escanear-fugas.py` en `pre-commit`, `pre-push` y verificación `--range main..HEAD`, además de lista cerrada de archivos por tarea.
5. **Cero ejecución de scripts reales** de producción (quedan como paso manual de Lionel al cierre) y **prohibido push directo a `main`** (se publica en `squad/<ticket>/integracion`).

## Revisión por resultado y cierre autónomo

Se revisa el resultado, no cada tarea (Constitución, Art. 5):
1. **Compuerta sin modelo** por tarea (`PROYECTO.md`).
2. **Verificación final independiente** (en M, L y todo ticket sensible) sobre la rama de integración.
3. **Escaneo obligatorio de fugas** (`python .squad/scripts/escanear-fugas.py --range main..HEAD`).
4. **Publicación autónoma (`commit` + `push` / PR con `risk-gate`)**:
   - Si `PROYECTO.md` declara `Auto-deploy en main: No` y el ticket es **S o M no sensible** → puede integrar en `main` y hacer `git push origin main`.
   - Si `PROYECTO.md` declara `Auto-deploy en main: Sí` y `Auto-merge con risk-gate: Sí` → hace `git push -u origin squad/<ticket>/integracion` y abre PR a `main` (`gh pr create`). GitHub Actions (`risk-gate` + CI + `escanear-fugas.py`) auto-mergea a `main` y despliega si no toca zona roja; si toca zona roja, etiqueta `needs-human-review` para aprobación manual de Lionel.
   - Si `Auto-deploy en main: Sí` **sin** `Auto-merge con risk-gate: Sí` (o sin confirmar) → hace `git push -u origin squad/<ticket>/integracion` y avisa a Lionel para que revise preview/CI y apruebe el merge a `main`.

## Bolsas y umbrales

| Bolsa | Cómo se mide | Se renueva | Observado |
|---|---|---|---|
| Gemini Models | `agy -p /usage` → `Gemini Models` | semanal + ventana de 5 h | cubre `Hydrogen`, `Neon`, `Carbon` y `Orchestrator` en bolsa unificada |
| Gemini 4 Pro (Neon / Carbon) | `agy -p /usage` → fila propia (si el plan la separa) | semanal + ventana de 5 h | si no aparece fila aparte, comparte `Gemini Models` |
| Claude and GPT models | `agy -p /usage` → `Claude and GPT models` | semanal + ventana de 5 h | cubre `gpt-oss-120b-medium`, `claude-sonnet-5-5-*` y `claude-opus-5-5-*` |

### Reglas dinámicas de cuota (`scripts/cuota.py`)
- **Menor costo capaz + mayor `%` restante:** en cada rol se filtran los candidatos cuya bolsa cumple su piso (`min_pct >= 30%`), se elige el de menor `costo` capaz para esa complejidad y, en empate de `costo` entre bolsas, gana la bolsa con mayor `%` restante.
- **Pisos de protección de bolsa:** `gpt-oss-120b-medium` (S) requiere `Claude and GPT >= 45%`; `claude-sonnet-5-5-medium` requiere `>= 35%` en M, `>= 40%` en difícil y `>= 45%` en planificador; `claude-sonnet-5-5-high` en difícil requiere `>= 35%`; `claude-opus-5-5-medium` en verificador requiere `>= 50%`; `claude-opus-5-5-high` en planificador L requiere `>= 55%`.
- **Verificación cruzada:** `verificador` prioriza automáticamente una familia distinta a la del ejecutor (`--ejecutor-usado <slug>` o `ejecutor_m`) mientras haya cuota saludable.
- **Exclusión en sensibles:** `gpt-oss-120b-medium` nunca se usa en `ejecutor_sensible`.
- **Bajo 30 % (zona degradada 15–29 %):** avisar y pasar automáticamente a otra bolsa saludable; si todas están entre 15 % y 29 %, usa la de mayor `%` restante y menor costo con `AVISO bolsa baja (< 30%)`.
- **Bajo 15 %:** **no lanzar** si no existe alternativa en otra bolsa (`ESCALATION` a Lionel).
- **Modelos en retiro:** `gemini-3.8-flash-*` y `gemini-4-argon-*` no se usan.
- **Esfuerzo (`agy` CLI):** `low` para tareas S y QA; `medium` por defecto; `high` para planificar L y verificación final de tickets L.

## Triage del ticket (elección de motor nativo)

Si un ticket es **sensible** o **L**, activa **Gate previo**. Luego `/squad-ag` evalúa esta tabla de arriba hacia abajo (aplica **la primera fila que coincida**):

| Prioridad | Señal al medir el ticket | Motor | Acción |
|---|---|---|---|
| **1. Bug duro** | Bug difícil y acotado (causa incierta, regresión sutil, race condition en pocos archivos) | **`/boost`** *(UI)* | Frena sin gastar cuota y entrega el prompt listo con síntoma y comando reproductor para lanzar `/boost`. |
| **2. Largo / L abierto** | Trabajo de varias horas/días, exploración abierta o arquitectura desde cero | **`/teamwork`** *(nativo)* | Da a elegir: **(a)** partirlo en 2-4 tickets M, o **(b)** lanzar `/teamwork` con prompt que incluye **ruta exacta del repo**, verificación de `PROYECTO.md`, escaneo de secretos y zonas fuera de alcance. |
| **3. Coordinado / Multi-modelo dinámico** | Tareas que negocian contratos en vivo mientras codifican (2-5 tareas) **o cuando `cuota.py` sugiere `swarm`** (asignar `gpt-oss-120b-medium`, `claude-sonnet-5-5-*` o failover por `Gemini Models < 30%`) | **`/swarm`** *(nativo)* | Coordina workers en `workspace: "share"` con el `model` exacto que devuelve `cuota.py` por complejidad, pizarra compartida (`swarm_pane`), compuerta sin modelo, verificador cruzado (`cuota.py --rol verificador --ejecutor-usado <slug>`), `escanear-fugas.py` y merge antes de `kill`. |
| **4. Paralelo por capas** | 3+ tareas repetitivas o independientes con listas de archivos separables, **con `Gemini Models >= 30%` y sin requerir slugs Claude/GPT** | **`run_workflow`** (`squad_ticket.py`) | Flujo determinista por capas (`workspace: "share"`, tiers `flash`/`pro` sobre Gemini), compuerta sin modelo, verificación final y escaneo de secretos automático. Si `Gemini Models < 30%` o `cuota.py` sugiere `swarm`, pasa a la fila 3. |
| **5. Directo / Ágil** | Ticket S (1-2 archivos) o M simple (1-2 tareas acotadas sin cruce de contratos) | **Ejecución directa / `invoke_subagent`** | Sin overhead de `run_workflow` ni `swarm`: se ejecuta en la sesión actual (o con subagente `flash` + verificador `pro` en M), corre `PROYECTO.md` + `escanear-fugas.py`, hace `commit` y `push`. |

Reglas: máximo 3 tareas en paralelo por capa; bolsa bajo 30 % = avisar/balancear a otra bolsa; todas bajo 15 % = no lanzar.
