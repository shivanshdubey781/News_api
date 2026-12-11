import React, { useState, useCallback, useMemo } from 'react';
import {
  FlatList,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import {
  Search as SearchIcon,
  X,
  TrendingUp,
  Globe,
  Flame,
  Landmark,
  FlaskConical,
  HeartPulse,
  Palette,
  CloudSun,
  Cpu,
  Trophy,
  MapPin,
} from 'lucide-react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider, useBlurTarget } from '../../src/theme/BlurTargetContext';
import { useAiStore } from '../../src/store/aiStore';
import { searchArticles, fetchByCategory } from '../../src/api/client';
import ArticleCard from '../../src/components/ArticleCard';
import SkeletonCard from '../../src/components/SkeletonCard';
import AmbientBackground from '../../src/components/AmbientBackground';
import GlassSurface from '../../src/components/GlassSurface';
import type { Article } from '../../src/types';

const CATEGORIES = [
  { key: 'trending', label: 'Trending', Icon: Flame },
  { key: 'politics', label: 'Politics', Icon: Landmark },
  { key: 'economy', label: 'Economy', Icon: TrendingUp },
  { key: 'science', label: 'Science', Icon: FlaskConical },
  { key: 'health', label: 'Health', Icon: HeartPulse },
  { key: 'culture', label: 'Culture', Icon: Palette },
  { key: 'climate', label: 'Climate', Icon: CloudSun },
  { key: 'technology', label: 'Tech', Icon: Cpu },
  { key: 'sport', label: 'Sport', Icon: Trophy },
  { key: 'india', label: 'India', Icon: MapPin },
];

type BentoRow =
  | { type: 'hero'; key: string; article: Article }
  | { type: 'pair'; key: string; left: Article; right?: Article };

function DiscoverScreenContent() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const router = useRouter();
  const { open } = useAiStore();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('trending');

  // Category-based fetch (always runs)
  const {
    data: categoryArticles,
    isLoading: catLoading,
    refetch: catRefetch,
    isRefetching: catRefetching,
  } = useQuery({
    queryKey: ['discover-category', activeCategory],
    queryFn: () => fetchByCategory(activeCategory, 0, 25),
    staleTime: 3 * 60 * 1000,
  });

  // Search query (only when user types >= 2 chars)
  const {
    data: searchResults,
    isLoading: searchLoading,
  } = useQuery({
    queryKey: ['discover-search', query],
    queryFn: () => searchArticles(query),
    enabled: query.trim().length >= 2,
    staleTime: 2 * 60 * 1000,
  });

  const isSearchActive = query.trim().length >= 2;
  const rawArticles = isSearchActive ? (searchResults ?? []) : (categoryArticles ?? []);
  const isLoading = isSearchActive ? searchLoading : catLoading;

  const articles = useMemo(() => {
    const seen = new Set<string>();
    return rawArticles.filter((item) => {
      if (!item || !item.id || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [rawArticles]);

  // Build magazine Bento layout: 1 featured hero card + 2-column compact pairs
  const bentoRows = useMemo<BentoRow[]>(() => {
    if (articles.length === 0) return [];
    const rows: BentoRow[] = [];
    rows.push({ type: 'hero', key: `hero-${articles[0].id}`, article: articles[0] });
    for (let i = 1; i < articles.length; i += 2) {
      const left = articles[i];
      const right = articles[i + 1];
      rows.push({
        type: 'pair',
        key: `pair-${left.id}-${right?.id ?? 'solo'}-${i}`,
        left,
        right,
      });
    }
    return rows;
  }, [articles]);

  const handleCategoryPress = useCallback((key: string) => {
    setActiveCategory(key);
    setQuery('');
  }, []);

  const renderBentoRow = useCallback(
    ({ item }: { item: BentoRow }) => {
      if (item.type === 'hero') {
        return (
          <ArticleCard
            article={item.article}
            onPress={() => router.push(`/article/${item.article.id}`)}
            onSparkle={() => open(item.article)}
          />
        );
      }

      if (!item.right) {
        return (
          <ArticleCard
            article={item.left}
            onPress={() => router.push(`/article/${item.left.id}`)}
            onSparkle={() => open(item.left)}
            compact
          />
        );
      }

      return (
        <View style={styles.bentoPairRow}>
          <ArticleCard
            article={item.left}
            onPress={() => router.push(`/article/${item.left.id}`)}
            onSparkle={() => open(item.left)}
            bentoHalf
          />
          <ArticleCard
            article={item.right}
            onPress={() => router.push(`/article/${item.right!.id}`)}
            onSparkle={() => open(item.right!)}
            bentoHalf
          />
        </View>
      );
    },
    [router, open],
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      <AmbientBackground />

      {/* Header */}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: tokens.primary }]}>Discover</Text>
        <GlassSurface borderRadius={100} variant="pill" intensity={30} contentStyle={styles.headerBadge}>
          <Globe size={13} color={tokens.accent} />
          <Text style={[styles.headerBadgeText, { color: tokens.primary }]}>
            {articles.length} stories
          </Text>
        </GlassSurface>
      </View>

      {/* Frosted Glass Search Bar */}
      <GlassSurface
        borderRadius={16}
        intensity={40}
        style={styles.searchOuter}
        contentStyle={styles.searchBar}
      >
        <SearchIcon size={18} color={tokens.secondary} />
        <TextInput
          style={[styles.searchInput, { color: tokens.inputText }]}
          placeholder="Search news topics, events, regions…"
          placeholderTextColor={tokens.secondary}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')}>
            <X size={16} color={tokens.secondary} />
          </TouchableOpacity>
        )}
      </GlassSurface>

      {/* Frosted Category Chips */}
      <FlatList
        horizontal
        data={CATEGORIES}
        keyExtractor={(i) => i.key}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filters}
        style={styles.filtersList}
        renderItem={({ item }) => {
          const isActive = activeCategory === item.key;
          const IconComponent = item.Icon;
          return (
            <TouchableOpacity
              onPress={() => handleCategoryPress(item.key)}
              style={[
                styles.filterChip,
                {
                  backgroundColor: isActive
                    ? tokens.accent
                    : (tokens.glassBg ?? tokens.chipBg),
                  borderColor: isActive
                    ? 'rgba(255,255,255,0.45)'
                    : (tokens.glassBorder ?? tokens.border),
                },
              ]}
            >
              {!isActive && (
                <BlurView
                  intensity={Platform.OS === 'ios' ? 28 : 18}
                  tint={isDark ? 'dark' : 'light'}
                  blurTarget={blurTarget}
                  blurMethod="dimezisBlurViewSdk31Plus"
                  style={StyleSheet.absoluteFill}
                />
              )}
              <IconComponent size={13} color={isActive ? '#fff' : tokens.accent} />
              <Text
                style={[
                  styles.filterText,
                  {
                    color: isActive ? '#fff' : tokens.primary,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        }}
      />

      {/* Search indicator */}
      {isSearchActive && (
        <View style={[styles.searchInfo, { borderBottomColor: tokens.border }]}>
          <SearchIcon size={14} color={tokens.accent} />
          <Text style={[styles.searchInfoText, { color: tokens.secondary }]}>
            Searching for "{query}"
            {searchResults ? ` · ${searchResults.length} results` : ''}
          </Text>
        </View>
      )}

      {/* Bento Results */}
      {isLoading ? (
        <FlatList
          data={[1, 2, 3]}
          keyExtractor={(i) => String(i)}
          renderItem={() => <SkeletonCard />}
          contentContainerStyle={styles.list}
        />
      ) : (
        <FlatList
          data={bentoRows}
          keyExtractor={(item) => item.key}
          renderItem={renderBentoRow}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={catRefetching}
              onRefresh={() => { catRefetch(); }}
              tintColor={tokens.accent}
            />
          }
          ListEmptyComponent={
            <GlassSurface borderRadius={24} style={styles.emptyCard} contentStyle={styles.emptyState}>
              {isSearchActive ? (
                <>
                  <SearchIcon size={38} color={tokens.accent} />
                  <Text style={[styles.emptyText, { color: tokens.primary }]}>
                    No results for "{query}"
                  </Text>
                  <Text style={[styles.emptyHint, { color: tokens.secondary }]}>
                    Try different keywords or select a category above
                  </Text>
                </>
              ) : (
                <>
                  <TrendingUp size={38} color={tokens.accent} />
                  <Text style={[styles.emptyText, { color: tokens.primary }]}>
                    No articles available for {activeCategory}
                  </Text>
                  <Text style={[styles.emptyHint, { color: tokens.secondary }]}>
                    Pull down to refresh or try another category
                  </Text>
                </>
              )}
            </GlassSurface>
          }
        />
      )}
    </SafeAreaView>
  );
}

export default function DiscoverScreen() {
  return (
    <BlurTargetProvider>
      <DiscoverScreenContent />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 10,
  },
  title: { fontSize: 28, fontFamily: 'DMSerifDisplay_400Regular' },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  headerBadgeText: { fontSize: 12, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  searchOuter: {
    marginHorizontal: 16,
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  searchInput: { flex: 1, fontSize: 15, fontFamily: 'Outfit_300Light' },
  filtersList: {
    flexGrow: 0,
  },
  filters: {
    paddingHorizontal: 16,
    gap: 8,
    paddingBottom: 12,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 100,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  filterText: { fontSize: 13, fontFamily: 'Outfit_300Light' },
  searchInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 4,
  },
  searchInfoText: { fontSize: 12, fontFamily: 'Outfit_300Light' },
  bentoPairRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 12,
  },
  list: { paddingTop: 4, paddingBottom: 118 },
  emptyCard: {
    marginHorizontal: 16,
    marginTop: 24,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
    gap: 10,
    paddingHorizontal: 24,
  },
  emptyText: { fontSize: 16, fontFamily: 'DMSerifDisplay_400Regular', textAlign: 'center' },
  emptyHint: { fontSize: 12, fontFamily: 'Outfit_300Light', textAlign: 'center' },
});
