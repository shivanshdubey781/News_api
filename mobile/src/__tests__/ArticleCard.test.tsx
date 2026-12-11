// Set mock env BEFORE any imports
process.env.EXPO_PUBLIC_USE_MOCKS = 'true';

import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

// ─── Mocks (hoisted by Jest — use require() inside factories) ──────────────

jest.mock('expo-image', () => {
  const { View } = require('react-native');
  const R = require('react');
  return {
    Image: (props: { onError?: () => void; testID?: string; [key: string]: any }) =>
      R.createElement(View, {
        testID: props.testID ?? 'expo-image',
        onTouchEnd: props.onError,
      }),
  };
});

jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native');
  const R = require('react');
  return {
    LinearGradient: (props: any) =>
      R.createElement(View, { testID: 'gradient', ...props }),
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
}));

// react-native-reanimated mapped via moduleNameMapper in package.json

jest.mock('../theme/ThemeContext', () => ({
  useTheme: () => ({
    tokens: {
      card: '#fff',
      primary: '#111',
      secondary: '#666',
      accent: '#2563EB',
      border: '#E5E7EB',
      overlay: 'rgba(0,0,0,0.55)',
      badge: {
        wire: '#2563EB',
        opinion: '#7C3AED',
        state: '#DC2626',
        primary: '#059669',
      },
    },
    isDark: false,
  }),
}));

// ─── Import component AFTER mocks ─────────────────────────────────────────────

import ArticleCard from '../components/ArticleCard';
import type { Article } from '../types';

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const mockArticle: Article = {
  id: 'art-1',
  headline: 'Test Headline About Climate Change',
  outlet: 'BBC News',
  summary: 'A test summary about climate change.',
  url: 'https://www.bbc.com/news/test',
  imageUrl: 'https://images.unsplash.com/photo-test?w=800',
  publishedAt: new Date(Date.now() - 86400000).toISOString(),
  outletCount: 47,
  sourceType: 'wire',
  tab: ['for-you', 'trending'],
};

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('ArticleCard', () => {
  it('renders the outlet name', async () => {
    const { getByText } = await render(
      <ArticleCard
        article={mockArticle}
        onPress={jest.fn()}
        onSparkle={jest.fn()}
      />
    );
    expect(getByText('BBC NEWS')).toBeTruthy();
  });

  it('renders the headline', async () => {
    const { getByText } = await render(
      <ArticleCard
        article={mockArticle}
        onPress={jest.fn()}
        onSparkle={jest.fn()}
      />
    );
    expect(getByText('Test Headline About Climate Change')).toBeTruthy();
  });

  it('renders outlet count and source badge', async () => {
    const { getByText } = await render(
      <ArticleCard
        article={mockArticle}
        onPress={jest.fn()}
        onSparkle={jest.fn()}
      />
    );
    expect(getByText('47 outlets')).toBeTruthy();
    expect(getByText('Wire')).toBeTruthy();
  });

  it('calls onPress when card is tapped', async () => {
    const onPress = jest.fn();
    const { getAllByRole } = await render(
      <ArticleCard
        article={mockArticle}
        onPress={onPress}
        onSparkle={jest.fn()}
      />
    );
    const buttons = getAllByRole('button');
    fireEvent.press(buttons[0]);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('calls onSparkle when sparkle button is tapped', async () => {
    const onSparkle = jest.fn();
    const { getByLabelText } = await render(
      <ArticleCard
        article={mockArticle}
        onPress={jest.fn()}
        onSparkle={onSparkle}
      />
    );
    fireEvent.press(getByLabelText('Ask AI about this article'));
    expect(onSparkle).toHaveBeenCalledTimes(1);
  });

  it('shows gradient fallback when article has no imageUrl', async () => {
    const articleNoImage: Article = { ...mockArticle, imageUrl: undefined };
    const { getAllByTestId } = await render(
      <ArticleCard
        article={articleNoImage}
        onPress={jest.fn()}
        onSparkle={jest.fn()}
      />
    );
    expect(getAllByTestId('gradient').length).toBeGreaterThan(0);
  });
});
