import type { TargetGuidance } from '@/ai/targetSignSession';
import { canonGlosa } from '@/ai/lsnGeometry';

/**
 * Consejos de ejecución y desambiguación por seña. Basados en los verificadores
 * geométricos del motor LSN (conteo de dedos, trayectoria, estado del pulgar).
 * La descripción oficial de la seña proviene del catálogo
 * (`configuracion_mano`, `punto_articulacion`, `orientacion_palma`,
 * `movimiento_trazo`); estos textos son apoyo breve, no un diagnóstico.
 */

interface GuidanceEntry {
  tip: string;
  dynamic?: boolean;
}

const GUIDANCE: Readonly<Record<string, GuidanceEntry>> = {
  M: { tip: 'Mano hacia abajo con tres dedos (índice, medio y anular) extendidos y quieta.' },
  N: { tip: 'Mano hacia abajo con dos dedos (índice y medio) extendidos y quieta.' },
  Ñ: {
    tip: 'Como la N, pero oscilando la muñeca de lado a lado (movimiento lateral claro).',
    dynamic: true,
  },
  P: { tip: 'Índice y medio hacia abajo con el pulgar entre ambos.' },
  Q: { tip: 'Índice y pulgar hacia abajo, con el dedo medio claramente doblado.' },
  Z: {
    tip: 'Traza una «Z» en el aire con el índice: zigzag con cambios de dirección marcados.',
    dynamic: true,
  },
  J: { tip: 'Meñique con pulgar flexionado, dibujando una curva descendente.', dynamic: true },
  I: { tip: 'Meñique arriba con el pulgar flexionado y la mano quieta.' },
  Y: { tip: 'Meñique y pulgar abiertos (pulgar separado) y la mano quieta.' },
  U: { tip: 'Índice y medio rectos y pegados entre sí.' },
  V: { tip: 'Índice y medio rectos y separados en «V».' },
  T: { tip: 'Cuida la posición del pulgar respecto a índice y medio; mano firme.' },
  R: { tip: 'Índice y medio cruzados, mano quieta.' },
  RR: { tip: 'Como la R, con desplazamiento lateral sostenido.', dynamic: true },
  K: { tip: 'Mantén la postura firme y quieta; compárala con la referencia.' },
  X: { tip: 'Índice en gancho: repliega la punta hacia la palma.', dynamic: true },
  CH: { tip: 'Haz el trazo completo de la seña y pausa un instante al final.', dynamic: true },
  LL: { tip: 'Haz el trazo completo de la seña y pausa un instante al final.', dynamic: true },
  '100': { tip: 'Parte de «1» y abre la mano en forma de «C»; no cierres como en «10».', dynamic: true },
  '10': { tip: 'Parte de «1» y cierra con el giro característico del «10».', dynamic: true },
  '1000': { tip: 'Mano base abierta (palma hacia la otra mano) y un toque de la otra mano sobre ella.', dynamic: true },
  '1000000': { tip: 'Igual que 1000 pero con dos toques seguidos sobre la palma.', dynamic: true },
};

const PAIR_TIPS: Readonly<Record<string, string>> = {
  'M|N': 'M lleva tres dedos hacia abajo y N solo dos.',
  'M|Ñ': 'M lleva tres dedos hacia abajo; Ñ son dos dedos con oscilación de muñeca.',
  'N|Ñ': 'N es estática; Ñ requiere oscilar la muñeca de lado a lado.',
  'P|Q': 'En P el pulgar va entre índice y medio; en Q el medio queda doblado.',
  'Q|M': 'En Q solo índice y pulgar apuntan abajo; en M van tres dedos.',
  'N|Q': 'En Q el medio queda claramente doblado; en N van dos dedos extendidos.',
  'Q|Z': 'Q es estática con la mano hacia abajo; Z exige el trazo en zigzag.',
  'K|Z': 'Z requiere el trazo en zigzag; K se hace quieta.',
  'I|J': 'I es estática; J exige la curva descendente del meñique.',
  'I|Y': 'En I el pulgar va flexionado; en Y queda separado.',
  'J|Y': 'Y es estática con pulgar abierto; J necesita el trazo descendente.',
  'U|V': 'U lleva índice y medio pegados; V los lleva separados.',
  'T|U': 'Revisa el pulgar: en T cambia su ubicación respecto a U.',
  'T|V': 'Revisa el pulgar y la separación entre índice y medio.',
  'R|RR': 'RR añade un desplazamiento lateral sostenido; R es estática.',
  'CH|X': 'X replega el índice en gancho; CH tiene su propio trazo.',
};

function pairKey(a: string, b: string): string[] {
  return [`${a}|${b}`, `${b}|${a}`];
}

export function getTargetGuidance(
  targetGlosa: string,
  isDynamicFromModel: boolean,
): TargetGuidance {
  const target = canonGlosa(targetGlosa);
  const entry = GUIDANCE[target];
  const isDynamic = entry?.dynamic ?? isDynamicFromModel;
  const generalTip =
    entry?.tip ??
    (isDynamic
      ? 'Haz el movimiento completo y pausa un instante al terminar.'
      : 'Mantén la postura firme y quieta alrededor de medio segundo.');

  return {
    isDynamic: isDynamicFromModel || Boolean(entry?.dynamic),
    generalTip,
    confusionTip: (other: string) => {
      const o = canonGlosa(other);
      for (const key of pairKey(target, o)) {
        const tip = PAIR_TIPS[key];
        if (tip) return tip;
      }
      return `Compara tu mano con la referencia de «${target}» y mantén la postura firme.`;
    },
  };
}
