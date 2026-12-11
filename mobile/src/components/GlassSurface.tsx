import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';
import { useBlurTarget } from '../theme/BlurTargetContext';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  intensity?: number;
  variant?: 'card' | 'strong' | 'subtle' | 'pill';
  borderRadius?: number;
  noBorder?: boolean;
}

/**
 * Frosted glass container combining native BlurView, translucent tint,
 * specular highlight gradient, and luminous 1px hairline border.
 */
export default function GlassSurface({
  children,
  style,
  contentStyle,
  intensity = 42,
  variant = 'card',
  borderRadius = 24,
  noBorder = false,
}: GlassSurfaceProps) {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();

  const fallbackBg =
    variant === 'strong'
      ? (tokens.glassStrong ?? tokens.card ?? '#FFFFFF')
      : variant === 'subtle'
      ? (tokens.glassSubtle ?? 'rgba(255,255,255,0.4)')
      : (tokens.glassBg ?? tokens.card ?? '#FFFFFF');

  const borderColor = noBorder
    ? 'transparent'
    : variant === 'pill'
    ? (tokens.glassBorder ?? tokens.border ?? 'rgba(255,255,255,0.4)')
    : (tokens.glassBorder ?? tokens.border ?? 'rgba(255,255,255,0.35)');

  const highlightTop = isDark
    ? 'rgba(255, 255, 255, 0.14)'
    : 'rgba(255, 255, 255, 0.65)';
  const highlightBottom = isDark
    ? 'rgba(15, 23, 42, 0.25)'
    : 'rgba(255, 255, 255, 0.18)';

  return (
    <View
      style={[
        styles.outer,
        {
          borderRadius,
          borderColor,
          borderWidth: noBorder ? 0 : 1,
          backgroundColor: fallbackBg,
        },
        style,
      ]}
    >
      <BlurView
        intensity={Platform.OS === 'ios' ? intensity : Math.min(intensity, 32)}
        tint={isDark ? 'dark' : 'light'}
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={[highlightTop, highlightBottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={contentStyle}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 18,
  },
});
