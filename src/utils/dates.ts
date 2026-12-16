/**
 * Utilidades de fecha calendario en zona America/Managua (UTC-6 fijo, sin horario de verano).
 * Replica exactamente la lógica de sesiones_practica.fecha_local y resumen_perfil() en PostgreSQL.
 */

const MANAGUA_OFFSET_MS = 6 * 60 * 60 * 1000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

function dateKeyToDayNumber(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY);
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
