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
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import {
  type DirectoryInstitutionWithDistance,
  type DirectorySocialChannel,
  formatDirectoryLocation,
  getDirectoryTypeLabel,
  isWithinNicaraguaBounds,
  type SocialChannelPlatform,
} from '../utils/directoryMap';
import {
  DirectoryTypeIcon,
  getDirectoryTypeColors,
} from './DirectoryTypeIcon';

interface DirectoryInstitutionCardProps {
  item: DirectoryInstitutionWithDistance;
  isCopied: boolean;
  mode?: 'card' | 'sheet';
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
      return <FacebookLogo size={16} color={color} weight="bold" />;
    case 'instagram':
      return <InstagramLogo size={16} color={color} weight="bold" />;
    case 'web':
    default:
      return <Globe size={16} color={color} weight="bold" />;
  }
}

interface ActionButtonProps {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  icon: React.ReactNode;
  variant?: 'primary' | 'secondary';
  style?: StyleProp<ViewStyle>;
}

function ActionButton({
  label,
  accessibilityLabel,
  onPress,
  icon,
  variant = 'secondary',
  style,
}: ActionButtonProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const isPrimary = variant === 'primary';
  const textColor = isPrimary ? colors.onPrimary : colors.textPrimary;
  const fontSize = scaleFont(
    isPrimary ? BASE_FONT_SIZES.rowTitle : BASE_FONT_SIZES.label + 1,
    isPrimary ? 'rowTitle' : 'label',
  );

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={() => {
        triggerSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        isPrimary ? styles.primaryActionButton : styles.secondaryActionButton,
        {
          backgroundColor: isPrimary ? colors.primary : colors.surface,
          borderColor: isPrimary ? colors.primary : colors.border,
          borderWidth: Math.max(borderWidth, 1),
          opacity: pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {icon}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        style={[
          styles.actionButtonText,
          {
            color: textColor,
            fontSize,
            lineHeight: getLineHeightForFontSize(fontSize, 1.25),
            fontFamily: isPrimary ? FONT_FAMILY.bold : FONT_FAMILY.semiBold,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Ficha de institución unificada para hoja inferior móvil (`mode="sheet"`)
 * y panel lateral en tablet (`mode="card"`). Comparte la paleta semántica de
 * pines y filas de lista mediante `getDirectoryTypeColors`.
 */
export const DirectoryInstitutionCard = memo(function DirectoryInstitutionCard({
  item,
  isCopied,
  mode = 'card',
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
  const { accent: typeAccent, soft: typeSoft } = getDirectoryTypeColors(
    inst.tipo,
    colors,
  );
  const locationLabel = formatDirectoryLocation(
    inst.municipio,
    inst.departamento,
  );
  const isSheet = mode === 'sheet';

  const labelFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const titleFontSize = scaleFont(BASE_FONT_SIZES.topbar, 'topbar');
  const bodyFontSize = scaleFont(BASE_FONT_SIZES.body, 'body');
  const metaFontSize = scaleFont(BASE_FONT_SIZES.label + 1, 'label');

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[
        isSheet ? styles.sheetContainer : styles.card,
        isSheet
          ? null
          : {
              backgroundColor: colors.surface,
              borderColor: item.isNearest ? colors.success : colors.border,
              borderWidth: item.isNearest
                ? Math.max(borderWidth, 2)
                : borderWidth,
            },
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.badgesRow}>
          <View
            style={[
              styles.typeChip,
              {
                backgroundColor: typeSoft,
                borderColor: typeAccent,
                borderWidth,
              },
            ]}
          >
            <DirectoryTypeIcon
              tipo={inst.tipo}
              color={typeAccent}
              size={14}
              weight="fill"
            />
            <Text
              numberOfLines={1}
              style={[
                styles.typeChipText,
                {
                  color: typeAccent,
                  fontSize: labelFontSize,
                  lineHeight: getLineHeightForFontSize(labelFontSize, 1.25),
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
                    fontSize: labelFontSize,
                    lineHeight: getLineHeightForFontSize(labelFontSize, 1.25),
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
                  fontSize: labelFontSize,
                  lineHeight: getLineHeightForFontSize(labelFontSize, 1.25),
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
            <X size={18} color={colors.textSecondary} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      <Text
        accessibilityRole="header"
        style={[
          styles.title,
          {
            color: colors.textPrimary,
            fontSize: titleFontSize,
            lineHeight: getLineHeightForFontSize(titleFontSize, 1.28),
          },
        ]}
      >
        {inst.nombre}
      </Text>

      <View style={styles.metaStack}>
        {locationLabel ? (
          <View style={styles.metaRow}>
            <MapPin size={16} color={typeAccent} weight="duotone" />
            <Text
              style={[
                styles.locationSubtext,
                {
                  color: colors.textSecondary,
                  fontSize: metaFontSize,
                  lineHeight: getLineHeightForFontSize(metaFontSize, 1.35),
                },
              ]}
            >
              {locationLabel}
            </Text>
          </View>
        ) : null}

        <Text
          selectable
          style={[
            styles.addressText,
            {
              color: colors.textPrimary,
              fontSize: bodyFontSize,
              lineHeight: getLineHeightForFontSize(bodyFontSize, 1.45),
            },
          ]}
        >
          {inst.direccion}
        </Text>

        {inst.telefono ? (
          <View style={styles.metaRow}>
            <Phone size={15} color={colors.textSecondary} weight="regular" />
            <Text
              selectable
              style={[
                styles.phoneText,
                {
                  color: colors.textSecondary,
                  fontSize: metaFontSize,
                  lineHeight: getLineHeightForFontSize(metaFontSize, 1.35),
                },
              ]}
            >
              {inst.telefono}
            </Text>
          </View>
        ) : null}
      </View>

      {!inst.hasValidCoordinates ? (
        <Text
          style={[
            styles.noteText,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: getLineHeightForFontSize(labelFontSize, 1.35),
            },
          ]}
        >
          Ubicación en mapa por confirmar.
        </Text>
      ) : !isWithinNicaraguaBounds(inst.latitud, inst.longitud) ? (
        <Text
          style={[
            styles.noteText,
            {
              color: colors.textSecondary,
              fontSize: labelFontSize,
              lineHeight: getLineHeightForFontSize(labelFontSize, 1.35),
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
                      fontSize: metaFontSize,
                      lineHeight: getLineHeightForFontSize(metaFontSize, 1.25),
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

      <View style={styles.actionsBlock}>
        <ActionButton
          label="Abrir en Google Maps"
          accessibilityLabel="Abrir en Google Maps"
          onPress={onOpenMaps}
          variant="primary"
          icon={
            <ArrowSquareOut size={18} color={colors.onPrimary} weight="bold" />
          }
        />

        <View style={styles.secondaryActionsRow}>
          {inst.telefono ? (
            <ActionButton
              label="Llamar"
              accessibilityLabel="Llamar"
              onPress={() => onCallPhone?.()}
              icon={
                <Phone size={16} color={colors.textPrimary} weight="bold" />
              }
              style={styles.secondaryActionFlex}
            />
          ) : null}

          <ActionButton
            label={isCopied ? 'Dirección copiada' : 'Copiar dirección'}
            accessibilityLabel={
              isCopied ? 'Dirección copiada' : 'Copiar dirección'
            }
            onPress={onCopyAddress}
            icon={
              isCopied ? (
                <Check size={16} color={colors.success} weight="bold" />
              ) : (
                <Copy size={16} color={colors.textPrimary} weight="bold" />
              )
            }
            style={styles.secondaryActionFlex}
          />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  sheetContainer: {
    gap: SPACING.md,
  },
  card: {
    borderRadius: RADII.cardLarge,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
    width: TOUCH_TARGET.minSize,
    height: TOUCH_TARGET.minSize,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  typeChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  typeChipText: {
    fontFamily: FONT_FAMILY.bold,
  },
  nearestChip: {
    borderRadius: RADII.pill,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.xs,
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
  },
  metaStack: {
    gap: SPACING.xs + 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  locationSubtext: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_FAMILY.semiBold,
  },
  addressText: {
    fontFamily: FONT_FAMILY.regular,
  },
  phoneText: {
    fontFamily: FONT_FAMILY.medium,
    fontVariant: ['tabular-nums'],
  },
  noteText: {
    fontFamily: FONT_FAMILY.medium,
  },
  socialButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  socialBtn: {
    minHeight: TOUCH_TARGET.minSize,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.button,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
  },
  socialBtnText: {
    fontFamily: FONT_FAMILY.semiBold,
  },
  actionsBlock: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  primaryActionButton: {
    width: '100%',
    minHeight: TOUCH_TARGET.primaryButtonHeight,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: SPACING.sm,
  },
  secondaryActionFlex: {
    flex: 1,
    minWidth: 0,
  },
  secondaryActionButton: {
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button,
    paddingHorizontal: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.xs + 2,
  },
  actionButtonText: {
    flexShrink: 1,
    textAlign: 'center',
  },
});
