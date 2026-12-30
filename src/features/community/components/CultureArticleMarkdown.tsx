import React, { memo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import type { CultureArticleBlock, CultureInlineSpan } from '../types';

export interface CultureArticleMarkdownProps {
  blocks: readonly CultureArticleBlock[];
}

function renderInlineSpans(
  spans: readonly CultureInlineSpan[] | undefined,
  fallbackText: string,
  boldColor: string,
) {
  if (!spans || spans.length === 0) return fallbackText;
  return spans.map((span, index) => {
    if (!span.bold && !span.italic) {
      return span.text;
    }
    return (
      <Text
        key={`span-${index}`}
        style={[
          span.bold
            ? { fontFamily: FONT_FAMILY.semiBold, color: boldColor }
            : null,
          span.italic ? styles.italic : null,
        ]}
      >
        {span.text}
      </Text>
    );
  });
}

/**
 * Renderizador editorial nativo para el modo «Artículo completo».
 * Soporta encabezados (H2/H3), párrafos con negritas/cursivas, listas, citas
 * y tablas con scroll horizontal. Cero WebView y cero HTML crudo.
 */
export const CultureArticleMarkdown = memo(function CultureArticleMarkdown({
  blocks,
}: CultureArticleMarkdownProps) {
  const { colors, borderWidth, scaleFont } = useAppTheme();

  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.54);
  const headingFontSize = scaleFont(BASE_FONT_SIZES.topbar + 1, 'topbar');
  const headingLineHeight = getLineHeightForFontSize(headingFontSize, 1.32);
  const subheadingFontSize = scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle');
  const subheadingLineHeight = getLineHeightForFontSize(subheadingFontSize, 1.36);
  const tableFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const tableLineHeight = getLineHeightForFontSize(tableFontSize, 1.4);

  return (
    <View style={styles.container}>
      {blocks.map((block) => {
        if (block.kind === 'heading') {
          const isH3 = block.level === 3;
          return (
            <View
              key={block.id}
              style={[
                isH3 ? styles.subheadingWrap : styles.headingWrap,
                !isH3
                  ? { borderBottomColor: colors.border, borderBottomWidth: borderWidth }
                  : null,
              ]}
            >
              <Text
                accessibilityRole="header"
                style={[
                  isH3 ? styles.subheading : styles.heading,
                  {
                    color: colors.primary,
                    fontSize: isH3 ? subheadingFontSize : headingFontSize,
                    lineHeight: isH3 ? subheadingLineHeight : headingLineHeight,
                  },
                ]}
              >
                {block.text ?? ''}
              </Text>
            </View>
          );
        }

        if (block.kind === 'quote') {
          return (
            <View
              key={block.id}
              style={[
                styles.quoteCard,
                {
                  backgroundColor: colors.primarySoft,
                  borderLeftColor: colors.primary,
                },
              ]}
            >
              <Text
                style={[
                  styles.quoteText,
                  {
                    color: colors.textPrimary,
                    fontSize: bodyFontSize,
                    lineHeight: bodyLineHeight,
                  },
                ]}
              >
                {renderInlineSpans(
                  block.spans,
                  block.text ?? '',
                  colors.textPrimary,
                )}
              </Text>
            </View>
          );
        }

        if (block.kind === 'bullets' && block.items) {
          return (
            <View key={block.id} style={styles.bulletList}>
              {block.items.map((item, itemIndex) => (
                <View key={`${block.id}-${itemIndex}`} style={styles.bulletRow}>
                  <View
                    style={[
                      styles.bulletDot,
                      { backgroundColor: colors.primary },
                    ]}
                  />
                  <Text
                    style={[
                      styles.paragraph,
                      styles.bulletText,
                      {
                        color: colors.textPrimary,
                        fontSize: bodyFontSize,
                        lineHeight: bodyLineHeight,
                      },
                    ]}
                  >
                    {renderInlineSpans(
                      block.itemSpans?.[itemIndex],
                      item,
                      colors.textPrimary,
                    )}
                  </Text>
                </View>
              ))}
            </View>
          );
        }

        if (block.kind === 'table' && block.headers && block.headers.length > 0) {
          const rows = block.rows ?? [];
          return (
            <ScrollView
              key={block.id}
              horizontal
              showsHorizontalScrollIndicator
              style={[
                styles.tableWrap,
                { borderColor: colors.border, borderWidth },
              ]}
            >
              <View style={styles.tableInner}>
                <View
                  style={[
                    styles.tableRow,
                    {
                      backgroundColor: colors.primarySoft,
                      borderBottomColor: colors.border,
                      borderBottomWidth: borderWidth,
                    },
                  ]}
                >
                  {block.headers.map((header, colIdx) => (
                    <Text
                      key={`${block.id}-th-${colIdx}`}
                      style={[
                        styles.tableHeaderCell,
                        {
                          color: colors.textPrimary,
                          fontSize: tableFontSize,
                          lineHeight: tableLineHeight,
                        },
                      ]}
                    >
                      {header}
                    </Text>
                  ))}
                </View>
                {rows.map((row, rowIdx) => (
                  <View
                    key={`${block.id}-tr-${rowIdx}`}
                    style={[
                      styles.tableRow,
                      rowIdx < rows.length - 1
                        ? {
                            borderBottomColor: colors.border,
                            borderBottomWidth: borderWidth,
                          }
                        : null,
                    ]}
                  >
                    {row.map((cell, colIdx) => (
                      <Text
                        key={`${block.id}-td-${rowIdx}-${colIdx}`}
                        style={[
                          styles.tableCell,
                          {
                            color: colors.textPrimary,
                            fontSize: tableFontSize,
                            lineHeight: tableLineHeight,
                          },
                        ]}
                      >
                        {cell}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }

        return (
          <Text
            key={block.id}
            style={[
              styles.paragraph,
              {
                color: colors.textPrimary,
                fontSize: bodyFontSize,
                lineHeight: bodyLineHeight,
              },
            ]}
          >
            {renderInlineSpans(block.spans, block.text ?? '', colors.textPrimary)}
          </Text>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  headingWrap: {
    marginTop: SPACING.md,
    paddingBottom: SPACING.xs,
  },
  subheadingWrap: {
    marginTop: SPACING.sm + 2,
  },
  heading: {
    fontFamily: FONT_FAMILY.bold,
  },
  subheading: {
    fontFamily: FONT_FAMILY.bold,
  },
  paragraph: {
    fontFamily: FONT_FAMILY.regular,
  },
  italic: {
    fontStyle: 'italic',
  },
  bulletList: {
    gap: SPACING.xs,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  bulletDot: {
    width: 6,
    height: 6,
    borderRadius: RADII.pill,
    marginTop: 8,
  },
  bulletText: {
    flex: 1,
  },
  quoteCard: {
    borderLeftWidth: 3,
    borderRadius: RADII.card,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  quoteText: {
    fontFamily: FONT_FAMILY.regular,
  },
  tableWrap: {
    borderRadius: RADII.card,
    overflow: 'hidden',
  },
  tableInner: {
    flexDirection: 'column',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tableHeaderCell: {
    width: 140,
    minWidth: 120,
    flexShrink: 0,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    fontFamily: FONT_FAMILY.bold,
  },
  tableCell: {
    width: 140,
    minWidth: 120,
    flexShrink: 0,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs + 2,
    fontFamily: FONT_FAMILY.regular,
  },
});
