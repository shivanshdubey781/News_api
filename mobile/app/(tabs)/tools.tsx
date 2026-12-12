import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import * as Clipboard from 'expo-clipboard';
import {
  getRecordingPermissionsAsync,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import {
  Volume2,
  VolumeX,
  Wand2,
  Mic,
  Square,
  Copy,
  Check,
  Languages,
  Image as ImageIcon,
  RefreshCw,
} from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BlurTargetProvider } from '../../src/theme/BlurTargetContext';
import { API_BASE } from '../../src/api/client';
import AmbientBackground from '../../src/components/AmbientBackground';
import GlassSurface from '../../src/components/GlassSurface';

// ─── Language options ────────────────────────────────────────────────────────
const LANGUAGES = [
  { code: 'en', label: 'English', bcp47: 'en-IN' },
  { code: 'hi', label: 'Hindi', bcp47: 'hi-IN' },
  { code: 'or', label: 'Odia', bcp47: 'or-IN' },
  { code: 'bn', label: 'Bengali', bcp47: 'bn-IN' },
  { code: 'ta', label: 'Tamil', bcp47: 'ta-IN' },
  { code: 'te', label: 'Telugu', bcp47: 'te-IN' },
  { code: 'mr', label: 'Marathi', bcp47: 'mr-IN' },
  { code: 'gu', label: 'Gujarati', bcp47: 'gu-IN' },
  { code: 'kn', label: 'Kannada', bcp47: 'kn-IN' },
];

// ─── Voice Translator ────────────────────────────────────────────────────────
function VoiceTranslator({ tokens }: { tokens: any }) {
  const [inputText, setInputText] = useState('');
  const [translatedText, setTranslatedText] = useState('');
  const [selectedLang, setSelectedLang] = useState(LANGUAGES[1]); // Hindi default
  const [loading, setLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const translateAndSpeak = async () => {
    const text = inputText.trim();
    if (!text) return;
    Keyboard.dismiss();
    setLoading(true);
    setTranslatedText('');

    try {
      const res = await fetch(`${API_BASE}/ai/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Translate the following text to ${selectedLang.label}. Only output the translated text, nothing else:\n\n${text}`,
        }),
      });

      let translated = text;
      if (res.ok) {
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('event-stream')) {
          const reader = res.body?.getReader();
          const decoder = new TextDecoder();
          let acc = '';
          while (reader) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');
            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const d = JSON.parse(line.slice(6));
                  if (d.token) acc += d.token;
                } catch {}
              }
            }
          }
          if (acc) translated = acc.trim();
        } else {
          const data = await res.json();
          if (data.answer) translated = data.answer.trim();
        }
      }

      setTranslatedText(translated);

      Speech.stop();
      setIsSpeaking(true);
      Speech.speak(translated, {
        language: selectedLang.bcp47,
        rate: 0.9,
        onDone: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    } catch (_e) {
      setTranslatedText('Translation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const stopSpeaking = () => {
    Speech.stop();
    setIsSpeaking(false);
  };

  return (
    <GlassSurface borderRadius={24} intensity={40} contentStyle={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconBadge, { backgroundColor: tokens.accent + '20' }]}>
          <Languages size={18} color={tokens.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: tokens.primary }]}>Voice Translator</Text>
          <Text style={[styles.cardDesc, { color: tokens.secondary }]}>
            Paste news text, pick an Indian language, and listen live.
          </Text>
        </View>
      </View>

      {/* Language selector */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langScroll}>
        {LANGUAGES.filter((l) => l.code !== 'en').map((lang) => {
          const selected = selectedLang.code === lang.code;
          return (
            <Pressable
              key={lang.code}
              style={[
                styles.langPill,
                {
                  backgroundColor: selected
                    ? tokens.accent
                    : (tokens.glassSubtle ?? tokens.chipBg),
                  borderColor: selected
                    ? 'rgba(255,255,255,0.45)'
                    : (tokens.glassBorder ?? tokens.border),
                },
              ]}
              onPress={() => setSelectedLang(lang)}
            >
              <Text
                style={[
                  styles.langPillText,
                  {
                    color: selected ? '#fff' : tokens.primary,
                    fontWeight: selected ? '700' : '500',
                  },
                ]}
              >
                {lang.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Input */}
      <TextInput
        style={[
          styles.textArea,
          {
            backgroundColor: tokens.inputBg,
            borderColor: tokens.glassBorder ?? tokens.border,
            color: tokens.primary,
          },
        ]}
        placeholder="Paste news text here to translate…"
        placeholderTextColor={tokens.secondary}
        value={inputText}
        onChangeText={setInputText}
        multiline
        numberOfLines={4}
        textAlignVertical="top"
      />

      {/* Translated output */}
      {translatedText ? (
        <View
          style={[
            styles.translatedBox,
            {
              backgroundColor: tokens.glassSubtle ?? tokens.bg,
              borderColor: tokens.glassBorder ?? tokens.border,
            },
          ]}
        >
          <Text style={[styles.translatedText, { color: tokens.primary }]}>{translatedText}</Text>
        </View>
      ) : null}

      {/* Buttons */}
      <View style={styles.btnRow}>
        <Pressable
          style={[styles.primaryBtn, { backgroundColor: tokens.accent, opacity: loading ? 0.7 : 1 }]}
          onPress={translateAndSpeak}
          disabled={loading || !inputText.trim()}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Mic size={16} color="#fff" />
              <Text style={styles.primaryBtnText}>Translate & Read</Text>
            </>
          )}
        </Pressable>

        {isSpeaking && (
          <Pressable
            style={[styles.iconBtn, { backgroundColor: '#EF4444' + '20', borderColor: '#EF4444' }]}
            onPress={stopSpeaking}
          >
            <VolumeX size={18} color="#EF4444" />
          </Pressable>
        )}
        {!isSpeaking && translatedText ? (
          <Pressable
            style={[
              styles.iconBtn,
              {
                backgroundColor: tokens.glassSubtle ?? tokens.chipBg,
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            onPress={() => {
              setIsSpeaking(true);
              Speech.speak(translatedText, {
                language: selectedLang.bcp47,
                rate: 0.9,
                onDone: () => setIsSpeaking(false),
                onError: () => setIsSpeaking(false),
              });
            }}
          >
            <Volume2 size={18} color={tokens.accent} />
          </Pressable>
        ) : null}
      </View>
    </GlassSurface>
  );
}

// ─── Text to Image ────────────────────────────────────────────────────────────
function TextToImage({ tokens }: { tokens: any }) {
  const [prompt, setPrompt] = useState('');
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const SUGGESTIONS = [
    'Breaking news broadcast studio at night',
    'Journalist reporting in front of parliament',
    'Digital newspaper front page about climate change',
    'Busy city street during protest coverage',
    'Satellite dish and news van in a field',
  ];

  const generateImage = async () => {
    const text = prompt.trim();
    if (!text) return;
    Keyboard.dismiss();
    setLoading(true);
    setError('');
    setImageUri(null);

    try {
      const res = await fetch(`${API_BASE}/ai/image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: text }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Server error ${res.status}`);
      }

      const data = await res.json();
      if (data.imageUrl) {
        setImageUri(data.imageUrl);
      } else if (data.imageBase64) {
        const mimeType =
          typeof data.mimeType === 'string' && data.mimeType.trim()
            ? data.mimeType.trim()
            : 'image/png';
        setImageUri(`data:${mimeType};base64,${data.imageBase64}`);
      } else {
        throw new Error('No image in response');
      }
    } catch (e: any) {
      setError(e.message || 'Image generation failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <GlassSurface borderRadius={24} intensity={40} contentStyle={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconBadge, { backgroundColor: tokens.accent + '20' }]}>
          <ImageIcon size={18} color={tokens.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: tokens.primary }]}>Text to Image</Text>
          <Text style={[styles.cardDesc, { color: tokens.secondary }]}>
            Describe a news scene or headline and generate an illustration.
          </Text>
        </View>
      </View>

      {/* Suggestions */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.langScroll}>
        {SUGGESTIONS.map((s) => (
          <Pressable
            key={s}
            style={[
              styles.langPill,
              {
                backgroundColor: tokens.glassSubtle ?? tokens.chipBg,
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            onPress={() => setPrompt(s)}
          >
            <Text style={[styles.langPillText, { color: tokens.primary }]} numberOfLines={1}>
              {s}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Input */}
      <TextInput
        style={[
          styles.textArea,
          {
            backgroundColor: tokens.inputBg,
            borderColor: tokens.glassBorder ?? tokens.border,
            color: tokens.primary,
            minHeight: 72,
          },
        ]}
        placeholder="Describe the image you want to generate…"
        placeholderTextColor={tokens.secondary}
        value={prompt}
        onChangeText={setPrompt}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
      />

      <Pressable
        style={[styles.primaryBtn, { backgroundColor: tokens.accent, opacity: loading ? 0.7 : 1 }]}
        onPress={generateImage}
        disabled={loading || !prompt.trim()}
      >
        {loading ? (
          <ActivityIndicator color="#fff" size="small" />
        ) : (
          <>
            <Wand2 size={16} color="#fff" />
            <Text style={styles.primaryBtnText}>Generate Image</Text>
          </>
        )}
      </Pressable>

      {error ? (
        <Text style={[styles.errorText, { color: '#EF4444' }]}>{error}</Text>
      ) : null}

      {imageUri ? (
        <View style={styles.imageWrapper}>
          <Image source={{ uri: imageUri }} style={styles.generatedImage} resizeMode="cover" />
          <Pressable
            style={[
              styles.regenBtn,
              {
                backgroundColor: tokens.glassSubtle ?? tokens.chipBg,
                borderColor: tokens.glassBorder ?? tokens.border,
              },
            ]}
            onPress={generateImage}
          >
            <RefreshCw size={14} color={tokens.primary} />
            <Text style={[styles.regenText, { color: tokens.primary }]}>Regenerate</Text>
          </Pressable>
        </View>
      ) : null}
    </GlassSurface>
  );
}

const MAX_RECORD_SECONDS = 60;

function formatTimer(seconds: number): string {
  const clamped = Math.max(0, Math.min(MAX_RECORD_SECONDS, Math.floor(seconds)));
  const mins = String(Math.floor(clamped / 60)).padStart(2, '0');
  const secs = String(clamped % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function formatLanguageLabel(lang: string): string {
  const trimmed = lang.trim();
  if (!trimmed) return 'Unknown';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

// ─── Speak to English ─────────────────────────────────────────────────────────
function SpeakToEnglish({ tokens }: { tokens: any }) {
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [originalText, setOriginalText] = useState('');
  const [detectedLanguage, setDetectedLanguage] = useState('');
  const [englishText, setEnglishText] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopInFlightRef = useRef(false);

  const clearRecordingTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearRecordingTimer();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      Speech.stop();
      if (audioRecorder.isRecording) {
        audioRecorder.stop().catch(() => {});
      }
    };
  }, [audioRecorder]);

  const stopAndTranslate = async () => {
    if (stopInFlightRef.current) return;
    stopInFlightRef.current = true;
    clearRecordingTimer();
    setIsRecording(false);
    setUploading(true);
    setError('');

    try {
      await audioRecorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});

      const uri = audioRecorder.uri;
      if (!uri) {
        throw new Error('No audio recording was saved. Please try again.');
      }

      const formData = new FormData();
      if (Platform.OS === 'web') {
        const blob = await (await fetch(uri)).blob();
        const mime = blob.type && blob.type.startsWith('audio/') ? blob.type : 'audio/webm';
        formData.append('audio', blob, mime.includes('m4a') ? 'recording.m4a' : 'recording.webm');
      } else {
        const lower = uri.toLowerCase();
        const ext = lower.endsWith('.3gp')
          ? '3gp'
          : lower.endsWith('.wav')
          ? 'wav'
          : lower.endsWith('.mp3')
          ? 'mp3'
          : lower.endsWith('.webm')
          ? 'webm'
          : 'm4a';
        const mimeMap: Record<string, string> = {
          '3gp': 'audio/3gpp',
          wav: 'audio/wav',
          mp3: 'audio/mpeg',
          webm: 'audio/webm',
          m4a: 'audio/m4a',
        };
        formData.append('audio', {
          uri,
          name: `recording.${ext}`,
          type: mimeMap[ext] || 'audio/m4a',
        } as any);
      }

      const res = await fetch(`${API_BASE}/ai/speech-to-english`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(
          errBody.detail || errBody.error || 'Could not translate your recording. Please try again.',
        );
      }

      const data = await res.json();
      setOriginalText(String(data.originalText || '').trim());
      setDetectedLanguage(formatLanguageLabel(String(data.detectedLanguage || 'Unknown')));
      setEnglishText(String(data.englishText || '').trim());
    } catch (e: any) {
      const msg = String(e?.message || '');
      if (/network request failed|failed to fetch/i.test(msg)) {
        setError('Could not connect to the server. Check your connection and try again.');
      } else {
        setError(msg || 'Something went wrong while translating your speech. Please try again.');
      }
    } finally {
      setUploading(false);
      stopInFlightRef.current = false;
    }
  };

  const startRecording = async () => {
    Keyboard.dismiss();
    Speech.stop();
    setIsSpeaking(false);
    setError('');
    setCopied(false);

    try {
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted) {
        perm = await requestRecordingPermissionsAsync();
      }
      if (!perm.granted) {
        setError(
          perm.canAskAgain === false
            ? 'Microphone access was denied. Enable Microphone permission in your device settings to record.'
            : 'Microphone permission is needed to record your voice.',
        );
        return;
      }

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();

      setOriginalText('');
      setDetectedLanguage('');
      setEnglishText('');
      setElapsedSec(0);
      setIsRecording(true);

      const startedAt = Date.now();
      clearRecordingTimer();
      timerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - startedAt) / 1000);
        setElapsedSec(secs);
        if (secs >= MAX_RECORD_SECONDS) {
          stopAndTranslate();
        }
      }, 250);
    } catch (_e: any) {
      clearRecordingTimer();
      setIsRecording(false);
      setError('Could not start the microphone recording. Please try again.');
    }
  };

  const handleToggleRecord = () => {
    if (uploading) return;
    if (isRecording) {
      stopAndTranslate();
    } else {
      startRecording();
    }
  };

  const copyEnglish = async () => {
    if (!englishText) return;
    await Clipboard.setStringAsync(englishText);
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  const toggleSpeakEnglish = () => {
    if (!englishText) return;
    if (isSpeaking) {
      Speech.stop();
      setIsSpeaking(false);
      return;
    }
    Speech.stop();
    setIsSpeaking(true);
    Speech.speak(englishText, {
      language: 'en-US',
      rate: 0.92,
      onDone: () => setIsSpeaking(false),
      onStopped: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  return (
    <GlassSurface borderRadius={24} intensity={40} contentStyle={styles.card}>
      <View style={styles.cardHeader}>
        <View style={[styles.iconBadge, { backgroundColor: tokens.accent + '20' }]}>
          <Mic size={18} color={tokens.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.cardTitle, { color: tokens.primary }]}>Speak to English</Text>
          <Text style={[styles.cardDesc, { color: tokens.secondary }]}>
            Record up to 60 seconds in any language and get an instant English translation.
          </Text>
        </View>
      </View>

      {isRecording ? (
        <View
          style={[
            styles.timerRow,
            {
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              borderColor: 'rgba(239, 68, 68, 0.35)',
            },
          ]}
        >
          <View style={styles.recordDot} />
          <Text style={[styles.timerLabel, { color: tokens.primary }]}>Recording</Text>
          <Text style={[styles.timerClock, { color: '#EF4444' }]}>
            {formatTimer(elapsedSec)} / {formatTimer(MAX_RECORD_SECONDS)}
          </Text>
        </View>
      ) : null}

      <Pressable
        style={[
          styles.primaryBtn,
          {
            backgroundColor: isRecording ? '#EF4444' : tokens.accent,
            opacity: uploading ? 0.7 : 1,
          },
        ]}
        onPress={handleToggleRecord}
        disabled={uploading}
      >
        {uploading ? (
          <>
            <ActivityIndicator color="#fff" size="small" />
            <Text style={styles.primaryBtnText}>Transcribing & translating…</Text>
          </>
        ) : isRecording ? (
          <>
            <Square size={15} color="#fff" fill="#fff" />
            <Text style={styles.primaryBtnText}>Stop Recording</Text>
          </>
        ) : (
          <>
            <Mic size={16} color="#fff" />
            <Text style={styles.primaryBtnText}>Tap to Speak</Text>
          </>
        )}
      </Pressable>

      {error ? (
        <Text style={[styles.errorText, { color: '#EF4444' }]}>{error}</Text>
      ) : null}

      {originalText ? (
        <View
          style={[
            styles.translatedBox,
            {
              backgroundColor: tokens.glassSubtle ?? tokens.bg,
              borderColor: tokens.glassBorder ?? tokens.border,
              gap: 6,
            },
          ]}
        >
          <View style={styles.resultHeader}>
            <Text style={[styles.resultLabel, { color: tokens.secondary }]}>Original Speech</Text>
            <View
              style={[
                styles.langBadge,
                {
                  backgroundColor: tokens.accent + '18',
                  borderColor: tokens.accent + '40',
                },
              ]}
            >
              <Text style={[styles.langBadgeText, { color: tokens.accent }]}>
                {detectedLanguage || 'Unknown'}
              </Text>
            </View>
          </View>
          <Text style={[styles.translatedText, { color: tokens.primary }]}>{originalText}</Text>
        </View>
      ) : null}

      {englishText ? (
        <View
          style={[
            styles.translatedBox,
            {
              backgroundColor: tokens.glassSubtle ?? tokens.bg,
              borderColor: tokens.glassBorder ?? tokens.border,
              gap: 10,
            },
          ]}
        >
          <Text style={[styles.resultLabel, { color: tokens.secondary }]}>English Translation</Text>
          <Text style={[styles.translatedText, { color: tokens.primary }]}>{englishText}</Text>
          <View style={styles.speechActions}>
            <Pressable
              style={[
                styles.actionChip,
                {
                  backgroundColor: tokens.inputBg,
                  borderColor: tokens.glassBorder ?? tokens.border,
                },
              ]}
              onPress={copyEnglish}
            >
              {copied ? (
                <Check size={14} color="#10B981" />
              ) : (
                <Copy size={14} color={tokens.primary} />
              )}
              <Text style={[styles.actionChipText, { color: copied ? '#10B981' : tokens.primary }]}>
                {copied ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.actionChip,
                {
                  backgroundColor: isSpeaking ? '#EF4444' + '20' : tokens.inputBg,
                  borderColor: isSpeaking ? '#EF4444' : (tokens.glassBorder ?? tokens.border),
                },
              ]}
              onPress={toggleSpeakEnglish}
            >
              {isSpeaking ? (
                <VolumeX size={14} color="#EF4444" />
              ) : (
                <Volume2 size={14} color={tokens.accent} />
              )}
              <Text
                style={[
                  styles.actionChipText,
                  { color: isSpeaking ? '#EF4444' : tokens.primary },
                ]}
              >
                {isSpeaking ? 'Stop Audio' : 'Read Aloud'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </GlassSurface>
  );
}

// ─── Main screen ─────────────────────────────────────────────────────────────
function ToolsScreenContent() {
  const { tokens } = useTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: tokens.bg }]} edges={['top']}>
      <AmbientBackground />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={80}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.headerBlock}>
            <Text style={[styles.pageTitle, { color: tokens.primary }]}>Tools</Text>
            <Text style={[styles.pageSubtitle, { color: tokens.secondary }]}>
              AI-powered utilities for news research & storytelling
            </Text>
          </View>

          <SpeakToEnglish tokens={tokens} />
          <VoiceTranslator tokens={tokens} />
          <TextToImage tokens={tokens} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export default function ToolsScreen() {
  return (
    <BlurTargetProvider>
      <ToolsScreenContent />
    </BlurTargetProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 16, paddingBottom: 120 },
  headerBlock: { marginBottom: 4 },
  pageTitle: { fontSize: 28, fontFamily: 'DMSerifDisplay_400Regular', marginBottom: 2 },
  pageSubtitle: { fontSize: 13, fontFamily: 'Outfit_300Light' },

  card: {
    padding: 18,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 18, fontFamily: 'DMSerifDisplay_400Regular' },
  cardDesc: { fontSize: 12, fontFamily: 'Outfit_300Light', lineHeight: 17 },

  langScroll: { marginBottom: 2 },
  langPill: {
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 13,
    paddingVertical: 6,
    marginRight: 8,
  },
  langPillText: { fontSize: 12, fontFamily: 'Outfit_300Light' },

  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    fontSize: 14,
    fontFamily: 'Outfit_300Light',
    minHeight: 100,
  },

  translatedBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  translatedText: { fontSize: 14, fontFamily: 'Outfit_300Light', lineHeight: 22 },

  btnRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  primaryBtnText: { color: '#fff', fontSize: 14, fontFamily: 'Outfit_300Light', fontWeight: '600' },

  iconBtn: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorText: { fontSize: 12, fontFamily: 'Outfit_300Light', textAlign: 'center' },

  imageWrapper: { gap: 8 },
  generatedImage: { width: '100%', height: 220, borderRadius: 16 },
  regenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderWidth: 1,
    borderRadius: 12,
  },
  regenText: { fontSize: 12, fontFamily: 'Outfit_300Light', fontWeight: '600' },

  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  recordDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  timerLabel: { fontSize: 13, fontFamily: 'Outfit_300Light', fontWeight: '600', flex: 1 },
  timerClock: { fontSize: 13, fontFamily: 'DMMono_400Regular', fontWeight: '600' },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultLabel: {
    fontSize: 11,
    fontFamily: 'Outfit_300Light',
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  langBadge: {
    borderWidth: 1,
    borderRadius: 100,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  langBadgeText: { fontSize: 11, fontFamily: 'Outfit_300Light', fontWeight: '600' },
  speechActions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  actionChipText: { fontSize: 12, fontFamily: 'Outfit_300Light', fontWeight: '600' },
});
