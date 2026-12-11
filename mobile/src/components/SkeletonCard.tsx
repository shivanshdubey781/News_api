import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../theme/ThemeContext';
import { useBlurTarget } from '../theme/BlurTargetContext';

export default function SkeletonCard() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.45, { duration: 850 }),
      -1,
      true,
    );
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tokens.glassBg ?? tokens.card,
          borderColor: tokens.glassBorder ?? tokens.border,
        },
      ]}
    >
      <BlurView
        intensity={Platform.OS === 'ios' ? 30 : 20}
        tint={isDark ? 'dark' : 'light'}
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[styles.image, { backgroundColor: tokens.shimmer1 }, animStyle]}
      />
      <View style={styles.body}>
        <Animated.View
          style={[styles.line, { backgroundColor: tokens.shimmer2, width: '38%' }, animStyle]}
        />
        <Animated.View
          style={[styles.line, { backgroundColor: tokens.shimmer2, width: '90%', height: 20 }, animStyle]}
        />
        <Animated.View
          style={[styles.line, { backgroundColor: tokens.shimmer2, width: '70%', height: 20 }, animStyle]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
  },
  image: {
    height: 240,
  },
  body: {
    padding: 16,
    gap: 8,
  },
  line: {
    height: 14,
    borderRadius: 7,
  },
});
