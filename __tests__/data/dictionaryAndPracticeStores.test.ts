import AsyncStorage from '@react-native-async-storage/async-storage';
import { practiceRepository } from '@/data/repositories/practiceRepository';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePracticeStore } from '@/store/usePracticeStore';
import type { OfflinePracticeEvent } from '@/data/sync/syncWorker';
import { toManaguaDateKey } from '@/utils/dates';
import { filterCategories } from '@/utils/dictionary';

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

describe('Stores Zustand — Diccionario y Práctica offline', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  test('useDictionaryStore filtra por grupo, búsqueda sin tildes y favoritas', async () => {
    await useDictionaryStore.getState().hydrateCatalog();
    const state = useDictionaryStore.getState();

    expect(state.categorias).toHaveLength(11);

    // Búsqueda sin tildes por "cortesia" debe encontrar "Saludos y normas de cortesía"
    const cats = filterCategories({
      categorias: state.categorias,
      senas: state.senas,
      favorites: state.favorites,
      query: 'cortesia',
    });
    expect(cats.map((c) => c.nombre)).toContain('Saludos y normas de cortesía');

    // Favoritas vacías -> luego marcar una seña y filtrar por FAVORITAS
    state.setSelectedGroup('FAVORITAS');
    expect(useDictionaryStore.getState().getFilteredSenas()).toHaveLength(0);

    await useDictionaryStore
      .getState()
      .toggleFavorite('20000000-0000-4000-8000-000000000001', null, false);
    const favSenas = useDictionaryStore.getState().getFilteredSenas();
    expect(favSenas).toHaveLength(1);
    expect(favSenas[0].glosa).toBe('LETRA A');
  });

  test('usePracticeStore registra sesión offline, actualiza resumen y cola de repaso', async () => {
    await usePracticeStore.getState().hydratePractice(false);

    const nowIso = new Date().toISOString();
    const evt: OfflinePracticeEvent = {
      id: 'evt-store-1',
      tipo_actividad: 'ADIVINA_SENA',
      categoria_id: '10000000-0000-4000-8000-000000000001',
      ocurrio_en: nowIso,
      duracion_segundos: 40,
      con_temporizador: false,
      dispositivo_modelo: null,
      intentos: [
        {
          id: 'att-1',
          sena_id: '20000000-0000-4000-8000-000000000001',
          resultado: 'ACIERTO',
          tiempo_ms: 900,
          confianza_ia: null,
          version_modelo_id: null,
          ocurrio_en: nowIso,
        },
        {
          id: 'att-2',
          sena_id: '20000000-0000-4000-8000-000000000002',
          resultado: 'FALLO',
          tiempo_ms: 1500,
          confianza_ia: null,
          version_modelo_id: null,
          ocurrio_en: nowIso,
        },
      ],
    };

    await usePracticeStore.getState().recordSession(evt, false);
    const practiceState = usePracticeStore.getState();

    expect(practiceState.summary.senas_practicadas).toBe(1);
    expect(practiceState.summary.racha_actual).toBe(1);
    expect(practiceState.summary.tiempo_total_segundos).toBe(40);
    expect(practiceState.failedSignIds).toEqual(['20000000-0000-4000-8000-000000000002']);

    // Quiz cultural queda solo local y NO altera señas practicadas
    await usePracticeStore.getState().saveCulturalQuiz('historia-del-lsn', 3, 3);
    expect(usePracticeStore.getState().culturalQuizProgress['historia-del-lsn']?.score).toBe(3);
    expect(usePracticeStore.getState().summary.senas_practicadas).toBe(1);
  });

  test('practiceRepository.computeLocalSummary reinicia racha_actual a 0 cuando ultimaFechaLocal venció sin nueva sesión', () => {
    const todayManagua = toManaguaDateKey();
    const activeSummary = practiceRepository.computeLocalSummary({
      practiceDates: [todayManagua],
      totalSeconds: 60,
      signStats: {},
      lastActiveCategoryId: null,
      rachaActual: 4,
      rachaMaxima: 4,
      ultimaFechaLocal: todayManagua,
    });
    expect(activeSummary.racha_actual).toBe(4);

    const expiredSummary = practiceRepository.computeLocalSummary({
      practiceDates: ['2020-01-01'],
      totalSeconds: 60,
      signStats: {},
      lastActiveCategoryId: null,
      rachaActual: 4,
      rachaMaxima: 4,
      ultimaFechaLocal: '2020-01-01',
    });
    expect(expiredSummary.racha_actual).toBe(0);
  });

  test('hydratePractice deduplica 3 llamadas concurrentes en una sola carga real', async () => {
    const statsSpy = jest.spyOn(practiceRepository, 'getLocalStats');
    const summarySpy = jest
      .spyOn(practiceRepository, 'fetchProfileSummary')
      .mockResolvedValue({
        senas_practicadas: 0,
        senas_dominadas: 0,
        racha_actual: 0,
        tiempo_total_segundos: 0,
      });
    const failedSpy = jest.spyOn(practiceRepository, 'getFailedSignsQueue');
    const quizSpy = jest.spyOn(practiceRepository, 'getCulturalQuizProgress');

    useDictionaryStore.setState({ hydrated: true });
    usePracticeStore.getState().resetForSignOut();

    try {
      await Promise.all([
        usePracticeStore.getState().hydratePractice(false, 'guest-dedup-1'),
        usePracticeStore.getState().hydratePractice(false, 'guest-dedup-1'),
        usePracticeStore.getState().hydratePractice(false, 'guest-dedup-1'),
      ]);

      expect(statsSpy).toHaveBeenCalledTimes(1);
      expect(summarySpy).toHaveBeenCalledTimes(1);
      expect(failedSpy).toHaveBeenCalledTimes(1);
      expect(quizSpy).toHaveBeenCalledTimes(1);
      expect(usePracticeStore.getState().hydrated).toBe(true);
    } finally {
      statsSpy.mockRestore();
      summarySpy.mockRestore();
      failedSpy.mockRestore();
      quizSpy.mockRestore();
    }
  });
});
