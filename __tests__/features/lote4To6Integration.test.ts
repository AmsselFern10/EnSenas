import AsyncStorage from '@react-native-async-storage/async-storage';
import { authRepository } from '@/data/repositories/authRepository';
import {
  buildAuthAccessHref,
  buildEmailAuthHref,
  resolvePostAuthRoute,
  sanitizeReturnTo,
} from '@/features/auth';
import { resolveTutorFaqLink } from '@/features/community';
import {
  resolveCommunitySectionParam,
  resolveTutorSubtabParam,
} from '@/features/community';
import type { PreguntaFrecuente } from '@/data/supabase/types';

jest.mock('@react-native-async-storage/async-storage', () => {
  let store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
      clear: jest.fn(async () => {
        store = {};
      }),
    },
  };
});

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: false, isInternetReachable: false })),
  },
}));

function makeFaq(overrides: Partial<PreguntaFrecuente>): PreguntaFrecuente {
  return {
    id: 'faq-1',
    tema: 'Uso',
    pregunta: '¿Pregunta?',
    respuesta: 'Respuesta',
    sena_id: null,
    articulo_id: null,
    institucion_id: null,
    recurso_id: null,
    orden: 1,
    activo: true,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe('Lotes 4–6 — retorno de autenticación, enlaces FAQ y parámetros', () => {
  test('sanea returnTo y conserva el destino interno tras login/OAuth', async () => {
    expect(sanitizeReturnTo('/(tabs)/community?section=tutor')).toBe(
      '/(tabs)/community?section=tutor',
    );
    expect(sanitizeReturnTo('https://evil.example')).toBeNull();
    expect(sanitizeReturnTo('//evil.example')).toBeNull();
    expect(sanitizeReturnTo('/(auth)/login')).toBeNull();
    expect(resolvePostAuthRoute('https://evil.example')).toBe('/(tabs)');
    expect(buildAuthAccessHref('/community/thread/1')).toBe(
      '/(auth)/access?returnTo=%2Fcommunity%2Fthread%2F1',
    );
    expect(buildEmailAuthHref('/settings')).toBe(
      '/(auth)/login?returnTo=%2Fsettings',
    );

    await authRepository.rememberPendingReturnTo('/community/thread/1');
    await expect(authRepository.consumePendingReturnTo()).resolves.toBe(
      '/community/thread/1',
    );
    // Se consume una sola vez.
    await expect(authRepository.consumePendingReturnTo()).resolves.toBe('/(tabs)');
  });

  test('resuelve los vínculos de FAQ por seña, artículo, institución y recurso', () => {
    expect(resolveTutorFaqLink(makeFaq({ sena_id: 's-1' }))).toMatchObject({
      kind: 'sena',
      id: 's-1',
      href: '/dictionary/sign/s-1',
    });
    expect(
      resolveTutorFaqLink(makeFaq({ articulo_id: 'art-1' }), {
        'art-1': 'ley-675',
      }),
    ).toMatchObject({
      kind: 'articulo',
      id: 'art-1',
      href: '/community/article/ley-675',
    });
    expect(
      resolveTutorFaqLink(makeFaq({ articulo_id: 'art-sin-slug' })),
    ).toMatchObject({
      kind: 'articulo',
      href: '/(tabs)/community?section=cultura',
    });
    expect(
      resolveTutorFaqLink(makeFaq({ institucion_id: 'inst-1' })),
    ).toMatchObject({
      kind: 'institucion',
      href: '/(tabs)/community?section=mapa&institucionId=inst-1',
    });
    expect(
      resolveTutorFaqLink(makeFaq({ recurso_id: 'rec-1' })),
    ).toMatchObject({
      kind: 'recurso',
      href: '/(tabs)/community?section=tutor&subtab=RECURSOS&resourceId=rec-1',
    });
    expect(resolveTutorFaqLink(makeFaq({}))).toBeNull();
  });

  test('normaliza parámetros de sección y subtab de Comunidad/Tutor', () => {
    expect(resolveCommunitySectionParam('tutor')).toBe('TUTOR_RECURSOS');
    expect(resolveCommunitySectionParam('mapa')).toBe('MAPA');
    expect(resolveCommunitySectionParam(undefined)).toBe('CULTURA');
    expect(resolveTutorSubtabParam('RECURSOS')).toBe('RECURSOS');
    expect(resolveTutorSubtabParam('faq')).toBe('PREGUNTAS');
    expect(resolveTutorSubtabParam(undefined)).toBe('TUTOR');
  });
});
