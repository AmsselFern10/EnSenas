import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import {
  communityRepository,
  TutorOnlineError,
} from '@/data/repositories/communityRepository';
import {
  FALLBACK_FAQ,
  FALLBACK_RESOURCES,
  TUTOR_GUEST_LINE,
  TUTOR_OFFLINE_LINE,
  TUTOR_OFFLINE_REPLY,
  TUTOR_PRIVACY_LINE,
  TUTOR_RATE_LIMIT_REPLY,
  TUTOR_RESOURCE_UNAVAILABLE_MESSAGE,
  TUTOR_SUGGESTIONS,
  TUTOR_SUPPORT_LINE,
  TUTOR_UNAVAILABLE_REPLY,
  TutorResourcesSectionView,
} from '@/features/community';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { useSessionStore } from '@/store/useSessionStore';
import { useSyncStore } from '@/store/useSyncStore';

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

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
}));

function collectText(node: { children?: unknown }): string {
  const children = Array.isArray(node.children)
    ? node.children
    : node.children === undefined || node.children === null
      ? []
      : [node.children];
  let out = '';
  for (const child of children) {
    if (typeof child === 'string' || typeof child === 'number') {
      out += ` ${String(child)}`;
    } else if (child && typeof child === 'object' && 'children' in child) {
      out += ` ${collectText(child as { children?: unknown })}`;
    }
  }
  return out;
}

function getText(renderer: ReturnType<typeof createRoot>): string {
  return collectText(
    renderer.container as unknown as { children?: unknown },
  );
}

function pressNode(node: { props?: Record<string, unknown> } | undefined) {
  const handler = node?.props?.onPress ?? node?.props?.onClick;
  expect(typeof handler).toBe('function');
  (handler as () => void)();
}

async function flushAsync(times = 12): Promise<void> {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

type MountedRenderer = ReturnType<typeof createRoot>;
const mountedRenderers: MountedRenderer[] = [];

async function renderSection() {
  const isOnline = useSyncStore.getState().isOnline;
  const session = useSessionStore.getState().session;
  const isAuthenticated = session?.mode === 'auth' && Boolean(session.userId);
  const renderer = createRoot();
  mountedRenderers.push(renderer);
  await act(async () => {
    renderer.render(
      <ThemeProvider
        tema="CLARO"
        textScale="NORMAL"
        highContrast={false}
        hapticsEnabled={false}
      >
        <TutorResourcesSectionView
          isOnline={isOnline}
          isAuthenticated={isAuthenticated}
        />
      </ThemeProvider>,
    );
    await flushAsync();
  });
  return renderer;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  useSyncStore.setState({ isOnline: true, pendingQueueCount: 0 });
  useSessionStore.setState({
    session: {
      mode: 'auth',
      userId: 'auth-user-1',
      alias: 'Sofía',
      email: 'sofia@example.com',
    },
    hydrated: true,
  });
  jest
    .spyOn(communityRepository, 'loadOfflineCommunityContent')
    .mockResolvedValue({
      articulos: [],
      directorio: [],
      faq: [...FALLBACK_FAQ],
      recursos: [...FALLBACK_RESOURCES],
    });
  jest.spyOn(communityRepository, 'askTutorOnline').mockResolvedValue({
    answer: 'En LSN puedes saludar con HOLA llevando la mano a la sien.',
    cards: [
      { type: 'sena', id: 'sena-hola', label: 'Diccionario: HOLA' },
      { type: 'camara', id: 'sena-hola', label: 'Practicar con cámara', soportaCamara: true },
    ],
  });
});

afterEach(async () => {
  for (const renderer of mountedRenderers) {
    await act(async () => {
      renderer.unmount();
    });
  }
  mountedRenderers.length = 0;
  jest.restoreAllMocks();
});

const FORBIDDEN_UI_TERMS = /\b(stateless|RAG|Edge Function|LLM|API|JSON|prompt)\b/i;

describe('Tutor y Recursos — subnavegación y estado inicial', () => {
  test('muestra una sola barra con 3 pestañas y estado inicial limpio del Tutor', async () => {
    const renderer = await renderSection();
    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    expect(tabs).toHaveLength(3);

    const text = getText(renderer);
    expect(text).toContain('Tutor LSN');
    expect(text).toContain(TUTOR_SUPPORT_LINE);
    expect(text).toContain(TUTOR_PRIVACY_LINE);
    expect(text).not.toContain('0/500');
    for (const suggestion of TUTOR_SUGGESTIONS) {
      expect(text).toContain(suggestion.question);
    }
    expect(text).not.toMatch(FORBIDDEN_UI_TERMS);
    expect(communityRepository.askTutorOnline).not.toHaveBeenCalled();
  });

  test('sin conexión reemplaza la línea de apoyo sin bloquear Preguntas', async () => {
    useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
    const renderer = await renderSection();
    const offlineText = getText(renderer);
    expect(offlineText).toContain(TUTOR_OFFLINE_LINE);
    expect(offlineText).not.toContain(TUTOR_SUPPORT_LINE);

    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    await act(async () => {
      pressNode(tabs[1]);
      await flushAsync();
    });
    const faqText = getText(renderer);
    expect(faqText).toContain(FALLBACK_FAQ[0]?.pregunta ?? '');
  });

  test('sugerencia sin conexión usa respaldo local y navega a tarjetas de referencia', async () => {
    useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
    const renderer = await renderSection();
    const suggestionButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === TUTOR_SUGGESTIONS[0]?.question,
    )[0];
    expect(suggestionButton).toBeDefined();
    await act(async () => {
      pressNode(suggestionButton);
      await flushAsync();
    });

    const text = getText(renderer);
    expect(text).toContain('LETRA A');
    expect(text).toContain('Diccionario: LETRA A');
    expect(text).toContain('Practicar LETRA A con cámara');
    expect(text).not.toContain(TUTOR_PRIVACY_LINE);
    expect(text).not.toMatch(FORBIDDEN_UI_TERMS);

    const referenceCards = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel === 'Diccionario: LETRA A' ||
        node.props?.accessibilityLabel === 'Practicar LETRA A con cámara',
    );
    expect(referenceCards.length).toBeLessThanOrEqual(2);
    expect(referenceCards.length).toBeGreaterThanOrEqual(1);

    await act(async () => {
      pressNode(referenceCards[0]);
      await flushAsync();
    });
    expect(router.push).toHaveBeenCalledWith(
      expect.stringContaining('/dictionary/sign/'),
    );
    expect(communityRepository.askTutorOnline).not.toHaveBeenCalled();
  });

  test('envío personalizado con sesión iniciada llama al Tutor en línea y contador aparece tras 400 caracteres', async () => {
    const renderer = await renderSection();
    const input = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Escribe tu duda sobre LSN',
    )[0];
    expect(input).toBeDefined();

    const onChangeText = input?.props?.onChangeText as
      | ((value: string) => void)
      | undefined;
    expect(typeof onChangeText).toBe('function');

    await act(async () => {
      onChangeText?.('a'.repeat(401));
      await flushAsync();
    });
    expect(getText(renderer)).toContain('401/500');

    await act(async () => {
      onChangeText?.('¿Cómo practico saludos?');
      await flushAsync();
    });
    expect(getText(renderer)).not.toContain('401/500');

    const sendButton = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Enviar pregunta',
    )[0];
    await act(async () => {
      pressNode(sendButton);
      await flushAsync();
    });

    const text = getText(renderer);
    expect(communityRepository.askTutorOnline).toHaveBeenCalledWith(
      '¿Cómo practico saludos?',
      [],
      expect.objectContaining({
        recentCardKeys: [],
      }),
    );
    expect(text).toContain('En LSN puedes saludar con HOLA llevando la mano a la sien.');
    expect(text).toContain('Diccionario: HOLA');
    expect(text).not.toMatch(FORBIDDEN_UI_TERMS);
  });

  test('envía history efímero en seguimiento, excluye errores y permite Nueva conversación', async () => {
    const askSpy = jest
      .spyOn(communityRepository, 'askTutorOnline')
      .mockResolvedValueOnce({
        answer: 'En LSN puedes saludar con HOLA.',
        cards: [{ type: 'sena', id: 'sena-hola', label: 'Diccionario: HOLA' }],
      })
      .mockRejectedValueOnce(new TutorOnlineError('RATE_LIMITED', '429'))
      .mockResolvedValueOnce({
        answer: 'Sí, HOLA se puede practicar con cámara.',
        cards: [
          {
            type: 'camara',
            id: 'sena-hola',
            label: 'Practicar HOLA con cámara',
            soportaCamara: true,
          },
        ],
      });

    const renderer = await renderSection();
    const getInput = () =>
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Escribe tu duda sobre LSN',
      )[0];
    const getSend = () =>
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Enviar pregunta',
      )[0];

    await act(async () => {
      (getInput()?.props?.onChangeText as (v: string) => void)('¿Cómo se dice HOLA?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(getSend());
      await flushAsync();
    });

    await act(async () => {
      (getInput()?.props?.onChangeText as (v: string) => void)('¿Error temporal?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(getSend());
      await flushAsync();
    });

    await act(async () => {
      (getInput()?.props?.onChangeText as (v: string) => void)('¿y esa se practica con cámara?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(getSend());
      await flushAsync();
    });

    // El turno fallido (429) excluye tanto el error como la pregunta huérfana del historial
    expect(askSpy).toHaveBeenNthCalledWith(
      3,
      '¿y esa se practica con cámara?',
      [
        { role: 'user', text: '¿Cómo se dice HOLA?' },
        { role: 'assistant', text: 'En LSN puedes saludar con HOLA.' },
      ],
      expect.objectContaining({
        recentCardKeys: ['sena:sena-hola'],
      }),
    );

    const resetBtn = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Iniciar nueva conversación',
    )[0];
    expect(resetBtn).toBeDefined();
    await act(async () => {
      pressNode(resetBtn);
      await flushAsync();
    });
    expect(getText(renderer)).toContain(TUTOR_SUPPORT_LINE);
    expect(getText(renderer)).not.toContain('En LSN puedes saludar con HOLA.');
  });

  test('tarjeta de recurso cambia directamente a la subpestaña Recursos', async () => {
    jest.spyOn(communityRepository, 'askTutorOnline').mockResolvedValueOnce({
      answer: 'Puedes revisar la guía introductoria en Recursos.',
      cards: [
        {
          type: 'recurso',
          id: 'guia-introductoria-lsn',
          label: 'Guía introductoria al LSN',
          subtitle: 'Ver en Recursos',
        },
      ],
    });

    const renderer = await renderSection();
    const input = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Escribe tu duda sobre LSN',
    )[0];
    await act(async () => {
      (input?.props?.onChangeText as (v: string) => void)('¿Tienes una guía en PDF?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(
        renderer.container.queryAll(
          (node) => node.props?.accessibilityLabel === 'Enviar pregunta',
        )[0],
      );
      await flushAsync();
    });

    const card = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Guía introductoria al LSN',
    )[0];
    expect(card).toBeDefined();
    await act(async () => {
      pressNode(card);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('Guía básica de apoyo · PDF');
  });

  test('maneja error 429, error 503 y modo invitado sin bloquear Preguntas', async () => {
    jest
      .spyOn(communityRepository, 'askTutorOnline')
      .mockRejectedValueOnce(new TutorOnlineError('RATE_LIMITED', '429'))
      .mockRejectedValueOnce(
        new TutorOnlineError('SERVICE_UNAVAILABLE', TUTOR_UNAVAILABLE_REPLY),
      );

    const renderer = await renderSection();
    const input = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Escribe tu duda sobre LSN',
    )[0];
    const onChangeText = input?.props?.onChangeText as (v: string) => void;
    const sendButton = () =>
      renderer.container.queryAll(
        (node) => node.props?.accessibilityLabel === 'Enviar pregunta',
      )[0];

    await act(async () => {
      onChangeText('¿Qué es LSN?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(sendButton());
      await flushAsync();
    });
    expect(getText(renderer)).toContain(TUTOR_RATE_LIMIT_REPLY);

    await act(async () => {
      onChangeText('¿Qué es cultura sorda?');
      await flushAsync();
    });
    await act(async () => {
      pressNode(sendButton());
      await flushAsync();
    });
    expect(getText(renderer)).toContain(TUTOR_UNAVAILABLE_REPLY);

    await act(async () => {
      await renderer.unmount();
    });
    useSessionStore.setState({
      session: {
        mode: 'guest',
        userId: 'guest-1',
        alias: 'Invitado',
        email: null,
      },
      hydrated: true,
    });
    const guestRenderer = await renderSection();
    expect(getText(guestRenderer)).toContain(TUTOR_GUEST_LINE);
    expect(getText(guestRenderer)).not.toMatch(FORBIDDEN_UI_TERMS);

    const tabs = guestRenderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    await act(async () => {
      pressNode(tabs[1]);
      await flushAsync();
    });
    expect(getText(guestRenderer)).toContain(FALLBACK_FAQ[0]?.pregunta ?? '');

    await act(async () => {
      await guestRenderer.unmount();
    });
    useSessionStore.setState({
      session: {
        mode: 'auth',
        userId: 'auth-user-1',
        alias: 'Sofía',
        email: 'sofia@example.com',
      },
      hydrated: true,
    });
    useSyncStore.setState({ isOnline: false, pendingQueueCount: 0 });
    const offlineRenderer = await renderSection();
    const offlineText = getText(offlineRenderer);
    expect(offlineText).toContain(TUTOR_OFFLINE_LINE);
    expect(offlineText).toContain('Ver Preguntas');
    expect(offlineText).toContain('Abrir Diccionario');
    const offlineSend = offlineRenderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === 'Enviar pregunta',
    )[0];
    expect(offlineSend?.props?.accessibilityState?.disabled).toBe(true);
    expect(communityRepository.askTutorOnline).toHaveBeenCalledTimes(2);
  });
});

describe('Tutor y Recursos — Preguntas y Recursos offline', () => {
  test('Preguntas usa acordeones con una sola respuesta abierta a la vez', async () => {
    const renderer = await renderSection();
    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    await act(async () => {
      pressNode(tabs[1]);
      await flushAsync();
    });

    const firstQuestion = FALLBACK_FAQ[0];
    const secondQuestion = FALLBACK_FAQ[1];
    expect(firstQuestion).toBeDefined();
    expect(secondQuestion).toBeDefined();

    const initialText = getText(renderer);
    expect(initialText).toContain(firstQuestion!.pregunta);
    expect(initialText).toContain(secondQuestion!.pregunta);
    expect(initialText).not.toContain('El diccionario visual');

    const firstNode = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === firstQuestion!.pregunta,
    )[0];
    await act(async () => {
      pressNode(firstNode);
      await flushAsync();
    });
    expect(getText(renderer)).toContain('El diccionario visual');

    const secondNode = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === secondQuestion!.pregunta,
    )[0];
    await act(async () => {
      pressNode(secondNode);
      await flushAsync();
    });
    const afterSecond = getText(renderer);
    expect(afterSecond).not.toContain('El diccionario visual');
    expect(afterSecond).toContain('Nunca grabamos, guardamos ni subimos');
    expect(afterSecond).not.toMatch(FORBIDDEN_UI_TERMS);
  });

  test('Recursos lista guías sobrias y muestra aviso inline si no está disponible', async () => {
    const renderer = await renderSection();
    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    await act(async () => {
      pressNode(tabs[2]);
      await flushAsync();
    });

    const resource = FALLBACK_RESOURCES[0];
    expect(resource).toBeDefined();
    const text = getText(renderer);
    expect(text).toContain(resource!.titulo);
    expect(text).toContain('Guía básica de apoyo · PDF');
    expect(text).not.toContain(TUTOR_RESOURCE_UNAVAILABLE_MESSAGE);
    expect(text).not.toMatch(FORBIDDEN_UI_TERMS);

    const resourceRow = renderer.container.queryAll(
      (node) => node.props?.accessibilityLabel === resource!.titulo,
    )[0];
    await act(async () => {
      pressNode(resourceRow);
      await flushAsync();
    });
    expect(getText(renderer)).toContain(TUTOR_RESOURCE_UNAVAILABLE_MESSAGE);
  });

  test('Recursos muestra chips de filtro por tipo, filtra correctamente y respeta respiro inferior', async () => {
    const { StyleSheet } = require('react-native');
    const multiResources = [
      {
        ...FALLBACK_RESOURCES[0]!,
        id: 'res-doc-filter',
        slug: 'guia-lsn',
        titulo: 'Guía PDF de prueba',
        tipo_recurso: 'DOCUMENTO' as const,
        storage_path: 'guias/guia.pdf',
        es_local_bundle: false,
      },
      {
        ...FALLBACK_RESOURCES[0]!,
        id: 'res-img-filter',
        slug: 'lamina-saludos',
        titulo: 'Lámina de saludos',
        descripcion: 'Imagen de apoyo.',
        tipo_recurso: 'IMAGEN' as const,
        storage_path: 'laminas/saludos.webp',
        mime_type: 'image/webp',
        es_local_bundle: false,
      },
      {
        ...FALLBACK_RESOURCES[0]!,
        id: 'res-link-filter',
        slug: 'portal-lsn',
        titulo: 'Portal informativo LSN',
        descripcion: 'Enlace oficial.',
        tipo_recurso: 'ENLACE' as const,
        storage_path: null,
        url_externa: 'https://example.org/lsn',
        es_local_bundle: false,
      },
    ];

    jest
      .spyOn(communityRepository, 'loadOfflineCommunityContent')
      .mockResolvedValue({
        articulos: [],
        directorio: [],
        faq: [...FALLBACK_FAQ],
        recursos: multiResources,
      });

    const renderer = await renderSection();
    const tabs = renderer.container.queryAll(
      (node) => node.props?.accessibilityRole === 'tab',
    );
    await act(async () => {
      pressNode(tabs[2]);
      await flushAsync();
    });

    const initialText = getText(renderer);
    expect(initialText).toContain('Todos');
    expect(initialText).toContain('Documentos');
    expect(initialText).toContain('Imágenes');
    expect(initialText).toContain('Enlaces');
    expect(initialText).toContain('Guía PDF de prueba');
    expect(initialText).toContain('Lámina de saludos');
    expect(initialText).toContain('Portal informativo LSN');
    expect(initialText).not.toMatch(FORBIDDEN_UI_TERMS);

    const imagesChip = renderer.container.queryAll(
      (node) =>
        node.props?.accessibilityLabel === 'Filtrar recursos por Imágenes',
    )[0];
    expect(imagesChip).toBeDefined();
    await act(async () => {
      pressNode(imagesChip);
      await flushAsync();
    });

    const filteredText = getText(renderer);
    expect(filteredText).toContain('Lámina de saludos');
    expect(filteredText).not.toContain('Guía PDF de prueba');
    expect(filteredText).not.toContain('Portal informativo LSN');

    const flatList = renderer.container.queryAll(
      (node) => node.props?.contentContainerStyle !== undefined && node.props?.renderItem !== undefined,
    )[0];
    const paddingBottom = (
      StyleSheet.flatten(flatList?.props?.contentContainerStyle) as
        | { paddingBottom?: number }
        | undefined
    )?.paddingBottom;
    expect(paddingBottom).toBeGreaterThanOrEqual(20);
  });
});
