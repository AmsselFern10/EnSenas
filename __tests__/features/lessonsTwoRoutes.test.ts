import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import { clearPrivateUserLocalData } from '@/data/local/privateUserData';
import type { Categoria, Sena } from '@/data/supabase/types';
import {
  buildLessonSteps,
  findLessonById,
  findNextLessonInRoute,
  getLessonsByRoute,
  LESSON_ROUTES,
} from '@/features/practice/lessons/lessonCatalog';
import {
  getLessonProgressStorageKey,
  lessonProgressRepository,
} from '@/features/practice/lessons/lessonProgressRepository';

const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStore.delete(key);
    }),
    getAllKeys: jest.fn(async () => Array.from(mockStore.keys())),
  },
}));

function makeCat(id: string, nombre: string, orden: number): Categoria {
  return {
    id,
    nombre,
    grupo: 'BASICAS',
    icono: 'HandPalm',
    orden,
    activo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };
}

function makeSign(
  id: string,
  categoriaId: string,
  glosa: string,
  nombre: string,
  soportaCamara: boolean,
): Sena {
  return {
    id,
    categoria_id: categoriaId,
    glosa,
    nombre_comun: nombre,
    tipo: 'ESTATICA',
    definicion: null,
    contexto_uso: null,
    advertencia: null,
    configuracion_mano: 'Mano abierta',
    punto_articulacion: 'Espacio neutro',
    orientacion_palma: 'Al frente',
    movimiento_trazo: 'Sostenida',
    orden_en_categoria: 1,
    soporta_camara: soportaCamara,
    validada_en: null,
    activo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  };
}

describe('Lecciones con 2 Rutas — catálogo y persistencia Offline-First', () => {
  beforeEach(() => {
    mockStore.clear();
    jest.clearAllMocks();
  });

  test('define exactamente 2 rutas paralelas de 6 unidades cada una y orden validado ANSNIC', () => {
    expect(LESSON_ROUTES.map((r) => r.id)).toEqual([
      'bases_lsn',
      'comunicacion_diaria',
    ]);
    const bases = getLessonsByRoute('bases_lsn');
    expect(bases).toHaveLength(6);
    expect(getLessonsByRoute('comunicacion_diaria')).toHaveLength(6);
    expect(bases.map((l) => l.id)).toEqual([
      'r1-u1-comunidad-historia',
      'r1-u2-parametros-lsn',
      'r1-u3-alfabeto-dactilologia',
      'r1-u4-numeros',
      'r1-u5-configuraciones-ansnic',
      'r1-u6-gramatica-visual',
    ]);
    expect(findNextLessonInRoute('r1-u1-comunidad-historia')?.id).toBe(
      'r1-u2-parametros-lsn',
    );
    expect(findNextLessonInRoute('r1-u6-gramatica-visual')).toBeNull();
  });

  test('buildLessonSteps activa camera_optional solo cuando existe modelo real (Alfabeto/Números)', () => {
    const catAlpha = makeCat('c-alpha', 'Alfabeto', 1);
    const catNum = makeCat('c-num', 'Números', 2);
    const catSaludos = makeCat('c-sal', 'Saludos y normas de cortesía', 3);
    const sA = makeSign('s-a', 'c-alpha', 'LETRA A', 'Letra A', true);
    const s1 = makeSign('s-1', 'c-num', '1', 'Uno', true);
    const sHola = makeSign('s-hola', 'c-sal', 'HOLA', 'Hola', true);

    const alphaLesson = findLessonById('r1-u3-alfabeto-dactilologia')!;
    const alphaSteps = buildLessonSteps(alphaLesson, {
      categorias: [catAlpha],
      senas: [sA],
    });
    expect(alphaSteps.some((s) => s.kind === 'camera_optional')).toBe(true);

    const numLesson = findLessonById('r1-u4-numeros')!;
    const numSteps = buildLessonSteps(numLesson, {
      categorias: [catNum],
      senas: [s1],
    });
    expect(numSteps.some((s) => s.kind === 'camera_optional')).toBe(true);

    const saludosLesson = findLessonById('r2-u1-saludos-cortesia')!;
    const saludosSteps = buildLessonSteps(saludosLesson, {
      categorias: [catSaludos],
      senas: [sHola],
    });
    expect(saludosSteps.some((s) => s.kind === 'camera_optional')).toBe(false);
  });

  test('buildLessonSteps degrada limpiamente con seed mínimo sin fallar', () => {
    const lesson = findLessonById('r2-u4-tiempo-colores')!;
    const steps = buildLessonSteps(lesson, { categorias: [], senas: [] });
    expect(steps.map((s) => s.kind)).toEqual(['theory', 'quick_check']);
  });

  test('persiste, migra Invitado -> Cuenta y purga sin tocar OFFLINE_SYNC_QUEUE', async () => {
    await lessonProgressRepository.saveLessonCompletion(
      {
        lessonId: 'r1-u1-comunidad-historia',
        routeId: 'bases_lsn',
        completedAt: '2026-12-28T10:00:00Z',
        stepsCompleted: 2,
        totalSteps: 2,
        cameraCompleted: false,
      },
      null,
    );
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      STORAGE_KEYS.LESSON_PROGRESS,
      expect.any(String),
    );
    expect(mockStore.has(STORAGE_KEYS.OFFLINE_SYNC_QUEUE)).toBe(false);

    const merged =
      await lessonProgressRepository.migrateGuestLessonProgress('user-abc');
    expect(merged['r1-u1-comunidad-historia']).toBeDefined();
    expect(mockStore.has(STORAGE_KEYS.LESSON_PROGRESS)).toBe(false);
    expect(mockStore.has(getLessonProgressStorageKey('user-abc'))).toBe(true);

    await clearPrivateUserLocalData();
    expect(mockStore.has(getLessonProgressStorageKey('user-abc'))).toBe(false);
  });
});
