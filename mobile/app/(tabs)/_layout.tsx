import { Tabs, useRouter, usePathname } from 'expo-router';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Newspaper, Search, Briefcase, Wrench, Sparkles, Bot } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider, useBlurTarget } from '../../src/theme/BlurTargetContext';
import AmbientBackground from '../../src/components/AmbientBackground';
import AiPanel from '../../src/components/AiPanel';
import { useAiStore } from '../../src/store/aiStore';

function SparklesFAB() {
  const { tokens, isDark } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { isOpen } = useAiStore();

  // If already on the dedicated AI chat screen, hide the floating FAB
  if (isOpen || pathname === '/chat' || pathname === '/(tabs)/chat') {
    return null;
  }

  return (
    <View
      style={{
        position: 'absolute',
        bottom: 84 + Math.max(insets.bottom, 10),
        right: 20,
        zIndex: 999,
      }}
    >
      <Pressable
        onPress={() => router.push('/(tabs)/chat')}
        style={[
          styles.fab,
          {
            backgroundColor: tokens.accent,
            borderColor: isDark ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.8)',
          },
        ]}
        accessibilityLabel="Open AI assistant"
      >
        <LinearGradient
          colors={['rgba(255,255,255,0.28)', 'transparent']}
          style={StyleSheet.absoluteFill}
        />
        <Sparkles size={22} color="#fff" />
      </Pressable>
    </View>
  );
}

function TabsLayoutInner() {
  const { tokens, isDark } = useTheme();
  const blurTarget = useBlurTarget();
  const insets = useSafeAreaInsets();
  const dockBottom = Math.max(insets.bottom, 12);

  return (
    <View style={{ flex: 1, backgroundColor: tokens.bg }}>
      <AmbientBackground />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarHideOnKeyboard: true,
          tabBarStyle: {
            position: 'absolute',
            bottom: dockBottom,
            left: 16,
            right: 16,
            height: 64,
            paddingBottom: 6,
            paddingTop: 6,
            borderRadius: 28,
            borderTopWidth: 1,
            borderWidth: 1,
            borderColor: tokens.glassBorder ?? tokens.border,
            backgroundColor: tokens.glassStrong ?? tokens.card,
            shadowColor: '#0F172A',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: isDark ? 0.45 : 0.14,
            shadowRadius: 24,
            overflow: 'hidden',
          },
          tabBarBackground: () => (
            <View style={StyleSheet.absoluteFill}>
              <BlurView
                intensity={Platform.OS === 'ios' ? 55 : 30}
                tint={isDark ? 'dark' : 'light'}
                blurTarget={blurTarget}
                blurMethod="dimezisBlurViewSdk31Plus"
                style={StyleSheet.absoluteFill}
              />
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(255,255,255,0.10)', 'rgba(15,23,42,0.25)']
                    : ['rgba(255,255,255,0.75)', 'rgba(255,255,255,0.30)']
                }
                style={StyleSheet.absoluteFill}
              />
            </View>
          ),
          tabBarActiveTintColor: tokens.accent,
          tabBarInactiveTintColor: tokens.tabInactive,
          tabBarLabelStyle: {
            fontSize: 11,
            fontFamily: 'Outfit_300Light',
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="news"
          options={{
            title: 'News',
            tabBarIcon: ({ color, size }) => <Newspaper size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="discover"
          options={{
            title: 'Discover',
            tabBarIcon: ({ color, size }) => <Search size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            title: 'AI Chat',
            tabBarIcon: ({ color, size }) => <Bot size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="cases"
          options={{
            title: 'Cases',
            tabBarIcon: ({ color, size }) => <Briefcase size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="tools"
          options={{
            title: 'Tools',
            tabBarIcon: ({ color, size }) => <Wrench size={size} color={color} />,
          }}
        />
        {/* Hide old profile tab */}
        <Tabs.Screen
          name="profile"
          options={{ href: null }}
        />
      </Tabs>
      <SparklesFAB />
      <AiPanel />
    </View>
  );
}

export default function TabsLayout() {
  return (
    <BlurTargetProvider>
      <TabsLayoutInner />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.38,
    shadowRadius: 12,
    elevation: 10,
  },
});
