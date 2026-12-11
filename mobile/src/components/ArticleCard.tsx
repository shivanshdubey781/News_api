import React, { useCallback, useRef, type ComponentRef } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Sparkles, MapPin, Clock } from 'lucide-react-native';
import type { Article } from '../types';
import { useTheme } from '../theme/ThemeContext';
import { useBlurTarget } from '../theme/BlurTargetContext';
import { relativeTime, readingTime, gradientFromString } from '../utils/format';

interface Props {
  article: Article;
  onPress: () => void;
  onSparkle: () => void;
  compact?: boolean;
  bentoHalf?: boolean;
}

const SOURCE_LABELS: Record<string, string> = {
  wire: 'Wire',
  opinion: 'Opinion',
  state: 'State Media',
  primary: 'Primary',
};

export default function ArticleCard({
  article,
  onPress,
  onSparkle,
  compact,
  bentoHalf,
}: Props) {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const imageTargetRef = useRef<ComponentRef<typeof View> | null>(null);
  const scale = useSharedValue(1);
  const [imgFailed, setImgFailed] = React.useState(false);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.975, { damping: 16 });
  };
  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 16 });
  };

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }, [onPress]);

  const handleSparkle = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onSparkle();
  }, [onSparkle]);

  const imageHeight = bentoHalf ? 124 : compact ? 150 : 320;
  const [gradStart, gradEnd] = gradientFromString(article.outlet);
  const badgeColor = tokens.badge[article.sourceType] ?? tokens.accent;

  const glassBorder = tokens.glassBorder ?? (isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.75)');
  const glassFooterBg = isDark ? 'rgba(15, 23, 42, 0.56)' : 'rgba(255, 255, 255, 0.72)';
  const heroGlassBg = isDark ? 'rgba(15, 23, 42, 0.45)' : 'rgba(15, 23, 42, 0.34)';

  return (
    <Animated.View style={[bentoHalf ? styles.bentoWrapper : styles.wrapper, animStyle]}>
      <Pressable
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.card,
          {
            backgroundColor: tokens.glassBg ?? tokens.card,
            borderColor: glassBorder,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={article.headline}
      >
        {/* Full-bleed Hero / Compact Image */}
        <View style={[styles.imageContainer, { height: imageHeight }]}>
          <BlurTargetView ref={imageTargetRef} style={StyleSheet.absoluteFill}>
            {article.imageUrl && !imgFailed ? (
              <Image
                source={{ uri: article.imageUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={300}
                onError={() => setImgFailed(true)}
                accessibilityIgnoresInvertColors
              />
            ) : (
              <LinearGradient
                colors={[gradStart, gradEnd]}
                style={StyleSheet.absoluteFill}
              />
            )}

            {/* Soft vignette for contrast */}
            <LinearGradient
              colors={['rgba(0,0,0,0.22)', 'transparent', 'rgba(0,0,0,0.68)']}
              locations={[0, 0.4, 1]}
              style={StyleSheet.absoluteFill}
            />
          </BlurTargetView>

          {/* Top bar: frosted outlet + regional/language micro-pills + sparkle glass button */}
          <View style={styles.topOverlayRow}>
            <View style={styles.topPillsLeft}>
              <View style={styles.glassPill}>
                <BlurView
                  intensity={Platform.OS === 'ios' ? 35 : 22}
                  tint="dark"
                  blurTarget={imageTargetRef}
                  blurMethod="dimezisBlurViewSdk31Plus"
                  style={StyleSheet.absoluteFill}
                />
                <Text style={styles.outletOverlay} numberOfLines={1}>
                  {article.outlet.toUpperCase()}
                </Text>
              </View>

              {article.state ? (
                <View style={styles.glassPill}>
                  <BlurView
                    intensity={Platform.OS === 'ios' ? 35 : 22}
                    tint="dark"
                    blurTarget={imageTargetRef}
                    blurMethod="dimezisBlurViewSdk31Plus"
                    style={StyleSheet.absoluteFill}
                  />
                  <MapPin size={10} color="#93C5FD" />
                  <Text style={styles.microPillText} numberOfLines={1}>
                    {article.state}
                  </Text>
                </View>
              ) : null}

              {article.language && article.language.toLowerCase() !== 'en' ? (
                <View style={styles.glassPill}>
                  <BlurView
                    intensity={Platform.OS === 'ios' ? 35 : 22}
                    tint="dark"
                    blurTarget={imageTargetRef}
                    blurMethod="dimezisBlurViewSdk31Plus"
                    style={StyleSheet.absoluteFill}
                  />
                  <Text style={styles.microPillText}>
                    {article.language.toUpperCase()}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={handleSparkle}
              style={styles.sparkleBtn}
              hitSlop={8}
              accessibilityLabel="Ask AI about this article"
            >
              <BlurView
                intensity={Platform.OS === 'ios' ? 40 : 25}
                tint="dark"
                blurTarget={imageTargetRef}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <Sparkles size={16} color="#ffffff" />
            </Pressable>
          </View>

          {/* Hero mode: Frosted Glass Bottom Overlay directly over image */}
          {!compact && !bentoHalf && (
            <View
              style={[
                styles.heroGlassSheet,
                { backgroundColor: heroGlassBg, borderTopColor: 'rgba(255,255,255,0.28)' },
              ]}
            >
              <BlurView
                intensity={Platform.OS === 'ios' ? 46 : 28}
                tint="dark"
                blurTarget={imageTargetRef}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient
                colors={['rgba(255,255,255,0.14)', 'rgba(15,23,42,0.38)']}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
              <Text style={styles.headlineOverlay} numberOfLines={3}>
                {article.headline}
              </Text>
              <View style={[styles.metaRow, { marginTop: 8 }]}>
                <Text style={styles.heroMetaText}>
                  {article.outletCount} outlets
                </Text>
                <View style={[styles.badge, { backgroundColor: badgeColor }]}>
                  <Text style={styles.badgeText}>
                    {SOURCE_LABELS[article.sourceType]}
                  </Text>
                </View>
                <View style={styles.readTimeRow}>
                  <Clock size={11} color="rgba(255,255,255,0.82)" />
                  <Text style={styles.heroMetaText}>
                    {readingTime(article.summary)} · {relativeTime(article.publishedAt)}
                  </Text>
                </View>
              </View>
            </View>
          )}
        </View>

        {/* Compact / Bento mode: Frosted Glass Footer below image */}
        {(compact || bentoHalf) && (
          <View
            style={[
              styles.statsRow,
              {
                backgroundColor: glassFooterBg,
                borderTopColor: glassBorder,
              },
            ]}
          >
            <BlurView
              intensity={Platform.OS === 'ios' ? 38 : 22}
              tint={isDark ? 'dark' : 'light'}
              blurTarget={blurTarget}
              blurMethod="dimezisBlurViewSdk31Plus"
              style={StyleSheet.absoluteFill}
            />
            <Text
              style={[
                bentoHalf ? styles.headlineBento : styles.headlineBelow,
                { color: tokens.primary },
              ]}
              numberOfLines={bentoHalf ? 3 : 2}
            >
              {article.headline}
            </Text>
            <View style={styles.metaRow}>
              <Text style={[styles.metaText, { color: tokens.secondary }]} numberOfLines={1}>
                {article.outletCount} outlets
              </Text>
              {!bentoHalf && (
                <View style={[styles.badge, { backgroundColor: badgeColor }]}>
                  <Text style={styles.badgeText}>
                    {SOURCE_LABELS[article.sourceType]}
                  </Text>
                </View>
              )}
              <Text style={[styles.metaText, { color: tokens.secondary }]}>
                {relativeTime(article.publishedAt)}
              </Text>
            </View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  bentoWrapper: {
    flex: 1,
    marginBottom: 12,
  },
  card: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.16,
    shadowRadius: 20,
  },
  imageContainer: {
    width: '100%',
    overflow: 'hidden',
  },
  topOverlayRow: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topPillsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    flex: 1,
  },
  glassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 100,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  outletOverlay: {
    fontSize: 10,
    fontFamily: 'DMSans_500Medium',
    color: '#FFFFFF',
    letterSpacing: 0.9,
  },
  microPillText: {
    fontSize: 10,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
    color: '#E2E8F0',
  },
  sparkleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroGlassSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  headlineOverlay: {
    fontSize: 20,
    fontFamily: 'DMSerifDisplay_400Regular',
    color: '#FFFFFF',
    lineHeight: 26,
    textShadowColor: 'rgba(0,0,0,0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  heroMetaText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    color: 'rgba(255, 255, 255, 0.88)',
  },
  readTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statsRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  headlineBelow: {
    fontSize: 16,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginBottom: 8,
    lineHeight: 21,
  },
  headlineBento: {
    fontSize: 14,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginBottom: 8,
    lineHeight: 19,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
  },
  badge: {
    borderRadius: 100,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  badgeText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
});
