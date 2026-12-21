import React, { memo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  ArrowSquareOut,
  Check,
  Copy,
  FacebookLogo,
  Globe,
  InstagramLogo,
  MapPin,
  Phone,
  X,
} from 'phosphor-react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import { BASE_FONT_SIZES, FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import {
  type DirectoryInstitutionWithDistance,
  type DirectorySocialChannel,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
  type SocialChannelPlatform,
} from '../utils/directoryMap';

interface DirectoryInstitutionCardProps {
  item: DirectoryInstitutionWithDistance;
  isCopied: boolean;
  onOpenMaps: () => void;
  onCallPhone?: () => void;
  onCopyAddress: () => void;
  onOpenSocialChannel: (channel: DirectorySocialChannel) => void;
  onClose?: () => void;
}

function SocialPlatformIcon({
  platform,
  color,
}: {
  platform: SocialChannelPlatform;
  color: string;
}) {
  switch (platform) {
    case 'facebook':
      return <FacebookLogo size={15} color={color} weight="bold" />;
    case 'instagram':
      return <InstagramLogo size={15} color={color} weight="bold" />;
    case 'web':
    default:
      return <Globe size={15} color={color} weight="bold" />;
  }
}

interface CompactActionButtonProps {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  icon: React.ReactNode;
  variant?: 'primary' | 'secondary';
  style?: StyleProp<ViewStyle>;
}

function CompactActionButton({
  label,
  accessibilityLabel,
  onPress,
  icon,
  variant = 'secondary',
  style,
}: CompactActionButtonProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const isPrimary = variant === 'primary';
  const textColor = isPrimary ? colors.onPrimary : colors.textPrimary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        styles.actionButton,
        {
          backgroundColor: isPrimary ? colors.primary : colors.surface,
          borderColor: isPrimary ? colors.primary : colors.border,
          borderWidth: Math.max(borderWidth, 1.5),
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        style={[
          styles.actionButtonText,
          {
            color: textColor,
            fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Ficha compacta de institución para el mapa y el directorio.
 * Incluye cierre opcional y las acciones Abrir en Maps / Copiar / Llamar en
 * una sola fila horizontal.
 */
export const DirectoryInstitutionCard = memo(function DirectoryInstitutionCard({
  item,
  isCopied,
  onOpenMaps,
  onCallPhone,
  onCopyAddress,
  onOpenSocialChannel,
  onClose,
}: DirectoryInstitutionCardProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const [focusedChannel, setFocusedChannel] = useState<string | null>(null);

  const inst = item.institution;
  const typeLabel = getDirectoryTypeLabel(inst.tipo);

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: item.isNearest ? colors.success : colors.border,
          borderWidth: item.isNearest ? Math.max(borderWidth, 2) : borderWidth,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View
            style={[
              styles.typeChip,
              {
                backgroundColor: colors.secondarySoft,
                borderColor: colors.secondaryBorder,
                borderWidth,
              },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.typeChipText,
                {
                  color: colors.secondary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {typeLabel}
            </Text>
          </View>

          {item.isNearest ? (
            <View
              style={[
                styles.nearestChip,
                {
                  backgroundColor: colors.successSoft,
                  borderColor: colors.success,
                  borderWidth,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.nearestChipText,
                  {
                    color: colors.success,
                    fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                  },
                ]}
              >
                Más cercana
              </Text>
            </View>
          ) : null}

          {item.distanceLabel ? (
            <Text
              numberOfLines={1}
              style={[
                styles.distanceText,
                {
                  color: colors.primary,
                  fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                },
              ]}
            >
              {item.distanceLabel}
            </Text>
          ) : null}
        </View>

        {onClose ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar ficha"
            hitSlop={6}
            onPress={() => {
              triggerSelectionHaptic();
              onClose();
            }}
            style={({ pressed }) => [
              styles.closeButton,
              {
                backgroundColor: colors.chipNeutral,
                borderColor: colors.border,
                borderWidth,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <X size={16} color={colors.textSecondary} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      <Text
        accessibilityRole="header"
        numberOfLines={2}
        style={[
          styles.title,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.rowTitle + 1, 'rowTitle'),
          },
        ]}
      >
        {inst.nombre}
      </Text>

      <View style={styles.locationRow}>
        <MapPin size={15} color={colors.primary} weight="duotone" />
        <Text
          numberOfLines={1}
          style={[
            styles.locationSubtext,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          {`${inst.municipio}, ${inst.departamento}`}
        </Text>
      </View>

      <Text
        selectable
        numberOfLines={2}
        style={[
          styles.addressText,
          {
            color: colors.textPrimary,
            fontSize: scaleFont(BASE_FONT_SIZES.label + 1, 'label'),
          },
        ]}
      >
        {inst.direccion}
      </Text>

      {!inst.hasValidCoordinates ? (
        <Text
          style={[
            styles.noteText,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Ubicación en mapa por confirmar
        </Text>
      ) : !isWithinNicaraguaBounds(inst.latitud, inst.longitud) ? (
        <Text
          style={[
            styles.noteText,
            {
              color: colors.textSecondary,
              fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
            },
          ]}
        >
          Ubicación fuera del mapa referencial; revisa la dirección.
        </Text>
      ) : null}

      {inst.socialChannels.length > 0 ? (
        <View style={styles.socialButtonsRow}>
          {inst.socialChannels.map((channel) => {
            const isFocused = focusedChannel === channel.url;
            return (
              <Pressable
                key={channel.url}
                accessibilityRole="link"
                accessibilityLabel={`Abrir ${channel.label} de ${inst.nombre}`}
                onFocus={() => setFocusedChannel(channel.url)}
                onBlur={() => setFocusedChannel(null)}
                onPress={() => {
                  triggerSelectionHaptic();
                  onOpenSocialChannel(channel);
                }}
                style={({ pressed }) => [
                  styles.socialBtn,
                  {
                    backgroundColor: colors.primarySoft,
                    borderColor: colors.primary,
                    borderWidth: isFocused
                      ? Math.max(borderWidth, 2)
                      : borderWidth,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <SocialPlatformIcon
                  platform={channel.platform}
                  color={colors.primary}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.socialBtnText,
                    {
                      color: colors.primary,
                      fontSize: scaleFont(BASE_FONT_SIZES.label, 'label'),
                    },
                  ]}
                >
                  {channel.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <CompactActionButton
          label="Abrir en Maps"
          accessibilityLabel="Abrir en Maps"
          onPress={onOpenMaps}
          variant="primary"
          style={styles.primaryAction}
          icon={
            <ArrowSquareOut size={14} color={colors.onPrimary} weight="bold" />
          }
        />

        <CompactActionButton
          label={isCopied ? 'Copiado' : 'Copiar'}
          accessibilityLabel="Copiar"
          onPress={onCopyAddress}
          icon={
            isCopied ? (
              <Check size={14} color={colors.success} weight="bold" />
            ) : (
              <Copy size={14} color={colors.textPrimary} weight="bold" />
            )
          }
          style={styles.secondaryAction}
        />

        {inst.telefono ? (
          <CompactActionButton
            label="Llamar"
            accessibilityLabel="Llamar"
            onPress={() => onCallPhone?.()}
            icon={<Phone size={14} color={colors.textPrimary} weight="bold" />}
            style={styles.secondaryAction}
          />
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.md,
    gap: SPACING.xs + 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  badgesRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  typeChipText: {
    fontFamily: FONT_FAMILY.bold,
  },
  nearestChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  nearestChipText: {
    fontFamily: FONT_FAMILY.bold,
  },
  distanceText: {
    fontFamily: FONT_FAMILY.bold,
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    lineHeight: LINE_HEIGHTS.body,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  locationSubtext: {
    flex: 1,
    fontFamily: FONT_FAMILY.semiBold,
  },
  addressText: {
    fontFamily: FONT_FAMILY.regular,
    lineHeight: LINE_HEIGHTS.compact,
  },
  noteText: {
    fontFamily: FONT_FAMILY.medium,
  },
  socialButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  socialBtn: {
    minHeight: 34,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  socialBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    marginTop: 2,
  },
  actionButton: {
    minHeight: 44,
    borderRadius: RADII.button,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  actionButtonText: {
    fontFamily: FONT_FAMILY.bold,
    flexShrink: 1,
  },
  primaryAction: {
    flexGrow: 1.35,
    flexBasis: 0,
  },
  secondaryAction: {
    flexGrow: 1,
    flexBasis: 0,
  },
});
