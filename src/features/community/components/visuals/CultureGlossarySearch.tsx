import React, { memo, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { MagnifyingGlass, X } from 'phosphor-react-native';
import { IconButton } from '@/ui/components/IconButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import { normalizeSearchText } from '@/utils/text';
import { CONCEPT_GLOSSARY } from '../../constants/cultureVisualData';

const DEFAULT_VISIBLE = 5;

export const CultureGlossarySearch = memo(function CultureGlossarySearch() {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const normalized = normalizeSearchText(query);
  const filtered = useMemo(() => {
    if (!normalized) return CONCEPT_GLOSSARY;
    return CONCEPT_GLOSSARY.filter(
      (item) =>
        normalizeSearchText(item.term).includes(normalized) ||
        normalizeSearchText(item.definition).includes(normalized),
    );
  }, [normalized]);

  const itemsToRender =
    normalized || showAll ? filtered : filtered.slice(0, DEFAULT_VISIBLE);

  const bodyFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.45);
  const titleFontSize = scaleFont(BASE_FONT_SIZES.rowTitle, 'rowTitle');
  const titleLineHeight = getLineHeightForFontSize(titleFontSize, 1.35);

  return (
    <View style={styles.container}>
      <View
        style={[
          styles.searchBar,
          {
            backgroundColor: colors.surface,
            borderColor: focused ? colors.primary : colors.border,
            borderWidth: focused ? Math.max(borderWidth, 2) : borderWidth,
            paddingRight: query.length > 0 ? SPACING.xs : SPACING.md,
          },
        ]}
      >
        <MagnifyingGlass
          size={18}
          color={focused ? colors.primary : colors.textSecondary}
          weight={focused ? 'bold' : 'regular'}
        />
        <TextInput
          ref={inputRef}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Buscar (ej. Sorda, LSN, intérprete)..."
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel="Buscar concepto"
          returnKeyType="search"
          autoCorrect={false}
          maxFontSizeMultiplier={1.35}
          style={[
            styles.searchInput,
            {
              color: colors.textPrimary,
              fontSize: scaleFont(BASE_FONT_SIZES.inputMin, 'body'),
            },
          ]}
        />
        {query.length > 0 ? (
          <IconButton
            accessibilityLabel="Limpiar búsqueda de conceptos"
            onPress={() => {
              triggerSelectionHaptic();
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <X size={16} color={colors.textSecondary} weight="bold" />
          </IconButton>
        ) : null}
      </View>

      {itemsToRender.length === 0 ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.emptyText,
            {
              color: colors.textSecondary,
              fontSize: bodyFontSize,
              lineHeight: bodyLineHeight,
            },
          ]}
        >
          No se encontraron conceptos con esa búsqueda.
        </Text>
      ) : (
        <View
          style={[
            styles.listCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          {itemsToRender.map((item, idx) => (
            <View
              key={item.id}
              style={[
                styles.itemRow,
                idx > 0
                  ? { borderTopColor: colors.border, borderTopWidth: borderWidth }
                  : null,
              ]}
            >
              <Text
                style={[
                  styles.term,
                  {
                    color: colors.primary,
                    fontSize: titleFontSize,
                    lineHeight: titleLineHeight,
                  },
                ]}
              >
                {item.term}
              </Text>
              <Text
                style={[
                  styles.def,
                  {
                    color: colors.textPrimary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {item.definition}
              </Text>
            </View>
          ))}
        </View>
      )}

      {!normalized && CONCEPT_GLOSSARY.length > DEFAULT_VISIBLE ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            showAll
              ? 'Mostrar menos conceptos'
              : `Ver los ${CONCEPT_GLOSSARY.length} conceptos`
          }
          onPress={() => {
            triggerSelectionHaptic();
            setShowAll((prev) => !prev);
          }}
          style={[
            styles.toggleBtn,
            {
              borderColor: colors.border,
              borderWidth,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.toggleText,
              {
                color: colors.primary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            {showAll
              ? 'Mostrar menos'
              : `Ver los ${CONCEPT_GLOSSARY.length} conceptos`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.md,
  },
  searchBar: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingLeft: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.regular,
    fontSize: BASE_FONT_SIZES.inputMin,
    paddingVertical: SPACING.xs,
  },
  listCard: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  itemRow: {
    padding: SPACING.md,
    gap: 4,
  },
  term: {
    fontFamily: FONT_FAMILY.bold,
  },
  def: {
    fontFamily: FONT_FAMILY.regular,
  },
  emptyText: {
    fontFamily: FONT_FAMILY.regular,
    paddingVertical: SPACING.sm,
  },
  toggleBtn: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  toggleText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
});
