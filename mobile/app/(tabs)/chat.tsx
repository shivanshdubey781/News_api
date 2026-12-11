import React, { useCallback, useRef, useState, useEffect } from 'react';
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { BlurView } from 'expo-blur';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  Send,
  Mic,
  Sparkles,
  Trash2,
  ExternalLink,
  X,
  FileText,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider, useBlurTarget } from '../../src/theme/BlurTargetContext';
import { useAiStore } from '../../src/store/aiStore';
import { streamAsk } from '../../src/api/streaming';
import AmbientBackground from '../../src/components/AmbientBackground';
import GlassSurface from '../../src/components/GlassSurface';
import type { AiMessage } from '../../src/types';

const QUICK_ACTIONS = [
  { id: 'summarize', label: '✨ Summarize top stories', prompt: 'Summarize the latest top stories, once per story.' },
  { id: 'compare', label: '⚖️ Compare outlets', prompt: 'Compare how outlets cover the current story. Cite actual reporting and explain any coverage gaps.' },
  { id: 'keypoints', label: '💡 Key takeaways', prompt: 'Give the key takeaways from the latest news.' },
  { id: 'timeline', label: '🕒 Build timeline', prompt: 'Build a timeline from the dated source reports.' },
  { id: 'odisha', label: '📰 Regional & state news', prompt: 'Show the latest Indian regional and state news.' },
  { id: 'china', label: '🌐 Geopolitics & world', prompt: 'Summarize the latest world and geopolitics news.' },
];

function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  useEffect(() => {
    const timeout = setTimeout(() => {
      y.value = withRepeat(
        withSequence(
          withTiming(-6, { duration: 300 }),
          withTiming(0, { duration: 300 }),
        ),
        -1,
        false,
      );
    }, delay);
    return () => clearTimeout(timeout);
  }, [delay, y]);
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4 }, style]} />;
}

function TypingIndicator() {
  const { tokens } = useTheme();
  return (
    <GlassSurface
      borderRadius={18}
      intensity={38}
      style={{ alignSelf: 'flex-start' }}
      contentStyle={styles.typingInner}
    >
      {[0, 150, 300].map((delay, i) => (
        <View key={i} style={{ backgroundColor: tokens.accent, borderRadius: 4 }}>
          <Dot delay={delay} />
        </View>
      ))}
    </GlassSurface>
  );
}

function ChatScreenContent() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const insets = useSafeAreaInsets();
  const {
    context,
    messages,
    clearMessages,
    addMessage,
    updateLastAssistantMessage,
    setLastMessageCitations,
    setContext,
  } = useAiStore();
  const [input, setInput] = useState('');
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const streamRef = useRef<{ abort: () => void } | null>(null);
  const flatRef = useRef<FlatList>(null);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollToBottom = useCallback((animated = true) => {
    setTimeout(() => {
      flatRef.current?.scrollToEnd({ animated });
    }, 100);
  }, []);

  useEffect(() => {
    scrollToBottom(false);
  }, [messages.length, scrollToBottom]);

  const sendMessage = useCallback(
    (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      streamRef.current?.abort();
      Keyboard.dismiss();
      setInput('');

      const userMsg: AiMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: clean,
      };
      addMessage(userMsg);

      const aiMsg: AiMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: '',
        isStreaming: true,
        unverified: false,
      };
      addMessage(aiMsg);

      scrollToBottom();

      streamRef.current = streamAsk({
        articleId: context?.id,
        message: clean,
        onToken: (token) => {
          updateLastAssistantMessage(token);
          scrollToBottom();
        },
        onDone: (citations, unverified) => {
          setLastMessageCitations(citations, unverified);
          scrollToBottom();
        },
        onError: (_err) => {
          updateLastAssistantMessage('\n\n[Error receiving response]', true);
        },
      });
    },
    [context, addMessage, updateLastAssistantMessage, setLastMessageCitations, scrollToBottom],
  );

  const renderMessage = useCallback(
    ({ item }: { item: AiMessage }) => {
      const isUser = item.role === 'user';
      if (item.isStreaming && item.content === '') {
        return (
          <View style={[styles.msgRow, styles.msgRowAi]}>
            <TypingIndicator />
          </View>
        );
      }

      if (isUser) {
        return (
          <View style={[styles.msgRow, styles.msgRowUser]}>
            <View
              style={[
                styles.bubble,
                styles.userBubble,
                { backgroundColor: tokens.userBubble },
              ]}
            >
              <Text
                style={[styles.bubbleText, { color: tokens.userBubbleText }]}
                selectable
              >
                {item.content}
              </Text>
            </View>
          </View>
        );
      }

      return (
        <View style={[styles.msgRow, styles.msgRowAi]}>
          <GlassSurface
            borderRadius={20}
            intensity={42}
            style={styles.aiGlassOuter}
            contentStyle={styles.aiBubbleInner}
          >
            <Text
              style={[styles.bubbleText, { color: tokens.aiBubbleText }]}
              selectable
            >
              {item.content}
              {item.isStreaming ? ' ▌' : ''}
            </Text>

            {item.citations && item.citations.length > 0 && (
              <View style={[styles.citationsContainer, { borderTopColor: tokens.border }]}>
                <Text style={[styles.citationsLabel, { color: tokens.secondary }]}>Sources:</Text>
                <View style={styles.citations}>
                  {item.citations.map((c, i) => (
                    <Pressable
                      key={i}
                      style={[
                        styles.citationPill,
                        {
                          borderColor: tokens.glassBorder ?? tokens.border,
                          backgroundColor: tokens.glassSubtle ?? tokens.card,
                        },
                      ]}
                      onPress={() => Linking.openURL(c.url)}
                    >
                      <ExternalLink size={11} color={tokens.accent} />
                      <Text style={[styles.citationText, { color: tokens.accent }]} numberOfLines={1}>
                        {c.source || c.title || 'Source'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </GlassSurface>
        </View>
      );
    },
    [tokens],
  );

  // Clear floating tab bar when keyboard is closed
  const bottomBarPadding = keyboardOpen ? 10 : Math.max(insets.bottom, 12) + 72;

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: tokens.bg }]}>
      <AmbientBackground />

      {/* Frosted Top Header */}
      <View
        style={[
          styles.header,
          {
            borderBottomColor: tokens.glassBorder ?? tokens.border,
            backgroundColor: tokens.glassBg ?? tokens.card,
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
        <View style={styles.headerTitleGroup}>
          <Image
            source={require('../../assets/sneha-profile.png')}
            style={styles.headerIconCircle}
            contentFit="cover"
            accessibilityLabel="Sneha's AI profile"
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: tokens.primary }]}>Sneha's AI</Text>
            <Text style={[styles.headerSubtitle, { color: tokens.secondary }]}>
              AI Research Assistant · Live
            </Text>
          </View>
        </View>
        {messages.length > 0 && (
          <Pressable
            onPress={clearMessages}
            hitSlop={8}
            style={styles.clearBtn}
            accessibilityLabel="Clear chat"
          >
            <Trash2 size={18} color={tokens.secondary} />
          </Pressable>
        )}
      </View>

      {/* Glassmorphic Pinned Article Context Banner */}
      {context && (
        <GlassSurface
          borderRadius={16}
          intensity={38}
          style={styles.contextBanner}
          contentStyle={styles.contextBar}
        >
          <View style={[styles.contextIconPill, { backgroundColor: tokens.accent + '20' }]}>
            <FileText size={14} color={tokens.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.contextEyebrow, { color: tokens.accent }]}>
              PINNED STORY CONTEXT
            </Text>
            <Text style={[styles.contextText, { color: tokens.primary }]} numberOfLines={1}>
              {context.headline}
            </Text>
          </View>
          <Pressable onPress={() => setContext(null)} hitSlop={8}>
            <X size={15} color={tokens.secondary} />
          </Pressable>
        </GlassSurface>
      )}

      {/* Message List */}
      <FlatList
        ref={flatRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        style={styles.messagesList}
        contentContainerStyle={[
          styles.messagesContent,
          messages.length === 0 && styles.messagesEmptyContent,
        ]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <GlassSurface
              borderRadius={28}
              intensity={42}
              style={styles.emptyGlassCard}
              contentStyle={styles.emptyGlassInner}
            >
              <View style={[styles.emptyIconBadge, { backgroundColor: tokens.accent + '22' }]}>
                <Sparkles size={32} color={tokens.accent} />
              </View>
              <Text style={[styles.emptyHeading, { color: tokens.primary }]}>
                Sneha's AI Assistant
              </Text>
              <Text style={[styles.emptySubheading, { color: tokens.secondary }]}>
                Ask questions about today's headlines, regional reports, international diplomacy, or compare multi-outlet coverage.
              </Text>

              <View style={styles.chipsGrid}>
                {QUICK_ACTIONS.map((a) => (
                  <Pressable
                    key={a.id}
                    style={[
                      styles.quickChip,
                      {
                        backgroundColor: tokens.glassSubtle ?? tokens.card,
                        borderColor: tokens.glassBorder ?? tokens.border,
                      },
                    ]}
                    onPress={() => sendMessage(a.prompt)}
                  >
                    <Text style={[styles.quickChipText, { color: tokens.primary }]}>{a.label}</Text>
                  </Pressable>
                ))}
              </View>
            </GlassSurface>
          </View>
        }
      />

      {/* Downside Frosted Input Composer */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        <View
          style={[
            styles.downsideInputContainer,
            {
              backgroundColor: tokens.glassStrong ?? tokens.card,
              borderTopColor: tokens.glassBorder ?? tokens.border,
              paddingBottom: bottomBarPadding,
            },
          ]}
        >
          <BlurView
            intensity={Platform.OS === 'ios' ? 48 : 26}
            tint={isDark ? 'dark' : 'light'}
            blurTarget={blurTarget}
            blurMethod="dimezisBlurViewSdk31Plus"
            style={StyleSheet.absoluteFill}
          />

          {/* Quick scrollable chips when conversation is active */}
          {messages.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.bottomChipsScroll}
            >
              {QUICK_ACTIONS.slice(0, 4).map((a) => (
                <Pressable
                  key={a.id}
                  style={[
                    styles.smallChip,
                    {
                      backgroundColor: tokens.glassSubtle ?? tokens.chipBg,
                      borderColor: tokens.glassBorder ?? tokens.border,
                    },
                  ]}
                  onPress={() => sendMessage(a.prompt)}
                >
                  <Text style={[styles.smallChipText, { color: tokens.primary }]}>
                    {a.label}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}

          {/* Text Input Row */}
          <View style={styles.inputRow}>
            <TextInput
              style={[
                styles.textInput,
                {
                  backgroundColor: tokens.inputBg,
                  color: tokens.inputText,
                  borderColor: tokens.glassBorder ?? tokens.border,
                },
              ]}
              placeholder="Ask a question…"
              placeholderTextColor={tokens.secondary}
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={1000}
              returnKeyType="send"
              onSubmitEditing={() => sendMessage(input)}
            />
            <Pressable style={styles.micBtn} hitSlop={8}>
              <Mic size={20} color={tokens.secondary} />
            </Pressable>
            <Pressable
              style={[
                styles.sendBtn,
                {
                  backgroundColor: input.trim() ? tokens.accent : tokens.border,
                  opacity: input.trim() ? 1 : 0.6,
                },
              ]}
              onPress={() => sendMessage(input)}
              disabled={!input.trim()}
              accessibilityLabel="Send message"
            >
              <Send size={16} color="#fff" />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function ChatScreen() {
  return (
    <BlurTargetProvider>
      <ChatScreenContent />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    overflow: 'hidden',
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.65)',
  },
  headerTitle: {
    fontSize: 16,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
  },
  clearBtn: {
    padding: 8,
  },
  contextBanner: {
    marginHorizontal: 14,
    marginTop: 10,
  },
  contextBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  contextIconPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextEyebrow: {
    fontSize: 9,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  contextText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
  },
  messagesList: {
    flex: 1,
  },
  messagesContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  messagesEmptyContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  msgRow: {
    marginVertical: 6,
  },
  msgRowUser: {
    alignItems: 'flex-end',
  },
  msgRowAi: {
    alignItems: 'flex-start',
  },
  typingInner: {
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  userBubble: {
    borderBottomRightRadius: 4,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
  },
  aiGlassOuter: {
    maxWidth: '88%',
  },
  aiBubbleInner: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  bubbleText: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    lineHeight: 21,
  },
  citationsContainer: {
    marginTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  citationsLabel: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
    marginBottom: 6,
  },
  citations: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  citationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citationText: {
    fontSize: 11,
    fontFamily: 'DMSans_500Medium',
    maxWidth: 140,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  emptyGlassCard: {
    width: '100%',
  },
  emptyGlassInner: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 26,
  },
  emptyIconBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyHeading: {
    fontSize: 22,
    fontFamily: 'DMSerifDisplay_400Regular',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubheading: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
    maxWidth: 320,
  },
  chipsGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'center',
  },
  quickChip: {
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  quickChipText: {
    fontSize: 12,
    fontFamily: 'Outfit_300Light',
    fontWeight: '500',
  },
  downsideInputContainer: {
    borderTopWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 10,
    overflow: 'hidden',
  },
  bottomChipsScroll: {
    gap: 6,
    paddingBottom: 8,
  },
  smallChip: {
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  smallChipText: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textInput: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    maxHeight: 100,
  },
  micBtn: {
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
