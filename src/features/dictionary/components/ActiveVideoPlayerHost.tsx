import React from 'react';
import { type VideoPlayer, useVideoPlayer } from 'expo-video';

export interface ActiveVideoPlayerHostProps {
  videoUri: string;
  loop?: boolean;
  muted?: boolean;
  children: (player: VideoPlayer) => React.ReactNode;
}

/**
 * Monta la instancia nativa de VideoPlayer únicamente cuando existe un video
 * listo, garantizando liberación automática de memoria al cambiar o desmontar.
 */
export function ActiveVideoPlayerHost({
  videoUri,
  loop = true,
  muted = true,
  children,
}: ActiveVideoPlayerHostProps) {
  const player = useVideoPlayer(videoUri, (instance) => {
    instance.loop = loop;
    instance.muted = muted;
  });

  return <>{children(player)}</>;
}
