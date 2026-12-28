import React, { memo, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { RADII, SPACING, TOUCH_TARGET } from '@/ui/tokens/spacing';
import {
  BASE_FONT_SIZES,
  FONT_FAMILY,
  getLineHeightForFontSize,
} from '@/ui/tokens/typography';
import type { CultureSectionDefinition } from '../../types';
import { CultureTimeline } from '../CultureTimeline';
import { CultureCohortsChart } from './CultureCohortsChart';
import { CultureDecalogoInteractive } from './CultureDecalogoInteractive';
import { CultureGlossarySearch } from './CultureGlossarySearch';
import { CultureHearingSimulator } from './CultureHearingSimulator';
import { CultureLegalOverview } from './CultureLegalOverview';
import { CultureMythsExplorer } from './CultureMythsExplorer';
import { CultureStokoeExplorer } from './CultureStokoeExplorer';
import { CultureTermComparison } from './CultureTermComparison';

export interface CultureVisualModulesProps {
  section: CultureSectionDefinition;
}

interface VisualTabItem {
  key: string;
  label: string;
  render: () => React.ReactNode;
}

function getModuleConfig(section: CultureSectionDefinition): {
  title: string;
  tabs: readonly VisualTabItem[];
} | null {
  const slug = section.slug.toLowerCase();

  if (slug === 'historia-del-lsn' || section.tipo === 'HISTORIA') {
    return {
      title: 'Explora la historia',
      tabs: [
        { key: 'timeline', label: 'Línea de tiempo', render: () => <CultureTimeline /> },
        { key: 'cohorts', label: 'Generaciones', render: () => <CultureCohortsChart /> },
      ],
    };
  }

  if (slug === 'leyes' || section.tipo === 'MARCO_LEGAL') {
    return {
      title: 'Marco normativo',
      tabs: [
        { key: 'laws', label: 'Leyes clave', render: () => <CultureLegalOverview mode="laws" /> },
        { key: 'gaps', label: 'Brechas', render: () => <CultureLegalOverview mode="gaps" /> },
      ],
    };
  }

  if (slug === 'conceptos-y-terminologia-sorda') {
    return {
      title: 'Herramientas interactivas',
      tabs: [
        { key: 'hearing', label: 'Umbrales dB', render: () => <CultureHearingSimulator /> },
        { key: 'glossary', label: 'Glosario', render: () => <CultureGlossarySearch /> },
        { key: 'terms', label: 'Usar / Evitar', render: () => <CultureTermComparison /> },
      ],
    };
  }

  if (slug === 'como-funciona-el-lsn') {
    return {
      title: 'Estructura del LSN',
      tabs: [
        { key: 'stokoe', label: '5 parámetros', render: () => <CultureStokoeExplorer mode="stokoe" /> },
        { key: 'grammar', label: 'Oraciones', render: () => <CultureStokoeExplorer mode="grammar" /> },
        { key: 'ansnic', label: 'ANSNIC 1997', render: () => <CultureStokoeExplorer mode="ansnic" /> },
      ],
    };
  }

  if (slug === 'decalogo-de-convivencia' || section.tipo === 'CONVIVENCIA') {
    return {
      title: 'Guía práctica',
      tabs: [
        { key: 'decalogo', label: 'Decálogo', render: () => <CultureDecalogoInteractive mode="decalogo" /> },
        { key: 'etiquette', label: 'Trato LSN', render: () => <CultureDecalogoInteractive mode="etiquette" /> },
      ],
    };
  }

  if (
    slug === 'mitos-aclaraciones-y-curiosidades' ||
    section.tipo === 'MITOS_REALIDADES'
  ) {
    return {
      title: 'Mitos y realidades',
      tabs: [
        { key: 'myths', label: 'Mitos', render: () => <CultureMythsExplorer /> },
      ],
    };
  }

  return null;
}

/**
 * Orquestador plano de módulos visuales nativos de Cultura:
 * renderiza las herramientas directamente sobre el lienzo (sin tarjeta padre
 * envolvente) para eliminar el anidamiento de «cajas dentro de cajas».
 */
export const CultureVisualModules = memo(function CultureVisualModules({
  section,
}: CultureVisualModulesProps) {
  const { colors, borderWidth, scaleFont, triggerSelectionHaptic } =
    useAppTheme();
  const config = getModuleConfig(section);
  const firstKey = config?.tabs[0]?.key ?? '';
  const [activeKey, setActiveKey] = useState(firstKey);

  useEffect(() => {
    setActiveKey(firstKey);
  }, [firstKey, section.slug]);

  if (!config || config.tabs.length === 0) {
    return null;
  }

  const activeTab =
    config.tabs.find((tab) => tab.key === activeKey) ?? config.tabs[0]!;

  const headingFontSize = scaleFont(BASE_FONT_SIZES.topbar, 'topbar');
  const headingLineHeight = getLineHeightForFontSize(headingFontSize, 1.35);
  const tabFontSize = scaleFont(BASE_FONT_SIZES.label, 'label');
  const tabLineHeight = getLineHeightForFontSize(tabFontSize, 1.25);

  return (
    <View style={styles.sectionBlock}>
      <Text
        accessibilityRole="header"
        style={[
          styles.sectionTitle,
          {
            color: colors.textPrimary,
            fontSize: headingFontSize,
            lineHeight: headingLineHeight,
          },
        ]}
      >
        {config.title}
      </Text>

      {config.tabs.length > 1 ? (
        <View
          accessibilityRole="tablist"
          style={[
            styles.segmentedTrack,
            {
              backgroundColor: colors.chipNeutral,
              borderColor: colors.border,
              borderWidth,
            },
          ]}
        >
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            bounces={false}
            contentContainerStyle={styles.segmentedScroll}
          >
            {config.tabs.map((tab) => {
              const selected = tab.key === activeTab.key;
              return (
                <Pressable
                  key={tab.key}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    if (selected) return;
                    triggerSelectionHaptic();
                    setActiveKey(tab.key);
                  }}
                  style={[
                    styles.segmentedTab,
                    selected
                      ? {
                          backgroundColor: colors.surface,
                          borderColor: colors.border,
                          borderWidth,
                        }
                      : null,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.tabText,
                      {
                        color: selected ? colors.textPrimary : colors.textSecondary,
                        fontFamily: selected
                          ? FONT_FAMILY.bold
                          : FONT_FAMILY.semiBold,
                        fontSize: tabFontSize,
                        lineHeight: tabLineHeight,
                      },
                    ]}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.tabContent}>{activeTab.render()}</View>
    </View>
  );
});

const styles = StyleSheet.create({
  sectionBlock: {
    gap: SPACING.md,
  },
  sectionTitle: {
    fontFamily: FONT_FAMILY.bold,
  },
  segmentedTrack: {
    borderRadius: RADII.button,
    padding: 3,
    overflow: 'hidden',
  },
  segmentedScroll: {
    flexGrow: 1,
    flexDirection: 'row',
    gap: 3,
  },
  segmentedTab: {
    flexGrow: 1,
    minHeight: TOUCH_TARGET.minSize,
    borderRadius: RADII.button - 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
  },
  tabText: {
    textAlign: 'center',
  },
  tabContent: {
    width: '100%',
  },
});
