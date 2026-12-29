import {
  canonicalizeHands,
  HandStreamResampler,
  type DetectedHand,
} from '@/ai';

function hand(x: number, y = 0.5, z = 0.1): DetectedHand {
  return {
    handedness: 'Right',
    landmarks: Array.from({ length: 21 }, () => ({ x, y, z })),
  };
}

describe('Paridad Android ↔ laptop — preprocesamiento del flujo de manos', () => {
  test('canonicalizeHands corrige la anisotropía vertical (360×480 → 4:3)', () => {
    const k = 360 / 480 / (4 / 3);
    const out = canonicalizeHands([hand(0.9, 0.3, 0.2)], 360, 480);
    expect(out[0].landmarks[0].x).toBeCloseTo(0.5 + 0.4 * k, 6);
    expect(out[0].landmarks[0].y).toBeCloseTo(0.3, 6);
    expect(out[0].landmarks[0].z).toBeCloseTo(0.2 * k, 6);
    expect(out[0].handedness).toBe('Right');
  });

  test('canonicalizeHands es identidad en 4:3 o sin dimensiones', () => {
    const input = [hand(0.7)];
    expect(canonicalizeHands(input, 640, 480)[0].landmarks[0].x).toBeCloseTo(0.7, 9);
    expect(canonicalizeHands(input, undefined, undefined)).toBe(input);
    expect(canonicalizeHands(input, 0, 480)).toBe(input);
  });

  test('HandStreamResampler interpola a 30 Hz cuando el teléfono entrega 15 fps', () => {
    const rs = new HandStreamResampler(30);
    const first = rs.push([hand(0)], 0);
    expect(first).toHaveLength(1);
    const second = rs.push([hand(1)], 1 / 15);
    expect(second).toHaveLength(2);
    expect(second[0].tsS).toBeCloseTo(1 / 30, 6);
    expect(second[0].hands[0].landmarks[0].x).toBeCloseTo(0.5, 6);
    expect(second[1].hands[0].landmarks[0].x).toBeCloseTo(1, 6);
  });

  test('HandStreamResampler decima a ~30 Hz cuando la cámara entrega 60 fps', () => {
    const rs = new HandStreamResampler(30);
    let total = 0;
    for (let i = 0; i < 60; i += 1) {
      total += rs.push([hand(i / 60)], i / 60).length;
    }
    expect(total).toBeGreaterThanOrEqual(28);
    expect(total).toBeLessThanOrEqual(32);
  });

  test('huecos largos, frames vacíos y cambios de nº de manos no se interpolan', () => {
    const rs = new HandStreamResampler(30);
    rs.push([hand(0)], 0);
    const afterGap = rs.push([hand(1)], 0.5);
    expect(afterGap).toHaveLength(1);
    expect(afterGap[0].hands[0].landmarks[0].x).toBe(1);

    const empty = rs.push([], 0.53);
    expect(empty).toHaveLength(1);
    expect(empty[0].hands).toHaveLength(0);

    const back = rs.push([hand(0.2), hand(0.8)], 0.56);
    expect(back).toHaveLength(1);
    expect(back[0].hands).toHaveLength(2);
  });

  test('frames fuera de orden se descartan', () => {
    const rs = new HandStreamResampler(30);
    rs.push([hand(0)], 1);
    expect(rs.push([hand(1)], 0.9)).toHaveLength(0);
  });

  test('gama baja (hueco de 0.35 s) interpola sin superar maxFramesPerPush = 3', () => {
    const rs = new HandStreamResampler(30);
    expect(rs.push([hand(0)], 0)).toHaveLength(1);
    const out = rs.push([hand(1)], 0.35);
    expect(out).toHaveLength(3);
    expect(out[0].hands[0].landmarks[0].x).toBeGreaterThan(0);
    expect(out[2].hands[0].landmarks[0].x).toBeCloseTo(1, 1);
  });
});
