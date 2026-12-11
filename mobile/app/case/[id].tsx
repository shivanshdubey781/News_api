import React, { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Paths, File as ExpoFile } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import {
  ArrowLeft,
  CheckCircle,
  AlertTriangle,
  HelpCircle,
  Download,
  Sparkles,
  Bot,
  PlusCircle,
  ExternalLink,
  X,
  FileText,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { useCase, useAiHistory, useAddArticleToCase } from '../../src/api/hooks/useCases';
import { useAiStore } from '../../src/store/aiStore';
import { csvFromSources, relativeTime, formatDate } from '../../src/utils/format';
import { scoutArticlesForCase } from '../../src/api/client';
import type { Claim, SourceLogEntry, TimelineEvent, Article, AiHistoryEntry } from '../../src/types';

type CaseTab = 'articles' | 'ai-history' | 'claims' | 'timeline' | 'sources';

const TABS: { id: CaseTab; label: string }[] = [
  { id: 'articles', label: 'Articles' },
  { id: 'ai-history', label: 'AI History' },
  { id: 'claims', label: 'Claims' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'sources', label: 'Sources' },
];

function ClaimStatusIcon({ status }: { status: Claim['status'] }) {
  if (status === 'verified') return <CheckCircle size={18} color="#059669" />;
  if (status === 'disputed') return <AlertTriangle size={18} color="#D97706" />;
  return <HelpCircle size={18} color="#9CA3AF" />;
}

export default function CaseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { tokens } = useTheme();
  const router = useRouter();
  const { setContext } = useAiStore();

  const { data: caseData, isLoading, refetch } = useCase(id ?? '');
  const { data: aiHistory, isLoading: isLoadingAi } = useAiHistory(id ?? '');
  const { mutate: addArticle } = useAddArticleToCase();

  const [activeTab, setActiveTab] = useState<CaseTab>('articles');

  // AI Scout Picker Modal
  const [showScoutModal, setShowScoutModal] = useState(false);
  const [scoutedArticles, setScoutedArticles] = useState<Article[]>([]);
  const [isScouting, setIsScouting] = useState(false);

  const handleExportCsv = async () => {
    if (!caseData) return;
    const csv = csvFromSources(caseData.sources ?? []);
    const file = new ExpoFile(Paths.cache, `case-${id}-sources.csv`);
    await file.write(csv);
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Export Source Log' });
  };

  const handleStartScout = async () => {
    if (!caseData) return;
    setShowScoutModal(true);
    setIsScouting(true);
    try {
      const results = await scoutArticlesForCase(caseData.id, caseData.title);
      setScoutedArticles(results);
    } catch (_e) {
      setScoutedArticles([]);
    } finally {
      setIsScouting(false);
    }
  };

  const handlePickArticle = (article: Article) => {
    if (!caseData) return;
    addArticle(
      { caseId: caseData.id, article },
      {
        onSuccess: () => {
          refetch();
        },
      },
    );
  };

  if (isLoading || !caseData) {
    return (
      <View style={[styles.center, { backgroundColor: tokens.bg }]}>
        <ActivityIndicator color={tokens.accent} />
      </View>
    );
  }

  const articleIds = caseData.articleIds ?? [];
  const claims = caseData.claims ?? [];
  const timeline = caseData.timeline ?? [];
  const sources = caseData.sources ?? [];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: tokens.border }]}>
        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.backBtn}>
          <ArrowLeft size={20} color={tokens.primary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: tokens.primary }]} numberOfLines={1}>
            {caseData.title}
          </Text>
          {Boolean(caseData.description) && (
            <Text style={[styles.subtitle, { color: tokens.secondary }]} numberOfLines={1}>
              {caseData.description}
            </Text>
          )}
        </View>

        {/* Quick button to open AI chat for this case */}
        <Pressable
          style={[styles.chatBtn, { backgroundColor: tokens.accent + '20' }]}
          onPress={() => {
            setContext({ id: caseData.id, headline: caseData.title } as any);
            router.push('/(tabs)/chat');
          }}
          hitSlop={8}
        >
          <Bot size={18} color={tokens.accent} />
        </Pressable>
      </View>

      {/* Tab Bar */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.tabRow, { borderBottomColor: tokens.border }]}
      >
        {TABS.map((t) => (
          <Pressable
            key={t.id}
            style={styles.tabBtn}
            onPress={() => setActiveTab(t.id)}
          >
            <Text
              style={[
                styles.tabLabel,
                {
                  color: activeTab === t.id ? tokens.primary : tokens.secondary,
                  fontWeight: activeTab === t.id ? '700' : '400',
                },
              ]}
            >
              {t.label}
              {t.id === 'articles' && ` (${articleIds.length})`}
              {t.id === 'claims' && ` (${claims.length})`}
            </Text>
            {activeTab === t.id && (
              <View style={[styles.tabIndicator, { backgroundColor: tokens.primary }]} />
            )}
          </Pressable>
        ))}
      </ScrollView>

      {/* Tab 1: Articles with AI Picker Action */}
      {activeTab === 'articles' && (
        <View style={{ flex: 1 }}>
          <View style={[styles.actionBanner, { backgroundColor: tokens.accent + '12', borderColor: tokens.accent + '30' }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.actionBannerTitle, { color: tokens.primary }]}>
                Need help picking sources?
              </Text>
              <Text style={[styles.actionBannerSub, { color: tokens.secondary }]}>
                Let LangChain AI scout verified news matching "{caseData.title}".
              </Text>
            </View>
            <Pressable
              style={[styles.scoutBannerBtn, { backgroundColor: tokens.accent }]}
              onPress={handleStartScout}
            >
              <Sparkles size={14} color="#fff" />
              <Text style={styles.scoutBannerBtnText}>AI Pick Articles</Text>
            </Pressable>
          </View>

          <FlatList
            data={sources}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <View style={[styles.sourceCard, { borderColor: tokens.border, backgroundColor: tokens.card }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sourceOutlet, { color: tokens.accent }]}>{item.outlet}</Text>
                  <Text style={[styles.sourceHeadline, { color: tokens.primary }]}>{item.headline || 'Source Reference'}</Text>
                  <Text style={[styles.sourceDate, { color: tokens.secondary }]}>Added {relativeTime(item.addedAt)}</Text>
                </View>
                {Boolean(item.url) && (
                  <Pressable onPress={() => Linking.openURL(item.url)} style={styles.iconLink}>
                    <ExternalLink size={16} color={tokens.secondary} />
                  </Pressable>
                )}
              </View>
            )}
            ListEmptyComponent={
              <View style={styles.emptyCenter}>
                <FileText size={36} color={tokens.secondary} />
                <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                  No articles picked for this case yet.{'\n'}Tap "AI Pick Articles" above to scout sources.
                </Text>
              </View>
            }
          />
        </View>
      )}

      {/* Tab 2: AI Research History (LangChain & MongoDB logs) */}
      {activeTab === 'ai-history' && (
        <FlatList
          data={aiHistory ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }: { item: AiHistoryEntry }) => (
            <View style={[styles.historyCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
              <View style={styles.badgeRow}>
                <View style={[styles.badge, { backgroundColor: tokens.accent + '20' }]}>
                  <Bot size={12} color={tokens.accent} />
                  <Text style={[styles.badgeText, { color: tokens.accent }]}>LangChain Agent</Text>
                </View>
                <Text style={[styles.historyDate, { color: tokens.secondary }]}>
                  {item.created_at ? relativeTime(item.created_at) : 'Recent'}
                </Text>
              </View>
              <Text style={[styles.historyQuestion, { color: tokens.primary }]}>{item.question}</Text>
              <View style={[styles.historyAnswerBox, { backgroundColor: tokens.aiBubble }]}>
                <Text style={[styles.historyAnswerText, { color: tokens.aiBubbleText }]} selectable>
                  {item.answer}
                </Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyCenter}>
              <Bot size={36} color={tokens.secondary} />
              <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                No LangChain history for this case yet.{'\n'}Ask questions in AI Chat to record research logs.
              </Text>
              <Pressable
                style={[styles.askFirstBtn, { backgroundColor: tokens.accent }]}
                onPress={() => {
                  setContext({ id: caseData.id, headline: caseData.title } as any);
                  router.push('/(tabs)/chat');
                }}
              >
                <Sparkles size={14} color="#fff" />
                <Text style={styles.askFirstBtnText}>Ask AI About This Case</Text>
              </Pressable>
            </View>
          }
        />
      )}

      {/* Tab 3: Claims */}
      {activeTab === 'claims' && (
        <FlatList
          data={claims}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }: { item: Claim }) => (
            <View style={[styles.claimCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
              <ClaimStatusIcon status={item.status} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.claimText, { color: tokens.primary }]}>{item.text}</Text>
                <View
                  style={[
                    styles.statusChip,
                    {
                      backgroundColor:
                        item.status === 'verified'
                          ? '#D1FAE5'
                          : item.status === 'disputed'
                          ? '#FEF3C7'
                          : tokens.chipBg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          item.status === 'verified'
                            ? '#065F46'
                            : item.status === 'disputed'
                            ? '#92400E'
                            : tokens.secondary,
                      },
                    ]}
                  >
                    {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                  </Text>
                </View>
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={[styles.emptyText, { color: tokens.secondary }]}>No claims added yet.</Text>}
        />
      )}

      {/* Tab 4: Timeline */}
      {activeTab === 'timeline' && (
        <FlatList
          data={timeline}
          keyExtractor={(_, i) => String(i)}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }: { item: TimelineEvent }) => (
            <View style={styles.timelineItem}>
              <View style={[styles.timelineDot, { backgroundColor: tokens.accent }]} />
              <View style={[styles.timelineContent, { borderColor: tokens.border, backgroundColor: tokens.card }]}>
                <Text style={[styles.timelineDate, { color: tokens.secondary }]}>{formatDate(item.date)}</Text>
                <Text style={[styles.timelineTitle, { color: tokens.primary }]}>{item.title}</Text>
                <Text style={[styles.timelineDesc, { color: tokens.secondary }]}>{item.description}</Text>
              </View>
            </View>
          )}
          ListEmptyComponent={<Text style={[styles.emptyText, { color: tokens.secondary }]}>No timeline events yet.</Text>}
        />
      )}

      {/* Tab 5: Sources */}
      {activeTab === 'sources' && (
        <>
          <Pressable style={[styles.exportBtn, { backgroundColor: tokens.accent }]} onPress={handleExportCsv}>
            <Download size={16} color="#fff" />
            <Text style={styles.exportBtnText}>Export CSV</Text>
          </Pressable>
          <FlatList
            data={sources}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }: { item: SourceLogEntry }) => (
              <View style={[styles.sourceRow, { borderColor: tokens.border, backgroundColor: tokens.card }]}>
                <Text style={[styles.sourceOutlet, { color: tokens.primary }]}>{item.outlet}</Text>
                <Text style={[styles.sourceHeadline, { color: tokens.secondary }]} numberOfLines={1}>
                  {item.headline}
                </Text>
                <Text style={[styles.sourceDate, { color: tokens.secondary }]}>{relativeTime(item.addedAt)}</Text>
              </View>
            )}
            ListEmptyComponent={<Text style={[styles.emptyText, { color: tokens.secondary }]}>No sources logged yet.</Text>}
          />
        </>
      )}

      {/* AI Article Picker Modal */}
      <Modal visible={showScoutModal} animationType="slide" presentationStyle="pageSheet">
        <View style={[styles.modal, { backgroundColor: tokens.bg }]}>
          <View style={styles.modalHeaderRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Sparkles size={16} color={tokens.accent} />
                <Text style={[styles.modalTitle, { color: tokens.primary }]}>AI Article Picker</Text>
              </View>
              <Text style={[styles.modalSub, { color: tokens.secondary }]} numberOfLines={1}>
                Case: {caseData.title}
              </Text>
            </View>
            <Pressable onPress={() => setShowScoutModal(false)} hitSlop={8}>
              <X size={20} color={tokens.secondary} />
            </Pressable>
          </View>

          {isScouting ? (
            <View style={styles.scoutLoading}>
              <ActivityIndicator size="large" color={tokens.accent} />
              <Text style={[styles.scoutLoadingText, { color: tokens.secondary }]}>
                LangChain AI is scouting articles matching this case...
              </Text>
            </View>
          ) : (
            <FlatList
              data={scoutedArticles}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{ paddingVertical: 12, gap: 12 }}
              ListEmptyComponent={
                <View style={styles.emptyCenter}>
                  <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                    No articles found for this topic right now.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isPicked = articleIds.includes(item.id);
                return (
                  <View style={[styles.pickCard, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.pickOutlet, { color: tokens.accent }]}>{item.outlet}</Text>
                      <Text style={[styles.pickHeadline, { color: tokens.primary }]} numberOfLines={2}>
                        {item.headline || (item as any).title}
                      </Text>
                      <Text style={[styles.pickSummary, { color: tokens.secondary }]} numberOfLines={2}>
                        {item.summary || (item as any).snippet}
                      </Text>
                    </View>
                    <Pressable
                      style={[
                        styles.pickBtn,
                        { backgroundColor: isPicked ? '#059669' : tokens.accent },
                      ]}
                      onPress={() => handlePickArticle(item)}
                      disabled={isPicked}
                    >
                      {isPicked ? (
                        <>
                          <CheckCircle size={14} color="#fff" />
                          <Text style={styles.pickBtnText}>Picked</Text>
                        </>
                      ) : (
                        <>
                          <PlusCircle size={14} color="#fff" />
                          <Text style={styles.pickBtnText}>Pick</Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                );
              }}
            />
          )}

          <Pressable
            style={[styles.doneBtn, { backgroundColor: tokens.primary }]}
            onPress={() => setShowScoutModal(false)}
          >
            <Text style={[styles.doneBtnText, { color: tokens.accentText }]}>Done</Text>
          </Pressable>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 18, fontFamily: 'DMSerifDisplay_400Regular' },
  subtitle: { fontSize: 11, fontFamily: 'Outfit_300Light' },
  chatBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  tabBtn: { marginRight: 20, paddingVertical: 12, alignItems: 'center' },
  tabLabel: { fontSize: 13, fontFamily: 'Outfit_300Light' },
  tabIndicator: { height: 2, width: '100%', borderRadius: 1, marginTop: 4 },
  listContent: { padding: 16, gap: 12, paddingBottom: 60 },
  actionBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    marginBottom: 0,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  actionBannerTitle: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
  },
  actionBannerSub: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    marginTop: 2,
  },
  scoutBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  scoutBannerBtnText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  sourceOutlet: {
    fontSize: 11,
    fontFamily: 'DMMono_400Regular',
    marginBottom: 2,
  },
  sourceHeadline: {
    fontSize: 14,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginBottom: 4,
  },
  sourceDate: {
    fontSize: 11,
    fontFamily: 'DMMono_400Regular',
  },
  iconLink: {
    padding: 8,
  },
  historyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  historyDate: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
  },
  historyQuestion: {
    fontSize: 14,
    fontFamily: 'DMSerifDisplay_400Regular',
  },
  historyAnswerBox: {
    borderRadius: 10,
    padding: 10,
  },
  historyAnswerText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    lineHeight: 18,
  },
  askFirstBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 100,
    marginTop: 8,
  },
  askFirstBtnText: {
    color: '#fff',
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  claimCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  claimText: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    lineHeight: 20,
    marginBottom: 8,
    flex: 1,
  },
  statusChip: {
    alignSelf: 'flex-start',
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  timelineItem: { flexDirection: 'row', gap: 12, marginBottom: 4 },
  timelineDot: { width: 12, height: 12, borderRadius: 6, marginTop: 16 },
  timelineContent: { flex: 1, borderRadius: 12, padding: 14, borderWidth: 1 },
  timelineDate: { fontSize: 11, fontFamily: 'DMMono_400Regular', marginBottom: 4 },
  timelineTitle: { fontSize: 15, fontFamily: 'DMSerifDisplay_400Regular', marginBottom: 4 },
  timelineDesc: { fontSize: 13, fontFamily: 'Outfit_300Light', lineHeight: 20 },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    margin: 16,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignSelf: 'flex-start',
  },
  exportBtnText: { color: '#fff', fontSize: 14, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  sourceRow: { borderRadius: 12, padding: 14, borderWidth: 1 },
  emptyCenter: { alignItems: 'center', paddingVertical: 40, gap: 12, paddingHorizontal: 24 },
  emptyText: { textAlign: 'center', fontSize: 13, fontFamily: 'Outfit_300Light', lineHeight: 19 },
  modal: { flex: 1, padding: 20, paddingTop: 40 },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontFamily: 'DMSerifDisplay_400Regular' },
  modalSub: { fontSize: 12, fontFamily: 'Outfit_300Light', marginTop: 2 },
  scoutLoading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  scoutLoadingText: { fontSize: 13, fontFamily: 'Outfit_300Light', textAlign: 'center', maxWidth: 260 },
  pickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 12,
  },
  pickOutlet: { fontSize: 11, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  pickHeadline: { fontSize: 13, fontFamily: 'DMSerifDisplay_400Regular', marginVertical: 2 },
  pickSummary: { fontSize: 11, fontFamily: 'Outfit_300Light', lineHeight: 16 },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  pickBtnText: { color: '#fff', fontSize: 12, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  doneBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  doneBtnText: { fontSize: 14, fontFamily: 'Outfit_300Light', fontWeight: '600' },
});
