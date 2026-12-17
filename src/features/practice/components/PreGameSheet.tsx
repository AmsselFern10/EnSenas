import React, { memo, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Star, Timer } from 'phosphor-react-native';
import type { Categoria, Sena } from '@/data/supabase/types';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MultichannelFeedback } from '@/ui/components/MultichannelFeedback';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { SegmentedControl, type SegmentedOption } from '@/ui/components/SegmentedControl';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  DEFAULT_GAME_DIFFICULTY,
  DEFAULT_QUESTION_COUNT,
  DIFFICULTY_OPTIONS,
  type GameDifficulty,
  type PracticeActivityMode,
  QUESTION_COUNT_OPTIONS,
  type QuestionCount,
} from '../constants/practiceModes';
import {
  buildGameRouteConfig,
  evaluatePreGamePool,
  type GameRouteConfig,
  getDifficultyOption,
  getMinigameDefinition,
  getTimerSecondsForDifficulty,
  type PreGameFilterScope,
} from '../utils/preGameConfig';

interface PreGameSheetProps {
  visible: boolean;
  mode: PracticeActivityMode | null;
  categorias: readonly Categoria[];
  senas: readonly Sena[];
  favorites: readonly string[];
  onClose: () => void;
  onStartGame: (config: GameRouteConfig) => void;
}

const DIFFICULTY_SEGMENTS: readonly SegmentedOption<GameDifficulty>[] =
  DIFFICULTY_OPTIONS.map((opt) => ({
    value: opt.value,
    label: opt.label,
  }));

/**
 * Hoja inferior 2.1 — Selector Pre-Partida con desplazamiento interno, pie fijo 52 dp,
 * filtros horizontales (Todas / Favoritas / 11 categorías), nivel de dificultad local
 * (Fácil | Medio | Difícil, default Medio), duración 5/10 y temporizador opcional en los 6 modos.
 */
export const PreGameSheet = memo(function PreGameSheet({
  visible,
  mode,
  categorias,
  senas,
  favorites,
  onClose,
  onStartGame,
}: PreGameSheetProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } = useAppTheme();

  const [filterScope, setFilterScope] = useState<PreGameFilterScope>('ALL');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    undefined,
  );
  const [difficulty, setDifficulty] = useState<GameDifficulty>(
    DEFAULT_GAME_DIFFICULTY,
  );
  const [questionCount, setQuestionCount] = useState<QuestionCount>(
    DEFAULT_QUESTION_COUNT,
  );
  const [withTimer, setWithTimer] = useState(false);
  const [fillWithAll, setFillWithAll] = useState(false);

  useEffect(() => {
    if (visible) {
      setFilterScope('ALL');
      setSelectedCategoryId(undefined);
      setDifficulty(DEFAULT_GAME_DIFFICULTY);
      setQuestionCount(DEFAULT_QUESTION_COUNT);
      setWithTimer(false);
      setFillWithAll(false);
    }
  }, [mode, visible]);

  const activeMode: PracticeActivityMode = mode ?? 'ADIVINA_SENA';
  const definition = useMemo(() => getMinigameDefinition(activeMode), [activeMode]);

  const evaluation = useMemo(
    () =>
      evaluatePreGamePool({
        mode: activeMode,
        difficulty,
        filterScope,
        categoryId: selectedCategoryId,
        senas,
        categorias,
        favorites,
      }),
    [activeMode, categorias, difficulty, favorites, filterScope, selectedCategoryId, senas],
  );

  const timerSeconds = getTimerSecondsForDifficulty(difficulty);
  const difficultyMeta = getDifficultyOption(difficulty);
  const canLaunch = !evaluation.isInsufficient || (fillWithAll && evaluation.canFillWithAll);

  const handleSelectScope = (
    nextScope: PreGameFilterScope,
    nextCategoryId?: string,
  ) => {
    triggerSelectionHaptic();
    setFilterScope(nextScope);
    setSelectedCategoryId(nextScope === 'CATEGORY' ? nextCategoryId : undefined);
    setFillWithAll(false);
  };

  const handleLaunch = () => {
    if (!canLaunch) return;
    const config = buildGameRouteConfig({
      gameMode: activeMode,
      filterScope,
      categoryId: selectedCategoryId,
      questionCount,
      difficulty,
      withTimer,
      fillWithAll: evaluation.isInsufficient && fillWithAll,
    });
    onStartGame(config);
  };

  return (
    <BottomSheetModal
      visible={visible && mode !== null}
      onClose={onClose}
      title={definition.title}
      footer={
        <PrimaryButton
          label="Jugar ronda rápida"
          disabled={!canLaunch}
          onPress={handleLaunch}
        />
      }
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollBody}
      >
        <Text
          style={[
            styles.modeDescription,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
            },
          ]}
        >
          {definition.subtitle}
        </Text>

        <View style={styles.block}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Contenido de la ronda
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: filterScope === 'ALL' }}
              onPress={() => handleSelectScope('ALL')}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor:
                    filterScope === 'ALL' ? colors.primarySoft : colors.background,
                  borderColor:
                    filterScope === 'ALL' ? colors.primary : colors.border,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.chipText,
                  {
                    color:
                      filterScope === 'ALL' ? colors.primary : colors.textSecondary,
                    fontFamily:
                      filterScope === 'ALL' ? FONT_FAMILY.bold : FONT_FAMILY.medium,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                Todas
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: filterScope === 'FAVORITES' }}
              onPress={() => handleSelectScope('FAVORITES')}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor:
                    filterScope === 'FAVORITES'
                      ? colors.warningSoft
                      : colors.background,
                  borderColor:
                    filterScope === 'FAVORITES' ? colors.warning : colors.border,
                  borderWidth,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <Star
                size={14}
                color={
                  filterScope === 'FAVORITES'
                    ? colors.warningText
                    : colors.warning
                }
                weight={
                  filterScope === 'FAVORITES' || favorites.length > 0
                    ? 'fill'
                    : 'regular'
                }
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.chipText,
                  {
                    color:
                      filterScope === 'FAVORITES'
                        ? colors.warningText
                        : colors.textSecondary,
                    fontFamily:
                      filterScope === 'FAVORITES'
                        ? FONT_FAMILY.bold
                        : FONT_FAMILY.medium,
                    fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                  },
                ]}
              >
                {`Favoritas (${favorites.length})`}
              </Text>
            </Pressable>

            {categorias.map((cat) => {
              const active =
                filterScope === 'CATEGORY' && selectedCategoryId === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => handleSelectScope('CATEGORY', cat.id)}
                  style={({ pressed }) => [
                    styles.chip,
                    {
                      backgroundColor: active
                        ? colors.secondarySoft
                        : colors.background,
                      borderColor: active ? colors.secondary : colors.border,
                      borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.chipText,
                      {
                        color: active ? colors.secondary : colors.textSecondary,
                        fontFamily: active
                          ? FONT_FAMILY.bold
                          : FONT_FAMILY.medium,
                        fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
                      },
                    ]}
                  >
                    {cat.nombre}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {evaluation.isInsufficient ? (
            <View style={styles.warningWrap}>
              <MultichannelFeedback
                tone={fillWithAll ? 'info' : 'warning'}
                message={
                  fillWithAll
                    ? `Se completará la ronda con señas de todas las categorías (${evaluation.allAvailableCount} disponibles).`
                    : `Este filtro tiene ${evaluation.availableCount} ${evaluation.availableCount === 1 ? 'seña' : 'señas'} y este modo necesita al menos ${evaluation.requiredCount}. Faltan ${evaluation.missingCount}.`
                }
              />
              {!fillWithAll ? (
                <View style={styles.insufficientActions}>
                  {evaluation.canFillWithAll ? (
                    <SecondaryButton
                      label="Completar con todas las categorías"
                      onPress={() => {
                        triggerSelectionHaptic();
                        setFillWithAll(true);
                      }}
                    />
                  ) : null}
                  <SecondaryButton
                    label="Cambiar filtro"
                    onPress={() => handleSelectScope('ALL')}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        <View style={styles.block}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Nivel de dificultad
          </Text>

          <SegmentedControl
            options={DIFFICULTY_SEGMENTS}
            selected={difficulty}
            onSelect={(next) => {
              setDifficulty(next);
              setFillWithAll(false);
            }}
          />

          <Text
            style={[
              styles.helperLine,
              {
                color: colors.textSecondary,
                fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
              },
            ]}
          >
            {difficultyMeta.description}
          </Text>
        </View>

        <View style={styles.block}>
          <Text
            style={[
              styles.sectionLabel,
              {
                color: colors.textPrimary,
                fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
              },
            ]}
          >
            Preguntas por ronda
          </Text>

          <View style={styles.countRow}>
            {QUESTION_COUNT_OPTIONS.map((count) => {
              const active = questionCount === count;
              return (
                <Pressable
                  key={count}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => {
                    if (!active) {
                      triggerSelectionHaptic();
                      setQuestionCount(count);
                    }
                  }}
                  style={({ pressed }) => [
                    styles.countButton,
                    {
                      backgroundColor: active
                        ? colors.primarySoft
                        : colors.background,
                      borderColor: active ? colors.primary : colors.border,
                      borderWidth,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      {
                        color: active ? colors.primary : colors.textPrimary,
                        fontFamily: active
                          ? FONT_FAMILY.bold
                          : FONT_FAMILY.medium,
                        fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                      },
                    ]}
                  >
                    {`${count} preguntas`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: withTimer }}
          accessibilityLabel={`Temporizador opcional por pregunta (${timerSeconds} segundos)`}
          onPress={() => {
            triggerSelectionHaptic();
            setWithTimer((prev) => !prev);
          }}
          style={({ pressed }) => [
            styles.timerRow,
            {
              backgroundColor: withTimer ? colors.secondarySoft : colors.background,
              borderColor: withTimer ? colors.secondary : colors.border,
              borderWidth,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.timerIconBox,
              {
                backgroundColor: withTimer
                  ? colors.surface
                  : colors.chipNeutral,
              },
            ]}
          >
            <Timer
              size={20}
              color={withTimer ? colors.secondary : colors.textSecondary}
              weight={withTimer ? 'fill' : 'regular'}
            />
          </View>
          <View style={styles.timerTextCol}>
            <Text
              style={[
                styles.timerTitle,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle'),
                },
              ]}
            >
              Temporizador por pregunta
            </Text>
            <Text
              style={[
                styles.timerSub,
                {
                  color: colors.textSecondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {withTimer
                ? `${timerSeconds} s por pregunta en nivel ${difficultyMeta.label}`
                : 'Desactivado · Practica sin reloj'}
            </Text>
          </View>
          <View
            style={[
              styles.switchTrack,
              {
                backgroundColor: withTimer ? colors.secondary : colors.chipNeutral,
                borderColor: withTimer ? colors.secondary : colors.border,
                borderWidth,
              },
            ]}
          >
            <View
              style={[
                styles.switchThumb,
                {
                  backgroundColor: colors.surface,
                  alignSelf: withTimer ? 'flex-end' : 'flex-start',
                },
              ]}
            />
          </View>
        </Pressable>
      </ScrollView>
    </BottomSheetModal>
  );
});

const styles = StyleSheet.create({
  scrollBody: {
    gap: SPACING.lg,
    paddingBottom: SPACING.sm,
  },
  modeDescription: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.body,
  },
  block: {
    gap: SPACING.sm,
  },
  sectionLabel: {
    fontFamily: FONT_FAMILY.bold,
  },
  chipsRow: {
    gap: SPACING.sm,
    paddingVertical: SPACING.xs,
    alignItems: 'center',
  },
  chip: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md + 2,
    borderRadius: RADII.pill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  chipText: {
    textAlign: 'center',
  },
  warningWrap: {
    gap: SPACING.sm,
  },
  insufficientActions: {
    gap: SPACING.sm,
  },
  helperLine: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.tight,
  },
  countRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  countButton: {
    flex: 1,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  countText: {
    fontVariant: ['tabular-nums'],
  },
  timerRow: {
    minHeight: 58,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  timerIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerTextCol: {
    flex: 1,
    gap: 2,
  },
  timerTitle: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  timerSub: {
    fontFamily: FONT_FAMILY.regular,
    fontVariant: ['tabular-nums'],
  },
  switchTrack: {
    width: 48,
    height: 28,
    borderRadius: RADII.pill,
    padding: 3,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: RADII.pill,
  },
});
