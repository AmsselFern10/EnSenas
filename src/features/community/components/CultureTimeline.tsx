import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';

export interface CultureTimelineMilestone {
  year: string;
  title: string;
  description: string;
}

export const CULTURE_TIMELINE_MILESTONES: readonly CultureTimelineMilestone[] = [
  {
    year: '1977',
    title: 'Primeros encuentros',
    description:
      'Estudiantes Sordos comparten espacios escolares y empiezan a construir señas propias.',
  },
  {
    year: '1986',
    title: 'Comunidad organizada',
    description:
      'La comunidad Sorda y ANSNIC impulsan el registro, estudio y enseñanza del LSN.',
  },
  {
    year: '2009',
    title: 'Ley N.° 675',
    description:
      'Se reconoce el Lenguaje de Señas Nicaragüense como idioma oficial de la comunidad Sorda.',
  },
];

export const CultureTimeline = memo(function CultureTimeline() {
  const { colors, scaleFont } = useAppTheme();
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const bodyLineHeight = getLineHeightForFontSize(bodyFontSize, 1.52);
  const labelFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');
  const labelLineHeight = getLineHeightForFontSize(labelFontSize, 1.35);

  return (
    <View
      accessibilityLabel="Línea de tiempo de la historia del LSN"
      style={styles.container}
    >
      {CULTURE_TIMELINE_MILESTONES.map((milestone, index) => (
        <View key={milestone.year} style={styles.row}>
          <View style={styles.markerColumn}>
            <View
              style={[styles.markerDot, { backgroundColor: colors.primary }]}
            />
            {index < CULTURE_TIMELINE_MILESTONES.length - 1 ? (
              <View
                style={[styles.connector, { backgroundColor: colors.border }]}
              />
            ) : null}
          </View>
          <View style={styles.contentCol}>
            <Text
              style={[
                styles.title,
                {
                  color: colors.primary,
                  fontSize: labelFontSize,
                  lineHeight: labelLineHeight,
                },
              ]}
            >
              {`${milestone.year} · ${milestone.title}`}
            </Text>
            <Text
              style={[
                styles.description,
                {
                  color: colors.textSecondary,
                  fontSize: bodyFontSize,
                  lineHeight: bodyLineHeight,
                },
              ]}
            >
              {milestone.description}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    gap: SPACING.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  markerColumn: {
    alignItems: 'center',
    width: 12,
    paddingTop: 5,
  },
  markerDot: {
    width: 8,
    height: 8,
    borderRadius: RADII.pill,
  },
  connector: {
    width: 1,
    flex: 1,
    minHeight: SPACING.sm,
    marginTop: 3,
  },
  contentCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  description: {
    fontFamily: FONT_FAMILY.regular,
  },
});
