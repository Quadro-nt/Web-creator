---
name: squad-ag
description: Entrada maestra del escuadrón Quadro en Antigravity (v1.1). Mide el ticket (tamaño S/M/L, sensibilidad y acoplamiento), elige el motor óptimo (Directo, /swarm, /teamwork, run_workflow o /boost), pide Gate solo en L/sensibles/ambiguos, ejecuta, corre verificación + escaneo de secretos y hace commit/push/PR autónomo (con auto-merge + risk-gate cuando el repo lo declara).
---

# Skill: /squad-ag — entrada maestra y escuadrón en Antigravity (v1.1)

Esta conversación es el **coordinador**. Modelo recomendado: **Orchestrator** (`Neon` en Pro; `Carbon` en Ultra).
Mide cada ticket antes de gastar tokens y lo envía al motor nativo adecuado según `.squad/ruteo.md`.

---

## PASO 0 — Lectura obligatoria
1. `AGENTS.md`  2. `.squad/CONSTITUCION.md`  3. `.squad/roles/planificador.md`
4. `.squad/ruteo.md`  5. `PROYECTO.md`

## PASO 1 — Triage: medir el ticket y elegir motor
Explora lo mínimo indispensable para saber qué archivos y zonas toca el pedido, estimar tamaño (`S`, `M` o `L`) y detectar ambigüedades (si es ambiguo, pregunta antes de seguir).

Evalúa si toca zona **sensible** (datos de clientes, pagos/precios, esquema DB, auth/permisos, integraciones críticas o zonas sensibles de `PROYECTO.md`) y evalúa de arriba hacia abajo la tabla *Triage del ticket* de `.squad/ruteo.md`:

```
TRIAGE <ticket>
- Tamaño: <S | M | L> (<archivos estimados y motivo corto>)
- Sensible: <Sí: <zona> (Gate + verificación final + push solo a rama) | No>
- Motor elegido: <Directo | Swarm | Workflow | /teamwork | /boost>
- Gate previo: <Sí (L / sensible / ambiguo) | No (S / M estándar)>
- Motivo: <1 línea>
```

**Salidas tempranas:**
- **`/boost` (Bug duro):** entrega el bloque `/boost <objetivo + comando que reproduce + archivos sospechosos>` listo para lanzar y **termina**.
- **`/teamwork` (Largo / L abierto):** ofrece **(a)** partirlo en 2-4 tickets M aquí, o **(b)** entregar el prompt listo para `/teamwork` con **ruta absoluta del repo** (`pwd`), comandos de verificación de `PROYECTO.md`, `escanear-fugas.py` antes de publicar y zonas fuera de alcance. **Espera** la elección de Lionel.
- **`Directo`, `Swarm` o `Workflow`:** continúa al Paso 2.

## PASO 2 — Preflight técnico
1. El checkout principal está en su rama principal (`main` o `master`) y limpio (`git status`).
2. Los comandos de *Verificación* de `PROYECTO.md` existen y pasan en la rama principal.
3. Cuota y ruteo dinámico: ejecuta `python .squad/scripts/cuota.py --texto` (o `agy -p /usage` si no existe el script) para obtener el modelo más barato capaz por rol y el `Motor paralelo sugerido` (`swarm` vs `workflow`). Si alguna bolsa está bajo 30 % avisa o balancea; si todas las opciones de un rol quedan en `ESCALATION` (< 15 %), no lances.

## PASO 3 — Escribir spec (solo si usas `Swarm` o `Workflow`, o si hay Gate)
En tickets **S** o **M simples** con motor `Directo`, no hace falta crear archivo JSON: ejecuta directo y valida.
En `Swarm` / `Workflow` / Gate, crea `.agents/tickets/<ticket>.json`:

```json
{
  "ticket": "nombre-corto-en-kebab",
  "tamano": "S | M | L",
  "sensible": false,
  "motor": "swarm | workflow",
  "objetivo": "una frase",
  "verificacion": ["comandos exactos de PROYECTO.md que deben pasar"],
  "criterios": ["criterio de aceptación ejecutable: comando/consulta + resultado esperado"],
  "reglas_extra": "límites del ticket (APIs prohibidas, zonas, etc.)",
  "tareas": [
    {"id": "T1", "objetivo": "...", "complejidad": "S | M | sensible | dificil",
     "archivos": ["ruta/exacta.py", "tests/test_x.py"],
     "criterios": ["ejecutable"], "contrato": "qué recibe y qué devuelve", "depende_de": []}
  ]
}
```

Reglas: listas de archivos **cerradas y sin cruces** en la misma capa; si dos tareas tocan el mismo archivo, la segunda `depende_de` la primera.

## PASO 4 — Gate (SOLO en L, sensibles o ambiguos)
Tickets **S y M no sensibles** saltan directo al Paso 5 sin pedir aprobación.
Si aplica Gate: muestra a Lionel ficha `TRIAGE`, tareas/archivos, criterios ejecutables y ETA (hora de Lima). Cierra con `Responde: Aprobado / Cambios: <qué> / Cancelar` y **espera**.

## PASO 5 — Ejecutar según el motor elegido

### 5A · Motor `Directo` (S o M simple de 1–2 tareas)
1. Crea rama `squad/<ticket>/integracion` desde la rama principal (`main` o `master`) (o en `workspace: "share"` con `invoke_subagent`).
2. Implementa o delega la tarea puntual y corre los comandos de `PROYECTO.md` (en repos Node.js donde el worktree no tenga `node_modules`, enlazar con `cmd /c mklink /J node_modules <repo>\node_modules`).
3. Si es **M** o **sensible**, lanza un subagente verificador (`model="pro"`) para validar criterios y revisar `git diff <rama-principal>...HEAD`.

### 5B · Motor `Swarm` (coordinado 2–5 tareas o ruteo multi-modelo dinámico)
1. Carga el skill `swarm_pane` y crea `git branch -f squad/<ticket>/integracion <rama-principal>` (`main` o `master`).
2. Antes de lanzar cada capa (máx. 3 workers en paralelo), consulta el modelo óptimo para la complejidad de cada tarea (`S`, `M`, `sensible`, `dificil`) con:
   `python .squad/scripts/cuota.py --rol <ejecutor_s|ejecutor_m|ejecutor_sensible|ejecutor_dificil> --solo-modelo`
   (o usa la tabla del Paso 2, re-consultando si hubo rate-limit o tras varias capas largas). Si devuelve `ESCALATION` (exit 2), detente y escala.
   Lanza cada tarea con:
   `swarm(action="add", name="<id-minuscula>", model="<slug-dinamico>", workspace="share", brief="...")`
   (`workspace: "share"` mantiene el worktree dentro del proyecto sin salir del Sandbox).
   Exige en el `brief`: crear rama `squad/<ticket>/<id>` desde `squad/<ticket>/integracion`, tocar solo su lista cerrada de archivos, correr verificación de `PROYECTO.md` (enlazando `node_modules` al checkout raíz con `cmd /c mklink /J` si falta en repos Node.js), hacer `git commit` en su rama (sin `push` ni `--no-verify`) y reportar en la pizarra.
3. Cuando cada worker termine, corre la **compuerta sin modelo** sobre su rama (archivos permitidos, cero protegidos, verificación verde; máx. 2 rondas).
4. Integra las ramas aprobadas en `squad/<ticket>/integracion` **antes** de llamar a `swarm(action="kill", name="...")`.
5. En **M, L y todo ticket sensible**, consulta `python .squad/scripts/cuota.py --rol verificador --ejecutor-usado <slug-ejecutor> --solo-modelo` para asegurar revisión cruzada entre familias cuando haya cuota, y lanza un worker `verificador` con ese `model="<slug-verificador>"` (`workspace="share"`) para ejecutar cada criterio sobre `squad/<ticket>/integracion` y revisar `git diff <rama-principal>...HEAD` (incluyendo fugas de credenciales); luego haz `kill`.

### 5C · Motor `Workflow` (paralelo por capas con `squad_ticket.py`)
1. Si `Gemini Models < 30%` y `Claude and GPT models >= 30%`, o si `cuota.py` sugiere `swarm` para aprovechar Claude/GPT-OSS, ejecuta **5B (`Swarm`)** en lugar de `run_workflow`.
2. Commit de `.agents/tickets/<ticket>.json` en `squad/<ticket>/integracion` (o rama de trabajo; nunca ensucies `main` si hace auto-deploy) o sigue el preflight de `squad_ticket.py`.
3. Llama a `run_workflow` con `ScriptPath=".agents/workflows/squad_ticket.py"` y `Args={"ticket_file": ".agents/tickets/<ticket>.json"}`.
4. Corre por capas (`workspace: "share"`), compuerta sin modelo, integración en `squad/<ticket>/integracion`, verificación final (M/L/sensible) y `escanear-fugas.py`.

## PASO 6 — Escaneo obligatorio de secretos y cierre autónomo
1. **Si hubo `ESCALATION`** tras 2 rondas: muestra a Lionel qué falló y detente.
2. **Revisión de secretos (obligatoria antes de publicar):**
   Corre `python .squad/scripts/escanear-fugas.py --range main..squad/<ticket>/integracion`.
   Si reporta fugas reales, detente y escala sin hacer push.
3. **Actualizar `PROYECTO.md`** en `squad/<ticket>/integracion`: aprendizajes verificados + fila en *Historial de tiempos* (incluyendo motor usado) y haz `git commit`.
4. **Publicar (`git push` / PR autónomo):**
   - **Caso 1 — `PROYECTO.md` declara `Auto-deploy en main: No` Y el ticket es S o M no sensible:**
     Haz fast-forward/merge de `squad/<ticket>/integracion` en `main`, corre verificación final, ejecuta `git push origin main` y limpia worktrees y ramas `squad/<ticket>/*`. Reporta a Lionel qué quedó publicado en `main`.
   - **Caso 2 — `PROYECTO.md` declara `Auto-deploy en main: Sí` Y `Auto-merge con risk-gate: Sí`:**
     Ejecuta `git push -u origin squad/<ticket>/integracion` (el hook `pre-push` sigue bloqueando `push` directo a `main` y escanea secretos), abre el PR con `gh pr create --base main --head squad/<ticket>/integracion ...` (si no existe ya uno abierto) y limpia los worktrees locales del ticket.
     - Si el ticket **no toca zona roja**, reporta a Lionel el enlace del PR indicando que **`risk-gate` + CI harán el auto-merge a `main` y el deploy automáticamente** al pasar en verde (sin acción requerida).
     - Si el ticket **toca zona roja**, reporta el enlace del PR indicando que `risk-gate` lo etiquetará como `needs-human-review` para su revisión y merge manual (más pasos `NO_VERIFICABLE` si hubiera).
   - **Caso 3 — `Auto-deploy en main: Sí` sin `Auto-merge con risk-gate: Sí` (o sin confirmar) O ticket L / sensible sin `risk-gate`:**
     Ejecuta `git push -u origin squad/<ticket>/integracion` (el hook `pre-push` volverá a escanear secretos) y entrega a Lionel un resumen corto en español con la rama publicada para revisar preview/CI y aprobar el merge a `main` (más pasos `NO_VERIFICABLE` si hubiera).

## Límites conocidos
- El verificador usa un modelo de nivel superior y, siempre que haya cuota, de **familia distinta** a la de los ejecutores (`cuota.py --rol verificador --ejecutor-usado <slug>`).
- Prohibido `--no-verify` y `--force` al publicar.
- `/swarm` despacha slugs exactos dinámicos (Gemini, Claude, GPT-OSS) mientras `run_workflow` e `invoke_subagent` se limitan a tiers (`flash` / `pro` sobre Gemini).
