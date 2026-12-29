import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { Categoria, MultimediaSena } from '@/data/supabase/types';

export interface GamePlaybackContextValue {
  /**
   * Cuando es true (modal de salida abierto, pantalla sin foco o en pausa),
   * cualquier reproductor multimedia dentro de la partida debe pausarse.
   */
  paused: boolean;
  /** True cuando un visor ampliado modal está abierto (pausa videos de fondo). */
  previewOpen?: boolean;
  /** Permite al visor ampliado pausar/reanudar los reproductores subyacentes. */
  setPreviewOpen?: (open: boolean) => void;
  /** Recursos multimedia inyectados por la pantalla contenedora. */
  multimedia?: readonly MultimediaSena[];
  /** Estado de red actual inyectado por la pantalla contenedora. */
  isOnline?: boolean;
  /** Preferencia de descargas solo por Wi-Fi inyectada por la pantalla contenedora. */
  wifiOnly?: boolean;
  /** Catálogo de categorías inyectado por la pantalla contenedora. */
  categorias?: readonly Categoria[];
}

const DEFAULT_PLAYBACK_VALUE: GamePlaybackContextValue = {
  paused: false,
  previewOpen: false,
};

const GamePlaybackContext = createContext<GamePlaybackContextValue>(
  DEFAULT_PLAYBACK_VALUE,
);

export interface GamePlaybackProviderProps {
  paused: boolean;
  multimedia?: readonly MultimediaSena[];
  isOnline?: boolean;
  wifiOnly?: boolean;
  categorias?: readonly Categoria[];
  children: React.ReactNode;
}

export function GamePlaybackProvider({
  paused,
  multimedia,
  isOnline,
  wifiOnly,
  categorias,
  children,
}: GamePlaybackProviderProps) {
  const [previewOpen, setPreviewOpenState] = useState(false);
  const setPreviewOpen = useCallback((open: boolean) => {
    setPreviewOpenState(open);
  }, []);

  const value = useMemo<GamePlaybackContextValue>(
    () => ({
      paused,
      previewOpen,
      setPreviewOpen,
      multimedia,
      isOnline,
      wifiOnly,
      categorias,
    }),
    [categorias, isOnline, multimedia, paused, previewOpen, setPreviewOpen, wifiOnly],
  );
  return (
    <GamePlaybackContext.Provider value={value}>
      {children}
    </GamePlaybackContext.Provider>
  );
}

export function useGamePlayback(): GamePlaybackContextValue {
  return useContext(GamePlaybackContext);
}
