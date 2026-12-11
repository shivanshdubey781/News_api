import React from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { useTheme } from '../theme/ThemeContext';
import { useBlurTarget } from '../theme/BlurTargetContext';

const TABS = [
  { id: 'for-you', label: 'For You' },
  { id: 'trending', label: 'Trending' },
  { id: 'world', label: 'World' },
  { id: 'india', label: 'India' },
  { id: 'tech', label: 'Tech' },
];

interface Props {
  activeTab: string;
  onTabChange: (id: string) => void;
}

export default function TabBar({ activeTab, onTabChange }: Props) {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();

  return (
    <View style={[styles.container, { borderBottomColor: tokens.border }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {TABS.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <TouchableOpacity
              key={tab.id}
              onPress={() => onTabChange(tab.id)}
              style={[
                styles.tabPill,
                {
                  backgroundColor: isActive
                    ? tokens.accent + '22'
                    : (tokens.glassSubtle ?? tokens.chipBg),
                  borderColor: isActive
                    ? tokens.accent
                    : (tokens.glassBorder ?? tokens.border),
                },
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <BlurView
                intensity={Platform.OS === 'ios' ? 28 : 16}
                tint={isDark ? 'dark' : 'light'}
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <Text
                style={[
                  styles.label,
                  {
                    color: isActive ? tokens.accent : tokens.secondary,
                    fontWeight: isActive ? '700' : '500',
                  },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'transparent',
    paddingVertical: 8,
  },
  scroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  tabPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 100,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
  },
  label: {
    fontSize: 13,
    fontFamily: 'Outfit_300Light',
  },
});
