import {
  PipelineMetrics,
  RollingStats,
  TARGET_REPS_GOAL,
  TargetSignSession,
  type LsnStepResult,
  type TargetGuidance,
} from '@/ai';

const guidance: TargetGuidance = {
  isDynamic: false,
  generalTip: 'Mantén firme.',
  confusionTip: (o) => `no es ${o}`,
};

function step(over: Partial<LsnStepResult> = {}): LsnStepResult {
  return {
    state: 'STATIC_HOLD',
    activeGlosa: '',
    confidence: 0,
    branch: 'EST',
    emittedEvent: null,
    activity: 0,
    dinTop: '-',
    dinConf: 0,
    palmTaps: 0,
    progress: 0,
    ...over,
  };
}

const hit = (glosa: string): LsnStepResult =>
  step({ emittedEvent: { glosa, confidence: 0.9, branch: 'EST' }, activeGlosa: glosa, confidence: 0.9 });

function input(nowS: number, result: LsnStepResult, handsCount = 1, targetProb = 0) {
  return { nowS, result, handsCount, targetProb, rejected: null };
}

describe('TargetSignSession — seña objetivo única con meta de repeticiones', () => {
  test('cuenta 3 repeticiones válidas con feedback claro', () => {
    const s = new TargetSignSession({ targetGlosa: 'N', guidance });
    expect(TARGET_REPS_GOAL).toBe(3);

    let snap = s.update(input(1, hit('N')));
    expect(snap.reps).toBe(1);
    expect(snap.feedback.message).toBe('¡Bien! Llevas 1 de 3');

    snap = s.update(input(3, hit('N')));
    expect(snap.feedback.message).toBe('¡Bien! Llevas 2 de 3');

    snap = s.update(input(5, hit('N')));
    expect(snap.completed).toBe(true);
    expect(snap.feedback.kind).toBe('complete');
    expect(snap.feedback.message).toBe('¡Listo! 3 de 3');

    // No sigue sumando tras completar.
    snap = s.update(input(8, hit('N')));
    expect(snap.reps).toBe(3);
  });

  test('ENE se reconoce como Ñ y N no cuenta para Ñ', () => {
    const s = new TargetSignSession({ targetGlosa: 'Ñ', guidance });
    expect(s.update(input(1, hit('N'))).reps).toBe(0);
    expect(s.update(input(3, hit('ENE'))).reps).toBe(1);
  });

  test('una emisión de otra seña nunca cuenta y explica la confusión', () => {
    const s = new TargetSignSession({ targetGlosa: 'N', guidance });
    const snap = s.update(input(1, hit('M')));
    expect(snap.reps).toBe(0);
    expect(snap.confusedWith).toBe('M');
    expect(snap.feedback.kind).toBe('confused_with');
    expect(snap.feedback.tip).toBe('no es M');
  });

  test('dos eventos dentro de la separación mínima cuentan una sola vez', () => {
    const s = new TargetSignSession({ targetGlosa: 'B', guidance });
    s.update(input(1, hit('B')));
    expect(s.update(input(1.3, hit('B'))).reps).toBe(1);
  });

  test('reinicio limpio ante pérdida prolongada de mano', () => {
    const s = new TargetSignSession({ targetGlosa: 'B', guidance });
    s.update(input(1, hit('B')));
    s.update(input(2, step(), 0));
    const snap = s.update(input(6.5, step({ state: 'SIN_MANO' }), 0));
    expect(snap.reps).toBe(0);
    expect(snap.feedback.kind).toBe('reset_lost');
  });

  test('mano que sale del encuadre, reposo y poca luz producen avisos distintos', () => {
    const s = new TargetSignSession({ targetGlosa: 'B', guidance });
    s.update(input(1, step({ activeGlosa: '', state: 'IDLE' })));
    expect(s.update(input(1.5, step(), 0)).feedback.kind).toBe('hand_out_of_frame');

    const s2 = new TargetSignSession({ targetGlosa: 'B', guidance });
    expect(s2.update(input(1, step({ state: 'REPOSO' }))).feedback.kind).toBe('raise_hand');

    const s3 = new TargetSignSession({ targetGlosa: 'B', guidance });
    let kind = '';
    for (let i = 0; i < 6; i += 1) {
      kind = s3.update(input(1 + i * 0.2, step(), i % 2 === 0 ? 1 : 0)).feedback.kind;
    }
    expect(kind).toBe('unstable_tracking');
  });

  test('en dinámicas pide movimiento si la mano está quieta', () => {
    const s = new TargetSignSession({
      targetGlosa: 'Z',
      guidance: { ...guidance, isDynamic: true },
    });
    let kind = '';
    for (let i = 0; i < 12; i += 1) {
      kind = s.update(input(1 + i * 0.2, step({ activity: 0.01 }))).feedback.kind;
    }
    expect(kind).toBe('need_motion');
  });

  test('seña fuera del modelo no cuenta y lo informa', () => {
    const s = new TargetSignSession({ targetGlosa: 'MAMÁ', guidance, unsupported: true });
    const snap = s.update(input(1, hit('MAMÁ')));
    expect(snap.reps).toBe(0);
    expect(snap.feedback.kind).toBe('unsupported');
  });
});

describe('PipelineMetrics', () => {
  test('percentiles, fps efectivo y tasa de no detección', () => {
    const st = new RollingStats();
    [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].forEach((v) => st.add(v));
    expect(st.percentile(50)).toBe(50);
    expect(st.percentile(95)).toBe(100);

    const m = new PipelineMetrics();
    for (let i = 0; i < 10; i += 1) m.recordFrame(i * 50, i < 8 ? 1 : 0);
    m.recordInference(4);
    m.recordInference(8);
    const snap = m.snapshot();
    expect(snap.effectiveFps).toBeCloseTo(20, 5);
    expect(snap.noHandRate).toBeCloseTo(0.2, 5);
    expect(snap.inferenceP95Ms).toBe(8);
  });
});
