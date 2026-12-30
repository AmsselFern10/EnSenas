import { diffCalendarDays, resolveManaguaDateKey } from '@/utils/dates';

export type StreakStatusKey = 'activa_hoy' | 'en_marcha' | 'apagada';

export type StreakImageFileName =
  | 'Racha_Activa.webp'
  | 'Racha_Normal.webp'
  | 'Racha_Apagada.webp';

export interface ResolveStreakStatusInput {
  rachaActual: number;
  rachaMaxima?: number;
  ultimaFechaLocal?: string | null;
  practiceDates?: readonly string[];
  referenceNow?: Date | string | number;
}

export interface StreakStatusInfo {
  status: StreakStatusKey;
  imageFileName: StreakImageFileName;
  imageAlt: string;
  actual: number;
  maxima: number;
  todayKey: string;
  lastPracticeDateKey: string | null;
  daysSinceLastPractice: number | null;
  practicedToday: boolean;
  title: string;
  message: string;
  recommendation: string;
  actionLabel: string;
}

const STREAK_IMAGE_BY_STATUS: Record<StreakStatusKey, StreakImageFileName> = {
  activa_hoy: 'Racha_Activa.webp',
  en_marcha: 'Racha_Normal.webp',
  apagada: 'Racha_Apagada.webp',
};

const STREAK_IMAGE_ALT_BY_STATUS: Record<StreakStatusKey, string> = {
  activa_hoy: 'Ilustración de la racha activa de hoy',
  en_marcha: 'Ilustración de la racha en marcha',
  apagada: 'Ilustración de la racha en pausa',
};

function toSafeCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : 0;
}

function isValidDateKey(value: unknown, todayKey: string): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    diffCalendarDays(value.trim(), todayKey) !== null
  );
}

function daysLabel(days: number): string {
  return `${days} ${days === 1 ? 'día' : 'días'}`;
}

/**
 * Determina el estado visual y el mensaje formativo de la racha según la fecha
 * real en America/Managua (UTC-6):
 * - `activa_hoy` -> Racha_Activa.webp (racha > 0 y práctica registrada hoy)
 * - `en_marcha` -> Racha_Normal.webp (racha > 0 pendiente de practicar hoy o primer paso)
 * - `apagada` -> Racha_Apagada.webp (racha en 0 o interrumpida por un hueco > 1 día)
 */
export function resolveStreakStatus(
  input: ResolveStreakStatusInput,
): StreakStatusInfo {
  const todayKey = resolveManaguaDateKey(input.referenceNow);
  const actual = toSafeCount(input.rachaActual);
  const maxima = Math.max(toSafeCount(input.rachaMaxima), actual);

  const rawDates = Array.isArray(input.practiceDates) ? input.practiceDates : [];
  const validDates = Array.from(
    new Set(
      rawDates.filter(
        (date): date is string =>
          typeof date === 'string' && isValidDateKey(date, todayKey),
      ),
    ),
  )
    .map((date) => date.trim())
    .sort();

  const lastFromState = isValidDateKey(input.ultimaFechaLocal, todayKey)
    ? input.ultimaFechaLocal.trim()
    : null;
  const lastFromDates =
    validDates.length > 0 ? validDates[validDates.length - 1] : null;
  const lastPracticeDateKey = lastFromState ?? lastFromDates;

  const practicedToday =
    (lastPracticeDateKey !== null && lastPracticeDateKey === todayKey) ||
    validDates.includes(todayKey);
  const daysSinceLastPractice =
    lastPracticeDateKey !== null
      ? diffCalendarDays(lastPracticeDateKey, todayKey)
      : null;

  let status: StreakStatusKey;
  if (actual <= 0) {
    status = 'apagada';
  } else if (practicedToday) {
    status = 'activa_hoy';
  } else if (daysSinceLastPractice !== null && daysSinceLastPractice > 1) {
    status = 'apagada';
  } else {
    status = 'en_marcha';
  }

  let title: string;
  let message: string;
  let recommendation: string;
  let actionLabel: string;

  if (status === 'activa_hoy') {
    title = actual === 1 ? 'Tu racha está activa hoy' : 'Racha activa hoy';
    message = `Ya practicaste hoy. Tu constancia de ${daysLabel(actual)} sigue encendida.`;
    recommendation =
      'Si quieres sumar un poco más, puedes hacer una ronda rápida de 3 preguntas o repasar las señas que tengas pendientes.';
    actionLabel = 'Seguir practicando';
  } else if (status === 'en_marcha') {
    if (actual === 1) {
      title = 'Tu primer paso sigue en marcha';
      message =
        'Ya diste tu primer paso con tu práctica anterior. Hoy todavía no registras una ronda.';
    } else {
      title = 'Tu racha sigue en marcha';
      message = `Llevas ${daysLabel(actual)} de constancia. Hoy todavía no completas tu práctica.`;
    }
    recommendation =
      'Una ronda rápida de 3 preguntas o repasar una seña pendiente te ayuda a mantener tu ritmo sin presión.';
    actionLabel = 'Hacer una ronda rápida';
  } else if (maxima === 0 && lastPracticeDateKey === null && validDates.length === 0) {
    title = 'Tu racha está lista para empezar';
    message =
      'Aún no registras días de práctica. Cada ronda cuenta y puedes empezar a tu ritmo.';
    recommendation =
      'Haz una ronda rápida de 3 preguntas para dar tu primer paso.';
    actionLabel = 'Empezar a practicar';
  } else {
    title = 'Tu racha está en pausa';
    message =
      'No pasa nada: retomar también es parte de aprender. Tu racha puede volver a encenderse cuando practiques hoy.';
    recommendation =
      'Una ronda rápida de 3 preguntas o repasar una seña pendiente te ayuda a retomar el ritmo.';
    actionLabel = 'Retomar la práctica';
  }

  return {
    status,
    imageFileName: STREAK_IMAGE_BY_STATUS[status],
    imageAlt: STREAK_IMAGE_ALT_BY_STATUS[status],
    actual: status === 'apagada' ? 0 : actual,
    maxima,
    todayKey,
    lastPracticeDateKey,
    daysSinceLastPractice,
    practicedToday,
    title,
    message,
    recommendation,
    actionLabel,
  };
}
