import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ArrowRight, BookOpen } from 'phosphor-react-native';
import { BottomSheetModal } from '@/ui/components/BottomSheetModal';
import { MetaChip } from '@/ui/components/MetaChip';
import { PrimaryButton } from '@/ui/components/PrimaryButton';
import { SecondaryButton } from '@/ui/components/SecondaryButton';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { SPACING } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY } from '@/ui/tokens/typography';
import type { DailySignItem } from '../dailySign';
import { SignPreviewArtwork } from './SignPreviewArtwork';

interface SignQuickDemoSheetProps {
  visible: boolean;
  signItem: DailySignItem | null;
  eyebrowLabel?: string;
  canPracticeWithCamera?: boolean;
  onClose: () => void;
  onPracticeNow: () => void;
  onOpenDictionary: () => void;
}

/**
 * Hoja inferior limpia para acceso rápido a la «Seña del día» o seña inicial:
 * muestra icono de mano, nombre, categoría y dos acciones directas.
 */
export function SignQuickDemoSheet({
  visible,
  signItem,
  eyebrowLabel = 'Seña del día',
  canPracticeWithCamera = false,
  onClose,
  onPracticeNow,
  onOpenDictionary,
}: SignQuickDemoSheetProps) {
  const { colors, scaleFont } = useAppTheme();

  if (!signItem) {
    return null;
  }

  const { glosa, nombreComun, categoryName } = signItem;

  return (
    <BottomSheetModal visible={visible} onClose={onClose} title={eyebrowLabel}>
      <View style={styles.content}>
        <View style={styles.heroHeader}>
          <SignPreviewArtwork size={64} />
          <View style={styles.heroText}>
            <Text
              style={[
                styles.glosa,
                {
                  color: colors.textPrimary,
                  fontSize: scaleFont(BASE_FONT_SIZES.h1Hero, 'h1'),
                },
              ]}
            >
              {glosa}
            </Text>
            {nombreComun.toUpperCase() !== glosa ? (
              <Text
                style={[
                  styles.commonName,
                  {
                    color: colors.textSecondary,
                    fontSize: scaleFont(BASE_FONT_SIZES.body, 'body'),
                  },
                ]}
              >
                {nombreComun}
              </Text>
            ) : null}
            <View style={styles.categoryWrap}>
              <MetaChip label={categoryName} />
            </View>
          </View>
        </View>

        <View style={styles.actionsColumn}>
          <PrimaryButton
            label={
              canPracticeWithCamera
                ? 'Practicar con cámara'
                : 'Practicar en actividades'
            }
            onPress={onPracticeNow}
            icon={<ArrowRight size={18} color={colors.onPrimary} weight="bold" />}
          />
          <SecondaryButton
            label="Ver ficha de seña"
            onPress={onOpenDictionary}
            icon={<BookOpen size={18} color={colors.textPrimary} weight="regular" />}
          />
        </View>
      </View>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: SPACING.lg,
    paddingBottom: SPACING.xs,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  heroText: {
    flex: 1,
    gap: SPACING.xs,
  },
  glosa: {
    fontFamily: FONT_FAMILY.bold,
    letterSpacing: 0.56,
  },
  commonName: {
    fontFamily: FONT_FAMILY.medium,
  },
  categoryWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsColumn: {
    gap: SPACING.sm,
  },
});
