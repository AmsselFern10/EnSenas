import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@/ui/theme/ThemeProvider';
import { FONT_FAMILY, LINE_HEIGHTS } from '@/ui/tokens/typography';
import { SPACING } from '@/ui/tokens/spacing';
import { PrimaryButton } from './PrimaryButton';

interface ErrorBoundaryInnerProps {
  children: React.ReactNode;
  onReset?: () => void;
  backgroundColor: string;
  titleColor: string;
  subtitleColor: string;
  titleSize: number;
  subtitleSize: number;
}

class ErrorBoundaryInner extends React.Component<
  ErrorBoundaryInnerProps,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={[styles.container, { backgroundColor: this.props.backgroundColor }]}>
          <Text
            style={[
              styles.title,
              { color: this.props.titleColor, fontSize: this.props.titleSize },
            ]}
          >
            Ocurrió un problema en esta sección
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: this.props.subtitleColor, fontSize: this.props.subtitleSize },
            ]}
          >
            Tu progreso local está a salvo. Puedes reintentar o volver al inicio.
          </Text>
          <PrimaryButton label="Reintentar" onPress={this.handleReset} />
        </View>
      );
    }
    return this.props.children;
  }
}

export function GlobalErrorBoundary({
  children,
  onReset,
}: {
  children: React.ReactNode;
  onReset?: () => void;
}) {
  const { colors, scaleFont } = useAppTheme();

  return (
    <ErrorBoundaryInner
      onReset={onReset}
      backgroundColor={colors.background}
      titleColor={colors.textPrimary}
      subtitleColor={colors.textSecondary}
      titleSize={scaleFont(18, 'h1')}
      subtitleSize={scaleFont(14, 'body')}
    >
      {children}
    </ErrorBoundaryInner>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xxl,
    gap: SPACING.md,
  },
  title: {
    fontFamily: FONT_FAMILY.bold,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FONT_FAMILY.regular,
    textAlign: 'center',
    lineHeight: LINE_HEIGHTS.error,
  },
});
