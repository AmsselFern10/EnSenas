import type { AudioPlayer } from 'expo-audio';

export type AppSoundCue = 'tap' | 'success';

const TAP_SOUND = require('../../assets/audio/tap.wav') as number;
const SUCCESS_SOUND = require('../../assets/audio/success.wav') as number;

const soundPlayers: Partial<Record<AppSoundCue, AudioPlayer>> = {};
let audioModulePromise: Promise<typeof import('expo-audio') | null> | null =
  null;

function loadAudioModule(): Promise<typeof import('expo-audio') | null> {
  if (!audioModulePromise) {
    audioModulePromise = import('expo-audio').catch(() => null);
  }
  return audioModulePromise;
}

/**
 * Reproduce tonos cortos locales (sin red) solo cuando `sound_effects_enabled`
 * está activo. Es tolerante a entornos sin audio nativo (Jest / web).
 */
export async function playAppSound(
  cue: AppSoundCue,
  enabled = false,
): Promise<void> {
  if (!enabled) return;
  try {
    const audioModule = await loadAudioModule();
    if (!audioModule || typeof audioModule.createAudioPlayer !== 'function') {
      return;
    }
    let player = soundPlayers[cue];
    if (!player) {
      player = audioModule.createAudioPlayer(
        cue === 'success' ? SUCCESS_SOUND : TAP_SOUND,
      );
      soundPlayers[cue] = player;
    }
    try {
      await player.seekTo(0);
    } catch {
      // El reproductor puede aún estar cargando; play() reintenta al inicio.
    }
    player.play();
  } catch {
    // Sonido opcional: nunca debe interrumpir la interacción del usuario.
  }
}
