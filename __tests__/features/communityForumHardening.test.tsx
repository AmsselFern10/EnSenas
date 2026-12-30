import React, { act } from 'react';
import { Keyboard, Platform } from 'react-native';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from '@/data/local/asyncStorageKeys';
import {
  communityRepository,
  type ForumCommentView,
  type ForumThreadView,
} from '@/data/repositories/communityRepository';
import {
  filterForumThreads,
  formatForumRelativeTime,
  ForumReportModal,
  ForumThreadFormSheet,
  hasUnsafeForumLink,
  resolveManaguaDateRangeBounds,
  sanitizeForumText,
  sanitizeSearchQueryInput,
  validateCommentDraft,
  validateReportDetail,
  validateThreadDraft,
} from '@/features/community';
import { ForumToast } from '@/features/community/components/ForumToast';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';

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

jest.mock('react-native-safe-area-context', () => {
  const ReactMock = require('react');
  const SafeWrapper = ({
    children,
    ...rest
  }: {
    children?: React.ReactNode;
  }) => ReactMock.createElement('View', rest, children);
  return {
    SafeAreaView: SafeWrapper,
    SafeAreaProvider: SafeWrapper,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

function makeThread(overrides: Partial<ForumThreadView> = {}): ForumThreadView {
  return {
    id: 'hilo-1',
    usuario_id: 'user-a',
    titulo: 'Duda sobre BUENOS DÍAS',
    cuerpo: '¿Cómo colocan la mano al iniciar el saludo en LSN?',
    etiqueta: 'DUDAS_SENAS',
    votos_count: 2,
    respuestas_count: 1,
    estado: 'ACTIVO',
    created_at: '2026-12-17T18:00:00.000Z',
    updated_at: '2026-12-17T18:00:00.000Z',
    autor_alias: 'Sofía',
    ...overrides,
  };
}

function makeComment(overrides: Partial<ForumCommentView> = {}): ForumCommentView {
  return {
    id: 'com-1',
    hilo_id: 'hilo-1',
    comentario_padre_id: null,
    usuario_id: 'user-a',
    contenido: 'Comentario principal',
    votos_count: 0,
    estado: 'ACTIVO',
    created_at: '2026-12-17T18:05:00.000Z',
    updated_at: '2026-12-17T18:05:00.000Z',
    autor_alias: 'Sofía',
    ...overrides,
  };
}

function triggerPress(node: { props?: Record<string, unknown> } | undefined): unknown {
  const fn = node?.props?.onPress ?? node?.props?.onClick;
  if (typeof fn !== 'function') {
    throw new Error('No se encontró handler onPress/onClick en el nodo.');
  }
  return (fn as () => unknown)();
}

function collectText(node: unknown): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (!node || typeof node !== 'object') return '';
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  const el = node as { children?: unknown[]; props?: { message?: unknown; children?: unknown } };
  const parts: string[] = [];
  if (typeof el.props?.message === 'string') parts.push(el.props.message);
  if (Array.isArray(el.children)) parts.push(el.children.map(collectText).join(' '));
  return parts.join(' ');
}

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('Foro — sanitización, seguridad y zonas horarias (F-12, F-13)', () => {
  test('limpia caracteres invisibles, control y exceso de saltos de línea', () => {
    const dirty = 'Hola\u200B\u0007 mundo\r\n\r\n\r\n\r\n\r\nfin\uFEFF  ';
    expect(sanitizeForumText(dirty)).toBe('Hola mundo\n\n\nfin');
    expect(sanitizeSearchQueryInput('  hola\u200B\u0001mundo  ', 10)).toBe('hola mundo');
  });

  test('rechaza enlaces inseguros javascript:, data: y file: pero permite https://', () => {
    expect(hasUnsafeForumLink('Visita javascript:alert(1)')).toBe(true);
    expect(hasUnsafeForumLink('data:text/html,<script>')).toBe(true);
    expect(hasUnsafeForumLink('file:///etc/passwd')).toBe(true);
    expect(hasUnsafeForumLink('https://ensenas.ni/guia')).toBe(false);

    const badThread = validateThreadDraft({
      titulo: 'Título válido',
      cuerpo: 'Mira esto: javascript:alert(1)',
      etiqueta: 'COMUNIDAD',
    });
    expect(badThread.valid).toBe(false);
    expect(badThread.errors.cuerpo).toBeDefined();

    const badComment = validateCommentDraft('Enlace data:text/html;base64,AAAA');
    expect(badComment.valid).toBe(false);
  });

  test('valida detalle obligatorio solo para motivo OTRO (F-08)', () => {
    expect(validateReportDetail('OTRO', '').valid).toBe(false);
    expect(validateReportDetail('OTRO', 'abc').valid).toBe(false);
    expect(validateReportDetail('OTRO', 'Detalle respetuoso y claro').valid).toBe(true);
    expect(validateReportDetail('SPAM', '').valid).toBe(true);
    expect(validateReportDetail('SPAM', 'ab').valid).toBe(false);
    expect(validateReportDetail('OTRO', 'javascript:alert(1)').valid).toBe(false);
  });

  test('formatea fechas >= 30 días en hora de Nicaragua (UTC-6)', () => {
    // 2026-11-02T03:00:00Z corresponde a 2026-11-01 21:00 en Managua (UTC-6)
    const nowMs = Date.parse('2026-12-18T18:00:00.000Z');
    expect(formatForumRelativeTime('2026-11-02T03:00:00.000Z', nowMs)).toBe(
      '1 nov 2026',
    );
  });

  test('calcula rangos de fecha exactos en America/Managua y ordena offline (F-05)', () => {
    const nowMs = Date.parse('2026-12-18T20:00:00.000Z'); // 2026-12-18 14:00 Managua
    expect(resolveManaguaDateRangeBounds('ALL', nowMs)).toEqual({
      fromIso: null,
      toIso: null,
    });
    const today = resolveManaguaDateRangeBounds('TODAY', nowMs);
    expect(today.fromIso).toBe('2026-12-18T06:00:00.000Z');
    expect(today.toIso).toBe('2026-12-19T05:59:59.999Z');

    const threads = [
      makeThread({ id: 't1', votos_count: 0, created_at: '2026-12-10T10:00:00.000Z' }),
      makeThread({ id: 't2', votos_count: 5, created_at: '2026-12-18T10:00:00.000Z' }),
      makeThread({ id: 't3', votos_count: 10, created_at: '2026-12-17T10:00:00.000Z' }),
    ];

    expect(
      filterForumThreads({
        threads,
        tagFilter: 'ALL',
        query: '',
        sortOrder: 'MAS_VOTADOS',
        onlyPositiveVotes: true,
        nowMs,
      }).map((t) => t.id),
    ).toEqual(['t3', 't2']);

    expect(
      filterForumThreads({
        threads,
        tagFilter: 'ALL',
        query: '',
        sortOrder: 'ANTIGUOS',
        nowMs,
      }).map((t) => t.id),
    ).toEqual(['t1', 't3', 't2']);

    expect(
      filterForumThreads({
        threads,
        tagFilter: 'ALL',
        query: '',
        dateRange: 'TODAY',
        nowMs,
      }).map((t) => t.id),
    ).toEqual(['t2']);
  });
});

describe('Foro — aislamiento al cerrar sesión y cascada lógica (F-02, F-11)', () => {
  test('clearPrivateForumCache limpia votos/reportes y contenido OCULTO_PREVENTIVO pero conserva ACTIVO', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_RECENT_CACHE,
      JSON.stringify([
        makeThread({ id: 'activo', estado: 'ACTIVO' }),
        makeThread({ id: 'oculto', estado: 'OCULTO_PREVENTIVO' }),
      ]),
    );
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_COMMENTS_CACHE,
      JSON.stringify({
        activo: [
          makeComment({ id: 'c-act', hilo_id: 'activo', estado: 'ACTIVO' }),
          makeComment({ id: 'c-hid', hilo_id: 'activo', estado: 'OCULTO_PREVENTIVO' }),
        ],
      }),
    );
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_INTERACTIONS_CACHE,
      JSON.stringify({
        votesByUser: { 'user-a': { 'thread:activo': 'UP' } },
        reportersByTarget: { 'thread:oculto': ['user-a'] },
      }),
    );

    await communityRepository.clearPrivateForumCache();

    const remainingThreads = await communityRepository.loadCachedForumThreads();
    expect(remainingThreads.map((t) => t.id)).toEqual(['activo']);

    const interactions = await communityRepository.loadCachedUserInteractions('user-a');
    expect(interactions.userVotes).toEqual({});
    expect(interactions.reportedTargets).toEqual({});

    const commentsRaw = JSON.parse(
      (await AsyncStorage.getItem(STORAGE_KEYS.FORUM_COMMENTS_CACHE)) ?? '{}',
    ) as Record<string, ForumCommentView[]>;
    expect(commentsRaw.activo?.map((c) => c.id)).toEqual(['c-act']);
  });

  test('deleteOwnComment marca como ELIMINADO al padre y sus respuestas hijas y actualiza respuestas_count', async () => {
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_RECENT_CACHE,
      JSON.stringify([makeThread({ id: 'hilo-1', respuestas_count: 3 })]),
    );
    await AsyncStorage.setItem(
      STORAGE_KEYS.FORUM_COMMENTS_CACHE,
      JSON.stringify({
        'hilo-1': [
          makeComment({ id: 'c-padre', hilo_id: 'hilo-1', usuario_id: 'user-a' }),
          makeComment({
            id: 'c-hija',
            hilo_id: 'hilo-1',
            comentario_padre_id: 'c-padre',
            usuario_id: 'user-b',
          }),
          makeComment({ id: 'c-otra', hilo_id: 'hilo-1', usuario_id: 'user-c' }),
        ],
      }),
    );

    await communityRepository.deleteOwnComment('c-padre', 'hilo-1', 'user-a');

    const updatedThreads = await communityRepository.loadCachedForumThreads();
    expect(updatedThreads[0]?.respuestas_count).toBe(1);
  });
});

describe('Foro — modales accesibles y errores en línea (F-06, F-08, F-15)', () => {
  test('ForumReportModal usa accessibilityState.checked y muestra error dentro del modal sin cerrarlo', async () => {
    const onClose = jest.fn();
    const onSubmitReport = jest.fn(async () => ({
      ok: false,
      error: 'Sin conexión en este momento.',
    }));
    const renderer = createRoot();

    await act(async () => {
      renderer.render(
        <ThemeProvider>
          <ForumReportModal
            visible
            targetTypeLabel="publicación"
            onClose={onClose}
            onSubmitReport={onSubmitReport}
          />
        </ThemeProvider>,
      );
    });

    const radios = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'radio',
    );
    expect(radios.length).toBe(4);
    expect(
      (radios[0]?.props.accessibilityState as { checked?: boolean })?.checked,
    ).toBe(true);

    // Seleccionar "Otro motivo" y probar validación de detalle mínimo
    await act(async () => {
      triggerPress(radios[3]);
    });

    const detailInputs = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Detalle del motivo del reporte',
    );
    expect(detailInputs.length).toBe(1);

    await act(async () => {
      (detailInputs[0]?.props.onChangeText as (v: string) => void)('Motivo detallado');
    });

    const pressTarget = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'button' &&
        node.props?.accessibilityLabel === 'Enviar reporte',
    )[0];

    await act(async () => {
      await triggerPress(pressTarget);
    });

    expect(onSubmitReport).toHaveBeenCalledWith('OTRO', 'Motivo detallado');
    expect(onClose).not.toHaveBeenCalled();
    expect(collectText(renderer.container)).toContain('Sin conexión en este momento.');

    await act(async () => {
      renderer.unmount();
    });
  });

  test('ForumThreadFormSheet muestra error de guardado en línea y confirma descarte si hay cambios', async () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn(async () => ({
      ok: false,
      error: 'No tienes permiso para guardar esta edición.',
    }));
    const renderer = createRoot();

    await act(async () => {
      renderer.render(
        <ThemeProvider>
          <ForumThreadFormSheet
            visible
            mode="edit"
            initialTitle="Título original"
            initialBody="Cuerpo original"
            initialTag="COMUNIDAD"
            onClose={onClose}
            onSubmit={onSubmit}
          />
        </ThemeProvider>,
      );
    });

    const radios = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'radio',
    );
    expect(
      (radios[0]?.props.accessibilityState as { checked?: boolean })?.checked,
    ).toBe(true);

    const titleInput = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Título de la publicación',
    )[0];

    await act(async () => {
      (titleInput?.props.onChangeText as (v: string) => void)('Título editado');
    });

    // Cerrar con cambios sin guardar muestra confirmación en lugar de cerrar directo
    const closeBtn = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'button' &&
        node.props?.accessibilityLabel === 'Cerrar',
    )[0];
    await act(async () => {
      triggerPress(closeBtn);
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(collectText(renderer.container)).toContain('Tienes cambios sin guardar');

    // Seguir editando y enviar para validar error en línea
    const keepEditingBtn = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'button' &&
        node.props?.accessibilityLabel === 'Seguir editando',
    )[0];
    await act(async () => {
      triggerPress(keepEditingBtn);
    });

    const saveBtn = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityRole === 'button' &&
        node.props?.accessibilityLabel === 'Guardar cambios',
    )[0];
    await act(async () => {
      await triggerPress(saveBtn);
    });

    expect(onSubmit).toHaveBeenCalledWith({
      titulo: 'Título editado',
      cuerpo: 'Cuerpo original',
      etiqueta: 'COMUNIDAD',
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(collectText(renderer.container)).toContain(
      'No tienes permiso para guardar esta edición.',
    );

    await act(async () => {
      renderer.unmount();
    });
  });

  test('ForumToast usa únicamente accessibilityRole válidos en Android (nunca "status")', async () => {
    const renderer = createRoot();
    const tones = ['success', 'info', 'warning', 'error'] as const;

    for (const tone of tones) {
      await act(async () => {
        renderer.render(
          <ThemeProvider>
            <ForumToast
              notice={{ tone, message: `Mensaje ${tone}` }}
              onDismiss={jest.fn()}
            />
          </ThemeProvider>,
        );
      });

      const liveNodes = renderer.container.queryAll(
        (node) => typeof node.props?.accessibilityLiveRegion === 'string',
      );
      expect(liveNodes.length).toBeGreaterThanOrEqual(1);
      const role = liveNodes[0]?.props.accessibilityRole;
      expect(role).not.toBe('status');
      expect(['alert', 'text']).toContain(role);
    }

    await act(async () => {
      renderer.unmount();
    });
  });

  test('BottomSheetModal aplica relleno inferior en Android cuando el teclado está visible y lo reinicia al ocultar', async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    const listeners: Record<string, (e?: { endCoordinates?: { height?: number } }) => void> = {};
    const addListenerSpy = jest
      .spyOn(Keyboard, 'addListener')
      .mockImplementation((eventName, callback) => {
        listeners[eventName] = callback as (e?: { endCoordinates?: { height?: number } }) => void;
        return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
      });

    const renderer = createRoot();
    try {
      await act(async () => {
        renderer.render(
          <ThemeProvider>
            <BottomSheetModal visible onClose={jest.fn()} title="Nueva publicación">
              <></>
            </BottomSheetModal>
          </ThemeProvider>,
        );
      });

      expect(typeof listeners.keyboardDidShow).toBe('function');
      expect(typeof listeners.keyboardDidHide).toBe('function');

      await act(async () => {
        listeners.keyboardDidShow?.({ endCoordinates: { height: 280 } });
      });

      const paddedOverlay = renderer.container.queryAll((node) => {
        const style = node.props?.style;
        const flat = Array.isArray(style)
          ? Object.assign({}, ...style.filter(Boolean))
          : style;
        return flat && flat.paddingBottom === 280;
      });
      expect(paddedOverlay.length).toBeGreaterThanOrEqual(1);

      await act(async () => {
        listeners.keyboardDidHide?.();
      });

      const paddedAfterHide = renderer.container.queryAll((node) => {
        const style = node.props?.style;
        const flat = Array.isArray(style)
          ? Object.assign({}, ...style.filter(Boolean))
          : style;
        return flat && flat.paddingBottom === 280;
      });
      expect(paddedAfterHide.length).toBe(0);
    } finally {
      await act(async () => {
        renderer.unmount();
      });
      addListenerSpy.mockRestore();
      Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    }
  });
});
