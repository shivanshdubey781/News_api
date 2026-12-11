import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Moon, Sun, Monitor, Globe } from 'lucide-react-native';
import Constants from 'expo-constants';
import { useTheme } from '../../src/theme/ThemeContext';

const THEME_OPTIONS = [
  { id: 'light' as const, label: 'Light', Icon: Sun },
  { id: 'dark' as const, label: 'Dark', Icon: Moon },
  { id: 'system' as const, label: 'System', Icon: Monitor },
];

const LANG_OPTIONS = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिंदी' },
];

export default function ProfileScreen() {
  const { tokens, mode, setMode } = useTheme();
  const [lang, setLang] = React.useState('en');


  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: tokens.bg }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.title, { color: tokens.primary }]}>Profile</Text>

        {/* Avatar */}
        <View style={styles.avatarSection}>
          <Image
            source={require('../../assets/sneha-profile.png')}
            style={styles.avatar}
            contentFit="cover"
            accessibilityLabel="Sneha's AI profile"
          />
          <Text style={[styles.name, { color: tokens.primary }]}>Guest access</Text>
          <Text style={[styles.email, { color: tokens.secondary }]}>Smoke test</Text>
        </View>

        {/* Theme */}
        <View style={[styles.section, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionLabel, { color: tokens.secondary }]}>APPEARANCE</Text>
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map(({ id, label, Icon }) => (
              <Pressable
                key={id}
                style={[
                  styles.themeBtn,
                  {
                    backgroundColor: mode === id ? tokens.accent : tokens.chipBg,
                    borderColor: tokens.border,
                  },
                ]}
                onPress={() => setMode(id)}
              >
                <Icon size={16} color={mode === id ? '#fff' : tokens.secondary} />
                <Text style={[styles.themeBtnText, { color: mode === id ? '#fff' : tokens.chipText }]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Language */}
        <View style={[styles.section, { backgroundColor: tokens.card, borderColor: tokens.border }]}>
          <Text style={[styles.sectionLabel, { color: tokens.secondary }]}>LANGUAGE</Text>
          <View style={styles.themeRow}>
            {LANG_OPTIONS.map(({ id, label }) => (
              <Pressable
                key={id}
                style={[
                  styles.themeBtn,
                  {
                    backgroundColor: lang === id ? tokens.accent : tokens.chipBg,
                    borderColor: tokens.border,
                  },
                ]}
                onPress={() => setLang(id)}
              >
                <Globe size={16} color={lang === id ? '#fff' : tokens.secondary} />
                <Text style={[styles.themeBtnText, { color: lang === id ? '#fff' : tokens.chipText }]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>


        <Text style={[styles.version, { color: tokens.secondary }]}>Sneha's AI v{version}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, gap: 16, paddingBottom: 100 },
  title: { fontSize: 28, fontFamily: 'DMSerifDisplay_400Regular', marginBottom: 8 },
  avatarSection: { alignItems: 'center', paddingVertical: 24 },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { fontSize: 26, color: '#fff', fontFamily: 'DMSerifDisplay_400Regular' },
  name: { fontSize: 20, fontFamily: 'DMSerifDisplay_400Regular', marginBottom: 4 },
  email: { fontSize: 14, fontFamily: 'Outfit_300Light' },
  section: { borderRadius: 16, padding: 16, borderWidth: 1 },
  sectionLabel: { fontSize: 11, fontFamily: 'DMMono_400Regular', letterSpacing: 1, marginBottom: 12 },
  themeRow: { flexDirection: 'row', gap: 10 },
  themeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 10, borderWidth: 1 },
  themeBtnText: { fontSize: 13, fontFamily: 'Outfit_300Light' },
  version: { textAlign: 'center', fontSize: 12, fontFamily: 'DMMono_400Regular', marginTop: 8 },
});

