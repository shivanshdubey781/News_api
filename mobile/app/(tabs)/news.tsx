import React, { useState, useCallback, useMemo } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  View,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Sparkles, Flame, Layers } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider, useBlurTarget } from '../../src/theme/BlurTargetContext';
import { useAiStore } from '../../src/store/aiStore';
import { useNews } from '../../src/api/hooks/useNews';
import ArticleCard from '../../src/components/ArticleCard';
import SkeletonCard from '../../src/components/SkeletonCard';
import TabBar from '../../src/components/TabBar';
import AmbientBackground from '../../src/components/AmbientBackground';
import GlassSurface from '../../src/components/GlassSurface';
import { relativeTime, gradientFromString } from '../../src/utils/format';
import type { Article } from '../../src/types';

function NewsScreenContent() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const router = useRouter();
  const { open } = useAiStore();
  const [activeTab, setActiveTab] = useState('for-you');

  const {
    data,
    isLoading,
    isFetchingNextPage,
    fetchNextPage,
    hasNextPage,
    refetch,
    isRefetching,
    isError,
  } = useNews(activeTab);

  const articles = useMemo(() => {
    const raw = data?.pages.flat() ?? [];
    const seen = new Set<string>();
    return raw.filter((item) => {
      if (!item || !item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [data]);

  // Top developing multi-outlet stories for the frosted Pulse strip
  const pulseArticles = useMemo(() => {
    if (articles.length <= 4) return [];
    return [...articles]
      .sort((a, b) => (b.outletCount || 0) - (a.outletCount || 0))
      .slice(0, 4);
  }, [articles]);

  const feedArticles = useMemo(() => {
    if (pulseArticles.length === 0 || articles.length <= 6) return articles;
    const pulseIds = new Set(pulseArticles.map((a) => a.id));
    return articles.filter((a) => !pulseIds.has(a.id));
  }, [articles, pulseArticles]);

  const handleEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderItem = useCallback(
    ({ item }: { item: Article }) => (
      <ArticleCard
        article={item}
        onPress={() => router.push(`/article/${item.id}`)}
        onSparkle={() => open(item)}
      />
    ),
    [router, open],
  );

  const renderPulseHeader = () => {
    if (pulseArticles.length === 0) return null;
    return (
      <View style={styles.pulseSection}>
        <View style={styles.pulseHeaderRow}>
          <Flame size={14} color={tokens.accent} />
          <Text style={[styles.pulseLabel, { color: tokens.primary }]}>
            Developing Pulse
          </Text>
          <Text style={[styles.pulseSub, { color: tokens.secondary }]}>
            Multi-outlet coverage
          </Text>
        </View>
        <FlatList
          horizontal
          data={pulseArticles}
          keyExtractor={(item, idx) => `pulse-${item.id}-${idx}`}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pulseScroll}
          renderItem={({ item }) => {
            const [g1, g2] = gradientFromString(item.outlet);
            return (
              <Pressable
                onPress={() => router.push(`/article/${item.id}`)}
                style={styles.pulseCardWrap}
              >
                <GlassSurface borderRadius={20} intensity={38} style={styles.pulseGlass}>
                  <View style={styles.pulseThumbWrap}>
                    {item.imageUrl ? (
                      <Image
                        source={{ uri: item.imageUrl }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                      />
                    ) : (
                      <LinearGradient colors={[g1, g2]} style={StyleSheet.absoluteFill} />
                    )}
                    <LinearGradient
                      colors={['transparent', 'rgba(15,23,42,0.72)']}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.pulseOutletBadge}>
                      <Layers size={10} color="#93C5FD" />
                      <Text style={styles.pulseOutletCount}>
                        {item.outletCount} outlets
                      </Text>
                    </View>
                  </View>
                  <View style={styles.pulseBody}>
                    <Text style={[styles.pulseOutlet, { color: tokens.accent }]} numberOfLines={1}>
                      {item.outlet.toUpperCase()} · {relativeTime(item.publishedAt)}
                    </Text>
                    <Text style={[styles.pulseHeadline, { color: tokens.primary }]} numberOfLines={2}>
                      {item.headline}
                    </Text>
                  </View>
                </GlassSurface>
              </Pressable>
            );
          }}
        />
      </View>
    );
  };

  const renderFooter = () => {
    if (!isFetchingNextPage) return null;
    return <ActivityIndicator style={{ padding: 16 }} color={tokens.accent} />;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      <AmbientBackground />

      {/* Sticky Frosted Glass Header */}
      <View
        style={[
          styles.stickyHeader,
          {
            backgroundColor: tokens.glassBg ?? tokens.card,
            borderBottomColor: tokens.glassBorder ?? tokens.border,
          },
        ]}
      >
        <BlurView
          intensity={Platform.OS === 'ios' ? 45 : 24}
          tint={isDark ? 'dark' : 'light'}
          blurTarget={blurTarget}
          blurMethod="dimezisBlurViewSdk31Plus"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.header}>
          <View>
            <Text style={[styles.title, { color: tokens.primary }]}>NewsDesk</Text>
            <Text style={[styles.headerMeta, { color: tokens.secondary }]}>
              Live global & regional dispatches
            </Text>
          </View>
          <Pressable
            onPress={() => open()}
            style={[
              styles.askBtn,
              {
                backgroundColor: tokens.accent,
                borderColor: 'rgba(255,255,255,0.38)',
              },
            ]}
            accessibilityLabel="Ask AI"
          >
            <Sparkles size={14} color="#fff" />
            <Text style={styles.askBtnText}>Ask AI</Text>
          </Pressable>
        </View>

        {/* Tabs */}
        <TabBar activeTab={activeTab} onTabChange={setActiveTab} />
      </View>

      {/* Content */}
      {isLoading ? (
        <FlatList
          data={[1, 2, 3]}
          keyExtractor={(i) => String(i)}
          renderItem={() => <SkeletonCard />}
          contentContainerStyle={styles.list}
        />
      ) : isError ? (
        <GlassSurface borderRadius={20} style={styles.errorState}>
          <Text style={[styles.errorText, { color: tokens.secondary }]}>
            Failed to load news. Check your connection and try again.
          </Text>
          <Pressable
            onPress={() => refetch()}
            style={[styles.retryBtn, { backgroundColor: tokens.accent }]}
          >
            <Text style={[styles.retryText, { color: tokens.accentText }]}>Try again</Text>
          </Pressable>
        </GlassSurface>
      ) : (
        <FlatList
          data={feedArticles}
          keyExtractor={(item, index) => (item?.id ? `${item.id}-${index}` : `news-${index}`)}
          renderItem={renderItem}
          ListHeaderComponent={renderPulseHeader}
          contentContainerStyle={styles.list}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.5}
          ListFooterComponent={renderFooter}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => { refetch(); }}
              tintColor={tokens.accent}
            />
          }
          ListEmptyComponent={
            <GlassSurface borderRadius={20} style={styles.errorState}>
              <Text style={[styles.errorText, { color: tokens.secondary }]}>No articles found.</Text>
              <Pressable
                onPress={() => refetch()}
                style={[styles.retryBtn, { backgroundColor: tokens.accent }]}
              >
                <Text style={[styles.retryText, { color: tokens.accentText }]}>Try again</Text>
              </Pressable>
            </GlassSurface>
          }
        />
      )}
    </SafeAreaView>
  );
}

export default function NewsScreen() {
  return (
    <BlurTargetProvider>
      <NewsScreenContent />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  stickyHeader: {
    borderBottomWidth: 1,
    overflow: 'hidden',
    zIndex: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  title: {
    fontSize: 28,
    fontFamily: 'DMSerifDisplay_400Regular',
    fontWeight: '400',
  },
  headerMeta: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    marginTop: -2,
  },
  askBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 100,
    borderWidth: 1,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 5,
  },
  askBtnText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  pulseSection: {
    marginBottom: 16,
  },
  pulseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  pulseLabel: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
  },
  pulseSub: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    marginLeft: 'auto',
  },
  pulseScroll: {
    paddingHorizontal: 16,
    gap: 12,
  },
  pulseCardWrap: {
    width: 230,
  },
  pulseGlass: {
    width: '100%',
  },
  pulseThumbWrap: {
    height: 92,
    width: '100%',
    justifyContent: 'flex-end',
    padding: 8,
  },
  pulseOutletBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(15,23,42,0.58)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderRadius: 100,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pulseOutletCount: {
    fontSize: 10,
    color: '#F8FAFC',
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  pulseBody: {
    padding: 12,
    gap: 4,
  },
  pulseOutlet: {
    fontSize: 10,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  pulseHeadline: {
    fontSize: 14,
    fontFamily: 'DMSerifDisplay_400Regular',
    lineHeight: 19,
  },
  list: { paddingTop: 14, paddingBottom: 118 },
  errorState: {
    alignItems: 'flex-start',
    padding: 24,
    margin: 16,
  },
  errorText: { fontSize: 14, fontFamily: 'Outfit_300Light', lineHeight: 22 },
  retryBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryText: { fontSize: 14, fontFamily: 'Outfit_300Light', fontWeight: '600' },
});
