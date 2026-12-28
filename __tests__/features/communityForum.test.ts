import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import {
  communityRepository,
  type ForumCommentView,
  type ForumThreadView,
} from '@/data/repositories/communityRepository';
import {
  applyVoteTransition,
  buildCommentTree,
  buildForumSearchIndex,
  canDeleteForumContent,
  canEditForumContent,
  canReplyToComment,
  canReportForumContent,
  checkPedagogicalLexicon,
  createDebouncedScheduler,
  evaluateForumReport,
  filterForumThreads,
  FORUM_EDIT_WINDOW_MS,
  FORUM_FILTER_CHIPS,
  FORUM_PAGE_SIZE,
  FORUM_SEARCH_DEBOUNCE_MS,
  FORUM_THREAD_SELECT,
  isContentVisibleToViewer,
  resolveCommentDepth,
  validateCommentDraft,
  validateThreadDraft,
  wasForumContentEdited,
} from '@/features/community';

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

function makeThread(overrides: Partial<ForumThreadView> = {}): ForumThreadView {
  return {
    id: 'hilo-1',
    usuario_id: 'user-a',
    titulo: 'Duda sobre la seña BUENOS DÍAS',
    cuerpo: '¿Cómo colocan la mano al iniciar el saludo en LSN?',
    etiqueta: 'DUDAS_SENAS',
    votos_count: 2,
    respuestas_count: 1,
    estado: 'ACTIVO',
    created_at: '2026-12-17T10:00:00.000Z',
    updated_at: '2026-12-17T10:00:00.000Z',
    autor_alias: 'Sofía',
    ...overrides,
  };
}

function makeComment(overrides: Partial<ForumCommentView> = {}): ForumCommentView {
  return {
    id: 'com-1',
    hilo_id: 'hilo-1',
    comentario_padre_id: null,
    usuario_id: 'user-b',
    contenido: 'Empiezas cerca del mentón y luego bajas la mano.',
    votos_count: 0,
    estado: 'ACTIVO',
    created_at: '2026-12-17T10:05:00.000Z',
    updated_at: '2026-12-17T10:05:00.000Z',
    autor_alias: 'Mateo',
    ...overrides,
  };
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('Foro comunitario — filtros, búsqueda y visibilidad por estado', () => {
  test('filtra por temática y búsqueda sin distinguir mayúsculas ni tildes, respetando estados', () => {
    expect(FORUM_FILTER_CHIPS.map((c) => c.value)).toEqual([
      'ALL',
      'COMUNIDAD',
      'DUDAS_SENAS',
      'CONSEJOS',
      'EXPERIENCIAS',
    ]);

    const threads: ForumThreadView[] = [
      makeThread({
        id: 'h-activa',
        usuario_id: 'user-a',
        titulo: 'Consejo de práctica diaria',
        cuerpo: 'Practicar diez minutos frente al espejo ayuda muchísimo.',
        etiqueta: 'CONSEJOS',
        estado: 'ACTIVO',
        created_at: '2026-12-17T12:00:00.000Z',
      }),
      makeThread({
        id: 'h-duda',
        usuario_id: 'user-b',
        titulo: 'Señalización de NÚMERO cinco',
        cuerpo: 'Confirmando orientación de palma en Nicaragua.',
        etiqueta: 'DUDAS_SENAS',
        estado: 'ACTIVO',
        created_at: '2026-12-17T11:00:00.000Z',
      }),
      makeThread({
        id: 'h-eliminada',
        usuario_id: 'user-a',
        titulo: 'Publicación eliminada',
        estado: 'ELIMINADO',
      }),
      makeThread({
        id: 'h-oculta-ajena',
        usuario_id: 'user-b',
        titulo: 'Publicación en revisión ajena',
        etiqueta: 'CONSEJOS',
        estado: 'OCULTO_PREVENTIVO',
      }),
      makeThread({
        id: 'h-oculta-propia',
        usuario_id: 'user-a',
        titulo: 'Publicación propia en revisión',
        etiqueta: 'CONSEJOS',
        estado: 'OCULTO_PREVENTIVO',
        created_at: '2026-12-17T09:00:00.000Z',
      }),
    ];

    // Vista de tercero (user-c) o invitado (null): excluye ELIMINADO y OCULTO_PREVENTIVO ajeno
    const guestVisible = filterForumThreads({
      threads,
      tagFilter: 'ALL',
      query: '',
      viewerUserId: null,
    });
    expect(guestVisible.map((t) => t.id)).toEqual(['h-activa', 'h-duda']);

    // Vista del autor user-a: ve su propia publicación OCULTO_PREVENTIVO, nunca su ELIMINADO
    const authorVisible = filterForumThreads({
      threads,
      tagFilter: 'CONSEJOS',
      query: '',
      viewerUserId: 'user-a',
    });
    expect(authorVisible.map((t) => t.id)).toEqual(['h-activa', 'h-oculta-propia']);

    // Búsqueda insensible a tildes y mayúsculas
    const searchMatch = filterForumThreads({
      threads,
      tagFilter: 'DUDAS_SENAS',
      query: '  numero   CIŃCO '.replace('Ń', 'N'),
      viewerUserId: null,
    });
    expect(searchMatch.map((t) => t.id)).toEqual(['h-duda']);

    expect(isContentVisibleToViewer({ estado: 'ELIMINADO', usuario_id: 'user-a' }, 'user-a')).toBe(
      false,
    );
  });
});

describe('Foro comunitario — filtros Me gusta y Mis publicaciones', () => {
  test('combina filtros personales con búsqueda sin tildes y refleja quitar Me gusta al instante', () => {
    const threads: ForumThreadView[] = [
      makeThread({
        id: 't-1',
        usuario_id: 'user-a',
        titulo: 'Saludo formal en clase',
        cuerpo: 'Práctica de BUENOS DÍAS con la mano abierta.',
        etiqueta: 'CONSEJOS',
        created_at: '2026-12-17T12:00:00.000Z',
      }),
      makeThread({
        id: 't-2',
        usuario_id: 'user-b',
        titulo: 'Duda sobre número cinco',
        cuerpo: 'Orientación de palma en Nicaragua.',
        etiqueta: 'DUDAS_SENAS',
        created_at: '2026-12-17T11:00:00.000Z',
      }),
      makeThread({
        id: 't-3',
        usuario_id: 'user-a',
        titulo: 'Saludo y cortesía',
        cuerpo: 'Cómo iniciar una conversación respetuosa.',
        etiqueta: 'COMUNIDAD',
        created_at: '2026-12-17T10:00:00.000Z',
      }),
      makeThread({
        id: 't-4',
        usuario_id: 'user-c',
        titulo: 'Experiencia con saludos',
        cuerpo: 'Aprendí saludos esta semana.',
        etiqueta: 'EXPERIENCIAS',
        created_at: '2026-12-17T09:00:00.000Z',
      }),
    ];
    const userVotes = { 't-1': 'UP' as const, 't-2': 'UP' as const, 't-4': 'UP' as const };
    const searchIndex = buildForumSearchIndex(threads);

    const likedA = filterForumThreads({
      threads,
      tagFilter: 'LIKED',
      query: '',
      viewerUserId: 'user-a',
      userVotes,
      searchIndex,
    });
    expect(likedA.map((t) => t.id)).toEqual(['t-1', 't-2', 't-4']);

    const likedWithSearch = filterForumThreads({
      threads,
      tagFilter: 'LIKED',
      query: '  SALUDO ',
      viewerUserId: 'user-a',
      userVotes,
      searchIndex,
    });
    expect(likedWithSearch.map((t) => t.id)).toEqual(['t-1', 't-4']);

    const myPostsWithSearch = filterForumThreads({
      threads,
      tagFilter: 'MY_POSTS',
      query: 'saludo',
      viewerUserId: 'user-a',
      userVotes,
    });
    expect(myPostsWithSearch.map((t) => t.id)).toEqual(['t-1', 't-3']);

    // Al quitar el Me gusta de t-1, desaparece inmediatamente del filtro
    const afterUnlike: Record<string, 'UP' | 'DOWN'> = { ...userVotes };
    delete afterUnlike['t-1'];
    const likedAfterRemoval = filterForumThreads({
      threads,
      tagFilter: 'LIKED',
      query: '',
      viewerUserId: 'user-a',
      userVotes: afterUnlike,
      searchIndex,
    });
    expect(likedAfterRemoval.map((t) => t.id)).toEqual(['t-2', 't-4']);
  });

  test('invitado no recibe publicaciones en filtros personales (respuesta segura vacía)', () => {
    const threads = [
      makeThread({ id: 't-1', usuario_id: 'user-a', etiqueta: 'CONSEJOS' }),
    ];
    const userVotes = { 't-1': 'UP' as const };
    expect(
      filterForumThreads({
        threads,
        tagFilter: 'LIKED',
        query: '',
        viewerUserId: null,
        userVotes,
      }),
    ).toEqual([]);
    expect(
      filterForumThreads({
        threads,
        tagFilter: 'MY_POSTS',
        query: '',
        viewerUserId: null,
      }),
    ).toEqual([]);
    expect(
      filterForumThreads({
        threads,
        tagFilter: 'LIKED',
        query: '',
        viewerUserId: '',
        userVotes,
      }),
    ).toEqual([]);
  });

  test('debounce de búsqueda cancelable dentro del rango 300–400 ms', () => {
    expect(FORUM_SEARCH_DEBOUNCE_MS).toBeGreaterThanOrEqual(300);
    expect(FORUM_SEARCH_DEBOUNCE_MS).toBeLessThanOrEqual(400);

    jest.useFakeTimers();
    try {
      const callback = jest.fn();
      const scheduler = createDebouncedScheduler<string>(
        FORUM_SEARCH_DEBOUNCE_MS,
        callback,
      );
      scheduler.schedule('s');
      jest.advanceTimersByTime(120);
      scheduler.schedule('saludo');
      jest.advanceTimersByTime(FORUM_SEARCH_DEBOUNCE_MS - 1);
      expect(callback).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith('saludo');

      scheduler.schedule('cancelado');
      scheduler.cancel();
      jest.advanceTimersByTime(FORUM_SEARCH_DEBOUNCE_MS * 2);
      expect(callback).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

describe('Foro comunitario — jerarquía de comentarios hasta 2 niveles', () => {
  test('agrupa hasta 2 niveles, evita huérfanos y bloquea respuestas en nivel 3', () => {
    const thread = makeThread({ id: 'h1', estado: 'ACTIVO' });
    const root1 = makeComment({
      id: 'c1',
      hilo_id: 'h1',
      comentario_padre_id: null,
      created_at: '2026-12-17T10:00:00Z',
    });
    const reply1 = makeComment({
      id: 'c1-r1',
      hilo_id: 'h1',
      comentario_padre_id: 'c1',
      created_at: '2026-12-17T10:02:00Z',
    });
    const invalidLevel3 = makeComment({
      id: 'c1-r1-r1',
      hilo_id: 'h1',
      comentario_padre_id: 'c1-r1',
      created_at: '2026-12-17T10:03:00Z',
    });
    const deletedParent = makeComment({
      id: 'c2-del',
      hilo_id: 'h1',
      comentario_padre_id: null,
      estado: 'ELIMINADO',
    });
    const orphanChild = makeComment({
      id: 'c2-child',
      hilo_id: 'h1',
      comentario_padre_id: 'c2-del',
    });

    const comments = [root1, reply1, invalidLevel3, deletedParent, orphanChild];
    const map = new Map(comments.map((c) => [c.id, c]));

    expect(resolveCommentDepth(root1, map)).toBe(1);
    expect(resolveCommentDepth(reply1, map)).toBe(2);
    expect(resolveCommentDepth(invalidLevel3, map)).toBe(3);

    const tree = buildCommentTree(comments, 'user-b');
    expect(tree).toHaveLength(1);
    expect(tree[0]?.comment.id).toBe('c1');
    expect(tree[0]?.replies.map((r) => r.id)).toEqual(['c1-r1']);

    // Responder a hilo o comentario nivel 1 -> permitido
    expect(canReplyToComment({ thread, parentComment: null }).allowed).toBe(true);
    expect(canReplyToComment({ thread, parentComment: root1 }).allowed).toBe(true);

    // Responder a comentario nivel 2 (intento de nivel 3) -> bloqueado con mensaje claro
    const level3Check = canReplyToComment({ thread, parentComment: reply1 });
    expect(level3Check.allowed).toBe(false);
    if (!level3Check.allowed) {
      expect(level3Check.reason).toBe('MAX_DEPTH');
      expect(level3Check.message).toContain('2 niveles');
    }
  });
});

describe('Foro comunitario — modo invitado y permisos de edición/eliminación', () => {
  test('invitado recibe bloqueo amable al intentar editar, eliminar o reportar', () => {
    const editGuest = canEditForumContent({
      authorId: 'user-a',
      currentUserId: null,
      isAuthenticated: false,
      estado: 'ACTIVO',
      createdAt: '2026-12-17T10:00:00Z',
    });
    expect(editGuest.allowed).toBe(false);

    const deleteGuest = canDeleteForumContent({
      authorId: 'user-a',
      currentUserId: null,
      isAuthenticated: false,
      estado: 'ACTIVO',
    });
    expect(deleteGuest.allowed).toBe(false);

    const reportGuest = canReportForumContent({
      authorId: 'user-a',
      reporterUserId: null,
      isAuthenticated: false,
      estado: 'ACTIVO',
    });
    expect(reportGuest.allowed).toBe(false);
  });

  test('permite editar al autor dentro de los 15 minutos y bloquea después o a terceros', () => {
    const createdAt = '2026-12-17T10:00:00.000Z';
    const createdMs = Date.parse(createdAt);

    // Dentro de la ventana (minuto 10)
    const within = canEditForumContent(
      {
        authorId: 'user-a',
        currentUserId: 'user-a',
        isAuthenticated: true,
        estado: 'ACTIVO',
        createdAt,
      },
      createdMs + 10 * 60 * 1000,
    );
    expect(within.allowed).toBe(true);
    if (within.allowed) {
      expect(within.remainingMinutes).toBe(5);
    }

    // Fuera de la ventana (minuto 16)
    const expired = canEditForumContent(
      {
        authorId: 'user-a',
        currentUserId: 'user-a',
        isAuthenticated: true,
        estado: 'ACTIVO',
        createdAt,
      },
      createdMs + FORUM_EDIT_WINDOW_MS + 1000,
    );
    expect(expired.allowed).toBe(false);
    if (!expired.allowed) {
      expect(expired.reason).toBe('WINDOW_EXPIRED');
    }

    // Otro usuario
    const otherUser = canEditForumContent(
      {
        authorId: 'user-a',
        currentUserId: 'user-b',
        isAuthenticated: true,
        estado: 'ACTIVO',
        createdAt,
      },
      createdMs + 60 * 1000,
    );
    expect(otherUser.allowed).toBe(false);
    if (!otherUser.allowed) {
      expect(otherUser.reason).toBe('NOT_AUTHOR');
    }

    expect(wasForumContentEdited(createdAt, '2026-12-17T10:05:00.000Z')).toBe(true);
    expect(wasForumContentEdited(createdAt, createdAt)).toBe(false);
  });

  test('validación de borradores y filtro léxico pedagógico no punitivo', () => {
    const invalid = validateThreadDraft({
      titulo: 'Hola',
      cuerpo: '   ',
      etiqueta: 'NO_VALIDA',
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.errors.titulo).toBeDefined();
    expect(invalid.errors.cuerpo).toBeDefined();
    expect(invalid.errors.etiqueta).toBeDefined();

    const withPedagogical = validateThreadDraft({
      titulo: 'Consulta sobre personas sordomudas en clase',
      cuerpo: 'Quiero usar el término correcto.',
      etiqueta: 'DUDAS_SENAS',
    });
    expect(withPedagogical.valid).toBe(true);
    expect(withPedagogical.pedagogicalNotice).toContain('persona Sorda');

    expect(validateCommentDraft('  ').valid).toBe(false);
    expect(checkPedagogicalLexicon('Estudio LSN con dedicación')).toBeNull();
  });
});

describe('Foro comunitario — votos únicos y moderación preventiva (3 strikes)', () => {
  test('applyVoteTransition mantiene máximo una reacción activa por usuario y contenido', () => {
    // Sin voto -> UP (+1)
    const firstUp = applyVoteTransition(null, 'UP', 5);
    expect(firstUp).toEqual({ nextVote: 'UP', delta: 1, nextCount: 6 });

    // UP -> UP quita voto (-1)
    const cancelUp = applyVoteTransition('UP', 'UP', 6);
    expect(cancelUp).toEqual({ nextVote: null, delta: -1, nextCount: 5 });

    // UP -> DOWN cambia de opinión (-2)
    const switchToDown = applyVoteTransition('UP', 'DOWN', 6);
    expect(switchToDown).toEqual({ nextVote: 'DOWN', delta: -2, nextCount: 4 });

    // DOWN -> UP cambia de opinión (+2)
    const switchToUp = applyVoteTransition('DOWN', 'UP', 4);
    expect(switchToUp).toEqual({ nextVote: 'UP', delta: 2, nextCount: 6 });
  });

  test('bloquea autorreporte y reporte duplicado, y oculta al 3.er reporte independiente', () => {
    // Autor intenta reportar
    const selfReport = evaluateForumReport({
      authorId: 'autor-1',
      reporterUserId: 'autor-1',
      isAuthenticated: true,
      estado: 'ACTIVO',
      existingReporterIds: [],
    });
    expect(selfReport.accepted).toBe(false);
    expect(selfReport.reason).toBe('SELF_REPORT');

    // Primer y segundo reporte independiente -> sigue ACTIVO
    const r1 = evaluateForumReport({
      authorId: 'autor-1',
      reporterUserId: 'user-2',
      isAuthenticated: true,
      estado: 'ACTIVO',
      existingReporterIds: [],
    });
    expect(r1.accepted).toBe(true);
    expect(r1.nextStatus).toBe('ACTIVO');
    expect(r1.reportCount).toBe(1);

    // Reporte duplicado del mismo user-2 -> bloqueado
    const dup = evaluateForumReport({
      authorId: 'autor-1',
      reporterUserId: 'user-2',
      isAuthenticated: true,
      estado: r1.nextStatus,
      existingReporterIds: r1.reporters,
    });
    expect(dup.accepted).toBe(false);
    expect(dup.reason).toBe('DUPLICATE_REPORT');

    const r2 = evaluateForumReport({
      authorId: 'autor-1',
      reporterUserId: 'user-3',
      isAuthenticated: true,
      estado: r1.nextStatus,
      existingReporterIds: r1.reporters,
    });
    expect(r2.accepted).toBe(true);
    expect(r2.nextStatus).toBe('ACTIVO');
    expect(r2.reportCount).toBe(2);

    // Tercer reporte independiente -> OCULTO_PREVENTIVO
    const r3 = evaluateForumReport({
      authorId: 'autor-1',
      reporterUserId: 'user-4',
      isAuthenticated: true,
      estado: r2.nextStatus,
      existingReporterIds: r2.reporters,
    });
    expect(r3.accepted).toBe(true);
    expect(r3.reportCount).toBe(3);
    expect(r3.nextStatus).toBe('OCULTO_PREVENTIVO');
    expect(r3.becamePreventivelyHidden).toBe(true);
  });
});

describe('Foro comunitario — communityRepository y respaldo en @forum_recent_cache', () => {
  test('respalda lectura offline en @forum_recent_cache y tolera JSON corrupto', async () => {
    await AsyncStorage.setItem(STORAGE_KEYS.FORUM_RECENT_CACHE, '{json-corrupto');
    const corruptedRead = await communityRepository.fetchForumThreads();
    expect(corruptedRead.fromCache).toBe(true);
    expect(corruptedRead.threads).toEqual([]);

    const created = await communityRepository.createThread(
      'user-1',
      '¿Cómo practicar el alfabeto sin cámara?',
      'Los minijuegos ayudan mucho antes de usar la cámara.',
      'CONSEJOS',
      'Camila',
    );
    expect(created.titulo).toBe('¿Cómo practicar el alfabeto sin cámara?');

    const fromCacheRead = await communityRepository.fetchForumThreads();
    expect(fromCacheRead.fromCache).toBe(true);
    expect(fromCacheRead.threads.some((t) => t.id === created.id)).toBe(true);
  });

  test('paginación de 20 en caché local sin duplicados y campos mínimos seleccionados', async () => {
    expect(FORUM_PAGE_SIZE).toBe(20);
    expect(FORUM_THREAD_SELECT).toContain('respuestas_count');
    expect(FORUM_THREAD_SELECT).not.toContain('*');

    const threads = Array.from({ length: 25 }, (_, index) =>
      makeThread({
        id: `page-${index + 1}`,
        titulo: `Publicación ${index + 1}`,
        created_at: new Date(Date.UTC(2026, 11, 17, 12, 0, 25 - index)).toISOString(),
      }),
    );
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_RECENT_CACHE,
      JSON.stringify(threads),
    );

    const firstPage = await communityRepository.fetchForumThreads({
      offset: 0,
      limit: FORUM_PAGE_SIZE,
      skipNetwork: true,
    });
    expect(firstPage.fromCache).toBe(true);
    expect(firstPage.threads).toHaveLength(20);
    expect(firstPage.hasMore).toBe(true);

    const secondPage = await communityRepository.fetchForumThreads({
      offset: FORUM_PAGE_SIZE,
      limit: FORUM_PAGE_SIZE,
      skipNetwork: true,
    });
    expect(secondPage.threads).toHaveLength(5);
    expect(secondPage.hasMore).toBe(false);

    const combinedIds = [
      ...firstPage.threads,
      ...secondPage.threads,
    ].map((item) => item.id);
    expect(new Set(combinedIds).size).toBe(25);
  });

  test('flujo completo en repositorio: comentarios 2 niveles, edición 15 min, votos, eliminación y 3 reportes', async () => {
    const thread = await communityRepository.createThread(
      'user-author',
      'Mi experiencia aprendiendo saludos',
      'Compartiendo cómo me ha ido esta semana.',
      'EXPERIENCIAS',
      'Elena',
    );
    const createdMs = Date.parse(thread.created_at);

    // Edición dentro de 15 min -> éxito
    const editedThread = await communityRepository.editOwnThread(
      'user-author',
      thread.id,
      {
        titulo: 'Mi experiencia estudiando saludos en LSN',
        cuerpo: 'Compartiendo avances con los minijuegos.',
        etiqueta: 'EXPERIENCIAS',
      },
      createdMs + 5 * 60 * 1000,
    );
    expect(editedThread.titulo).toBe('Mi experiencia estudiando saludos en LSN');

    // Edición después de 15 min -> bloqueada
    await expect(
      communityRepository.editOwnThread(
        'user-author',
        thread.id,
        {
          titulo: 'Intento tardío de edición',
          cuerpo: 'No debería permitirse.',
          etiqueta: 'EXPERIENCIAS',
        },
        createdMs + FORUM_EDIT_WINDOW_MS + 1000,
      ),
    ).rejects.toThrow('15 minutos');

    // Comentario nivel 1 + nivel 2 + rechazo nivel 3
    const c1 = await communityRepository.createComment(
      'user-2',
      thread.id,
      '¡Qué excelente avance!',
      null,
      'Luis',
    );
    const c2 = await communityRepository.createComment(
      'user-author',
      thread.id,
      '¡Muchas gracias, Luis!',
      c1.id,
      'Elena',
    );
    await expect(
      communityRepository.createComment(
        'user-3',
        thread.id,
        'Intento de tercer nivel',
        c2.id,
        'Ana',
      ),
    ).rejects.toThrow('2 niveles');

    // Voto único: UP (+1) -> DOWN (-2 => -1) -> DOWN (cancela => 0)
    const v1 = await communityRepository.castVote('user-2', { hiloId: thread.id }, 'UP');
    expect(v1).toEqual({ nextVote: 'UP', nextCount: 1 });
    const v2 = await communityRepository.castVote('user-2', { hiloId: thread.id }, 'DOWN');
    expect(v2).toEqual({ nextVote: 'DOWN', nextCount: -1 });
    const v3 = await communityRepository.castVote('user-2', { hiloId: thread.id }, 'DOWN');
    expect(v3).toEqual({ nextVote: null, nextCount: 0 });

    // Autorreporte bloqueado
    await expect(
      communityRepository.reportContent(
        'user-author',
        { hiloId: thread.id, autorId: 'user-author' },
        'SPAM',
      ),
    ).rejects.toThrow('propia');

    // 3 reportes independientes -> oculta preventivamente
    const rep1 = await communityRepository.reportContent(
      'user-2',
      { hiloId: thread.id, autorId: 'user-author' },
      'SPAM',
    );
    expect(rep1.becamePreventivelyHidden).toBe(false);

    // Reporte duplicado de user-2 bloqueado
    await expect(
      communityRepository.reportContent(
        'user-2',
        { hiloId: thread.id, autorId: 'user-author' },
        'SPAM',
      ),
    ).rejects.toThrow('Ya enviaste');

    const rep2 = await communityRepository.reportContent(
      'user-3',
      { hiloId: thread.id, autorId: 'user-author' },
      'SPAM',
    );
    expect(rep2.becamePreventivelyHidden).toBe(false);

    const rep3 = await communityRepository.reportContent(
      'user-4',
      { hiloId: thread.id, autorId: 'user-author' },
      'OTRO',
      'Motivo adicional respetuoso',
    );
    expect(rep3.becamePreventivelyHidden).toBe(true);
    expect(rep3.nextStatus).toBe('OCULTO_PREVENTIVO');

    // Eliminación propia de comentario y luego hilo
    await communityRepository.deleteOwnComment(c1.id, thread.id, 'user-2');
    const commentsAfterDelete = await communityRepository.fetchThreadComments(thread.id);
    expect(
      commentsAfterDelete.every((c) => c.estado === 'ELIMINADO'),
    ).toBe(true);

    await communityRepository.deleteOwnThread(thread.id, 'user-author');
    const detailAfterDelete = await communityRepository.fetchThreadDetail(
      thread.id,
      'user-author',
    );
    expect(detailAfterDelete.thread).toBeNull();
  });
});
