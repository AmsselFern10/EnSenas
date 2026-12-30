#!/usr/bin/env python3
"""Recolector y analizador de logs de diagnóstico para cámara IA de EnSeñas (Android).

Captura únicamente telemetría técnica local desde `adb logcat` (`EnSenasHandCamera`,
`[EnSenasCam]`, `[EnSenasEval]`): delegado GPU/CPU, FPS, latencia p50/p95, tasa de
no-detección, Accuracy, Macro-F1, confianza, confusiones e incidencias de poca luz.
No graba video ni captura landmarks crudos.

Uso:
  # Captura en vivo (Ctrl+C para terminar y generar reporte)
  python scripts/recolectar_log_camara.py

  # Captura con duración máxima de 90 segundos sin limpiar logcat previo
  python scripts/recolectar_log_camara.py --duracion 90 --no-clear

  # Analizar un log ya guardado sin adb
  python scripts/recolectar_log_camara.py --archivo logs_diagnostico/camara_20261227_161500.log
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import statistics
import subprocess
import sys
import time
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
DEFAULT_OUT_DIR = APP_ROOT / "logs_diagnostico"

RE_CAM = re.compile(r"\[EnSenasCam\]\s*(\{.*\})")
RE_EVAL = re.compile(r"\[EnSenasEval\]\s*(\{.*\})")


def pct(vals: list[float], p: float) -> float:
    if not vals:
        return 0.0
    s = sorted(vals)
    idx = min(len(s) - 1, max(0, int((p / 100.0) * len(s) + 0.999999) - 1))
    return s[idx]


def status_badge(ok: bool, warn: bool = False) -> str:
    if ok:
        return "PASS"
    return "WARN" if warn else "FAIL"


def parse_lines(lines: list[str]) -> dict[str, Any]:
    delegates: list[str] = []
    gpu_fallback = False
    native_errors: list[str] = []
    dropped_frames = 0
    cam_snapshots: list[dict[str, Any]] = []
    eval_events: list[dict[str, Any]] = []

    for line in lines:
        if "EnSenasHandCamera" in line:
            if "inicializado con delegado GPU" in line:
                delegates.append("GPU")
            elif "inicializado con delegado CPU" in line:
                delegates.append("CPU")
            if "Delegado GPU no disponible" in line:
                gpu_fallback = True
            if "Frame descartado" in line:
                dropped_frames += 1
            if " E " in line or "E/EnSenasHandCamera" in line:
                native_errors.append(line.strip())

        m_cam = RE_CAM.search(line)
        if m_cam:
            try:
                cam_snapshots.append(json.loads(m_cam.group(1)))
            except json.JSONDecodeError:
                pass

        m_eval = RE_EVAL.search(line)
        if m_eval:
            try:
                eval_events.append(json.loads(m_eval.group(1)))
            except json.JSONDecodeError:
                pass

    return {
        "delegates": delegates,
        "gpu_fallback": gpu_fallback,
        "native_errors": native_errors,
        "dropped_frames": dropped_frames,
        "cam_snapshots": cam_snapshots,
        "eval_events": eval_events,
    }


def compute_classification_metrics(eval_events: list[dict[str, Any]]) -> dict[str, Any]:
    sign_events = [e for e in eval_events if e.get("event") in ("HIT", "REJECT")]
    emit_events = [e for e in eval_events if e.get("event") == "EMIT"]
    issue_events = [e for e in eval_events if e.get("event") == "ISSUE"]

    tp: Counter[str] = Counter()
    fp: Counter[str] = Counter()
    fn: Counter[str] = Counter()
    confs_by_target: dict[str, list[float]] = defaultdict(list)
    confusions: Counter[tuple[str, str]] = Counter()
    tested_classes: set[str] = set()

    for ev in sign_events:
        t = str(ev.get("target", "")).strip().upper()
        p = str(ev.get("predicted", "")).strip().upper()
        c = float(ev.get("confidence", 0.0) or 0.0)
        if not t:
            continue
        tested_classes.add(t)
        if ev["event"] == "HIT":
            tp[t] += 1
            confs_by_target[t].append(c)
        else:
            fn[t] += 1
            if p:
                fp[p] += 1
                confusions[(t, p)] += 1

    per_class: list[dict[str, Any]] = []
    f1_list: list[float] = []
    for cls in sorted(tested_classes):
        t_p, f_p, f_n = tp[cls], fp[cls], fn[cls]
        prec = t_p / (t_p + f_p) if (t_p + f_p) > 0 else 0.0
        rec = t_p / (t_p + f_n) if (t_p + f_n) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        f1_list.append(f1)
        cs = confs_by_target[cls]
        per_class.append(
            {
                "clase": cls,
                "tp": t_p,
                "fp": f_p,
                "fn": f_n,
                "precision": prec,
                "recall": rec,
                "f1": f1,
                "conf_mean": statistics.mean(cs) if cs else 0.0,
                "conf_min": min(cs) if cs else 0.0,
            }
        )

    total_sign = len(sign_events)
    total_hits = sum(tp.values())
    accuracy = (total_hits / total_sign) if total_sign > 0 else None
    macro_f1 = statistics.mean(f1_list) if f1_list else None

    emit_by_label: dict[str, list[float]] = defaultdict(list)
    low_conf_emits: list[dict[str, Any]] = []
    for ev in emit_events:
        lbl = str(ev.get("predicted", "")).strip().upper()
        c = float(ev.get("confidence", 0.0) or 0.0)
        emit_by_label[lbl].append(c)
        if c < 0.78:
            low_conf_emits.append(ev)

    issues_count = Counter(str(ev.get("kind", "unknown")) for ev in issue_events)
    issues_by_sign: dict[str, Counter[str]] = defaultdict(Counter)
    for ev in issue_events:
        issues_by_sign[str(ev.get("target", "?"))][str(ev.get("kind", "unknown"))] += 1

    return {
        "total_sign": total_sign,
        "total_hits": total_hits,
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "per_class": per_class,
        "confusions": confusions.most_common(12),
        "emit_by_label": emit_by_label,
        "low_conf_emits": low_conf_emits,
        "issues_count": issues_count,
        "issues_by_sign": issues_by_sign,
    }


def build_report(parsed: dict[str, Any], source_label: str) -> str:
    delegates = parsed["delegates"]
    active_delegate = delegates[-1] if delegates else "No detectado"
    snaps = parsed["cam_snapshots"]
    cls = compute_classification_metrics(parsed["eval_events"])

    lines: list[str] = [
        "# Reporte de Diagnóstico — Cámara IA Android (EnSeñas)",
        "",
        f"- **Fecha:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"- **Fuente:** `{source_label}`",
        f"- **Muestras `[EnSenasCam]`:** {len(snaps)}",
        f"- **Eventos `[EnSenasEval]`:** {len(parsed['eval_events'])}",
        "",
        "## 1. Aceleración GPU/CPU y salud nativa",
        "",
        f"- **Delegado MediaPipe:** `{active_delegate}`"
        + (" *(fallback automático GPU → CPU)*" if parsed["gpu_fallback"] else ""),
        f"- **Frames descartados por error:** {parsed['dropped_frames']}",
        f"- **Errores nativos (`E/EnSenasHandCamera`):** {len(parsed['native_errors'])}",
    ]
    if parsed["native_errors"]:
        lines.append("")
        lines.append("```text")
        lines.extend(parsed["native_errors"][:10])
        lines.append("```")

    lines.extend(["", "## 2. Rendimiento, latencia y detección de mano", ""])
    if snaps:
        fps_vals = [float(s.get("effectiveFps", 0.0)) for s in snaps if float(s.get("effectiveFps", 0.0)) > 0]
        nat_p50 = [float(s.get("nativeLatencyP50Ms", 0.0)) for s in snaps]
        nat_p95 = [float(s.get("nativeLatencyP95Ms", 0.0)) for s in snaps]
        inf_p50 = [float(s.get("inferenceP50Ms", 0.0)) for s in snaps]
        inf_p95 = [float(s.get("inferenceP95Ms", 0.0)) for s in snaps]
        no_hand = [float(s.get("noHandRate", 0.0)) for s in snaps]

        fps_avg = statistics.mean(fps_vals) if fps_vals else 0.0
        nat_p50_avg = statistics.mean(nat_p50) if nat_p50 else 0.0
        nat_p95_max = max(nat_p95) if nat_p95 else 0.0
        inf_p50_avg = statistics.mean(inf_p50) if inf_p50 else 0.0
        inf_p95_max = max(inf_p95) if inf_p95 else 0.0
        no_hand_avg = (statistics.mean(no_hand) * 100.0) if no_hand else 0.0

        lines.extend(
            [
                "| Métrica | Valor | Objetivo | Estado |",
                "| :--- | :---: | :---: | :---: |",
                f"| FPS efectivos (promedio) | `{fps_avg:.1f}` | `>= 20` | **{status_badge(fps_avg >= 20, fps_avg >= 14)}** |",
                f"| Latencia nativa p50 / p95 máx | `{nat_p50_avg:.1f} ms` / `{nat_p95_max:.1f} ms` | `p95 <= 80 ms` | **{status_badge(nat_p95_max <= 80, nat_p95_max <= 120)}** |",
                f"| Inferencia TFLite p50 / p95 máx | `{inf_p50_avg:.2f} ms` / `{inf_p95_max:.2f} ms` | `p95 <= 15 ms` | **{status_badge(inf_p95_max <= 15, inf_p95_max <= 25)}** |",
                f"| Tasa sin mano (`noHandRate`) | `{no_hand_avg:.1f}%` | `<= 10%` | **{status_badge(no_hand_avg <= 10, no_hand_avg <= 20)}** |",
            ]
        )
    else:
        lines.append("Sin muestras `[EnSenasCam]` todavía. Abre la pantalla de cámara al menos 5–10 segundos en compilación `__DEV__`.")

    lines.extend(["", "## 3. Exactitud, Macro-F1 y confianza (modo seña objetivo)", ""])
    if cls["total_sign"] > 0:
        acc_pct = (cls["accuracy"] or 0.0) * 100.0
        f1_pct = (cls["macro_f1"] or 0.0) * 100.0
        lines.extend(
            [
                f"- **Intentos evaluados (`HIT` + `REJECT`):** {cls['total_sign']} ({cls['total_hits']} aciertos)",
                f"- **Accuracy:** **{acc_pct:.2f}%** ({status_badge(acc_pct >= 85, acc_pct >= 75)})",
                f"- **Macro-F1:** **{f1_pct:.2f}%** ({status_badge(f1_pct >= 85, f1_pct >= 75)})",
                "",
                "| Clase | TP | FP | FN | Precision | Recall | F1 | Conf. media | Conf. mín |",
                "| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
            ]
        )
        for row in cls["per_class"]:
            lines.append(
                f"| `{row['clase']}` | {row['tp']} | {row['fp']} | {row['fn']} | "
                f"{row['precision']*100:.1f}% | {row['recall']*100:.1f}% | {row['f1']*100:.1f}% | "
                f"{row['conf_mean']*100:.1f}% | {row['conf_min']*100:.1f}% |"
            )
        if cls["confusions"]:
            lines.extend(["", "### Top confusiones (`objetivo → predicho`)", ""])
            for (t, p), n in cls["confusions"]:
                lines.append(f"- `{t}` → `{p}`: **{n}** vez/veces")
    else:
        lines.append("Sin eventos `HIT`/`REJECT` (no se probaron señas desde ficha del Diccionario).")

    if cls["emit_by_label"]:
        lines.extend(["", "## 4. Emisiones en modo libre (Categoría / Deletreo)", ""])
        lines.extend(
            [
                "| Glosa | Emisiones | Conf. media | Conf. mín | Conf. máx |",
                "| :--- | :---: | :---: | :---: | :---: |",
            ]
        )
        for lbl in sorted(cls["emit_by_label"].keys()):
            cs = cls["emit_by_label"][lbl]
            lines.append(
                f"| `{lbl}` | {len(cs)} | {statistics.mean(cs)*100:.1f}% | {min(cs)*100:.1f}% | {max(cs)*100:.1f}% |"
            )
        if cls["low_conf_emits"]:
            lines.append(f"\n> **Alerta:** {len(cls['low_conf_emits'])} emisión(es) tuvieron confianza `< 78%`.")

    lines.extend(["", "## 5. Problemas de detección, poca luz y estabilidad", ""])
    if cls["issues_count"]:
        labels_es = {
            "unstable_tracking": "Seguimiento inestable / poca luz o contraluz",
            "hand_out_of_frame": "Mano fuera del encuadre",
            "raise_hand": "Mano en zona inferior de reposo",
            "need_motion": "Falta movimiento en seña dinámica",
            "reset_lost": "Reinicio de conteo por pérdida prolongada",
        }
        lines.extend(["| Incidencia | Conteo | Significado |", "| :--- | :---: | :--- |"])
        for kind, count in cls["issues_count"].most_common():
            lines.append(f"| `{kind}` | {count} | {labels_es.get(kind, kind)} |")
    else:
        lines.append("Sin incidencias `[EnSenasEval] ISSUE` registradas.")

    # Recomendaciones automáticas
    recs: list[str] = []
    if parsed["gpu_fallback"] or active_delegate == "CPU":
        recs.append("MediaPipe corrió en **CPU** (sin aceleración GPU). Si los FPS quedan bajos, considera bajar la resolución de análisis o confirmar el soporte OpenGL/GPU en el dispositivo.")
    if snaps and max(float(s.get("inferenceP95Ms", 0.0)) for s in snaps) > 15:
        recs.append("`inferenceP95Ms > 15 ms`: evaluar mover la inferencia TFLite de `runSync` a `runAsync` para no bloquear el hilo JS.")
    if cls["issues_count"].get("unstable_tracking", 0) >= 2:
        recs.append("Múltiples eventos `unstable_tracking`: probar con luz frontal uniforme (evitar contraluz/ventanas detrás) y fondo simple antes de ajustar umbrales.")
    if cls["issues_count"].get("need_motion", 0) >= 2:
        recs.append("Frecuentes `need_motion`: verificar que las señas dinámicas (`Ñ`, `Z`, `J`, `100`) se ejecuten con recorrido completo dentro del encuadre.")
    weak = [r["clase"] for r in cls["per_class"] if r["recall"] < 0.85 and (r["tp"] + r["fn"]) >= 3]
    if weak:
        recs.append(f"Clases con Recall `< 85%` (candidatas a revisión/reentrenamiento con clips verticales del móvil): {', '.join(f'`{c}`' for c in weak)}.")

    lines.extend(["", "## 6. Diagnóstico rápido y siguientes pasos", ""])
    if recs:
        for r in recs:
            lines.append(f"- {r}")
    else:
        lines.append("- No se detectaron cuellos de botella críticos en la muestra actual.")
    lines.append("")
    return "\n".join(lines)


def capture_live(duration_s: int | None, clear_first: bool, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    log_path = out_dir / f"camara_{stamp}.log"

    if clear_first:
        subprocess.run(["adb", "logcat", "-c"], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    cmd = ["adb", "logcat", "-v", "time", "-s", "EnSenasHandCamera:V", "ReactNativeJS:V"]
    print(f"Capturando logcat en: {log_path}")
    print("Presiona Ctrl+C para detener y generar el reporte...\n")

    start = time.monotonic()
    proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    try:
        with log_path.open("w", encoding="utf-8") as fh:
            assert proc.stdout is not None
            for line in proc.stdout:
                if any(tag in line for tag in ("EnSenasHandCamera", "[EnSenasCam]", "[EnSenasEval]")):
                    fh.write(line)
                    fh.flush()
                    print(line.rstrip())
                if duration_s is not None and (time.monotonic() - start) >= duration_s:
                    break
    except KeyboardInterrupt:
        print("\nCaptura detenida por el usuario.")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=3)
        except subprocess.TimeoutExpired:
            proc.kill()
    return log_path


def main() -> int:
    parser = argparse.ArgumentParser(description="Recolector y analizador de logs de cámara IA (EnSeñas)")
    parser.add_argument("--archivo", type=Path, help="Analizar un archivo .log ya existente (no usa adb)")
    parser.add_argument("--duracion", type=int, default=None, help="Segundos máximos de captura en vivo")
    parser.add_argument("--no-clear", action="store_true", help="No ejecutar 'adb logcat -c' antes de capturar")
    parser.add_argument("--salida", type=Path, default=DEFAULT_OUT_DIR, help="Carpeta de salida para logs y reportes")
    args = parser.parse_args()

    out_dir: Path = args.salida
    out_dir.mkdir(parents=True, exist_ok=True)

    if args.archivo:
        log_path = args.archivo
        if not log_path.exists():
            print(f"Error: no existe el archivo {log_path}", file=sys.stderr)
            return 1
    else:
        try:
            log_path = capture_live(args.duracion, not args.no_clear, out_dir)
        except FileNotFoundError:
            print("Error: no se encontró 'adb' en PATH. Conecta el teléfono con depuración USB o usa --archivo.", file=sys.stderr)
            return 1

    text = log_path.read_text(encoding="utf-8", errors="replace")
    parsed = parse_lines(text.splitlines())
    report = build_report(parsed, str(log_path))

    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    report_path = out_dir / f"reporte_{stamp}.md"
    report_path.write_text(report, encoding="utf-8")

    print("\n" + "=" * 72)
    print(report)
    print("=" * 72)
    print(f"Reporte guardado en: {report_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
