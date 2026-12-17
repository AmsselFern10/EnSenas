import React, { useCallback, useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, PuzzlePiece } from 'phosphor-react-native';
import { useDictionaryStore } from '@/store/useDictionaryStore';
import { CurvedHeader } from '@/ui/components/CurvedHeader';
import { IconButton } from '@/ui/components/IconButton';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  getDifficultyOption,
  getMinigameDefinition,
  parseGameRouteParams,
} from '../utils/preGameConfig';

export interface GamePlaceholderScreenProps {
  rawParams: {
    gameMode?: string;
    filterScope?: string;
    categoryId?: string;
    questionCount?: string;
    difficulty?: string;
    withTimer?: string;
    fillWithAll?: string;
  };
}

/**
 * Placeholder temporal limpio para `app/practice/game.tsx` en el Paso 6.1.
 * Valida y muestra el resumen de configuración elegido en 2.1 Pre-Partida
 * (incluyendo dificultad local y segundos si el temporizador está activo).
 * Se reemplazará por la pantalla 2.2 Juego Activo en el Paso 6.2.
 */
export function GamePlaceholderScreen({ rawParams }: GamePlaceholderScreenProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();
  const categorias = useDictionaryStore((s) => s.categorias);
  const hydrated = useDictionaryStore((s) => s.hydrated);
  const hydrateCatalog = useDictionaryStore((s) => s.hydrateCatalog);

  useEffect(() => {
    if (!hydrated) {
      void hydrateCatalog().catch(() => {});
    }
  }, [hydrateCatalog, hydrated]);

  const config = useMemo(() => parseGameRouteParams(rawParams), [rawParams]);
  const definition = useMemo(
    () => getMinigameDefinition(config.gameMode),
    [config.gameMode],
  );
  const difficultyMeta = useMemo(
    () => getDifficultyOption(config.difficulty),
    [config.difficulty],
  );

  const scopeLabel = useMemo(() => {
    if (config.filterScope === 'FAVORITES') {
      return config.fillWithAll
        ? 'Favoritas (completado con todas)'
        : 'Solo favoritas';
    }
    if (config.filterScope === 'CATEGORY' && config.categoryId) {
      const cat = categorias.find((c) => c.id === config.categoryId);
      const base = cat?.nombre ?? 'Categoría seleccionada';
      return config.fillWithAll ? `${base} (completado con todas)` : base;
    }
    return 'Todas las categorías';
  }, [categorias, config.categoryId, config.fillWithAll, config.filterScope]);

  const timerLabel = config.withTimer
    ? `Activo (${config.timerSeconds} s por pregunta)`
    : 'Desactivado (sin reloj)';

  const handleBackToHub = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/practice');
    }
  }, []);

  const summaryRows = [
    { label: 'Minijuego', value: definition.title },
    { label: 'Contenido', value: scopeLabel },
    { label: 'Dificultad', value: difficultyMeta.label },
    { label: 'Preguntas', value: `${config.questionCount} preguntas` },
    { label: 'Temporizador', value: timerLabel },
  ];

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: colors.background }]}
      edges={['bottom', 'left', 'right']}
    >
      <StatusBar style="light" />

      <CurvedHeader radius="inner">
        <View style={styles.headerRow}>
          <IconButton
            accessibilityLabel="Volver a Practicar"
            onPress={handleBackToHub}
            style={styles.backBtn}
          >
            <ArrowLeft size={24} color={colors.onHeader} weight="bold" />
          </IconButton>

          <View style={styles.headerText}>
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={[
                styles.headerTitle,
                {
                  color: colors.onHeader,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Onboarding, 'h1'),
                },
              ]}
            >
              {definition.title}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.headerSubtitle,
                {
                  color: colors.headerSubtleText,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              Configuración de ronda preparada
            </Text>
          </View>
        </View>
      </CurvedHeader>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.body}>
          <View
            style={[
              styles.heroBadgeCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
              <PuzzlePiece size={28} color={colors.primary} weight="duotone" />
            </View>
            <Text
              style={[
                styles.heroTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.topbar, 'topbar'),
                },
              ]}
            >
              Ronda configurada correctamente
            </Text>
            <Text
              style={[
                styles.heroSubtitle,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                },
              ]}
            >
              Los tableros interactivos de los 6 minijuegos se integran en el siguiente paso (Paso 6.2).
            </Text>
          </View>

          <View
            style={[
              styles.summaryCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth,
              },
            ]}
          >
            {summaryRows.map((row, idx) => (
              <View
                key={row.label}
                style={[
                  styles.summaryRow,
                  idx < summaryRows.length - 1 && {
                    borderBottomColor: colors.border,
                    borderBottomWidth: borderWidth,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.summaryLabel,
                    {
                      color: colors.textSecondary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                    },
                  ]}
                >
                  {row.label}
                </Text>
                <Text
                  style={[
                    styles.summaryValue,
                    {
                      color: colors.textPrimary,
                      fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                    },
                  ]}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>

          <MultichannelFeedback
            tone="info"
            message="Este resumen valida el contrato de navegación hacia 2.2 Juego Activo manteniendo funcionamiento 100 % offline."
          />

          <PrimaryButton label="Volver a Practicar" onPress={handleBackToHub} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerRow: {
    minHeight: TOUCH_TARGET.minSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  backBtn: {
    marginLeft: -SPACING.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  headerTitle: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.hero,
  },
  headerSubtitle: {
    fontFamily: FONT_FAMILY.medium,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: SPACING.xxl,
  },
  body: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
    gap: SPACING.lg,
  },
  heroBadgeCard: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.sm,
  },
  iconCircle: {
    width: 56,
    height: 56,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTitle: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  heroSubtitle: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.body,
  },
  summaryCard: {
    borderRadius: RADII.cardLarge,
    overflow: 'hidden',
  },
  summaryRow: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  summaryLabel: {
    fontFamily: FONT_FAMILY.medium,
  },
  summaryValue: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
});
