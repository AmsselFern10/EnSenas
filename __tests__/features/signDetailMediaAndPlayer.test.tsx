import React from 'react';
import { act } from 'react';
import { createRoot } from 'test-renderer';
import { ThemeProvider } from '@/ui/theme/ThemeProvider';
import { dictionaryRepository } from '@/data/repositories/dictionaryRepository';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSyncStore } from '@/store/useSyncStore';
import { SignDemoPlayer, useSignDetail } from '@/features/dictionary';
import type { MultimediaSena, Sena } from '@/data/supabase/types';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async () => null),
    setItem: jest.fn(async () => {}),
    removeItem: jest.fn(async () => {}),
  },
}));

jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: jest.fn(() => jest.fn()),
    fetch: jest.fn(async () => ({ isConnected: true, isInternetReachable: true, type: 'wifi' })),
  },
}));

const sampleSena: Sena = {
  id: 'sena-a',
  categoria_id: 'cat-1',
  glosa: 'A',
  nombre_comun: 'A',
  definicion: 'Primera letra',
  contexto_uso: null,
  advertencia: null,
  validada_en: null,
  configuracion_mano: 'Puño cerrado',
  punto_articulacion: 'Espacio neutro',
  orientacion_palma: 'Palma al frente',
  movimiento_trazo: 'Sin movimiento',
  tipo: 'ESTATICA',
  soporta_camara: true,
  orden_en_categoria: 1,
  activo: true,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
};

const sampleMedia: MultimediaSena[] = [
  {
    id: 'm-vid-1',
    sena_id: 'sena-a',
    tipo_recurso: 'VIDEO',
    etiqueta: 'Video 1',
    storage_path: 'a/video.mp4',
    duracion_ms: 2000,
    tamano_bytes: 50000,
    es_referencial: false,
    es_principal: true,
    orden: 1,
    activo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
  {
    id: 'm-img-1',
    sena_id: 'sena-a',
    tipo_recurso: 'IMAGEN',
    etiqueta: 'Imagen 1',
    storage_path: 'a/imagen.webp',
    duracion_ms: null,
    tamano_bytes: 12000,
    es_referencial: true,
    es_principal: false,
    orden: 2,
    activo: true,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  },
];

async function flush(times = 8) {
  for (let i = 0; i < times; i += 1) {
    await Promise.resolve();
  }
}

describe('useSignDetail y SignDemoPlayer — descarga bajo demanda y controles', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useDictionaryStore.setState({
      categorias: [],
      senas: [sampleSena],
      multimedia: sampleMedia,
      favorites: [],
      hydrated: true,
    });
    useSyncStore.setState({ isOnline: true });
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        wifi_only_downloads: true,
      },
      hydrated: true,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('descarga únicamente la pestaña activa y muestra pestañas declaradas de inmediato', async () => {
    const resolveSpy = jest
      .spyOn(dictionaryRepository, 'resolveMediaResource')
      .mockResolvedValue({ status: 'ready', uri: 'file:///cache/video.mp4' });
    jest
      .spyOn(dictionaryRepository, 'resolvePosterUri')
      .mockResolvedValue(null);

    let captured: ReturnType<typeof useSignDetail> | null = null;
    function Harness() {
      captured = useSignDetail('sena-a');
      return null;
    }

    const renderer = createRoot();
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <Harness />
        </ThemeProvider>,
      );
      await flush();
    });

    expect(captured!.mediaTabs).toHaveLength(2);
    expect(resolveSpy).toHaveBeenCalledTimes(1);
    expect(resolveSpy).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'm-vid-1' }),
      expect.objectContaining({ allowNetwork: true, wifiOnly: true }),
    );

    await act(async () => {
      renderer.unmount();
    });
  });

  test('respeta política solo Wi-Fi y permite anular manualmente con datos móviles', async () => {
    const resolveSpy = jest
      .spyOn(dictionaryRepository, 'resolveMediaResource')
      .mockResolvedValueOnce({
        status: 'wifi_blocked',
        uri: null,
        error: 'Solo con Wi-Fi está activo.',
      })
      .mockResolvedValueOnce({
        status: 'ready',
        uri: 'file:///cache/video.mp4',
      });
    jest
      .spyOn(dictionaryRepository, 'resolvePosterUri')
      .mockResolvedValue(null);

    let captured: ReturnType<typeof useSignDetail> | null = null;
    function Harness() {
      captured = useSignDetail('sena-a');
      return null;
    }

    const renderer = createRoot();
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <Harness />
        </ThemeProvider>,
      );
      await flush();
    });

    expect(captured!.mediaStatus).toBe('wifi_blocked');

    await act(async () => {
      captured!.allowCellularDownload();
      await flush();
    });

    expect(resolveSpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ id: 'm-vid-1' }),
      expect.objectContaining({ allowCellularOverride: true }),
    );
    expect(captured!.mediaStatus).toBe('ready');

    await act(async () => {
      renderer.unmount();
    });
  });

  test('SignDemoPlayer pausa al perder foco de pantalla y expone error con botón Reintentar', async () => {
    const play = jest.fn();
    const pause = jest.fn();
    const fakePlayer = {
      loop: true,
      muted: true,
      playbackRate: 1,
      status: 'readyToPlay',
      duration: 2,
      timeUpdateEventInterval: 0.25,
      play,
      pause,
      addListener: jest.fn(() => ({ remove: jest.fn() })),
    };

    const renderer = createRoot();
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <SignDemoPlayer
            sena={sampleSena}
            activeTab={{ id: 'm-vid-1', kind: 'video', label: 'Video 1', media: sampleMedia[0] }}
            resolvedUri="file:///cache/video.mp4"
            mediaStatus="ready"
            player={fakePlayer as never}
            isFullscreen={false}
            isScreenFocused={false}
            playbackSpeed={1.0}
            isPlaying={true}
            onTogglePlayPause={jest.fn()}
            onChangeSpeed={jest.fn()}
            onOpenFullscreen={jest.fn()}
          />
        </ThemeProvider>,
      );
      await flush();
    });

    expect(pause).toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();

    const onRetry = jest.fn();
    await act(async () => {
      renderer.render(
        <ThemeProvider tema="CLARO">
          <SignDemoPlayer
            sena={sampleSena}
            activeTab={{ id: 'm-vid-1', kind: 'video', label: 'Video 1', media: sampleMedia[0] }}
            resolvedUri={null}
            mediaStatus="error"
            mediaError="No se pudo cargar esta demostración."
            player={null}
            isFullscreen={false}
            isScreenFocused={true}
            playbackSpeed={1.0}
            isPlaying={false}
            onTogglePlayPause={jest.fn()}
            onChangeSpeed={jest.fn()}
            onOpenFullscreen={jest.fn()}
            onRetryMedia={onRetry}
          />
        </ThemeProvider>,
      );
      await flush();
    });

    const retryBtn = renderer.container.queryAll(
      (n) => n.props?.accessibilityLabel === 'Reintentar carga de demostración',
    )[0];
    expect(retryBtn).toBeDefined();
    const retryHandler = retryBtn?.props?.onPress ?? retryBtn?.props?.onClick;
    expect(typeof retryHandler).toBe('function');
    await act(async () => {
      (retryHandler as () => void)();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);

    await act(async () => {
      renderer.unmount();
    });
  });
});
