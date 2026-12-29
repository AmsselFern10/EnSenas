import {
  CLASES_ALFABETO_DIN,
  createLsnRecognizerFromRunners,
  type DetectedHand,
  disambiguateStaticLsn,
  extractHandsWithAntiGhost,
  isLabelAllowedInDomain,
  isLabelsCompatible,
  type Landmark3D,
  LSN_CONSTANTS,
  LsnRecognizer,
  PredictionStabilizer,
  type TfliteInferenceRunner,
} from '@/ai';

function buildNeutralHand(
  wristX = 0.5,
  wristY = 0.65,
  scale = 0.1,
  opts?: {
    ext8?: number;
    ext12?: number;
    ext16?: number;
    ext20?: number;
    horizontal?: boolean;
    inverted?: boolean;
    spread812?: number;
    thumbOpen?: boolean;
    crossR?: boolean;
  },
): Landmark3D[] {
  const pts: Landmark3D[] = Array.from({ length: 21 }, () => ({
    x: wristX,
    y: wristY,
    z: 0,
  }));
  const dirY = opts?.inverted ? 1 : -1;
  const horiz = opts?.horizontal ?? false;
  const makeVec = (lx: number, ly: number, lz = 0): Landmark3D =>
    horiz
      ? { x: wristX + ly * scale, y: wristY + lx * scale, z: lz * scale }
      : { x: wristX + lx * scale, y: wristY + dirY * ly * scale, z: lz * scale };

  pts[0] = { x: wristX, y: wristY, z: 0 };
  pts[1] = makeVec(-0.35, 0.3);
  pts[2] = makeVec(-0.55, 0.55);
  pts[3] = makeVec(opts?.thumbOpen ? -0.9 : -0.35, 0.8);
  pts[4] = makeVec(opts?.thumbOpen ? -1.2 : -0.15, opts?.thumbOpen ? 0.9 : 0.95);

  const e8 = opts?.ext8 ?? 1.85;
  const e12 = opts?.ext12 ?? 1.9;
  const e16 = opts?.ext16 ?? 1.75;
  const e20 = opts?.ext20 ?? 1.55;
  const spread = opts?.spread812 ?? 0.28;

  pts[5] = makeVec(-0.4, 0.92);
  pts[9] = makeVec(-0.1, 1.0);
  pts[13] = makeVec(0.2, 0.97);
  pts[17] = makeVec(0.5, 0.88);

  const setFinger = (
    mcpIdx: number,
    tipLen: number,
    baseX: number,
    tipX: number,
  ) => {
    const mcpY = Math.abs((pts[mcpIdx].y - wristY) / scale);
    const len = tipLen;
    pts[mcpIdx + 1] = makeVec(
      baseX + (tipX - baseX) * 0.33,
      mcpY + (len - mcpY) * 0.35,
    );
    pts[mcpIdx + 2] = makeVec(
      baseX + (tipX - baseX) * 0.66,
      mcpY + (len - mcpY) * 0.7,
    );
    pts[mcpIdx + 3] = makeVec(tipX, len);
  };

  if (opts?.crossR) {
    setFinger(5, e8, -0.4, -0.05);
    setFinger(9, e12, -0.1, -0.2);
  } else {
    setFinger(5, e8, -0.4, -0.2 - spread / 2);
    setFinger(9, e12, -0.1, -0.2 + spread / 2);
  }
  setFinger(13, e16, 0.2, 0.22);
  setFinger(17, e20, 0.5, 0.52);
  return pts;
}

function toVec63(landmarks: readonly Landmark3D[], handedness: 'Right' | 'Left' = 'Right'): Float32Array {
  const [dom] = extractHandsWithAntiGhost([{ landmarks, handedness }], null);
  return dom!.vec63;
}

function feedStaticHold(
  recognizer: LsnRecognizer,
  hands: readonly DetectedHand[],
  domain: 'ALFABETO' | 'DELETREO' | 'NUMEROS' | 'NUMEROS_COMPUESTOS',
  startTimeS: number,
  frames: number,
  dt = 1 / 30,
) {
  const emitted: Array<{ glosa: string; branch: string; ts: number }> = [];
  for (let i = 0; i < frames; i += 1) {
    const ts = startTimeS + i * dt;
    const res = recognizer.processHands(hands, domain, 'AUTO', ts);
    if (res.emittedEvent) {
      emitted.push({
        glosa: res.emittedEvent.glosa,
        branch: res.emittedEvent.branch,
        ts,
      });
    }
  }
  return emitted;
}

describe('Fase 3 — Motor de inferencia LSN (motor_inferencia_lsn.py → TS)', () => {
  test('isLabelsCompatible valida etiquetas no vacías y sin duplicados', () => {
    expect(isLabelsCompatible(['A', 'B', 'C'], 3)).toBe(true);
    expect(isLabelsCompatible(['A', 'B'], 3)).toBe(false);
    expect(isLabelsCompatible(['A', 'a'])).toBe(false);
    expect(isLabelsCompatible([])).toBe(false);
  });

  test('LsnRecognizer respeta camera_hold_time_ms (1.0 s / 1.5 s / 2.0 s) en señas estáticas y dinámicas', () => {
    const vecA = toVec63(buildNeutralHand(0.5, 0.52, 0.1));
    const handsA: DetectedHand[] = [{ landmarks: buildNeutralHand(0.5, 0.52, 0.1), handedness: 'Right' }];
    expect(vecA.length).toBe(63);

    for (const holdMs of [1000, 1500, 2000] as const) {
      const recognizer = new LsnRecognizer({
        predictStaticProbs: () => [['A', 'B'], new Float32Array([0.96, 0.04])],
        predictStatic: () => ['A', 0.96],
        predictDynamic: () => ['_ESTATICA', 0],
      });
      recognizer.setHoldTimeMs(holdMs);
      expect(recognizer.getHoldTimeMs()).toBe(holdMs);

      const targetS = holdMs / 1000;
      let emittedAt: number | null = null;
      let sawPartialProgress = false;
      const dt = 0.05;
      for (let t = 0; t <= targetS + 0.5; t += dt) {
        const res = recognizer.processHands(handsA, 'ALFABETO', 'ESTATICO', t);
        if (res.progress > 0 && res.progress < 1) {
          sawPartialProgress = true;
        }
        if (res.emittedEvent) {
          emittedAt = t;
          break;
        }
      }
      expect(sawPartialProgress).toBe(true);
      expect(emittedAt).not.toBeNull();
      expect(emittedAt!).toBeGreaterThanOrEqual(targetS - 1e-6);
    }

    // Rama dinámica: emite al completar el trazo sin espera artificial adicional
    const dynRecognizer = new LsnRecognizer({
      predictStaticProbs: () => [['I', 'J'], new Float32Array([0.2, 0.1])],
      predictStatic: () => ['I', 0.2],
      predictDynamic: () => ['J', 0.94],
    });
    dynRecognizer.setHoldTimeMs(1500);
    let dynEmittedAt: number | null = null;
    let dynMovingSeen = false;
    for (let i = 0; i < 65; i += 1) {
      const ts = i * 0.04;
      const wobbleX = 0.5 + (i < 16 ? Math.sin(i * 0.7) * 0.06 : 0);
      const wobbleY = 0.5 + (i < 16 ? i * 0.008 : 0.12);
      const h: DetectedHand[] = [
        { landmarks: buildNeutralHand(wobbleX, wobbleY, 0.1), handedness: 'Right' },
      ];
      const res = dynRecognizer.processHands(h, 'ALFABETO', 'DINAMICO', ts);
      if (res.state === 'MOVING' && res.progress > 0 && res.progress < 1) {
        dynMovingSeen = true;
      }
      if (res.emittedEvent) {
        dynEmittedAt = ts;
        break;
      }
    }
    expect(dynMovingSeen).toBe(true);
    if (dynEmittedAt !== null) {
      expect(dynEmittedAt).toBeGreaterThan(0);
      expect(dynEmittedAt).toBeLessThan(1.5);
    }
  });

  test('extractHandsWithAntiGhost deduplica mano fantasma superpuesta', () => {
    const h1: DetectedHand = {
      landmarks: buildNeutralHand(0.5, 0.6, 0.1),
      handedness: 'Right',
    };
    const ghost: DetectedHand = {
      landmarks: buildNeutralHand(0.51, 0.61, 0.1),
      handedness: 'Left',
    };
    const [dom, base] = extractHandsWithAntiGhost([h1, ghost], null);
    expect(dom).not.toBeNull();
    expect(base).toBeNull();

    const farBase: DetectedHand = {
      landmarks: buildNeutralHand(0.25, 0.62, 0.1),
      handedness: 'Left',
    };
    const [d2, b2] = extractHandsWithAntiGhost([h1, farBase], null);
    expect(d2).not.toBeNull();
    expect(b2).not.toBeNull();
  });

  test('PredictionStabilizer ignora _ESTATICA/_TRANSICION y aplica anti-duplicación en Deletreo', () => {
    const stabilizer = new PredictionStabilizer({
      confidenceMin: 0.78,
      emaAlpha: 1,
      top1Top2Margin: 0.2,
      holdTimeMs: 300,
      antiDuplicate: true,
      unlockStreakFrames: 4,
      neutralUnlockFrames: 5,
    });

    const neg = stabilizer.update({
      labels: ['_ESTATICA', 'A', 'B'],
      probabilities: [0.95, 0.03, 0.02],
      timestampMs: 0,
    });
    expect(neg.isNegativeClass).toBe(true);
    expect(neg.isStable).toBe(false);
    expect(neg.isConfirmed).toBe(false);

    // Confirmar 'A'
    stabilizer.update({ labels: ['A', 'B'], probabilities: [0.92, 0.08], timestampMs: 100 });
    const confA = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.92, 0.08],
      timestampMs: 450,
    });
    expect(confA.isConfirmed).toBe(true);
    expect(confA.topLabel).toBe('A');

    // Seguir sosteniendo 'A' tras breve caída de 2 frames → sigue bloqueada (0 duplicados)
    stabilizer.update({ labels: ['A', 'B'], probabilities: [0.4, 0.6], timestampMs: 500 });
    stabilizer.update({ labels: ['A', 'B'], probabilities: [0.4, 0.6], timestampMs: 550 });
    const stillLocked = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.95, 0.05],
      timestampMs: 1200,
    });
    expect(stillLocked.isLockedDuplicate).toBe(true);
    expect(stillLocked.isConfirmed).toBe(false);

    // 4 frames estables de 'B' desbloquean el candado y permiten emitir 'B'
    for (let i = 0; i < 4; i += 1) {
      stabilizer.update({
        labels: ['A', 'B'],
        probabilities: [0.05, 0.95],
        timestampMs: 1300 + i * 50,
      });
    }
    const confB = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.05, 0.95],
      timestampMs: 1700,
    });
    expect(confB.isConfirmed).toBe(true);
    expect(confB.topLabel).toBe('B');
  });

  test('sostener M, N, I, Y, Q, R, 4, 5 quietos 3 s y bajar la mano produce 0 falsos disparos dinámicos', () => {
    const forbidden = new Set(['ENE', 'Ñ', 'J', 'Z', 'RR', '14', '15', '30', '0', 'P']);
    const cases: Array<{ domain: 'ALFABETO' | 'NUMEROS'; label: string }> = [
      { domain: 'ALFABETO', label: 'M' },
      { domain: 'ALFABETO', label: 'N' },
      { domain: 'ALFABETO', label: 'I' },
      { domain: 'ALFABETO', label: 'Y' },
      { domain: 'ALFABETO', label: 'Q' },
      { domain: 'ALFABETO', label: 'R' },
      { domain: 'NUMEROS', label: '4' },
      { domain: 'NUMEROS', label: '5' },
    ];

    for (const c of cases) {
      let dynCalls = 0;
      const rec = new LsnRecognizer({
        predictStatic: () => [c.label, 0.94],
        predictDynamic: () => {
          dynCalls += 1;
          return [c.domain === 'NUMEROS' ? '14' : 'ENE', 0.95];
        },
      });
      const quietHand = buildNeutralHand(0.5, 0.55, 0.1);
      const emittedHold = feedStaticHold(
        rec,
        [{ landmarks: quietHand, handedness: 'Right' }],
        c.domain,
        0,
        90,
      );

      // Bajada balística rápida hacia la zona muerta (Y >= 0.90)
      const emittedExit: Array<{ glosa: string; branch: string; ts: number }> = [];
      for (let i = 0; i < 12; i += 1) {
        const wy = 0.56 + i * 0.036;
        const handExit = buildNeutralHand(0.5, wy, 0.1);
        const res = rec.processHands(
          [{ landmarks: handExit, handedness: 'Right' }],
          c.domain,
          'AUTO',
          3.0 + i * (1 / 30),
        );
        if (res.emittedEvent) {
          emittedExit.push({
            glosa: res.emittedEvent.glosa,
            branch: res.emittedEvent.branch,
            ts: 3.0 + i * (1 / 30),
          });
        }
      }

      const all = [...emittedHold, ...emittedExit];
      expect(dynCalls).toBe(0);
      for (const ev of all) {
        expect(forbidden.has(ev.glosa)).toBe(false);
        expect(ev.branch).toBe('EST');
      }
      // Cada estática sostenida se emite a lo sumo 1 vez (cero duplicados)
      expect(all.filter((ev) => ev.glosa === c.label).length).toBeLessThanOrEqual(1);
    }
  });

  test('verificadores geométricos separan U/V/T, R/U, M/N/P/Q, I/Y y 3/4/5', () => {
    const vHand = toVec63(
      buildNeutralHand(0.5, 0.6, 0.1, { ext8: 1.85, ext12: 1.9, ext16: 0.9, ext20: 0.9, spread812: 0.7 }),
    );
    expect(disambiguateStaticLsn('ALFABETO', vHand, 'U', 0.7)[0]).toBe('V');

    const uHand = toVec63(
      buildNeutralHand(0.5, 0.6, 0.1, { ext8: 1.85, ext12: 1.9, ext16: 0.9, ext20: 0.9, spread812: 0.15 }),
    );
    expect(disambiguateStaticLsn('ALFABETO', uHand, 'V', 0.7)[0]).toBe('U');

    const tHand = toVec63(
      buildNeutralHand(0.5, 0.6, 0.1, { ext8: 1.8, ext12: 0.9, ext16: 0.9, ext20: 0.9 }),
    );
    expect(disambiguateStaticLsn('ALFABETO', tHand, 'U', 0.7)[0]).toBe('T');

    const rHand = toVec63(
      buildNeutralHand(0.5, 0.6, 0.1, { ext8: 1.85, ext12: 1.9, ext16: 0.9, ext20: 0.9, crossR: true }),
    );
    expect(disambiguateStaticLsn('ALFABETO', rHand, 'U', 0.7)[0]).toBe('R');

    const mDown = toVec63(
      buildNeutralHand(0.5, 0.5, 0.1, { ext8: 1.85, ext12: 1.9, ext16: 1.85, ext20: 0.9, inverted: true }),
    );
    expect(disambiguateStaticLsn('ALFABETO', mDown, 'N', 0.7)[0]).toBe('M');

    const nDown = toVec63(
      buildNeutralHand(0.5, 0.5, 0.1, { ext8: 1.85, ext12: 1.9, ext16: 1.0, ext20: 0.9, inverted: true }),
    );
    expect(disambiguateStaticLsn('ALFABETO', nDown, 'M', 0.7)[0]).toBe('N');

    const threeHand = toVec63(
      buildNeutralHand(0.5, 0.6, 0.1, { ext8: 1.8, ext12: 1.85, ext16: 1.75, ext20: 0.9 }),
    );
    expect(disambiguateStaticLsn('NUMEROS', threeHand, '4', 0.7)[0]).toBe('3');
  });

  test('secuencia en Deletreo U → T → V emite exactamente UTV sin duplicados', () => {
    let current = 'U';
    const rec = new LsnRecognizer({
      predictStatic: () => [current, 0.95],
      predictDynamic: () => ['_ESTATICA', 0.9],
    });
    const hand = buildNeutralHand(0.5, 0.6, 0.1);
    const dt = 1 / 30;
    let t = 0;

    for (const letter of ['U', 'T', 'V']) {
      current = letter;
      for (let i = 0; i < 25; i += 1) {
        rec.processHands([{ landmarks: hand, handedness: 'Right' }], 'DELETREO', 'AUTO', t);
        t += dt;
      }
    }
    expect(rec.spelling.currentText).toBe('UTV');
  });

  test('bimanual 1000 (1 toque con compromiso diferido) y 1000000 (2 toques con oclusión breve)', () => {
    const basePalm = buildNeutralHand(0.5, 0.6, 0.1, {
      ext8: 1.8,
      ext12: 1.85,
      ext16: 1.75,
      ext20: 1.55,
    });
    const makeDomOne = (wx: number, wy = 0.56) =>
      buildNeutralHand(wx, wy, 0.1, {
        ext8: 1.85,
        ext12: 0.95,
        ext16: 0.9,
        ext20: 0.9,
        horizontal: true,
      });

    // --- Caso 1: 1 toque → esperar ventana de 1.20 s → emite EXCLUSIVAMENTE 1000 ---
    const rec1 = new LsnRecognizer({
      predictStatic: () => ['1', 0.95],
      predictDynamic: () => ['10', 0.95],
    });
    const emitted1: string[] = [];
    const dt = 1 / 30;
    let t = 0;

    // Aproximación (4 frames para confirmar bimanual, separada en wx=0.16 → tip8=0.345)
    // seguida de contacto sostenido (wx=0.31 → tip8=0.495 en centro de palma base=0.50).
    const tap1Positions = [0.16, 0.16, 0.16, 0.16, 0.31, 0.31, 0.31];
    for (const wx of tap1Positions) {
      const res = rec1.processHands(
        [
          { landmarks: makeDomOne(wx), handedness: 'Right' },
          { landmarks: basePalm, handedness: 'Left' },
        ],
        'NUMEROS',
        'AUTO',
        t,
      );
      if (res.emittedEvent) emitted1.push(res.emittedEvent.glosa);
      t += dt;
    }
    // Separar manos (wx=0.16) y esperar expiración de VENTANA_SEGUNDO_TAP_S (1.20 s)
    expect(emitted1).toEqual([]);
    const waitFrames = Math.ceil((LSN_CONSTANTS.VENTANA_SEGUNDO_TAP_S + 0.15) / dt);
    for (let i = 0; i < waitFrames; i += 1) {
      const res = rec1.processHands(
        [
          { landmarks: makeDomOne(0.16), handedness: 'Right' },
          { landmarks: basePalm, handedness: 'Left' },
        ],
        'NUMEROS',
        'AUTO',
        t,
      );
      if (res.emittedEvent) emitted1.push(res.emittedEvent.glosa);
      t += dt;
    }
    expect(emitted1).toEqual(['1000']);

    // --- Caso 2: 2 toques con 3 frames de oclusión (base = null) → emite EXCLUSIVAMENTE 1000000 ---
    const rec2 = new LsnRecognizer({
      predictStatic: () => ['1', 0.95],
      predictDynamic: () => ['10', 0.95],
    });
    const emitted2: string[] = [];
    t = 0;

    const seq2: Array<DetectedHand[]> = [
      // Aproximación (4 frames) y 1.er toque en el centro de palma
      ...[0.16, 0.16, 0.16, 0.16, 0.31, 0.31, 0.31].map((wx) => [
        { landmarks: makeDomOne(wx), handedness: 'Right' as const },
        { landmarks: basePalm, handedness: 'Left' as const },
      ]),
      // Oclusión breve de 3 frames (mano base temporalmente perdida durante retroceso)
      ...[0.31, 0.27, 0.22].map((wx) => [
        { landmarks: makeDomOne(wx), handedness: 'Right' as const },
      ]),
      // Separación real (d_palma >= max(0.68, min_d + 0.22))
      ...[0.16, 0.15, 0.15, 0.16, 0.18].map((wx) => [
        { landmarks: makeDomOne(wx), handedness: 'Right' as const },
        { landmarks: basePalm, handedness: 'Left' as const },
      ]),
      // 2.º toque dentro de la ventana de 1.20 s
      ...[0.24, 0.31, 0.31, 0.31].map((wx) => [
        { landmarks: makeDomOne(wx), handedness: 'Right' as const },
        { landmarks: basePalm, handedness: 'Left' as const },
      ]),
    ];

    for (const hands of seq2) {
      const res = rec2.processHands(hands, 'NUMEROS', 'AUTO', t);
      if (res.emittedEvent) emitted2.push(res.emittedEvent.glosa);
      t += dt;
    }
    expect(emitted2).toEqual(['1000000']);

    // --- Caso 3: 2.º toque vertical (palma alta → base/muñeca) → emite EXCLUSIVAMENTE 1000000 ---
    const rec3 = new LsnRecognizer({
      predictStatic: () => ['1', 0.95],
      predictDynamic: () => ['10', 0.95],
    });
    const emitted3: string[] = [];
    t = 0;
    const seq3: Array<DetectedHand[]> = [
      // Aproximación y 1.er toque alto (wy = 0.48 → y_rel = -1.2 <= -0.55)
      ...[0.16, 0.16, 0.16, 0.16, 0.31, 0.31, 0.31].map((wx) => [
        { landmarks: makeDomOne(wx, 0.48), handedness: 'Right' as const },
        { landmarks: basePalm, handedness: 'Left' as const },
      ]),
      // Mantener contacto y descender hacia base/muñeca (wy = 0.58 → Δy = +1.0 >= 0.45)
      ...[0.52, 0.56, 0.58, 0.59, 0.59, 0.59].map((wy) => [
        { landmarks: makeDomOne(0.31, wy), handedness: 'Right' as const },
        { landmarks: basePalm, handedness: 'Left' as const },
      ]),
    ];
    for (const hands of seq3) {
      const res = rec3.processHands(hands, 'NUMEROS', 'AUTO', t);
      if (res.emittedEvent) emitted3.push(res.emittedEvent.glosa);
      t += dt;
    }
    expect(emitted3).toEqual(['1000000']);
  });

  test('createLsnRecognizerFromRunners valida tensores de 100 y 30×112 y conecta runners especializados', () => {
    let staticAlphaCalls = 0;
    let staticNumCalls = 0;
    let dynCalls = 0;

    const alphaRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'static_alphabet',
      labels: ['A', 'B'],
      run: (tensor) => {
        expect(tensor.length).toBe(100);
        staticAlphaCalls += 1;
        return { probabilities: new Float32Array([0.93, 0.07]), latencyMs: 1 };
      },
      dispose: () => {},
    };
    const numRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'static_numbers',
      labels: ['0', '1', '2'],
      run: (tensor) => {
        expect(tensor.length).toBe(100);
        staticNumCalls += 1;
        return { probabilities: new Float32Array([0.02, 0.95, 0.03]), latencyMs: 1 };
      },
      dispose: () => {},
    };
    const dynRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'dynamic',
      labels: ['_ESTATICA', '10'],
      run: (tensor) => {
        expect(tensor.length).toBe(30 * 112);
        dynCalls += 1;
        return { probabilities: new Float32Array([0.95, 0.05]), latencyMs: 2 };
      },
      dispose: () => {},
    };

    const rec = createLsnRecognizerFromRunners({
      staticAlphabetRunner: alphaRunner,
      staticNumbersRunner: numRunner,
      dynamicRunner: dynRunner,
    });
    const hand = buildNeutralHand(0.5, 0.6, 0.1);
    rec.processHands([{ landmarks: hand, handedness: 'Right' }], 'ALFABETO', 'AUTO', 0);
    rec.processHands([{ landmarks: hand, handedness: 'Right' }], 'NUMEROS', 'AUTO', 0.033);
    expect(staticAlphaCalls).toBe(1);
    expect(staticNumCalls).toBe(1);
    expect(dynCalls).toBe(0);
  });
});

describe('Modo «Probar cámara»: filtro de seña objetivo única', () => {
  const hands = [{ landmarks: buildNeutralHand(0.5, 0.55, 0.1), handedness: 'Right' as const }];
  const make = (label: string) =>
    new LsnRecognizer({
      predictStatic: () => [label, 0.94],
      predictDynamic: () => ['_ESTATICA', 0],
    });

  test('con objetivo distinto, el motor no emite y registra el rechazo', () => {
    const rec = make('B');
    rec.setTarget('A');
    const emitted = feedStaticHold(rec, hands, 'ALFABETO', 0, 90);
    expect(emitted).toHaveLength(0);
    expect(rec.lastRejected?.glosa).toBe('B');
  });

  test('con objetivo igual, emite la seña y limpia sin falsos rechazos', () => {
    const rec = make('B');
    rec.setTarget('B');
    const emitted = feedStaticHold(rec, hands, 'ALFABETO', 0, 90);
    expect(emitted.map((e) => e.glosa)).toContain('B');
    expect(rec.lastRejected).toBeNull();
    expect(rec.targetProb).toBeGreaterThan(0.9);
  });

  test('sin objetivo (null) el comportamiento original se conserva', () => {
    const rec = make('B');
    rec.setTarget(null);
    expect(feedStaticHold(rec, hands, 'ALFABETO', 0, 90).map((e) => e.glosa)).toContain('B');
  });
});

describe('Lote 2 — Máscara estricta de dominio (Alfabeto/Deletreo vs Números)', () => {
  test('isLabelAllowedInDomain separa letras y números y permite clases negativas', () => {
    expect(CLASES_ALFABETO_DIN.has('ENE')).toBe(true);
    expect(isLabelAllowedInDomain('ENE', 'ALFABETO')).toBe(true);
    expect(isLabelAllowedInDomain('CH', 'DELETREO')).toBe(true);
    expect(isLabelAllowedInDomain('A', 'ALFABETO')).toBe(true);
    expect(isLabelAllowedInDomain('7', 'DELETREO')).toBe(false);
    expect(isLabelAllowedInDomain('1000000', 'ALFABETO')).toBe(false);
    expect(isLabelAllowedInDomain('_ESTATICA', 'ALFABETO')).toBe(true);
    expect(isLabelAllowedInDomain('_TRANSICION', 'NUMEROS')).toBe(true);
    expect(isLabelAllowedInDomain('6', 'NUMEROS')).toBe(true);
    expect(isLabelAllowedInDomain('1000000', 'NUMEROS_COMPUESTOS')).toBe(true);
    expect(isLabelAllowedInDomain('CH', 'NUMEROS')).toBe(false);
    expect(isLabelAllowedInDomain('A', 'NUMEROS')).toBe(false);
  });

  test('registerEmission rechaza una glosa numérica aunque el predictor la devuelva en Deletreo', () => {
    let dynCalls = 0;
    const rec = new LsnRecognizer({
      predictStatic: () => ['A', 0.4],
      predictDynamic: () => {
        dynCalls += 1;
        return ['7', 0.99];
      },
    });
    const emitted: string[] = [];
    let t = 0;
    for (let i = 0; i < 45; i += 1) {
      const hand = buildNeutralHand(0.2 + i * 0.008, 0.55, 0.1);
      const res = rec.processHands(
        [{ landmarks: hand, handedness: 'Right' }],
        'DELETREO',
        'AUTO',
        t,
      );
      if (res.emittedEvent) emitted.push(res.emittedEvent.glosa);
      t += 1 / 30;
    }
    expect(dynCalls).toBeGreaterThan(0);
    expect(emitted).not.toContain('7');
    expect(rec.spelling.currentText).not.toContain('7');
  });

  test('createLsnRecognizerFromRunners enmascara probabilidades fuera del dominio antes del argmax', () => {
    const alphaRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'static_alphabet',
      labels: ['A', 'B'],
      run: () => ({ probabilities: new Float32Array([0.4, 0.6]), latencyMs: 1 }),
      dispose: () => {},
    };
    const numRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'static_numbers',
      labels: ['0', '1'],
      run: () => ({ probabilities: new Float32Array([0.4, 0.6]), latencyMs: 1 }),
      dispose: () => {},
    };
    // El modelo dinámico real mezcla números + letras; aquí '6' domina en
    // Alfabeto/Deletreo y 'CH' domina en Números: ambos deben quedar enmascarados.
    let dynCalls = 0;
    const dynRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'dynamic',
      labels: ['6', 'CH', '_ESTATICA'],
      run: () => {
        dynCalls += 1;
        return {
          probabilities: new Float32Array([0.97, 0.02, 0.01]),
          latencyMs: 2,
        };
      },
      dispose: () => {},
    };
    const rec = createLsnRecognizerFromRunners({
      staticAlphabetRunner: alphaRunner,
      staticNumbersRunner: numRunner,
      dynamicRunner: dynRunner,
    });

    const emittedAlpha: string[] = [];
    let t = 0;
    for (let i = 0; i < 45; i += 1) {
      const hand = buildNeutralHand(0.2 + i * 0.008, 0.55, 0.1);
      const res = rec.processHands(
        [{ landmarks: hand, handedness: 'Right' }],
        'DELETREO',
        'AUTO',
        t,
      );
      if (res.emittedEvent) emittedAlpha.push(res.emittedEvent.glosa);
      t += 1 / 30;
    }
    expect(dynCalls).toBeGreaterThan(0);
    expect(emittedAlpha.some((g) => /^[0-9]+$/.test(g))).toBe(false);

    const emittedNum: string[] = [];
    const recNum = createLsnRecognizerFromRunners({
      staticAlphabetRunner: alphaRunner,
      staticNumbersRunner: numRunner,
      dynamicRunner: {
        ...dynRunner,
        labels: ['CH', '6', '_ESTATICA'],
        run: () => {
          dynCalls += 1;
          return {
            probabilities: new Float32Array([0.97, 0.02, 0.01]),
            latencyMs: 2,
          };
        },
      },
    });
    t = 0;
    for (let i = 0; i < 45; i += 1) {
      const hand = buildNeutralHand(0.2 + i * 0.008, 0.55, 0.1);
      const res = recNum.processHands(
        [{ landmarks: hand, handedness: 'Right' }],
        'NUMEROS',
        'AUTO',
        t,
      );
      if (res.emittedEvent) emittedNum.push(res.emittedEvent.glosa);
      t += 1 / 30;
    }
    expect(dynCalls).toBeGreaterThan(1);
    expect(emittedNum).not.toContain('CH');
  });

  test('Lote 1 — modo Ágil (350 ms), baja cadencia (4 FPS), gracia !dom (280 ms) e isStaticLocked', () => {
    const handsA: DetectedHand[] = [
      { landmarks: buildNeutralHand(0.5, 0.52, 0.1), handedness: 'Right' },
    ];
    const rec = new LsnRecognizer({
      predictStaticProbs: () => [['A', 'B'], new Float32Array([0.96, 0.04])],
      predictStatic: () => ['A', 0.96],
      predictDynamic: () => ['_ESTATICA', 0],
    });
    rec.setHoldTimeMs(350);
    expect(rec.getHoldTimeMs()).toBe(350);
    expect(rec.isStaticLocked('A')).toBe(false);

    // Una sola caída transitoria de mano (<280 ms) no debe reiniciar el hold
    rec.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.0);
    rec.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.15);
    rec.processHands([], 'ALFABETO', 'ESTATICO', 0.25); // gap 100 ms < 280 ms
    const afterBriefDrop = rec.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.4);
    expect(afterBriefDrop.emittedEvent?.glosa).toBe('A');
    expect(rec.isStaticLocked('A')).toBe(true);
    expect(rec.isStaticLocked('B')).toBe(false);

    // A 4 FPS (dt = 0.25 s) una mano estable no debe quedar secuestrada como MOVING
    const recLowFps = new LsnRecognizer({
      predictStaticProbs: () => [['A', 'B'], new Float32Array([0.96, 0.04])],
      predictStatic: () => ['A', 0.96],
      predictDynamic: () => ['_ESTATICA', 0],
    });
    recLowFps.setHoldTimeMs(1000);
    let emittedLowFps = false;
    let movedUnexpectedly = false;
    for (let i = 0; i < 8; i += 1) {
      const ts = i * 0.25;
      const step = recLowFps.processHands(handsA, 'ALFABETO', 'ESTATICO', ts);
      if (step.state === 'MOVING') movedUnexpectedly = true;
      if (step.emittedEvent?.glosa === 'A') {
        emittedLowFps = true;
        break;
      }
    }
    expect(movedUnexpectedly).toBe(false);
    expect(emittedLowFps).toBe(true);

    // Caída prolongada (>=280 ms) sí limpia el hold y no emite inmediatamente
    const recLongDrop = new LsnRecognizer({
      predictStaticProbs: () => [['A', 'B'], new Float32Array([0.96, 0.04])],
      predictStatic: () => ['A', 0.96],
      predictDynamic: () => ['_ESTATICA', 0],
    });
    recLongDrop.setHoldTimeMs(350);
    recLongDrop.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.0);
    recLongDrop.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.2);
    recLongDrop.processHands([], 'ALFABETO', 'ESTATICO', 0.55); // gap 350 ms >= 280 ms
    const afterLongDrop = recLongDrop.processHands(handsA, 'ALFABETO', 'ESTATICO', 0.6);
    expect(afterLongDrop.emittedEvent).toBeNull();
  });
});
