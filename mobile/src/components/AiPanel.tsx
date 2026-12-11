import React, { useCallback, useRef, useState } from 'react';
import {
  Keyboard,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import BottomSheet, {
  BottomSheetFlatList,
  BottomSheetFooter,
  BottomSheetTextInput,
  BottomSheetView,
  BottomSheetScrollView,
  type BottomSheetFlatListMethods,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { X, Send, Mic, Sparkles, Trash2, ExternalLink } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useAiStore } from '../store/aiStore';
import { streamAsk } from '../api/streaming';
import type { AiMessage } from '../types';

const QUICK_ACTIONS = [
  { id: 'summarize', label: '\u2728 Summarize', prompt: 'Summarize this article using its provided text.' },
  { id: 'compare', label: '\u2696\uFE0F Compare outlets', prompt: 'Compare actual coverage of this story across outlets. Cite sources and explain missing coverage.' },
  { id: 'keypoints', label: '\uD83D\uDCA1 Key takeaways', prompt: 'List the key takeaways from this article.' },
  { id: 'timeline', label: '\uD83D\uDD50 Build timeline', prompt: 'Build a timeline using only dates stated in the sources.' },
  { id: 'scout', label: '\uD83D\uDD0D Scout sources', prompt: 'Find related news sources for this story and list their URLs.' },
];

function Dot({ delay }: { delay: number }) {
  const y = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  React.useEffect(() => {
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
    <View style={[styles.bubble, { backgroundColor: tokens.aiBubble, alignSelf: 'flex-start', flexDirection: 'row', gap: 4, paddingVertical: 12 }]}>
      {[0, 150, 300].map((delay, i) => (
        <View key={i} style={{ backgroundColor: tokens.secondary, borderRadius: 4 }}>
          <Dot delay={delay} />
        </View>
      ))}
    </View>
  );
}

export default function AiPanel() {
  const { tokens } = useTheme();
  const { isOpen, context, messages, close, clearMessages, addMessage, updateLastAssistantMessage, setLastMessageCitations } = useAiStore();
  const sheetRef = useRef<BottomSheet>(null);
  const [input, setInput] = useState('');
  const streamRef = useRef<{ abort: () => void } | null>(null);
  const flatRef = useRef<BottomSheetFlatListMethods>(null);

  const scrollToBottom = () => {
    // @ts-ignore — scrollToEnd exists at runtime
    flatRef.current?.scrollToEnd?.({ animated: true });
  };

  const snapPoints = React.useMemo(() => ['55%', '94%'], []);

  React.useEffect(() => {
    if (isOpen) {
      sheetRef.current?.snapToIndex(0);
    } else {
      streamRef.current?.abort();
      sheetRef.current?.close();
    }
  }, [isOpen]);

  React.useEffect(() => () => streamRef.current?.abort(), [context?.id]);

  const sendMessage = useCallback(
    (text: string) => {
      if (!text.trim()) return;
      streamRef.current?.abort();
      Keyboard.dismiss();
      setInput('');

      const userMsg: AiMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        content: text.trim(),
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

      setTimeout(() => scrollToBottom(), 100);

      streamRef.current = streamAsk({
        articleId: context?.id,
        article: context ?? undefined,
        message: text.trim(),
        onToken: (token) => {
          updateLastAssistantMessage(token);
          scrollToBottom();
        },
        onDone: (citations, unverified) => {
          setLastMessageCitations(citations, unverified);
        },
        onError: (_err) => {
          updateLastAssistantMessage('\n\n[Error receiving response]', true);
        },
      });
    },
    [context, addMessage, updateLastAssistantMessage, setLastMessageCitations],
  );

  const renderFooter = useCallback(
    (props: BottomSheetFooterProps) => (
      <BottomSheetFooter {...props} bottomInset={0}>
        <BottomSheetView style={[styles.inputRow, { backgroundColor: tokens.card, borderTopColor: tokens.border }]}>
          <BottomSheetTextInput
            style={[styles.input, { backgroundColor: tokens.inputBg, color: tokens.inputText }]}
            placeholder="Ask a question..."
            placeholderTextColor={tokens.secondary}
            value={input}
            onChangeText={setInput}
            multiline
            returnKeyType="send"
            onSubmitEditing={() => sendMessage(input)}
          />
          <Pressable style={styles.iconBtn} hitSlop={8}>
            <Mic size={20} color={tokens.secondary} />
          </Pressable>
          <Pressable
            style={[styles.sendBtn, { backgroundColor: tokens.accent }]}
            onPress={() => sendMessage(input)}
            disabled={!input.trim()}
          >
            <Send size={16} color="#fff" />
          </Pressable>
        </BottomSheetView>
      </BottomSheetFooter>
    ),
    [tokens, input, sendMessage],
  );

  const renderMessage = useCallback(
    ({ item }: { item: AiMessage }) => {
      const isUser = item.role === 'user';
      return (
        <View style={[styles.msgRow, isUser && styles.msgRowUser]}>
          {item.isStreaming && item.content === '' ? (
            <TypingIndicator />
          ) : (
            <View
              style={[
                styles.bubble,
                isUser
                  ? { backgroundColor: tokens.userBubble, alignSelf: 'flex-end' }
                  : { backgroundColor: tokens.aiBubble, alignSelf: 'flex-start' },
              ]}
            >
              {/* Unverified badge removed per product requirements */}
              <Text
                style={[
                  styles.bubbleText,
                  { color: isUser ? tokens.userBubbleText : tokens.aiBubbleText },
                ]}
              >
                {item.content}
                {item.isStreaming ? '▌' : ''}
              </Text>
              {item.citations && item.citations.length > 0 && (
                <View style={styles.citations}>
                  {item.citations.map((c, i) => (
                    <Pressable
                      key={i}
                      style={[styles.citationPill, { borderColor: tokens.border }]}
                      onPress={() => Linking.openURL(c.url)}
                    >
                      <ExternalLink size={10} color={tokens.accent} />
                      <Text style={[styles.citationText, { color: tokens.accent }]} numberOfLines={1}>
                        {c.source}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      );
    },
    [tokens],
  );

  // Do not mount the native sheet while closed. On some Android devices the
  // closed sheet still leaves its handle and a strip of its surface visible
  // over the tab bar during app launch.
  if (!isOpen) return null;

  return (
    <BottomSheet
      ref={sheetRef}
      snapPoints={snapPoints}
      index={-1}
      enableDynamicSizing={false}
      enablePanDownToClose
      onClose={close}
      footerComponent={renderFooter}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backgroundStyle={{ backgroundColor: tokens.card }}
      handleIndicatorStyle={{ backgroundColor: tokens.border }}
    >
      {/* Header */}
      <BottomSheetView style={[styles.header, { borderBottomColor: tokens.border }]}>
        <View style={styles.headerLeft}>
          <Sparkles size={16} color={tokens.accent} />
          <Text style={[styles.headerTitle, { color: tokens.primary }]} numberOfLines={1}>
            {context ? context.headline : 'AI Assistant'}
          </Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable onPress={clearMessages} hitSlop={8} style={styles.iconBtn}>
            <Trash2 size={18} color={tokens.secondary} />
          </Pressable>
          <Pressable onPress={close} hitSlop={8} style={styles.iconBtn}>
            <X size={18} color={tokens.secondary} />
          </Pressable>
        </View>
      </BottomSheetView>

      {/* Quick action chips */}
      <BottomSheetView style={styles.chips}>
        <BottomSheetScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {QUICK_ACTIONS.map((a) => (
            <Pressable
              key={a.id}
              style={[styles.chip, { backgroundColor: tokens.chipBg, borderColor: tokens.border }]}
              onPress={() => sendMessage(a.prompt)}
            >
              <Text style={[styles.chipText, { color: tokens.chipText }]}>{a.label}</Text>
            </Pressable>
          ))}
        </BottomSheetScrollView>
      </BottomSheetView>

      {/* Messages list (fills middle space above downside input) */}
      <BottomSheetFlatList
        ref={flatRef}
        data={messages}
        keyExtractor={(item) => item.id}
        renderItem={renderMessage}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.messages, { paddingBottom: 90 }]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Sparkles size={32} color={tokens.secondary} />
            <Text style={[styles.emptyText, { color: tokens.secondary }]}>
              Ask me anything about this story
            </Text>
          </View>
        }
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  headerTitle: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    fontWeight: '600',
    flex: 1,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    padding: 4,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chips: {
    paddingVertical: 8,
  },
  chipsScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    borderRadius: 100,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
    marginRight: 8,
  },
  chipText: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
  },
  messages: {
    paddingHorizontal: 16,
    paddingTop: 8,
    flexGrow: 1,
  },
  msgRow: {
    marginVertical: 4,
  },
  msgRowUser: {
    alignItems: 'flex-end',
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 18,
    padding: 12,
  },
  bubbleText: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    lineHeight: 20,
  },
  unverifiedBadge: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 6,
    alignSelf: 'flex-start',
  },
  unverifiedText: {
    fontSize: 11,
    color: '#92400E',
    fontWeight: '600',
  },
  citations: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  citationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  citationText: {
    fontSize: 11,
    fontFamily: 'DMSans_500Medium',
    maxWidth: 120,
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 40,
    gap: 12,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    textAlign: 'center',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    maxHeight: 100,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
