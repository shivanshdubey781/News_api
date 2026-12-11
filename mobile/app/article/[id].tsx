import React from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ExternalLink, Sparkles, BookmarkPlus, GitCompare, CheckCircle, Clock } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAiStore } from '../../src/store/aiStore';
import { useArticle } from '../../src/api/hooks/useArticle';
import { useCases, useAddArticleToCase, useCreateCase } from '../../src/api/hooks/useCases';
import { formatDate, gradientFromString } from '../../src/utils/format';
import { Modal, TextInput } from 'react-native';

export default function ArticleDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tokens } = useTheme();
  const router = useRouter();
  const { open, setContext } = useAiStore();
  const { data: article, isLoading, isError } = useArticle(id ?? '');
  const { data: cases } = useCases();
  const { mutate: addArticleToCase } = useAddArticleToCase();
  const [imgFailed, setImgFailed] = React.useState(false);
  const [saveModalVisible, setSaveModalVisible] = React.useState(false);
  const [savedCaseName, setSavedCaseName] = React.useState<string | null>(null);

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: tokens.bg }]}>
        <ActivityIndicator color={tokens.accent} size="large" />
      </View>
    );
  }

  if (isError || !article) {
    return (
      <View style={[styles.center, { backgroundColor: tokens.bg }]}>
        <Text style={[styles.errorText, { color: tokens.secondary }]}>Article not found.</Text>
        <Pressable onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: tokens.accent }]}>
          <Text style={{ color: '#fff', fontFamily: 'Outfit_300Light' }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const [gradStart, gradEnd] = gradientFromString(article.outlet);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      <ScrollView bounces={false}>
        {/* Hero */}
        <View style={styles.hero}>
          {article.imageUrl && !imgFailed ? (
            <Image
              source={{ uri: article.imageUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={300}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <LinearGradient colors={[gradStart, gradEnd]} style={StyleSheet.absoluteFill} />
          )}
          <LinearGradient
            colors={['rgba(0,0,0,0.3)', 'rgba(0,0,0,0.7)']}
            style={StyleSheet.absoluteFill}
          />
          {/* Back button */}
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            hitSlop={8}
            accessibilityLabel="Go back"
          >
            <ArrowLeft size={20} color="#fff" />
          </Pressable>
        </View>

        {/* Content */}
        <View style={[styles.content, { backgroundColor: tokens.bg }]}>
          {/* Outlet + date */}
          <View style={styles.metaRow}>
            <Text style={[styles.outlet, { color: tokens.accent }]}>{article.outlet.toUpperCase()}</Text>
            <Text style={[styles.date, { color: tokens.secondary }]}>{formatDate(article.publishedAt)}</Text>
          </View>

          {/* Headline */}
          <Text style={[styles.headline, { color: tokens.primary }]}>{article.headline}</Text>

          {/* AI Summary */}
          <View style={[styles.summaryBox, { backgroundColor: tokens.accent + '15', borderColor: tokens.accent + '40' }]}>
            <View style={styles.summaryHeader}>
              <Sparkles size={14} color={tokens.accent} />
              <Text style={[styles.summaryLabel, { color: tokens.accent }]}>AI Summary</Text>
            </View>
            <Text style={[styles.summaryText, { color: tokens.primary }]}>{article.summary}</Text>
          </View>

          {/* Read original */}
          <Pressable
            style={[styles.readBtn, { backgroundColor: tokens.primary }]}
            onPress={() => Linking.openURL(article.url)}
          >
            <ExternalLink size={16} color={tokens.accentText} />
            <Text style={[styles.readBtnText, { color: tokens.accentText }]}>
              Read on {article.outlet}
            </Text>
          </Pressable>

          {/* Action chips */}
          <Text style={[styles.actionsLabel, { color: tokens.secondary }]}>INVESTIGATE</Text>
          <View style={styles.actionsRow}>
            {[
              { label: 'Save to case', Icon: BookmarkPlus, action: 'save' },
              { label: 'Compare', Icon: GitCompare, action: 'Compare outlets' },
              { label: 'Key points', Icon: Sparkles, action: 'Key takeaways' },
              { label: 'Timeline', Icon: Clock, action: 'Build timeline' },
            ].map(({ label, Icon, action }) => (
              <Pressable
                key={label}
                style={[styles.actionChip, { backgroundColor: tokens.chipBg, borderColor: tokens.border }]}
                onPress={() => {
                  if (action === 'save') {
                    setSaveModalVisible(true);
                  } else {
                    setContext(article);
                    router.push('/(tabs)/chat');
                  }
                }}
              >
                <Icon size={16} color={tokens.secondary} />
                <Text style={[styles.actionChipText, { color: tokens.chipText }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Save to Case Modal */}
      <Modal visible={saveModalVisible} animationType="slide" presentationStyle="pageSheet">
        <View style={{ flex: 1, backgroundColor: tokens.bg, padding: 20, paddingTop: 40 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <Text style={{ fontSize: 20, fontFamily: 'DMSerifDisplay_400Regular', color: tokens.primary }}>
              Save Article to Case
            </Text>
            <Pressable onPress={() => setSaveModalVisible(false)} hitSlop={8}>
              <Text style={{ fontSize: 16, color: tokens.secondary }}>✕</Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 13, fontFamily: 'Outfit_300Light', color: tokens.secondary, marginBottom: 16 }}>
            Select an active investigation to pin "{article.headline}"
          </Text>

          {savedCaseName ? (
            <View style={{ alignItems: 'center', paddingVertical: 30, gap: 10 }}>
              <CheckCircle size={36} color="#059669" />
              <Text style={{ fontSize: 15, fontFamily: 'Outfit_300Light', fontWeight: '600', color: tokens.primary }}>
                Saved to "{savedCaseName}"!
              </Text>
            </View>
          ) : (
            <ScrollView style={{ flex: 1 }}>
              {(cases ?? []).map((c) => (
                <Pressable
                  key={c.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: 14,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: tokens.border,
                    backgroundColor: tokens.card,
                    marginBottom: 10,
                  }}
                  onPress={() => {
                    addArticleToCase(
                      { caseId: c.id, article },
                      {
                        onSuccess: () => {
                          setSavedCaseName(c.title);
                          setTimeout(() => {
                            setSaveModalVisible(false);
                            setSavedCaseName(null);
                          }, 1000);
                        },
                      },
                    );
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontFamily: 'DMSerifDisplay_400Regular', color: tokens.primary, marginBottom: 2 }}>
                      {c.title}
                    </Text>
                    <Text style={{ fontSize: 11, fontFamily: 'Outfit_300Light', color: tokens.secondary }}>
                      {c.articleIds?.length ?? 0} articles pinned
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, color: tokens.accent, fontWeight: '600' }}>+ Pin</Text>
                </Pressable>
              ))}

              <Pressable
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  padding: 14,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: tokens.accent,
                  borderStyle: 'dashed',
                  marginTop: 8,
                }}
                onPress={() => {
                  setSaveModalVisible(false);
                  router.push('/(tabs)/cases');
                }}
              >
                <Text style={{ fontSize: 13, color: tokens.accent, fontFamily: 'Outfit_300Light', fontWeight: '600' }}>
                  + Write a New Investigation Case
                </Text>
              </Pressable>
            </ScrollView>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  errorText: { fontSize: 16, fontFamily: 'Outfit_300Light' },
  hero: { height: 260, position: 'relative' },
  backBtn: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 20, paddingBottom: 60 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  outlet: { fontSize: 11, fontFamily: 'DMMono_400Regular', letterSpacing: 1 },
  date: { fontSize: 12, fontFamily: 'DMMono_400Regular' },
  headline: { fontSize: 26, fontFamily: 'DMSerifDisplay_400Regular', lineHeight: 34, marginBottom: 20 },
  summaryBox: { borderRadius: 14, padding: 16, borderWidth: 1, marginBottom: 20 },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  summaryLabel: { fontSize: 12, fontFamily: 'DMMono_400Regular', fontWeight: '600', letterSpacing: 0.5 },
  summaryText: { fontSize: 15, fontFamily: 'Outfit_300Light', lineHeight: 24 },
  readBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16, marginBottom: 28 },
  readBtnText: { fontSize: 16, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  actionsLabel: { fontSize: 11, fontFamily: 'DMMono_400Regular', letterSpacing: 1, marginBottom: 12 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1 },
  actionChipText: { fontSize: 13, fontFamily: 'Outfit_300Light' },
});

