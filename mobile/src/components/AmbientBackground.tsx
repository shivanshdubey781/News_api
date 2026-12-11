import React from 'react';
import { StyleSheet } from 'react-native';
import { BlurTargetView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../theme/ThemeContext';
import { useBlurTarget } from '../theme/BlurTargetContext';

/**
 * Soft ambient gradient orbs wrapped in BlurTargetView behind scrollable screens
 * so sibling BlurViews on the same screen sample and refract depth cleanly.
 */
export default function AmbientBackground() {
  const { tokens, isDark } = useTheme();
  const blurTargetRef = useBlurTarget();

  const orb1 = tokens.ambientOrb1 ?? (isDark ? 'rgba(37,99,235,0.24)' : 'rgba(59,130,246,0.35)');
  const orb2 = tokens.ambientOrb2 ?? (isDark ? 'rgba(124,58,237,0.20)' : 'rgba(139,92,246,0.35)');
  const orb3 = tokens.ambientOrb3 ?? (isDark ? 'rgba(16,185,129,0.14)' : 'rgba(16,185,129,0.32)');

  return (
    <BlurTargetView
      ref={blurTargetRef}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
    >
      <LinearGradient
        colors={[orb1, 'transparent']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.8, y: 0.6 }}
        style={styles.orbTopLeft}
      />
      <LinearGradient
        colors={[orb2, 'transparent']}
        start={{ x: 0.9, y: 0.1 }}
        end={{ x: 0.1, y: 0.9 }}
        style={styles.orbMidRight}
      />
      <LinearGradient
        colors={[orb3, 'transparent']}
        start={{ x: 0.2, y: 1 }}
        end={{ x: 0.8, y: 0.2 }}
        style={styles.orbBottomLeft}
      />
    </BlurTargetView>
  );
}

const styles = StyleSheet.create({
  orbTopLeft: {
    position: 'absolute',
    top: -80,
    left: -90,
    width: 340,
    height: 340,
    borderRadius: 170,
  },
  orbMidRight: {
    position: 'absolute',
    top: 220,
    right: -110,
    width: 360,
    height: 360,
    borderRadius: 180,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: 40,
    left: -70,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
});
