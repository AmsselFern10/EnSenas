import { MANAGUA_OFFSET_MS, MS_PER_DAY } from '@/core/constants';

/**
 * Utilidades de fecha calendario en zona America/Managua (UTC-6 fijo, sin horario de verano).
 * Replica exactamente la lógica de sesiones_practica.fecha_local y resumen_perfil() en PostgreSQL.
 */

export function toManaguaDateKey(input: Date | string | number = new Date()): string {
  const date = input instanceof Date ? input : new Date(input);
  const utcMs = date.getTime();
  if (Number.isNaN(utcMs)) {
    throw new Error('Fecha inválida al calcular fecha_local en America/Managua.');
  }
  const shifted = new Date(utcMs - MANAGUA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const CALENDAR_DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function parseCalendarDateKey(raw: unknown): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!CALENDAR_DATE_KEY_PATTERN.test(trimmed)) return null;
  const [year, month, day] = trimmed.split('-').map(Number);
  const utcMs = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(utcMs)) return null;
  const parsed = new Date(utcMs);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(utcMs / MS_PER_DAY);
}

function dateKeyToDayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
}

/**
 * Deriva una clave calendario `YYYY-MM-DD` en America/Managua (UTC-6 fijo)
 * desde `ocurrio_en`. Si falta o es inválida, usa la hora actual también en
 * America/Managua. Nunca lanza excepciones.
 */
export function resolveManaguaDateKey(
  input?: Date | string | number | null,
  fallbackNow: Date | string | number = new Date(),
): string {
  if (input !== null && input !== undefined) {
    try {
      if (typeof input === 'string') {
        const trimmed = input.trim();
        if (trimmed.length > 0) {
          const parsed = new Date(trimmed);
          if (!Number.isNaN(parsed.getTime())) {
            return toManaguaDateKey(parsed);
          }
        }
      } else if (typeof input === 'number') {
        if (Number.isFinite(input)) {
          return toManaguaDateKey(new Date(input));
        }
      } else if (input instanceof Date) {
        if (!Number.isNaN(input.getTime())) {
          return toManaguaDateKey(input);
        }
      }
    } catch {
      // Cae al respaldo seguro de hora actual en America/Managua
    }
  }

  try {
    return toManaguaDateKey(fallbackNow);
  } catch {
    return toManaguaDateKey(new Date());
  }
}

/**
 * Diferencia determinista de días calendario (`to - from`) entre dos claves
 * `YYYY-MM-DD`, sin depender de zona horaria local ni horario de verano.
 */
export function diffCalendarDays(
  fromDateKey: string,
  toDateKey: string,
): number | null {
  const fromDay = parseCalendarDateKey(fromDateKey);
  const toDay = parseCalendarDateKey(toDateKey);
  if (fromDay === null || toDay === null) return null;
  return toDay - fromDay;
}

export interface StreakState {
  rachaActual: number;
  rachaMaxima: number;
  ultimaFechaLocal: string | null;
}

export type StreakUpdateReason =
  | 'PRIMERA'
  | 'MISMO_DIA'
  | 'CONSECUTIVO'
  | 'REINICIO'
  | 'FECHA_ANTERIOR'
  | 'INVALIDA';

export interface StreakUpdateResult extends StreakState {
  diffDias: number | null;
  motivo: StreakUpdateReason;
}

/**
 * Reglas deterministas de racha diaria local (America/Managua, UTC-6):
 * - Sin registro previo: inicia en 1.
 * - Mismo día: no incrementa ni duplica.
 * - Día consecutivo exacto: incrementa en 1.
 * - Hueco de 2+ días: reinicia en 1 conservando la racha máxima.
 * - Fecha antigua/fuera de orden: no corrompe ni retrocede el estado.
 */
export function computeStreakUpdate(
  state: StreakState,
  nuevaFechaLocal: string,
): StreakUpdateResult {
  const safeActualRaw =
    state && typeof state.rachaActual === 'number' && Number.isFinite(state.rachaActual)
      ? Math.max(0, Math.floor(state.rachaActual))
      : 0;
  const safeMaxRaw =
    state && typeof state.rachaMaxima === 'number' && Number.isFinite(state.rachaMaxima)
      ? Math.max(0, Math.floor(state.rachaMaxima))
      : 0;
  const safeActualBase = safeActualRaw;
  const safeMaxBase = Math.max(safeMaxRaw, safeActualBase);

  const previousKey =
    state && typeof state.ultimaFechaLocal === 'string'
      ? state.ultimaFechaLocal.trim()
      : null;
  const previousDay =
    previousKey !== null ? parseCalendarDateKey(previousKey) : null;
  const nuevaKey =
    typeof nuevaFechaLocal === 'string' ? nuevaFechaLocal.trim() : '';
  const nuevaDay = parseCalendarDateKey(nuevaKey);

  if (nuevaDay === null) {
    return {
      rachaActual: safeActualBase,
      rachaMaxima: safeMaxBase,
      ultimaFechaLocal: previousDay !== null ? previousKey : null,
      diffDias: null,
      motivo: 'INVALIDA',
    };
  }

  if (previousDay === null) {
    return {
      rachaActual: 1,
      rachaMaxima: Math.max(safeMaxBase, 1),
      ultimaFechaLocal: nuevaKey,
      diffDias: null,
      motivo: 'PRIMERA',
    };
  }

  const diffDias = nuevaDay - previousDay;

  if (diffDias === 0) {
    const rachaActual = Math.max(1, safeActualBase);
    return {
      rachaActual,
      rachaMaxima: Math.max(safeMaxBase, rachaActual),
      ultimaFechaLocal: previousKey,
      diffDias,
      motivo: 'MISMO_DIA',
    };
  }

  if (diffDias === 1) {
    const rachaActual = safeActualBase + 1;
    return {
      rachaActual,
      rachaMaxima: Math.max(safeMaxBase, rachaActual),
      ultimaFechaLocal: nuevaKey,
      diffDias,
      motivo: 'CONSECUTIVO',
    };
  }

  if (diffDias > 1) {
    return {
      rachaActual: 1,
      rachaMaxima: Math.max(safeMaxBase, 1),
      ultimaFechaLocal: nuevaKey,
      diffDias,
      motivo: 'REINICIO',
    };
  }

  // Fecha antigua o fuera de orden: preserva intacta la racha vigente
  return {
    rachaActual: safeActualBase,
    rachaMaxima: safeMaxBase,
    ultimaFechaLocal: previousKey,
    diffDias,
    motivo: 'FECHA_ANTERIOR',
  };
}

/**
 * Calcula la racha activa vigente con el algoritmo gaps-and-islands de resumen_perfil():
 * cuenta días calendario consecutivos terminando hoy o ayer (hora de Nicaragua UTC-6).
 */
export function computeStreakFromDates(
  dateKeys: readonly string[],
  referenceNow: Date | string | number = new Date(),
): number {
  if (dateKeys.length === 0) return 0;

  const uniqueDays = Array.from(new Set(dateKeys))
    .map(dateKeyToDayNumber)
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);

  if (uniqueDays.length === 0) return 0;

  const todayNumber = dateKeyToDayNumber(toManaguaDateKey(referenceNow));
  const lastDay = uniqueDays[uniqueDays.length - 1];

  // Si la última práctica fue anterior a ayer, la racha vigente es 0.
  if (lastDay < todayNumber - 1) {
    return 0;
  }

  let streak = 1;
  for (let i = uniqueDays.length - 2; i >= 0; i -= 1) {
    if (uniqueDays[i + 1] - uniqueDays[i] === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Índice determinista diario para "Seña del día" sin internet.
 */
export function getDailySignIndex(
  totalSigns: number,
  referenceNow: Date | string | number = new Date(),
): number {
  if (totalSigns <= 0) return -1;
  const dayNum = dateKeyToDayNumber(toManaguaDateKey(referenceNow));
  return Math.abs(dayNum) % totalSigns;
}
