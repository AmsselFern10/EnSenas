import {
  AI_FEATURE_CONTRACT,
  buildDynamicFeatureTensor,
  buildStaticFeatureVector,
  createUnavailableRunner,
  isContractCompatible,
  isValidInputTensor,
  type Landmark3D,
  normalizeHandFrame,
  parseLabelsText,
  PredictionStabilizer,
  selectActiveHand,
  SignFramePipeline,
  type TfliteInferenceRunner,
} from '@/ai';

function makeHandLandmarks(offsetX = 0, offsetY = 0, scale = 1): Landmark3D[] {
  const pts: Landmark3D[] = [];
  for (let i = 0; i < 21; i += 1) {
    pts.push({
      x: offsetX + ((i % 5) - 2) * 0.04 * scale,
      y: offsetY - Math.floor(i / 5) * 0.06 * scale,
      z: (i % 3) * 0.01 * scale,
    });
  }
  // Asegurar nudillos MCP bien separados de la muñeca.
  pts[0] = { x: offsetX, y: offsetY, z: 0 };
  pts[5] = { x: offsetX - 0.08 * scale, y: offsetY - 0.16 * scale, z: 0 };
  pts[9] = { x: offsetX - 0.02 * scale, y: offsetY - 0.18 * scale, z: 0 };
  pts[13] = { x: offsetX + 0.03 * scale, y: offsetY - 0.17 * scale, z: 0 };
  pts[17] = { x: offsetX + 0.08 * scale, y: offsetY - 0.15 * scale, z: 0 };
  return pts;
}

describe('Capa src/ai/ — normalización, estabilidad y pipeline', () => {
  test('buildStaticFeatureVector genera 100 floats finitos con muñeca en origen', () => {
    const hand = makeHandLandmarks(0.4, 0.7, 1);
    const vec = buildStaticFeatureVector(hand, 'Right');
    expect(vec).not.toBeNull();
    expect(vec!.length).toBe(AI_FEATURE_CONTRACT.static_input_dim);
    expect(vec![0]).toBe(0);
    expect(vec![1]).toBe(0);
    expect(vec![2]).toBe(0);
    for (let i = 0; i < vec!.length; i += 1) {
      expect(Number.isFinite(vec![i])).toBe(true);
    }
  });

  test('normalizeHandFrame es invariante a traslación y escala y rechaza fotograma degenerado', () => {
    const a = normalizeHandFrame(makeHandLandmarks(0.1, 0.2, 1), 'Right');
    const b = normalizeHandFrame(makeHandLandmarks(0.6, 0.8, 2.5), 'Right');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    for (let i = 0; i < 63; i += 1) {
      expect(Math.abs(a!.coordsNorm[i] - b!.coordsNorm[i])).toBeLessThan(1e-5);
    }

    const collapsed = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    expect(normalizeHandFrame(collapsed, 'Right')).toBeNull();
  });

  test('selectActiveHand prioriza la mano más alta (menor Y promedio)', () => {
    const lowHand = { landmarks: makeHandLandmarks(0.5, 0.9, 1), handedness: 'Right' as const };
    const highHand = { landmarks: makeHandLandmarks(0.5, 0.4, 1), handedness: 'Left' as const };
    expect(selectActiveHand([lowHand, highHand])).toBe(highHand);
  });

  test('buildDynamicFeatureTensor genera 30 * 112 floats con trayectoria inicial en cero', () => {
    const seq = Array.from({ length: 18 }, (_, i) => ({
      landmarks: i === 6 ? null : makeHandLandmarks(0.3 + i * 0.01, 0.7, 1),
      handedness: 'Right' as const,
    }));
    const tensor = buildDynamicFeatureTensor(seq);
    expect(tensor).not.toBeNull();
    expect(tensor!.length).toBe(
      AI_FEATURE_CONTRACT.dynamic_window_frames *
        AI_FEATURE_CONTRACT.dynamic_input_dim,
    );
    // t=0: trayectoria (63..65), vel_w (66..68), tips_disp (69..80) y tips_spd (108..111) son 0.
    for (let idx = 63; idx <= 80; idx += 1) {
      expect(tensor![idx]).toBe(0);
    }
    for (let idx = 108; idx <= 111; idx += 1) {
      expect(tensor![idx]).toBe(0);
    }
  });

  test('PredictionStabilizer confirma tras holdTimeMs y exige margen top1-top2', () => {
    const stabilizer = new PredictionStabilizer({
      confidenceMin: 0.8,
      emaAlpha: 1,
      top1Top2Margin: 0.15,
      holdTimeMs: 1500,
    });

    const first = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.92, 0.08],
      timestampMs: 1000,
      targetLabel: 'A',
    });
    expect(first.isStable).toBe(true);
    expect(first.isConfirmed).toBe(false);

    const ambiguous = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.55, 0.45],
      timestampMs: 2000,
      targetLabel: 'A',
    });
    expect(ambiguous.isStable).toBe(false);

    stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.95, 0.05],
      timestampMs: 3000,
      targetLabel: 'A',
    });
    const confirmed = stabilizer.update({
      labels: ['A', 'B'],
      probabilities: [0.95, 0.05],
      timestampMs: 4500,
      targetLabel: 'A',
    });
    expect(confirmed.isConfirmed).toBe(true);
    expect(confirmed.holdProgress).toBe(1);
  });

  test('tfliteRunner y SignFramePipeline degradan de forma segura sin modelo y predicen con runner mock', () => {
    expect(parseLabelsText(' a \n\n b \r\n ene ')).toEqual(['A', 'B', 'ENE']);
    expect(
      isContractCompatible({
        contract_version: AI_FEATURE_CONTRACT.contract_version,
        scale_method: AI_FEATURE_CONTRACT.scale_method,
        static_input_dim: 100,
        dynamic_window_frames: 30,
        dynamic_input_dim: 112,
      }),
    ).toBe(true);
    expect(isContractCompatible({ contract_version: '0.0.1' })).toBe(false);
    expect(isValidInputTensor('static_alphabet', new Float32Array(100))).toBe(true);
    expect(isValidInputTensor('static_numbers', new Float32Array(100))).toBe(true);
    expect(isValidInputTensor('static_alphabet', new Float32Array(10))).toBe(false);
    expect(isValidInputTensor('dynamic', new Float32Array(30 * 112))).toBe(true);
    expect(isValidInputTensor('courtesy_body', new Float32Array(40 * 186))).toBe(true);

    const unavailable = createUnavailableRunner('static_alphabet', ['A']);
    const fallbackPipeline = new SignFramePipeline({ runner: unavailable });
    const fallbackRes = fallbackPipeline.processHands(
      [{ landmarks: makeHandLandmarks(0.5, 0.6), handedness: 'Right' }],
      100,
    );
    expect(fallbackRes.status).toBe('model_unavailable');

    const mockRunner: TfliteInferenceRunner = {
      isReady: true,
      kind: 'static_alphabet',
      labels: ['A', 'B'],
      run: () => ({ probabilities: new Float32Array([0.96, 0.04]), latencyMs: 4 }),
      dispose: () => {},
    };
    const activePipeline = new SignFramePipeline({
      runner: mockRunner,
      stability: { emaAlpha: 1, holdTimeMs: 500 },
      targetLabel: 'A',
    });
    const r1 = activePipeline.processHands(
      [{ landmarks: makeHandLandmarks(0.5, 0.6), handedness: 'Right' }],
      1000,
    );
    const r2 = activePipeline.processHands(
      [{ landmarks: makeHandLandmarks(0.5, 0.6), handedness: 'Right' }],
      1500,
    );
    expect(r1.status).toBe('predicted');
    expect(r2.snapshot?.isConfirmed).toBe(true);
  });
});
