/**
 * Métricas de rendimiento del pipeline de cámara (solo en memoria; sin
 * persistir ni transmitir). Permiten comparar latencia p50/p95, cadencia
 * efectiva y tasa de no-detección entre teléfono y laptop.
 */

export class RollingStats {
  private readonly values: number[] = [];

  constructor(private readonly capacity = 150) {}

  add(value: number): void {
    if (!Number.isFinite(value)) return;
    this.values.push(value);
    if (this.values.length > this.capacity) this.values.shift();
  }

  get count(): number {
    return this.values.length;
  }

  percentile(p: number): number {
    if (this.values.length === 0) return 0;
    const sorted = [...this.values].sort((a, b) => a - b);
    const rank = Math.min(
      sorted.length - 1,
      Math.max(0, Math.ceil((p / 100) * sorted.length) - 1),
    );
    return sorted[rank];
  }

  clear(): void {
    this.values.length = 0;
  }
}

export interface PipelineMetricsSnapshot {
  inferenceP50Ms: number;
  inferenceP95Ms: number;
  nativeLatencyP50Ms: number;
  nativeLatencyP95Ms: number;
  frameIntervalP50Ms: number;
  frameIntervalP95Ms: number;
  effectiveFps: number;
  noHandRate: number;
  frames: number;
}

export class PipelineMetrics {
  private readonly inference = new RollingStats();
  private readonly nativeLatency = new RollingStats();
  private readonly interval = new RollingStats();
  private lastFrameTsMs: number | null = null;
  private frames = 0;
  private framesNoHand = 0;

  recordInference(ms: number): void {
    this.inference.add(ms);
  }

  recordNativeLatency(ms: number | undefined): void {
    if (typeof ms === 'number') this.nativeLatency.add(ms);
  }

  recordFrame(tsMs: number, handsCount: number): void {
    if (this.lastFrameTsMs !== null && tsMs > this.lastFrameTsMs) {
      this.interval.add(tsMs - this.lastFrameTsMs);
    }
    this.lastFrameTsMs = tsMs;
    this.frames += 1;
    if (handsCount === 0) this.framesNoHand += 1;
  }

  snapshot(): PipelineMetricsSnapshot {
    const p50 = this.interval.percentile(50);
    return {
      inferenceP50Ms: this.inference.percentile(50),
      inferenceP95Ms: this.inference.percentile(95),
      nativeLatencyP50Ms: this.nativeLatency.percentile(50),
      nativeLatencyP95Ms: this.nativeLatency.percentile(95),
      frameIntervalP50Ms: p50,
      frameIntervalP95Ms: this.interval.percentile(95),
      effectiveFps: p50 > 0 ? 1000 / p50 : 0,
      noHandRate: this.frames > 0 ? this.framesNoHand / this.frames : 0,
      frames: this.frames,
    };
  }

  reset(): void {
    this.inference.clear();
    this.nativeLatency.clear();
    this.interval.clear();
    this.lastFrameTsMs = null;
    this.frames = 0;
    this.framesNoHand = 0;
  }
}
