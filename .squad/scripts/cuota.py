# Copia de quadro-squad (commit af1210c). No editar aqui: se edita en quadro-squad.

"""
Muestra el estado de cuotas en Antigravity (Gemini + Claude/GPT-OSS) y el ruteo
dinámico por costo/capacidad y cuota restante según `ruteo.md`.

Lee las cuotas de agy via `agy -p /usage` (o `--simular`) y selecciona para cada rol
el modelo más barato capaz cuya bolsa tenga cuota saludable.

Uso:
    python scripts/cuota.py [--texto] [--rol ROL] [--ejecutor-usado SLUG]
                            [--solo-modelo] [--simular SPEC] [--verificar-modelos]

Opciones:
    --texto                 Imprime resumen legible en lugar de JSON
    --rol ROL               Filtra salida a un rol (acepta alias: S, M, sensible, dificil)
    --ejecutor-usado SLUG   Modelo usado por ejecutores para forzar revisión cruzada
    --solo-modelo           Con --rol, imprime solo el slug (exit 2 si ESCALATION)
    --simular SPEC          Simula cuotas sin llamar a agy (ej: gemini=20,claude_gpt=85)
    --verificar-modelos     Valida candidatos contra `agy models`

Salida JSON:
    {
      "bolsas": { <nombre>: {"pct": N, "renovacion": "ISO", "estado": "OK|BAJO|CRITICO"} },
      "ruteo": { <rol>: {"modelo": "...", "via": "agy", "bolsa": "...", "familia": "...", "costo": N, "tier_workflow": "...", "motivo": "..."} },
      "motor_sugerido": "swarm|workflow"
    }
"""

import argparse
import json
import re
import subprocess
import sys
from dataclasses import dataclass

# ─── Umbrales (de ruteo.md) ──────────────────────────────────────────────────

UMBRAL_BAJO = 30
UMBRAL_CRITICO = 15


def estado(pct: int) -> str:
    if pct < UMBRAL_CRITICO:
        return "CRITICO"
    if pct < UMBRAL_BAJO:
        return "BAJO"
    return "OK"


# ─── Lectura de cuotas y modelos agy ─────────────────────────────────────────

ANSI_ESCAPE = re.compile(r"\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])")


def _strip_ansi(text: str) -> str:
    return ANSI_ESCAPE.sub("", text)


def _normalizar_renovacion(raw_val: str) -> str:
    val = raw_val.strip()
    if val.startswith("1969-12-31") or val.startswith("1970-01-01"):
        return ""
    return val


def leer_cuotas_agy() -> dict:
    """Ejecuta `agy -p /usage` y parsea las bolsas de cuota."""
    try:
        result = subprocess.run(
            ["agy", "-p", "/usage"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
        )
        raw = _strip_ansi(result.stdout + result.stderr)
    except FileNotFoundError:
        print("ERROR: agy no está en el PATH.", file=sys.stderr)
        sys.exit(1)
    except subprocess.TimeoutExpired:
        print("ERROR: agy -p /usage tardó demasiado.", file=sys.stderr)
        sys.exit(1)

    bolsas: dict = {}
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        parts = line.split("\t") if "\t" in line else re.split(r"\s{2,}", line)
        if len(parts) < 3:
            continue
        bucket = parts[0].strip()
        label = parts[1].strip()
        pct_str = parts[2].replace("%", "").strip()
        try:
            pct = int(pct_str)
        except ValueError:
            continue
        renovacion = _normalizar_renovacion(parts[3]) if len(parts) > 3 else ""

        is_5h = "Five Hour" in label
        if bucket == "Gemini Models":
            clave = "gemini_5h" if is_5h else "gemini_semanal"
            bolsas[clave] = {"pct": pct, "renovacion": renovacion}
        elif bucket in ("Gemini 4 Neon", "Gemini 4 Carbon", "Gemini 4 Argon"):
            clave = "gemini_pro_5h" if is_5h else "gemini_pro_semanal"
            bolsas[clave] = {"pct": pct, "renovacion": renovacion}
        elif bucket == "Claude and GPT models":
            clave = "claude_gpt_5h" if is_5h else "claude_gpt_semanal"
            bolsas[clave] = {"pct": pct, "renovacion": renovacion}
    return bolsas


def leer_modelos_agy() -> set[str]:
    """Ejecuta `agy models` y devuelve el conjunto de slugs disponibles."""
    try:
        result = subprocess.run(
            ["agy", "models"],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=30,
        )
        raw = _strip_ansi(result.stdout + result.stderr)
    except FileNotFoundError:
        print("ERROR: agy no está en el PATH.", file=sys.stderr)
        sys.exit(1)
    except subprocess.TimeoutExpired:
        print("ERROR: agy models tardó demasiado.", file=sys.stderr)
        sys.exit(1)

    modelos: set[str] = set()
    for line in re.split(r"[\r\n]+", raw):
        line = line.strip()
        if not line:
            continue
        token = line.split()[0]
        if re.match(r"^[a-z0-9][a-z0-9._-]+$", token):
            modelos.add(token)
    return modelos


def parsear_simulacion(spec: str) -> dict:
    """Construye el dict `bolsas` desde una especificación tipo `gemini=20,claude_gpt=85`."""
    bolsas: dict = {}
    mapa_corto = {
        "gemini": ("gemini_semanal", "gemini_5h"),
        "gemini_pro": ("gemini_pro_semanal", "gemini_pro_5h"),
        "claude_gpt": ("claude_gpt_semanal", "claude_gpt_5h"),
    }
    claves_directas = {
        "gemini_semanal",
        "gemini_5h",
        "gemini_pro_semanal",
        "gemini_pro_5h",
        "claude_gpt_semanal",
        "claude_gpt_5h",
    }

    for item in spec.split(","):
        item = item.strip()
        if not item:
            continue
        if "=" not in item:
            raise ValueError(f"Entrada inválida en --simular: '{item}' (esperado clave=N)")
        clave, valor_str = item.split("=", 1)
        clave = clave.strip().lower()
        try:
            pct = max(0, min(100, int(valor_str.strip().rstrip("%"))))
        except ValueError as exc:
            raise ValueError(f"Porcentaje inválido para '{clave}': '{valor_str}'") from exc

        if clave in mapa_corto:
            for sub in mapa_corto[clave]:
                bolsas[sub] = {"pct": pct, "renovacion": "simulado"}
        elif clave in claves_directas:
            bolsas[clave] = {"pct": pct, "renovacion": "simulado"}
        else:
            raise ValueError(f"Clave desconocida en --simular: '{clave}'")
    return bolsas


# ─── Ruteo dinámico (ruteo.md v1.1) ──────────────────────────────────────────

@dataclass
class Opcion:
    modelo: str
    via: str               # "agy"
    bolsa: str             # "gemini" | "gemini_pro" | "claude_gpt"
    familia: str           # "gemini" | "claude" | "gpt"
    costo: int             # menor = más barato capaz
    min_pct: int = 30      # mínimo requerido para selección normal (>= UMBRAL_BAJO)
    tier_workflow: str = "flash"


ROLES: dict[str, list[Opcion]] = {
    "planificador": [
        Opcion("gemini-4-neon-medium", "agy", "gemini_pro", "gemini", 3, 30, "pro"),
        Opcion("claude-sonnet-5-5-medium", "agy", "claude_gpt", "claude", 3, 45, "pro"),
        Opcion("gemini-4-carbon-medium", "agy", "gemini_pro", "gemini", 4, 30, "pro"),
    ],
    "planificador_l": [
        Opcion("gemini-4-carbon-high", "agy", "gemini_pro", "gemini", 5, 30, "pro"),
        Opcion("claude-opus-5-5-high", "agy", "claude_gpt", "claude", 5, 55, "pro"),
        Opcion("claude-sonnet-5-5-high", "agy", "claude_gpt", "claude", 6, 30, "pro"),
        Opcion("gemini-4-neon-high", "agy", "gemini_pro", "gemini", 6, 30, "pro"),
    ],
    "ejecutor_s": [
        Opcion("gpt-oss-120b-medium", "agy", "claude_gpt", "gpt", 1, 45, "flash"),
        Opcion("gemini-4-hydrogen-low", "agy", "gemini", "gemini", 1, 30, "flash"),
        Opcion("claude-sonnet-5-5-low", "agy", "claude_gpt", "claude", 2, 30, "flash"),
        Opcion("gemini-4-neon-low", "agy", "gemini_pro", "gemini", 3, 30, "pro"),
    ],
    "ejecutor_m": [
        Opcion("gemini-4-hydrogen-medium", "agy", "gemini", "gemini", 2, 30, "flash"),
        Opcion("claude-sonnet-5-5-low", "agy", "claude_gpt", "claude", 3, 30, "flash"),
        Opcion("claude-sonnet-5-5-medium", "agy", "claude_gpt", "claude", 4, 35, "pro"),
        Opcion("gemini-4-neon-medium", "agy", "gemini_pro", "gemini", 4, 30, "pro"),
    ],
    "ejecutor_sensible": [
        # Nunca gpt-oss-120b en tareas sensibles
        Opcion("gemini-4-hydrogen-medium", "agy", "gemini", "gemini", 2, 30, "flash"),
        Opcion("claude-sonnet-5-5-medium", "agy", "claude_gpt", "claude", 3, 30, "pro"),
        Opcion("gemini-4-neon-medium", "agy", "gemini_pro", "gemini", 3, 30, "pro"),
    ],
    "ejecutor_dificil": [
        Opcion("gemini-4-neon-medium", "agy", "gemini_pro", "gemini", 3, 30, "pro"),
        Opcion("claude-sonnet-5-5-medium", "agy", "claude_gpt", "claude", 3, 40, "pro"),
        Opcion("gemini-4-hydrogen-high", "agy", "gemini", "gemini", 4, 30, "flash"),
        Opcion("claude-sonnet-5-5-high", "agy", "claude_gpt", "claude", 4, 35, "pro"),
    ],
    "verificador": [
        Opcion("claude-sonnet-5-5-high", "agy", "claude_gpt", "claude", 4, 30, "pro"),
        Opcion("gemini-4-neon-high", "agy", "gemini_pro", "gemini", 4, 30, "pro"),
        Opcion("claude-opus-5-5-medium", "agy", "claude_gpt", "claude", 5, 50, "pro"),
        Opcion("gemini-4-carbon-high", "agy", "gemini_pro", "gemini", 5, 30, "pro"),
    ],
}

ALIAS_ROL: dict[str, str] = {
    "s": "ejecutor_s",
    "m": "ejecutor_m",
    "sensible": "ejecutor_sensible",
    "dificil": "ejecutor_dificil",
}


def _peor_pct_bolsa(nombre: str, bolsas: dict) -> int:
    """Devuelve el % más bajo de una bolsa (semanal y 5h). Si falta la bolsa, devuelve 0."""
    if nombre in ("gemini", "claude_gpt"):
        valores = [
            bolsas[k]["pct"]
            for k in (f"{nombre}_semanal", f"{nombre}_5h")
            if k in bolsas
        ]
        return min(valores) if valores else 0
    if nombre == "gemini_pro":
        valores = [
            bolsas[k]["pct"]
            for k in ("gemini_pro_semanal", "gemini_pro_5h")
            if k in bolsas
        ]
        if valores:
            return min(valores)
        return _peor_pct_bolsa("gemini", bolsas)
    return 0


def _familia_de_modelo(slug: str | None) -> str | None:
    if not slug or slug == "ESCALATION":
        return None
    low = slug.strip().lower()
    for opciones in ROLES.values():
        for op in opciones:
            if op.modelo == low:
                return op.familia
    if low.startswith("claude"):
        return "claude"
    if low.startswith("gpt"):
        return "gpt"
    if low.startswith("gemini"):
        return "gemini"
    return None


def _seleccionar_opcion(
    opciones: list[Opcion],
    bolsas: dict,
    familia_evitar: str | None = None,
    modelos_disponibles: set[str] | None = None,
) -> tuple[Opcion | None, str]:
    candidatos = [
        (idx, op, _peor_pct_bolsa(op.bolsa, bolsas))
        for idx, op in enumerate(opciones)
        if modelos_disponibles is None or op.modelo in modelos_disponibles
    ]

    # 1. Zona saludable: cada opción cumple su min_pct (>= 30)
    elegibles = [c for c in candidatos if c[2] >= max(UMBRAL_BAJO, c[1].min_pct)]
    if elegibles:
        cruzado = False
        if familia_evitar:
            distintos = [c for c in elegibles if c[1].familia != familia_evitar]
            if distintos:
                elegibles = distintos
                cruzado = True
        elegibles.sort(key=lambda c: (c[1].costo, -c[2], c[0]))
        idx_eleg, op, pct = elegibles[0]
        etiquetas = [f"costo {op.costo}", f"{op.bolsa} al {pct}%"]
        if cruzado:
            etiquetas.append(f"cruzado vs {familia_evitar}")
        elif idx_eleg > 0:
            etiquetas.append("balanceo/fallback dinámico")
        return op, f"dinámico ({', '.join(etiquetas)})"

    # 2. Zona degradada (15%–29%): priorizar mayor % restante y luego menor costo
    degradados = [c for c in candidatos if c[2] >= UMBRAL_CRITICO]
    if degradados:
        cruzado = False
        if familia_evitar:
            distintos = [c for c in degradados if c[1].familia != familia_evitar]
            if distintos:
                degradados = distintos
                cruzado = True
        degradados.sort(key=lambda c: (-c[2], c[1].costo, c[0]))
        _, op, pct = degradados[0]
        extra = f", cruzado vs {familia_evitar}" if cruzado else ""
        return op, f"AVISO bolsa baja (< {UMBRAL_BAJO}%): {op.bolsa} al {pct}%{extra}"

    return None, f"ESCALATION: todas las bolsas bajo {UMBRAL_CRITICO}%"


def calcular_ruteo(
    bolsas: dict,
    ejecutor_usado: str | None = None,
    modelos_disponibles: set[str] | None = None,
) -> dict:
    ruteo: dict = {}
    for rol, opciones in ROLES.items():
        familia_evitar = None
        if rol == "verificador":
            if ejecutor_usado:
                familia_evitar = _familia_de_modelo(ejecutor_usado)
            else:
                fam_m = ruteo.get("ejecutor_m", {}).get("familia")
                if fam_m and fam_m != "-":
                    familia_evitar = fam_m

        op, motivo = _seleccionar_opcion(
            opciones,
            bolsas,
            familia_evitar=familia_evitar,
            modelos_disponibles=modelos_disponibles,
        )
        if op is None:
            if rol == "ejecutor_sensible":
                motivo = "ESCALATION: todas las bolsas bajo umbral, se espera"
            ruteo[rol] = {
                "modelo": "ESCALATION",
                "via": "-",
                "bolsa": "-",
                "familia": "-",
                "costo": 0,
                "tier_workflow": "-",
                "motivo": motivo,
            }
        else:
            ruteo[rol] = {
                "modelo": op.modelo,
                "via": op.via,
                "bolsa": op.bolsa,
                "familia": op.familia,
                "costo": op.costo,
                "tier_workflow": op.tier_workflow,
                "motivo": motivo,
            }
    return ruteo


def calcular_motor_sugerido(bolsas: dict, ruteo: dict) -> str:
    """Devuelve `swarm` si conviene asignar slugs exactos (Claude/GPT o Gemini < 30%)."""
    roles_worker = ("ejecutor_s", "ejecutor_m", "ejecutor_dificil", "verificador")
    for rol in roles_worker:
        fam = ruteo.get(rol, {}).get("familia")
        if fam in ("claude", "gpt"):
            return "swarm"
    pct_gemini = _peor_pct_bolsa("gemini", bolsas)
    pct_cg = _peor_pct_bolsa("claude_gpt", bolsas)
    if pct_gemini < UMBRAL_BAJO and pct_cg >= UMBRAL_BAJO:
        return "swarm"
    return "workflow"


# ─── Salida ──────────────────────────────────────────────────────────────────

NOMBRES_BOLSA = {
    "gemini_semanal":     "Gemini Models (Hydrogen/Neon/Carbon) - semanal",
    "gemini_5h":          "Gemini Models (Hydrogen/Neon/Carbon) - ventana 5h",
    "gemini_pro_semanal": "Gemini 4 Pro (Neon/Carbon) - semanal",
    "gemini_pro_5h":      "Gemini 4 Pro (Neon/Carbon) - ventana 5h",
    "claude_gpt_semanal": "Claude and GPT models (GPT-OSS/Sonnet/Opus) - semanal",
    "claude_gpt_5h":      "Claude and GPT models (GPT-OSS/Sonnet/Opus) - ventana 5h",
}

NOMBRES_ROL = {
    "planificador":      "Planificador (S/M)",
    "planificador_l":    "Planificador (L)",
    "ejecutor_s":        "Ejecutor S",
    "ejecutor_m":        "Ejecutor M",
    "ejecutor_sensible": "Ejecutor sensible",
    "ejecutor_dificil":  "Ejecutor dificil",
    "verificador":       "Verificador final (M/L/sensible)",
}


def imprimir_texto(bolsas: dict, ruteo: dict, motor_sugerido: str, rol_filtro: str | None = None) -> None:
    print("=== Estado de cuotas ===")
    for clave, nombre in NOMBRES_BOLSA.items():
        if clave not in bolsas:
            continue
        b = bolsas[clave]
        pct = b["pct"]
        est = estado(pct)
        flag = {"OK": "[OK]     ", "BAJO": "[BAJO]   ", "CRITICO": "[CRITICO]"}[est]
        ren = b["renovacion"] if b["renovacion"] else "sin consumo reciente"
        print(f"  {flag} {nombre}: {pct}%  (renueva {ren})")

    print()
    print("=== Ruteo dinámico recomendado ===")
    roles_a_mostrar = [rol_filtro] if rol_filtro else list(NOMBRES_ROL.keys())
    for rol in roles_a_mostrar:
        nombre = NOMBRES_ROL[rol]
        r = ruteo.get(rol, {})
        modelo = r.get("modelo", "?")
        via = r.get("via", "")
        motivo = r.get("motivo", "")
        via_str = f" via {via}" if via and via != "-" else ""
        print(f"  {nombre}: {modelo}{via_str}  ({motivo})")

    print()
    print(f"Motor paralelo sugerido: {motor_sugerido}")


# ─── Main ─────────────────────────────────────────────────────────────────────

def _resolver_rol(nombre: str) -> str:
    clave = nombre.strip().lower()
    clave = ALIAS_ROL.get(clave, clave)
    if clave not in ROLES:
        validos = ", ".join(list(ROLES.keys()) + list(ALIAS_ROL.keys()))
        print(f"ERROR: rol desconocido '{nombre}'. Válidos: {validos}", file=sys.stderr)
        sys.exit(1)
    return clave


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--texto", action="store_true", help="Imprime resumen en español en lugar de JSON")
    parser.add_argument("--rol", help="Filtra la salida a un rol o alias (S, M, sensible, dificil)")
    parser.add_argument("--ejecutor-usado", help="Modelo usado por los ejecutores (para verificación cruzada)")
    parser.add_argument("--solo-modelo", action="store_true", help="Con --rol, imprime solo el slug recomendado")
    parser.add_argument("--simular", help="Simula cuotas sin llamar a agy (ej: gemini=20,claude_gpt=85)")
    parser.add_argument("--verificar-modelos", action="store_true", help="Valida slugs contra `agy models`")
    args = parser.parse_args()

    if args.solo_modelo and not args.rol:
        print("ERROR: --solo-modelo requiere --rol.", file=sys.stderr)
        sys.exit(1)

    rol_filtro = _resolver_rol(args.rol) if args.rol else None

    if args.simular:
        try:
            bolsas = parsear_simulacion(args.simular)
        except ValueError as exc:
            print(f"ERROR: {exc}", file=sys.stderr)
            sys.exit(1)
    else:
        bolsas = leer_cuotas_agy()

    for b in bolsas.values():
        b["estado"] = estado(b["pct"])

    modelos_disponibles = leer_modelos_agy() if args.verificar_modelos else None
    ruteo = calcular_ruteo(
        bolsas,
        ejecutor_usado=args.ejecutor_usado,
        modelos_disponibles=modelos_disponibles,
    )
    motor_sugerido = calcular_motor_sugerido(bolsas, ruteo)

    if args.solo_modelo and rol_filtro:
        modelo = ruteo[rol_filtro]["modelo"]
        print(modelo)
        sys.exit(2 if modelo == "ESCALATION" else 0)

    if args.texto:
        imprimir_texto(bolsas, ruteo, motor_sugerido, rol_filtro=rol_filtro)
        return

    ruteo_salida = {rol_filtro: ruteo[rol_filtro]} if rol_filtro else ruteo
    print(
        json.dumps(
            {"bolsas": bolsas, "ruteo": ruteo_salida, "motor_sugerido": motor_sugerido},
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
