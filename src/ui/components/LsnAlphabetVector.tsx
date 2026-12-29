import React, { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Sena } from '@/data/supabase/types';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { normalizeSearchText } from '@/utils/text';
import vectorsJson from '@/ui/vectors/lsnAlphabetVectors.json';

export const LSN_ALPHABET_KEYS = [
  'A',
  'B',
  'C',
  'CH',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'LL',
  'M',
  'N',
  'Ñ',
  'O',
  'P',
  'Q',
  'R',
  'RR',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z',
] as const;

export type LsnAlphabetKey = (typeof LSN_ALPHABET_KEYS)[number];

export const LSN_DYNAMIC_LETTERS: ReadonlySet<LsnAlphabetKey> = new Set([
  'CH',
  'J',
  'LL',
  'Ñ',
  'RR',
  'S',
  'X',
  'Z',
]);

interface VectorDefinition {
  viewBox: string;
  dynamic: boolean;
  paths: readonly string[];
  arrowPaths: readonly string[];
}

const VECTORS_BY_KEY = vectorsJson as Record<string, VectorDefinition>;
const VALID_KEYS_SET: ReadonlySet<string> = new Set(LSN_ALPHABET_KEYS);

const ENYE_PLACEHOLDER = 'QENYEQ';

function normalizeTokenRaw(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const preserved = trimmed
    .replace(/ñ/g, ENYE_PLACEHOLDER)
    .replace(/Ñ/g, ENYE_PLACEHOLDER);
  return preserved
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(new RegExp(ENYE_PLACEHOLDER, 'g'), 'Ñ')
    .replace(/[^A-ZÑ]/g, '');
}

/**
 * Indica si existe un vector validado del alfabeto LSN para el token dado.
 */
export function hasLsnAlphabetVector(token: string | null | undefined): token is LsnAlphabetKey {
  if (typeof token !== 'string') return false;
  const upper = token.trim().toUpperCase();
  return VALID_KEYS_SET.has(upper) && Boolean(VECTORS_BY_KEY[upper]);
}

/**
 * Indica si una grafía del alfabeto LSN es dinámica (posee flechas de movimiento).
 */
export function isLsnDynamicLetter(token: string | null | undefined): boolean {
  if (!hasLsnAlphabetVector(token)) return false;
  return Boolean(VECTORS_BY_KEY[token.trim().toUpperCase()]?.dynamic);
}

/**
 * Reconoce el token del alfabeto LSN (`A..Z`, `CH`, `LL`, `RR`, `Ñ`) a partir de una seña
 * del catálogo (soportando `LETRA ENE`, `Letra Ñ (Eñe)`, `LETRA CH`, `LETRA LL`, `LETRA RR`, etc.).
 */
export function resolveLsnAlphabetTokenFromSign(
  sena: Pick<Sena, 'glosa' | 'nombre_comun'> | null | undefined,
): LsnAlphabetKey | null {
  if (!sena) return null;

  const candidates = [sena.glosa, sena.nombre_comun];
  for (const rawCandidate of candidates) {
    if (typeof rawCandidate !== 'string') continue;
    const trimmed = rawCandidate.trim();
    if (!trimmed) continue;

    // Caso explícito: "LETRA ENE", "Letra Ñ (Eñe)", "ENE", "Ñ" (nunca coincidir subcadena dentro de "NIÑO")
    const lowerPlain = normalizeSearchText(trimmed);
    const withoutParen = trimmed.replace(/\([^)]*\)/g, ' ').trim();
    const stripped = withoutParen.replace(/^letra\s+/i, '').trim();
    if (
      lowerPlain === 'letra ene' ||
      lowerPlain === 'letra n ene' ||
      lowerPlain === 'ene' ||
      stripped === 'ñ' ||
      stripped === 'Ñ'
    ) {
      return 'Ñ';
    }

    const normalized = normalizeTokenRaw(stripped);
    if (hasLsnAlphabetVector(normalized)) {
      return normalized;
    }

    const rawNorm = normalizeTokenRaw(withoutParen);
    if (rawNorm.length <= 2 && hasLsnAlphabetVector(rawNorm)) {
      return rawNorm;
    }
  }

  return null;
}

export interface LsnAlphabetVectorProps {
  token: LsnAlphabetKey;
  size?: number;
  handColor?: string;
  arrowColor?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Renderizador vectorial offline-first (0 ms) del alfabeto dactilológico validado de LSN.
 * - Trazos de la mano adaptan automáticamente a Claro, Oscuro y Alto Contraste.
 * - Flechas de movimiento de las 8 letras dinámicas (`CH`, `J`, `LL`, `Ñ`, `RR`, `S`, `X`, `Z`)
 *   se resaltan con el primario oficial para máxima legibilidad.
 */
export const LsnAlphabetVector = memo(function LsnAlphabetVector({
  token,
  size = 88,
  handColor,
  arrowColor,
  accessibilityLabel,
  style,
}: LsnAlphabetVectorProps) {
  const { colors } = useAppTheme();
  const key = token.toUpperCase();
  const def = VECTORS_BY_KEY[key];

  if (!def) {
    return null;
  }

  const resolvedHandColor = handColor ?? colors.textPrimary;
  const resolvedArrowColor = arrowColor ?? colors.primary;

  return (
    <View
      accessible={Boolean(accessibilityLabel)}
      accessibilityRole={accessibilityLabel ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.container,
        { width: size, height: size },
        style,
      ]}
    >
      <Svg
        width={size}
        height={size}
        viewBox={def.viewBox}
        preserveAspectRatio="xMidYMid meet"
      >
        {def.paths.map((d, idx) => (
          <Path
            key={`${key}-h-${idx}`}
            d={d}
            fill={resolvedHandColor}
            fillRule="nonzero"
          />
        ))}
        {def.arrowPaths.map((d, idx) => (
          <Path
            key={`${key}-a-${idx}`}
            d={d}
            fill={resolvedArrowColor}
            fillRule="nonzero"
          />
        ))}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
