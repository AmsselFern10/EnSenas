import { PRACTICE_RULES } from '@/core/constants';
import type { LocalPracticeStats } from '@/data/repositories/practiceRepository';
import { computeStreakFromDates } from '@/utils/dates';
import { normalizeAlias, validateAlias } from '@/utils/aliasText';
import { MAX_LRU_CACHE_BYTES } from '@/data/local/lruVideoCache';

export interface ProfileMetrics {
  masteredSigns: number;
  streakDays: number;
  totalSeconds: number;
}

export interface StorageUsageSummary {
  usedBytes: number;
  maxBytes: number;
  ratio: number;
  percent: number;
  usedLabel: string;
  maxLabel: string;
}

function safeNonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : 0;
}

/**
 * Calcula localmente las 3 métricas reales de Perfil:
 * señas dominadas, días seguidos (America/Managua) y tiempo dedicado.
 */
export function computeLocalProfileMetrics(
  stats: Partial<LocalPracticeStats> | null | undefined,
  referenceNow: Date | string | number = new Date(),
  activeSenaIds?: ReadonlySet<string> | readonly string[] | null,
): ProfileMetrics {
  const signStats =
    stats && stats.signStats && typeof stats.signStats === 'object'
      ? stats.signStats
      : {};
  const allowedIds =
    activeSenaIds === undefined || activeSenaIds === null
      ? null
      : activeSenaIds instanceof Set
        ? activeSenaIds
        : new Set(activeSenaIds);
  const practicedSigns = Object.entries(signStats)
    .filter(([senaId]) => allowedIds === null || allowedIds.has(senaId))
    .filter(([, entry]) => {
      const aciertosCamara =
        entry &&
        typeof entry.aciertosCamara === 'number' &&
        Number.isFinite(entry.aciertosCamara)
          ? entry.aciertosCamara
          : 0;
      return aciertosCamara >= 1;
    }).length;

  const practiceDates =
    stats && Array.isArray(stats.practiceDates) ? stats.practiceDates : [];
  let streakDays = 0;
  try {
    streakDays = computeStreakFromDates(practiceDates, referenceNow);
  } catch {
    streakDays = 0;
  }
  if (streakDays === 0 && practiceDates.length === 0 && stats) {
    const storedStreak = safeNonNegativeInt(stats.rachaActual);
    streakDays = storedStreak;
  }

  return {
    masteredSigns: practicedSigns,
    streakDays,
    totalSeconds: safeNonNegativeInt(stats?.totalSeconds),
  };
}

export function formatDedicatedTime(totalSeconds: number): string {
  const seconds = safeNonNegativeInt(totalSeconds);
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return minutes > 0 ? `${hours} h ${minutes} min` : `${hours} h`;
}

export interface AliasValidationResult {
  normalized: string;
  error: string | null;
  isValid: boolean;
}

/**
 * Valida el alias con el rango real de la base de datos (2 a 40 caracteres)
 * reutilizando la validación de autenticación.
 */
export function validateProfileAlias(raw: string): AliasValidationResult {
  const normalized = normalizeAlias(typeof raw === 'string' ? raw : '');
  const error = validateAlias(normalized);
  return {
    normalized,
    error,
    isValid: error === null,
  };
}

export function getAvatarInitials(alias: string | null | undefined): string {
  const clean = typeof alias === 'string' ? alias.trim() : '';
  if (!clean) return 'A';
  const words = clean.split(/\s+/).filter((word) => word.length > 0);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return words[0].slice(0, 2).toUpperCase();
}

export function formatMegabytes(bytes: number): string {
  const safeBytes = safeNonNegativeInt(bytes);
  if (safeBytes === 0) return '0 MB';
  const megabytes = safeBytes / (1024 * 1024);
  if (megabytes >= 10) return `${Math.round(megabytes)} MB`;
  return `${Math.round(megabytes * 10) / 10} MB`;
}

export function buildStorageUsageSummary(
  usedBytesInput: number,
  maxBytesInput: number = MAX_LRU_CACHE_BYTES,
): StorageUsageSummary {
  const maxBytes =
    typeof maxBytesInput === 'number' &&
    Number.isFinite(maxBytesInput) &&
    maxBytesInput > 0
      ? Math.floor(maxBytesInput)
      : MAX_LRU_CACHE_BYTES;
  const usedBytes = Math.min(safeNonNegativeInt(usedBytesInput), maxBytes);
  const ratio = maxBytes > 0 ? usedBytes / maxBytes : 0;
  const percent = Math.round(ratio * 100);
  return {
    usedBytes,
    maxBytes,
    ratio,
    percent,
    usedLabel: formatMegabytes(usedBytes),
    maxLabel: formatMegabytes(maxBytes),
  };
}
