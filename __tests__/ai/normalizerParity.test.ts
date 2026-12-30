import {
  AI_FEATURE_CONTRACT,
  buildDynamicFeatureTensor,
  buildStaticFeatureVector,
  computeFlexionCosines,
  extractDynamicFeatures112,
  extractStaticFeatures100,
  type Landmark3D,
  normalizeHandFrame,
} from '@/ai';
import golden from '../fixtures/vectores_dorados_features.json';

const MAX_TOLERANCE = 1e-5;

function maxAbsError(a: ArrayLike<number>, b: ArrayLike<number>): number {
  expect(a.length).toBe(b.length);
  let worst = 0;
  for (let i = 0; i < a.length; i += 1) {
    const diff = Math.abs(a[i] - b[i]);
    if (diff > worst) worst = diff;
  }
  return worst;
}

function makeSyntheticHand(offsetX = 0.5, offsetY = 0.6, scale = 1): Landmark3D[] {
  const pts: Landmark3D[] = [];
  for (let i = 0; i < 21; i += 1) {
    pts.push({
      x: offsetX + ((i % 5) - 2) * 0.04 * scale,
      y: offsetY - Math.floor(i / 5) * 0.06 * scale,
      z: (i % 3) * 0.01 * scale,
    });
  }
  pts[0] = { x: offsetX, y: offsetY, z: 0 };
  pts[5] = { x: offsetX - 0.08 * scale, y: offsetY - 0.16 * scale, z: 0 };
  pts[9] = { x: offsetX - 0.02 * scale, y: offsetY - 0.18 * scale, z: 0 };
  pts[13] = { x: offsetX + 0.03 * scale, y: offsetY - 0.17 * scale, z: 0 };
  pts[17] = { x: offsetX + 0.08 * scale, y: offsetY - 0.15 * scale, z: 0 };
  return pts;
}

describe('Paridad matemática Python ↔ TypeScript (features_lsn.py)', () => {
  test('dimensiones congeladas del contrato coinciden con vectores dorados', () => {
    expect(AI_FEATURE_CONTRACT.static_input_dim).toBe(golden.dim_est);
    expect(AI_FEATURE_CONTRACT.dynamic_input_dim).toBe(golden.dim_din);
    expect(AI_FEATURE_CONTRACT.dynamic_window_frames).toBe(30);
    expect(AI_FEATURE_CONTRACT.feature_epsilon).toBe(1e-6);
    expect(AI_FEATURE_CONTRACT.inference_thresholds.static_confidence_min).toBe(0.78);
    expect(AI_FEATURE_CONTRACT.inference_thresholds.dynamic_confidence_min).toBe(0.72);
    expect(AI_FEATURE_CONTRACT.inference_thresholds.ema_alpha).toBe(0.45);
    expect(AI_FEATURE_CONTRACT.inference_thresholds.top1_top2_margin).toBe(0.2);
  });

  test('extractStaticFeatures100 iguala output_est_100 con maxAbsError < 1e-5', () => {
    const out = extractStaticFeatures100(golden.input_est_63);
    expect(out.length).toBe(100);
    const err = maxAbsError(out, golden.output_est_100);
    expect(err).toBeLessThan(MAX_TOLERANCE);

    const flex = computeFlexionCosines(golden.input_est_63);
    expect(flex.length).toBe(15);
    expect(maxAbsError(flex, golden.output_est_100.slice(63, 78))).toBeLessThan(
      MAX_TOLERANCE,
    );
  });

  test('extractDynamicFeatures112 iguala output_din_t1_112 con maxAbsError < 1e-5', () => {
    const seq66 = [golden.input_din_t0_66, golden.input_din_t1_66];
    const out = extractDynamicFeatures112(seq66);
    expect(out.length).toBe(2 * 112);

    const t1 = out.slice(112, 224);
    const err = maxAbsError(t1, golden.output_din_t1_112);
    expect(err).toBeLessThan(MAX_TOLERANCE);

    // t=0 debe tener vel_w (66..68), tips_disp (69..80) y tips_spd (108..111) en 0.
    for (let i = 66; i <= 80; i += 1) {
      expect(out[i]).toBe(0);
    }
    for (let i = 108; i <= 111; i += 1) {
      expect(out[i]).toBe(0);
    }
  });

  test('secuencia quieta de 30 frames produce movimiento y rapideces exactamente en cero', () => {
    const row = new Float32Array(66);
    for (let i = 0; i < 63; i += 1) {
      row[i] = golden.input_est_63[i];
    }
    const seq = Array.from({ length: 30 }, () => row);
    const tensor = extractDynamicFeatures112(seq);
    expect(tensor.length).toBe(30 * 112);

    for (let t = 0; t < 30; t += 1) {
      const base = t * 112;
      for (let i = 63; i <= 80; i += 1) {
        expect(tensor[base + i]).toBe(0);
      }
      for (let i = 108; i <= 111; i += 1) {
        expect(tensor[base + i]).toBe(0);
      }
    }
  });

  test('espejado Left → Right produce paridad exacta en coords, estático (100) y dinámico (30×112)', () => {
    const rightHand = makeSyntheticHand(0.45, 0.65, 1);
    const leftHandMirrored = rightHand.map((p) => ({
      x: 1 - p.x,
      y: p.y,
      z: p.z,
    }));

    const rightNorm = normalizeHandFrame(rightHand, 'Right', true);
    const leftNorm = normalizeHandFrame(leftHandMirrored, 'Left', true);
    expect(rightNorm).not.toBeNull();
    expect(leftNorm).not.toBeNull();
    expect(maxAbsError(rightNorm!.coordsNorm, leftNorm!.coordsNorm)).toBeLessThan(
      MAX_TOLERANCE,
    );

    const staticRight = buildStaticFeatureVector(rightHand, 'Right');
    const staticLeft = buildStaticFeatureVector(leftHandMirrored, 'Left');
    expect(staticRight).not.toBeNull();
    expect(staticLeft).not.toBeNull();
    expect(maxAbsError(staticRight!, staticLeft!)).toBeLessThan(MAX_TOLERANCE);

    const seqRight = Array.from({ length: 30 }, (_, i) => ({
      landmarks: makeSyntheticHand(0.35 + i * 0.005, 0.65 - i * 0.002, 1),
      handedness: 'Right' as const,
    }));
    const seqLeft = seqRight.map((frame) => ({
      landmarks: frame.landmarks.map((p) => ({ x: 1 - p.x, y: p.y, z: p.z })),
      handedness: 'Left' as const,
    }));

    const dynRight = buildDynamicFeatureTensor(seqRight);
    const dynLeft = buildDynamicFeatureTensor(seqLeft);
    expect(dynRight).not.toBeNull();
    expect(dynLeft).not.toBeNull();
    expect(dynRight!.length).toBe(30 * 112);
    expect(maxAbsError(dynRight!, dynLeft!)).toBeLessThan(MAX_TOLERANCE);
  });
});
