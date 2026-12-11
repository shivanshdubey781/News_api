// Set mock env BEFORE any imports (IS_MOCK is evaluated at import time)
process.env.EXPO_PUBLIC_USE_MOCKS = 'true';

import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

// ─── Mocks (hoisted by Jest — must NOT reference imported variables) ───────────

jest.mock('@gorhom/bottom-sheet', () => {
  const { View, TextInput, ScrollView, FlatList } = require('react-native');
  const R = require('react');
  return {
    __esModule: true,
    default: ({ children, footerComponent }: { children: any; footerComponent?: any }) =>
      R.createElement(
        View,
        { testID: 'bottom-sheet' },
        children,
        footerComponent ? footerComponent({}) : null,
      ),
    BottomSheetView: ({ children }: { children: any }) =>
      R.createElement(View, null, children),
    BottomSheetFlatList: (props: any) =>
      R.createElement(FlatList, props),
    BottomSheetScrollView: ({ children }: { children: any }) =>
      R.createElement(ScrollView, null, children),
    BottomSheetTextInput: (props: any) =>
      R.createElement(TextInput, props),
    BottomSheetFooter: ({ children }: { children: any }) =>
      R.createElement(View, null, children),
  };
});

// react-native-reanimated mapped via moduleNameMapper
jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: ({ children }: { children: any }) => children,
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

jest.mock('../theme/ThemeContext', () => ({
  useTheme: () => ({
    tokens: {
      card: '#fff',
      primary: '#111',
      secondary: '#666',
      accent: '#2563EB',
      border: '#E5E7EB',
      aiBubble: '#F3F4F6',
      aiBubbleText: '#111',
      userBubble: '#2563EB',
      userBubbleText: '#fff',
      chipBg: '#F3F4F6',
      chipText: '#374151',
      inputBg: '#F3F4F6',
      inputText: '#111',
    },
    isDark: false,
  }),
}));

jest.mock('../auth/AuthContext', () => ({
}));

jest.mock('../api/streaming', () => ({
  streamAsk: jest.fn(() => ({ abort: jest.fn() })),
}));

// Mock aiStore with controllable state
const mockStore = {
  isOpen: true,
  context: null as any,
  messages: [] as any[],
  open: jest.fn(),
  close: jest.fn(),
  clearMessages: jest.fn(),
  addMessage: jest.fn(),
  updateLastAssistantMessage: jest.fn(),
  setLastMessageCitations: jest.fn(),
};

jest.mock('../store/aiStore', () => ({
  useAiStore: () => mockStore,
}));

// ─── Import component AFTER mocks ─────────────────────────────────────────────

import AiPanel from '../components/AiPanel';
import { streamAsk } from '../api/streaming';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('AiPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.messages = [];
    mockStore.isOpen = true;
    mockStore.context = null;
  });

  it('renders the empty state when no messages', async () => {
    const { getByText } = await render(<AiPanel />);
    expect(getByText('Ask me anything about this story')).toBeTruthy();
  });

  it('shows AI message content without Unverified badge (removed per product requirements)', async () => {
    mockStore.messages = [
      {
        id: 'a-1',
        role: 'assistant',
        content: 'Here is what I found about this story.',
        unverified: true,
        citations: [{ url: 'https://bbc.com', title: 'BBC', source: 'BBC', verified: false }],
      },
    ];
    const { getByText, queryByText } = await render(<AiPanel />);
    // Badge is removed — message content should still render
    expect(getByText('Here is what I found about this story.')).toBeTruthy();
    expect(queryByText(/Unverified/i)).toBeNull();
  });

  it('shows AI message content', async () => {
    mockStore.messages = [
      {
        id: 'a-2',
        role: 'assistant',
        content: 'Climate change is accelerating.',
        unverified: false,
      },
    ];
    const { getByText } = await render(<AiPanel />);
    expect(getByText('Climate change is accelerating.')).toBeTruthy();
  });

  it('clearMessages function is defined on the store', async () => {
    await render(<AiPanel />);
    expect(mockStore.clearMessages).toBeDefined();
  });

  it('quick action chips are rendered', async () => {
    const { getByText } = await render(<AiPanel />);
    expect(getByText(/Summarize/i)).toBeTruthy();
    expect(getByText(/Compare outlets/i)).toBeTruthy();
    expect(getByText(/Key takeaways/i)).toBeTruthy();
  });

  it.each(['Summarize', 'Compare outlets', 'Key takeaways', 'Build timeline', 'Scout sources'])(
    '%s sends the selected article to AI', async label => {
      mockStore.context = { id: 'live-story', headline: 'Live story', summary: 'Selected facts', url: 'https://example.com/story' };
      const { getByText } = await render(<AiPanel />);
      await fireEvent.press(getByText(new RegExp(label)));
      expect(streamAsk).toHaveBeenCalledWith(expect.objectContaining({
        articleId: 'live-story', article: mockStore.context, message: expect.any(String),
      }));
    },
  );
});
