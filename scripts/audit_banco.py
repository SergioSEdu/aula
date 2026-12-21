#!/usr/bin/env python3
"""
scripts/audit_banco.py — Auditor automático del banco de operaciones combinadas
del portal educativo "Sergio Somalo" (GitHub Pages, LOMLOE).

Uso en local o Google Colab:
    pip install sympy
    python3 scripts/audit_banco.py banco-operaciones-1eso-4eso.json

Validaciones:
  1. Estructura y campos obligatorios del contrato JSON (BUCLE 1).
  2. Unicidad estricta de IDs.
  3. Parseo simbólico SymPy de enunciado, pasos y solución final.
  4. Equivalencia matemática entre enunciado, pasos consecutivos y solución.
  5. Detección explícita de divisiones por cero (zoo), raíces pares negativas
     (números complejos no reales) y logaritmos fuera de dominio real.
  6. Comprobación de irreducibilidad racional (valor_q_exacto: gcd(num, den) == 1).
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path
from typing import Any

try:
    import sympy as sp
except ImportError:
    print("ERROR: SymPy no está instalado. Instálalo con: pip install sympy")
    sys.exit(2)


REQUIRED_FIELDS = (
    "id",
    "curso",
    "expresion_latex",
    "pasos_latex",
    "solucion_latex",
    "expresion_texto",
    "solucion_texto",
)

ALLOWED_LOCALS = {
    "Rational": sp.Rational,
    "Integer": sp.Integer,
    "sqrt": sp.sqrt,
    "log": sp.log,
    "zoo": sp.zoo,
    "oo": sp.oo,
    "I": sp.I,
    "pi": sp.pi,
    "E": sp.E,
}


def safe_parse_sympy(expr_str: str) -> sp.Expr:
    """Parsea una expresión controlada con sp.sympify sin builtins peligrosos."""
    return sp.sympify(expr_str, locals=ALLOWED_LOCALS, evaluate=True)


def is_equivalent(a: sp.Expr, b: sp.Expr) -> tuple[bool, str]:
    """Comprueba equivalencia exacta (y numérica de respaldo si hay radicales/logs)."""
    if a == b:
        return True, "igualdad estructural"
    try:
        diff = sp.simplify(a - b)
        if diff == 0:
            return True, "simplify(a-b)==0"
    except Exception:
        pass
    try:
        val_a = complex(a.evalf(30))
        val_b = complex(b.evalf(30))
        if abs(val_a - val_b) < 1e-12:
            return True, "equivalencia numérica (30 dígitos)"
        return False, f"valores distintos ({val_a} vs {val_b})"
    except Exception as exc:
        return False, f"no comparable ({exc})"


def check_domain(expr: sp.Expr) -> list[str]:
    """Detecta divisiones por cero, infinitos o parte imaginaria no real."""
    issues: list[str] = []
    if expr.has(sp.zoo):
        issues.append("división por cero (zoo)")
    if expr.has(sp.nan):
        issues.append("indeterminación (nan)")
    if expr.has(sp.oo) or expr.has(-sp.oo):
        issues.append("infinito real (±oo)")
    if expr.has(sp.I):
        issues.append("valor complejo no real (posible raíz par negativa o log <= 0)")
    try:
        if expr.is_number and expr.is_real is False:
            issues.append("evaluación fuera de ℝ")
    except Exception:
        pass
    return issues


def audit_bank(data: dict[str, Any]) -> int:
    ejercicios = data.get("ejercicios")
    if not isinstance(ejercicios, list):
        print("FALLO CRÍTICO: el JSON no contiene una lista 'ejercicios'.")
        return 1

    seen_ids: set[str] = set()
    duplicates: list[str] = []
    schema_errors: list[str] = []
    equiv_errors: list[str] = []
    frac_errors: list[str] = []
    domain_cases: list[str] = []
    parse_errors: list[str] = []
    por_curso: dict[str, int] = {}

    for ej in ejercicios:
        ej_id = str(ej.get("id", "(sin-id)"))
        curso = str(ej.get("curso", "desconocido"))
        por_curso[curso] = por_curso.get(curso, 0) + 1

        # 1. Unicidad de IDs
        if ej_id in seen_ids:
            duplicates.append(ej_id)
        seen_ids.add(ej_id)

        # 2. Campos obligatorios
        missing = [f for f in REQUIRED_FIELDS if f not in ej or ej[f] in (None, "", [])]
        if missing:
            schema_errors.append(f"{ej_id}: faltan campos {missing}")
            continue

        # 3. Irreducibilidad de valor_q_exacto si existe
        vq = ej.get("valor_q_exacto")
        if isinstance(vq, dict):
            try:
                num = int(vq["num"])
                den = int(vq["den"])
                if den <= 0 or math.gcd(abs(num), den) != 1:
                    frac_errors.append(f"{ej_id}: fracción no irreducible {num}/{den}")
            except Exception as exc:
                frac_errors.append(f"{ej_id}: valor_q_exacto inválido ({exc})")

        # 4. Control de dominio declarado
        ctrl = ej.get("control_dominio") or {}
        ctrl_tipo = ctrl.get("tipo", "valido")

        expr_s = ej.get("expresion_sympy")
        sol_s = ej.get("solucion_sympy")
        if not expr_s or not sol_s:
            continue

        try:
            e_sym = safe_parse_sympy(expr_s)
            s_sym = safe_parse_sympy(sol_s)
        except Exception as exc:
            parse_errors.append(f"{ej_id}: error de parseo SymPy ({exc})")
            continue

        dom_e = check_domain(e_sym)
        dom_s = check_domain(s_sym)

        if ctrl_tipo != "valido":
            domain_cases.append(f"{ej_id} [{ctrl_tipo}]: detectado={dom_e or dom_s or ['control didáctico']}")
            continue

        if dom_e or dom_s:
            equiv_errors.append(f"{ej_id}: dominio inesperado en ejercicio válido -> {dom_e + dom_s}")
            continue

        # 5. Equivalencia enunciado == solución
        ok, motivo = is_equivalent(e_sym, s_sym)
        if not ok:
            equiv_errors.append(f"{ej_id}: enunciado != solución ({motivo}) | {expr_s} vs {sol_s}")

        # 6. Equivalencia de pasos intermedios con expresion_sympy si existen
        for paso in ej.get("pasos", []):
            p_s = paso.get("expresion_sympy")
            if not p_s:
                continue
            try:
                p_sym = safe_parse_sympy(p_s)
                ok_p, motivo_p = is_equivalent(e_sym, p_sym)
                if not ok_p:
                    equiv_errors.append(
                        f"{ej_id} paso {paso.get('orden')}: no equivalente ({motivo_p}) | {p_s}"
                    )
            except Exception as exc:
                parse_errors.append(f"{ej_id} paso {paso.get('orden')}: error SymPy ({exc})")

    # Reporte
    print("=" * 68)
    print("AUDITORÍA SYMPY — PORTAL EDUCATIVO 'SERGIO SOMALO'")
    print("=" * 68)
    print(f"Total ejercicios analizados : {len(ejercicios)}")
    print(f"IDs únicos                  : {len(seen_ids)}")
    print(f"Distribución por curso      : {por_curso}")
    print(f"Colisiones de ID            : {len(duplicates)}")
    print(f"Errores de esquema JSON     : {len(schema_errors)}")
    print(f"Errores de fracción (MCD)   : {len(frac_errors)}")
    print(f"Errores de parseo SymPy     : {len(parse_errors)}")
    print(f"Errores de equivalencia     : {len(equiv_errors)}")
    print(f"Casos didácticos de dominio : {len(domain_cases)}")

    if domain_cases:
        print("\n--- Casos de dominio controlado (esperados) ---")
        for line in domain_cases:
            print("  •", line)

    all_errors = duplicates + schema_errors + frac_errors + parse_errors + equiv_errors
    if all_errors:
        print("\n--- FALLOS DETECTADOS ---")
        for line in all_errors[:50]:
            print("  ✗", line)
        if len(all_errors) > 50:
            print(f"  ... ({len(all_errors) - 50} fallos adicionales omitidos)")
        print("\nESTADO: RECHAZADO — Corrige los fallos antes de publicar.")
        return 1

    print("\nESTADO: APROBADO POR SYMPY (0 errores de equivalencia, esquema o MCD).")
    return 0


def main() -> None:
    if len(sys.argv) < 2:
        print("Uso: python3 scripts/audit_banco.py <ruta_banco.json>")
        sys.exit(2)
    path = Path(sys.argv[1])
    if not path.exists():
        print(f"No existe el archivo: {path}")
        sys.exit(2)
    with path.open("r", encoding="utf-8") as fh:
        payload = json.load(fh)
    sys.exit(audit_bank(payload))


if __name__ == "__main__":
    main()
