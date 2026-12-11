import React, { useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  Modal,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { BlurView } from 'expo-blur';
import {
  Plus,
  Briefcase,
  Sparkles,
  Bot,
  ExternalLink,
  ChevronRight,
  CheckCircle,
  PlusCircle,
  X,
  History,
  ShieldCheck,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider, useBlurTarget } from '../../src/theme/BlurTargetContext';
import {
  useCases,
  useCreateCase,
  useAiHistory,
  useAddArticleToCase,
} from '../../src/api/hooks/useCases';
import { useAiStore } from '../../src/store/aiStore';
import { relativeTime } from '../../src/utils/format';
import { scoutArticlesForCase } from '../../src/api/client';
import AmbientBackground from '../../src/components/AmbientBackground';
import GlassSurface from '../../src/components/GlassSurface';
import type { Case, Article, AiHistoryEntry } from '../../src/types';

function CasesScreenContent() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const router = useRouter();
  const { setContext } = useAiStore();

  const { data: cases, isLoading, refetch: refetchCases } = useCases();
  const { mutate: createCase, isPending } = useCreateCase();
  const { data: aiHistory, isLoading: isLoadingHistory } = useAiHistory('all');
  const { mutate: addArticle } = useAddArticleToCase();

  // Active view: 'cases' or 'history'
  const [activeTab, setActiveTab] = useState<'cases' | 'history'>('cases');

  // New Case Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');

  // AI Article Picker / Scout Modal State
  const [scoutModalVisible, setScoutModalVisible] = useState(false);
  const [selectedCase, setSelectedCase] = useState<Case | null>(null);
  const [scoutedArticles, setScoutedArticles] = useState<Article[]>([]);
  const [isScouting, setIsScouting] = useState(false);

  // Expanded answer IDs in history view
  const [expandedAnswers, setExpandedAnswers] = useState<Record<string, boolean>>({});

  const handleCreate = () => {
    if (!title.trim()) return;
    createCase(
      { title: title.trim(), description: desc.trim() },
      {
        onSuccess: (newCase) => {
          setShowCreateModal(false);
          setTitle('');
          setDesc('');
          if (newCase) {
            handleOpenScout(newCase);
          }
        },
      },
    );
  };

  const handleOpenScout = async (c: Case) => {
    setSelectedCase(c);
    setScoutModalVisible(true);
    setIsScouting(true);
    try {
      const results = await scoutArticlesForCase(c.id, c.title);
      setScoutedArticles(results);
    } catch (_e) {
      setScoutedArticles([]);
    } finally {
      setIsScouting(false);
    }
  };

  const handlePickArticle = (article: Article) => {
    if (!selectedCase) return;
    addArticle(
      { caseId: selectedCase.id, article },
      {
        onSuccess: () => {
          refetchCases();
        },
      },
    );
  };

  const toggleExpand = (id: string) => {
    setExpandedAnswers((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openInChat = (_question: string, caseTitle?: string) => {
    if (selectedCase) {
      setContext({ id: selectedCase.id, headline: caseTitle || selectedCase.title } as any);
    }
    router.push('/(tabs)/chat');
  };

  const renderCaseCard = ({ item }: { item: Case }) => {
    const articleCount = item.articleIds?.length ?? 0;
    const claims = item.claims ?? [];
    const claimsCount = claims.length;
    const verifiedCount = claims.filter((c) => c.status === 'verified').length;
    const disputedCount = claims.filter((c) => c.status === 'disputed').length;
    const updatedStr = item.updatedAt || item.createdAt || new Date().toISOString();

    return (
      <GlassSurface borderRadius={22} intensity={40} style={styles.caseCardOuter}>
        <Pressable
          style={styles.cardHeader}
          onPress={() => router.push(`/case/${item.id}`)}
        >
          <View style={[styles.caseIcon, { backgroundColor: tokens.accent + '22' }]}>
            <Briefcase size={20} color={tokens.accent} />
          </View>
          <View style={styles.caseInfo}>
            <Text style={[styles.caseTitle, { color: tokens.primary }]} numberOfLines={1}>
              {item.title}
            </Text>
            {Boolean(item.description) && (
              <Text style={[styles.caseDesc, { color: tokens.secondary }]} numberOfLines={2}>
                {item.description}
              </Text>
            )}
            <Text style={[styles.caseMeta, { color: tokens.secondary }]}>
              {articleCount} articles · {claimsCount} claims · Updated {relativeTime(updatedStr)}
            </Text>
          </View>
          <ChevronRight size={18} color={tokens.secondary} />
        </Pressable>

        {/* Evidence Verification Bar & Source Outlet Pills */}
        {(claimsCount > 0 || (item.sources && item.sources.length > 0)) && (
          <View style={styles.dossierSection}>
            {claimsCount > 0 && (
              <View style={styles.progressWrap}>
                <View style={styles.progressLabels}>
                  <View style={styles.progressTitleRow}>
                    <ShieldCheck size={12} color="#10B981" />
                    <Text style={[styles.progressText, { color: tokens.secondary }]}>
                      {verifiedCount}/{claimsCount} verified
                      {disputedCount > 0 ? ` · ${disputedCount} disputed` : ''}
                    </Text>
                  </View>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: tokens.glassSubtle ?? tokens.border }]}>
                  {verifiedCount > 0 && (
                    <View
                      style={{
                        flex: verifiedCount,
                        backgroundColor: '#10B981',
                        height: '100%',
                      }}
                    />
                  )}
                  {disputedCount > 0 && (
                    <View
                      style={{
                        flex: disputedCount,
                        backgroundColor: '#EF4444',
                        height: '100%',
                      }}
                    />
                  )}
                  {claimsCount - verifiedCount - disputedCount > 0 && (
                    <View
                      style={{
                        flex: claimsCount - verifiedCount - disputedCount,
                        backgroundColor: '#94A3B8',
                        height: '100%',
                      }}
                    />
                  )}
                </View>
              </View>
            )}

            {item.sources && item.sources.length > 0 && (
              <View style={styles.outletPillsRow}>
                {item.sources.slice(0, 3).map((src, idx) => (
                  <View
                    key={src.id || idx}
                    style={[
                      styles.outletMiniPill,
                      {
                        backgroundColor: tokens.glassSubtle ?? tokens.chipBg,
                        borderColor: tokens.glassBorder ?? tokens.border,
                      },
                    ]}
                  >
                    <Text style={[styles.outletMiniText, { color: tokens.primary }]} numberOfLines={1}>
                      {src.outlet}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* AI Action Buttons for this case */}
        <View style={[styles.cardActions, { borderTopColor: tokens.glassBorder ?? tokens.border }]}>
          <Pressable
            style={[
              styles.scoutBtn,
              {
                backgroundColor: tokens.accent + '18',
                borderColor: tokens.accent + '45',
              },
            ]}
            onPress={() => handleOpenScout(item)}
          >
            <Sparkles size={14} color={tokens.accent} />
            <Text style={[styles.scoutBtnText, { color: tokens.accent }]}>
              AI Pick Articles
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.askAiBtn,
              {
                backgroundColor: tokens.glassSubtle ?? 'transparent',
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            onPress={() => {
              setContext({ id: item.id, headline: item.title } as any);
              router.push('/(tabs)/chat');
            }}
          >
            <Bot size={14} color={tokens.primary} />
            <Text style={[styles.askAiBtnText, { color: tokens.primary }]}>
              Ask AI Assistant
            </Text>
          </Pressable>
        </View>
      </GlassSurface>
    );
  };

  const renderHistoryEntry = ({ item }: { item: AiHistoryEntry }) => {
    const isExpanded = expandedAnswers[item.id];
    return (
      <GlassSurface
        borderRadius={20}
        intensity={38}
        style={styles.historyCardOuter}
        contentStyle={styles.historyCard}
      >
        <View style={styles.historyHeader}>
          <View style={styles.badgeRow}>
            <View style={[styles.aiBadge, { backgroundColor: tokens.accent + '22' }]}>
              <Bot size={12} color={tokens.accent} />
              <Text style={[styles.aiBadgeText, { color: tokens.accent }]}>AI Agent</Text>
            </View>
            <Text style={[styles.historyDate, { color: tokens.secondary }]}>
              {item.created_at ? relativeTime(item.created_at) : 'Recent'}
            </Text>
          </View>
          <Text style={[styles.historyQuestion, { color: tokens.primary }]}>
            {item.question}
          </Text>
        </View>

        <View
          style={[
            styles.answerBox,
            {
              backgroundColor: tokens.glassSubtle ?? tokens.aiBubble,
              borderColor: tokens.glassBorder ?? tokens.border,
            },
          ]}
        >
          <Text
            style={[styles.historyAnswer, { color: tokens.aiBubbleText }]}
            numberOfLines={isExpanded ? undefined : 4}
            selectable
          >
            {item.answer}
          </Text>
          {item.answer.length > 220 && (
            <Pressable onPress={() => toggleExpand(item.id)} style={styles.readMoreBtn}>
              <Text style={[styles.readMoreText, { color: tokens.accent }]}>
                {isExpanded ? 'Show less ▲' : 'Read full answer ▼'}
              </Text>
            </Pressable>
          )}
        </View>

        {item.citations && item.citations.length > 0 && (
          <View style={styles.citationsRow}>
            {item.citations.slice(0, 3).map((cit, idx) => (
              <Pressable
                key={idx}
                style={[
                  styles.citPill,
                  {
                    borderColor: tokens.glassBorder ?? tokens.border,
                    backgroundColor: tokens.glassSubtle ?? 'transparent',
                  },
                ]}
                onPress={() => Linking.openURL(cit.url)}
              >
                <ExternalLink size={10} color={tokens.accent} />
                <Text style={[styles.citText, { color: tokens.accent }]} numberOfLines={1}>
                  {(cit as any).outlet || cit.source || 'Source'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        <View style={styles.historyFooter}>
          <Pressable
            style={[styles.resumeBtn, { backgroundColor: tokens.accent }]}
            onPress={() => openInChat(item.question)}
          >
            <Text style={[styles.resumeBtnText, { color: '#fff' }]}>
              Continue in AI Chat →
            </Text>
          </Pressable>
        </View>
      </GlassSurface>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      <AmbientBackground />

      {/* Frosted Top Header */}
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
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: tokens.primary }]}>Investigations</Text>
            <Text style={[styles.subtitle, { color: tokens.secondary }]}>
              Write cases, pick verified sources with AI, and track research logs
            </Text>
          </View>
          <Pressable
            onPress={() => setShowCreateModal(true)}
            style={[styles.addBtn, { backgroundColor: tokens.accent }]}
            accessibilityLabel="Write a new case"
          >
            <Plus size={20} color="#fff" />
          </Pressable>
        </View>

        {/* Glass Pill Tab Switcher */}
        <View style={styles.segmentedWrap}>
          <Pressable
            style={[
              styles.segPill,
              activeTab === 'cases' && {
                backgroundColor: tokens.accent + '22',
                borderColor: tokens.accent,
              },
              activeTab !== 'cases' && {
                borderColor: tokens.glassBorder ?? tokens.border,
                backgroundColor: tokens.glassSubtle ?? 'transparent',
              },
            ]}
            onPress={() => setActiveTab('cases')}
          >
            <Briefcase size={15} color={activeTab === 'cases' ? tokens.accent : tokens.secondary} />
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === 'cases' ? tokens.accent : tokens.secondary,
                  fontWeight: activeTab === 'cases' ? '700' : '500',
                },
              ]}
            >
              My Cases ({cases?.length ?? 0})
            </Text>
          </Pressable>

          <Pressable
            style={[
              styles.segPill,
              activeTab === 'history' && {
                backgroundColor: tokens.accent + '22',
                borderColor: tokens.accent,
              },
              activeTab !== 'history' && {
                borderColor: tokens.glassBorder ?? tokens.border,
                backgroundColor: tokens.glassSubtle ?? 'transparent',
              },
            ]}
            onPress={() => setActiveTab('history')}
          >
            <History size={15} color={activeTab === 'history' ? tokens.accent : tokens.secondary} />
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === 'history' ? tokens.accent : tokens.secondary,
                  fontWeight: activeTab === 'history' ? '700' : '500',
                },
              ]}
            >
              AI Research History
            </Text>
          </Pressable>
        </View>
      </View>

      {/* View 1: My Cases List */}
      {activeTab === 'cases' && (
        isLoading ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={tokens.accent} />
        ) : (
          <FlatList
            data={cases ?? []}
            keyExtractor={(item) => item.id}
            renderItem={renderCaseCard}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <GlassSurface borderRadius={24} contentStyle={styles.emptyState}>
                <View style={[styles.emptyIconCircle, { backgroundColor: tokens.accent + '18' }]}>
                  <Briefcase size={34} color={tokens.accent} />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.primary }]}>
                  No Investigation Cases Yet
                </Text>
                <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                  Write an investigation topic, and our AI assistant will help you scout and pick the most relevant news articles.
                </Text>
                <Pressable
                  style={[styles.createFirstBtn, { backgroundColor: tokens.accent }]}
                  onPress={() => setShowCreateModal(true)}
                >
                  <Plus size={16} color="#fff" />
                  <Text style={styles.createFirstBtnText}>Write Your First Case</Text>
                </Pressable>
              </GlassSurface>
            }
          />
        )
      )}

      {/* View 2: AI Research History */}
      {activeTab === 'history' && (
        isLoadingHistory ? (
          <ActivityIndicator style={{ marginTop: 40 }} color={tokens.accent} />
        ) : (
          <FlatList
            data={aiHistory ?? []}
            keyExtractor={(item) => item.id}
            renderItem={renderHistoryEntry}
            contentContainerStyle={styles.list}
            ListEmptyComponent={
              <GlassSurface borderRadius={24} contentStyle={styles.emptyState}>
                <View style={[styles.emptyIconCircle, { backgroundColor: tokens.accent + '18' }]}>
                  <Bot size={34} color={tokens.accent} />
                </View>
                <Text style={[styles.emptyTitle, { color: tokens.primary }]}>
                  No AI Research History Yet
                </Text>
                <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                  Questions you ask the AI research assistant will be automatically saved in your research archive for quick reference.
                </Text>
                <Pressable
                  style={[styles.createFirstBtn, { backgroundColor: tokens.accent }]}
                  onPress={() => router.push('/(tabs)/chat')}
                >
                  <Bot size={16} color="#fff" />
                  <Text style={styles.createFirstBtnText}>Open AI Chat</Text>
                </Pressable>
              </GlassSurface>
            }
          />
        )
      )}

      {/* Modal 1: Write New Case */}
      <Modal visible={showCreateModal} animationType="slide" presentationStyle="pageSheet">
        <BlurTargetProvider>
          <View style={[styles.modal, { backgroundColor: tokens.bg }]}>
          <AmbientBackground />
          <View style={styles.modalHeaderRow}>
            <Text style={[styles.modalTitle, { color: tokens.primary }]}>Write Investigation Case</Text>
            <Pressable onPress={() => setShowCreateModal(false)} hitSlop={8}>
              <X size={20} color={tokens.secondary} />
            </Pressable>
          </View>
          <Text style={[styles.modalSub, { color: tokens.secondary }]}>
            Define your investigation topic. Once written, the AI will scout and pick relevant articles for you.
          </Text>

          <TextInput
            style={[
              styles.modalInput,
              {
                backgroundColor: tokens.glassBg ?? tokens.inputBg,
                color: tokens.inputText,
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            placeholder="Case title (e.g. India-China Trade & Border Relations)"
            placeholderTextColor={tokens.secondary}
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            style={[
              styles.modalInput,
              styles.modalTextArea,
              {
                backgroundColor: tokens.glassBg ?? tokens.inputBg,
                color: tokens.inputText,
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            placeholder="Investigation notes & description (what do you want to explore?)"
            placeholderTextColor={tokens.secondary}
            value={desc}
            onChangeText={setDesc}
            multiline
            numberOfLines={4}
          />

          <View style={styles.modalBtns}>
            <Pressable
              style={[
                styles.modalBtn,
                { borderColor: tokens.glassBorder ?? tokens.border, borderWidth: 1 },
              ]}
              onPress={() => setShowCreateModal(false)}
            >
              <Text style={[styles.modalBtnText, { color: tokens.secondary }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.modalBtn, { backgroundColor: tokens.accent }]}
              onPress={handleCreate}
              disabled={isPending || !title.trim()}
            >
              {isPending ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={[styles.modalBtnText, { color: '#fff' }]}>Save & Pick Articles</Text>
              )}
            </Pressable>
          </View>
        </View>
        </BlurTargetProvider>
      </Modal>

      {/* Modal 2: AI Scout & Article Picker Modal */}
      <Modal visible={scoutModalVisible} animationType="slide" presentationStyle="pageSheet">
        <BlurTargetProvider>
          <View style={[styles.modal, { backgroundColor: tokens.bg }]}>
          <AmbientBackground />
          <View style={styles.modalHeaderRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.badgeRow}>
                <Sparkles size={16} color={tokens.accent} />
                <Text style={[styles.modalTitle, { color: tokens.primary }]}>AI Article Picker</Text>
              </View>
              <Text style={[styles.modalSub, { color: tokens.secondary }]} numberOfLines={1}>
                Case: {selectedCase?.title}
              </Text>
            </View>
            <Pressable onPress={() => setScoutModalVisible(false)} hitSlop={8}>
              <X size={20} color={tokens.secondary} />
            </Pressable>
          </View>

          {isScouting ? (
            <View style={styles.scoutLoading}>
              <ActivityIndicator size="large" color={tokens.accent} />
              <Text style={[styles.scoutLoadingText, { color: tokens.secondary }]}>
                AI is scouting articles matching "{selectedCase?.title}"…
              </Text>
            </View>
          ) : (
            <FlatList
              data={scoutedArticles}
              keyExtractor={(item, index) => item.id || `scout-${index}`}
              contentContainerStyle={{ paddingVertical: 12, gap: 12 }}
              ListEmptyComponent={
                <View style={styles.emptyState}>
                  <Text style={[styles.emptyText, { color: tokens.secondary }]}>
                    No articles found for this topic. Try adding broader keywords.
                  </Text>
                </View>
              }
              renderItem={({ item }) => {
                const isPicked = selectedCase?.articleIds?.includes(item.id);
                return (
                  <GlassSurface borderRadius={16} intensity={36} contentStyle={styles.pickCard}>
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
                  </GlassSurface>
                );
              }}
            />
          )}

          <Pressable
            style={[styles.doneBtn, { backgroundColor: tokens.accent }]}
            onPress={() => setScoutModalVisible(false)}
          >
            <Text style={[styles.doneBtnText, { color: '#fff' }]}>Done</Text>
          </Pressable>
        </View>
        </BlurTargetProvider>
      </Modal>
    </SafeAreaView>
  );
}

export default function CasesScreen() {
  return (
    <BlurTargetProvider>
      <CasesScreenContent />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  stickyHeader: {
    borderBottomWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  title: { fontSize: 26, fontFamily: 'DMSerifDisplay_400Regular' },
  subtitle: { fontSize: 12, fontFamily: 'Outfit_300Light', marginTop: 2 },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.4)',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  segmentedWrap: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  segPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 100,
    borderWidth: 1,
  },
  tabText: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
  },
  list: { padding: 16, gap: 14, paddingBottom: 118 },
  caseCardOuter: {
    width: '100%',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 14,
  },
  caseIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caseInfo: { flex: 1 },
  caseTitle: { fontSize: 17, fontFamily: 'DMSerifDisplay_400Regular', marginBottom: 4 },
  caseDesc: { fontSize: 12, fontFamily: 'Outfit_300Light', marginBottom: 6, lineHeight: 16 },
  caseMeta: { fontSize: 11, fontFamily: 'Outfit_300Light' },
  dossierSection: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 10,
  },
  progressWrap: {
    gap: 5,
  },
  progressLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  progressText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  outletPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  outletMiniPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
  },
  outletMiniText: {
    fontSize: 10,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  cardActions: {
    flexDirection: 'row',
    padding: 12,
    gap: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  scoutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  scoutBtnText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  askAiBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  askAiBtnText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  historyCardOuter: {
    width: '100%',
  },
  historyCard: {
    padding: 16,
    gap: 12,
  },
  historyHeader: {
    gap: 6,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
  },
  aiBadgeText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  historyDate: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
  },
  historyQuestion: {
    fontSize: 16,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginTop: 4,
  },
  answerBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  historyAnswer: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
    lineHeight: 19,
  },
  readMoreBtn: {
    marginTop: 6,
  },
  readMoreText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  citationsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  citPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    maxWidth: 120,
  },
  historyFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  resumeBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 100,
  },
  resumeBtnText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  emptyState: { alignItems: 'center', paddingVertical: 44, paddingHorizontal: 24, gap: 12 },
  emptyIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'DMSerifDisplay_400Regular',
    textAlign: 'center',
  },
  emptyText: { fontSize: 13, fontFamily: 'Outfit_300Light', textAlign: 'center', lineHeight: 20 },
  createFirstBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 100,
    marginTop: 8,
  },
  createFirstBtnText: {
    color: '#fff',
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  modal: { flex: 1, padding: 20, paddingTop: 40 },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 22, fontFamily: 'DMSerifDisplay_400Regular' },
  modalSub: { fontSize: 12, fontFamily: 'Outfit_300Light', marginBottom: 16 },
  modalInput: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    marginBottom: 14,
  },
  modalTextArea: { minHeight: 110, textAlignVertical: 'top' },
  modalBtns: { flexDirection: 'row', gap: 12, marginTop: 8 },
  modalBtn: { flex: 1, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  modalBtnText: { fontSize: 14, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  scoutLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  scoutLoadingText: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
    textAlign: 'center',
    maxWidth: 260,
  },
  pickCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  pickOutlet: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
    marginBottom: 2,
  },
  pickHeadline: {
    fontSize: 14,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginBottom: 4,
  },
  pickSummary: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    lineHeight: 16,
  },
  pickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 100,
  },
  pickBtnText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  doneBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 12,
  },
  doneBtnText: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
});
