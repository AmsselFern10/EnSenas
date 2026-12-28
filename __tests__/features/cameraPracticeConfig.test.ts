import {
  formatCameraModeSubtitle,
  formatDisplayGlosa,
  formatModelSourceBadge,
  normalizeGlosaForMatch,
  resolveCameraModelPlan,
  resolveTargetKind,
} from '@/features/practice/utils/cameraSessionConfig';

describe('Fase 5 — Configuración de sesión de cámara IA', () => {
  test('resolveCameraModelPlan carga cabeza especializada y dominio correcto por modo', () => {
    expect(resolveCameraModelPlan('spelling', 'Alfabeto')).toEqual({
      domain: 'DELETREO',
      staticKind: 'static_alphabet',
      needsDynamic: true,
      activityCode: 'CAMARA_DELETREO',
    });

    expect(resolveCameraModelPlan('category', 'Números')).toEqual({
      domain: 'NUMEROS',
      staticKind: 'static_numbers',
      needsDynamic: true,
      activityCode: 'CAMARA',
    });

    expect(resolveCameraModelPlan('category', 'Alfabeto')).toEqual({
      domain: 'ALFABETO',
      staticKind: 'static_alphabet',
      needsDynamic: true,
      activityCode: 'CAMARA',
    });

    expect(resolveCameraModelPlan('sign', 'Números')).toEqual({
      domain: 'NUMEROS',
      staticKind: 'static_numbers',
      needsDynamic: true,
      activityCode: 'CAMARA',
    });
  });

  test('normaliza glosas y etiquetas de origen de modelo', () => {
    expect(normalizeGlosaForMatch('ENE')).toBe('Ñ');
    expect(normalizeGlosaForMatch('LETRA A')).toBe('A');
    expect(normalizeGlosaForMatch('GLOSA: LETRA CH')).toBe('CH');
    expect(normalizeGlosaForMatch('LETRA Ñ')).toBe('Ñ');
    expect(normalizeGlosaForMatch('UNO')).toBe('1');
    expect(normalizeGlosaForMatch('DIECISÉIS')).toBe('16');
    expect(normalizeGlosaForMatch('CIEN')).toBe('100');
    expect(normalizeGlosaForMatch('MIL')).toBe('1000');
    expect(normalizeGlosaForMatch('UN MILLÓN')).toBe('1000000');
    expect(normalizeGlosaForMatch('á')).toBe('A');
    expect(resolveTargetKind('LETRA N', ['M', 'N', 'Q'], ['ENE', 'Z'])).toBe('static');
    expect(resolveTargetKind('LETRA Ñ', ['M', 'N', 'Q'], ['ENE', 'Z'])).toBe('dynamic');
    expect(resolveTargetKind('UNO', ['0', '1', '2'], ['10', '100'])).toBe('static');
    expect(formatModelSourceBadge('ota_cache')).toBe('IA actualizada');
    expect(formatModelSourceBadge('bundled')).toBe('IA local');
    expect(formatModelSourceBadge('unavailable')).toBeNull();
    expect(formatCameraModeSubtitle('category')).toBe('Por categoría');
    expect(formatCameraModeSubtitle('spelling')).toBe('Deletreo LSN');
    expect(formatCameraModeSubtitle('sign')).toBe('Verificación');
  });

  test('formatDisplayGlosa muestra Ñ en lugar de ENE y oculta clases negativas', () => {
    expect(formatDisplayGlosa('ENE')).toBe('Ñ');
    expect(formatDisplayGlosa('CH')).toBe('CH');
    expect(formatDisplayGlosa('A')).toBe('A');
    expect(formatDisplayGlosa('_ESTATICA')).toBe('');
    expect(formatDisplayGlosa('_TRANSICION')).toBe('');
    expect(formatDisplayGlosa(null)).toBe('');
    expect(formatDisplayGlosa('  ')).toBe('');
  });
});
