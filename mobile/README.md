# NewsDesk Mobile

AI-powered news investigation app for journalism students. Built with Expo (React Native) + TypeScript.

## Architecture

```
mobile/
├── app/                    # Expo Router screens
│   ├── _layout.tsx         # Root layout (providers)
│   ├── (tabs)/             # Tab navigator
│   │   ├── _layout.tsx     # Tab bar + AI Panel
│   │   ├── news.tsx        # News feed (home)
│   │   ├── discover.tsx    # Search & filter
│   │   ├── cases.tsx       # Investigations list
│   │   └── profile.tsx     # Settings & auth
│   ├── article/[id].tsx    # Article detail
│   ├── case/[id].tsx       # Case detail
│   └── login.tsx           # Login screen
├── src/
│   ├── api/                # API client, hooks, SSE streaming
│   ├── auth/               # Auth context (JWT + SecureStore)
│   ├── components/         # ArticleCard, AiPanel, TabBar, Skeleton
│   ├── mocks/              # 24 mock articles (offline/demo mode)
│   ├── store/              # AI panel state (React Context)
│   ├── theme/              # Light/dark tokens + ThemeContext
│   ├── types/              # TypeScript interfaces
│   ├── utils/              # Date formatting, gradient, CSV
│   └── __tests__/          # Jest tests
├── app.json                # Expo config (package: com.newsdesk.app)
├── eas.json                # EAS Build profiles
├── babel.config.js
└── tsconfig.json
```

## SSE Streaming

Uses **`react-native-sse`** for streaming AI responses.  
*(expo/fetch streaming is not stable for SSE in Expo SDK 58)*

## Quick Start

```bash
cd mobile
npm install
npx expo start --android    # Press 'a' to open on Android emulator
```

On Windows, start an emulator before running `npm run android`. In Android
Studio, open **Device Manager**, select **Create Virtual Device**, choose a
phone and an installed system image, finish setup, then click the device's
Play button. Check that `adb devices` lists the emulator as `device`.
If Expo reports "No Android connected device found", the emulator must be
created and started, or a physical device connected with USB debugging enabled.

For PowerShell with the real backend running:

```powershell
$env:EXPO_PUBLIC_USE_MOCKS="false"
$env:EXPO_PUBLIC_API_BASE_URL="http://10.0.2.2:3005/api"
npm run android
```

Keep `react-dom` pinned to the same version as `react`; Expo Router's web
dependencies also resolve it during Android installs. Jest uses version 30
to match the Expo test dependencies. Run `npm install` without peer-dependency
bypass flags after changing dependencies.

> The app starts in **mock mode** by default — no backend needed.

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `EXPO_PUBLIC_USE_MOCKS` | `true` | Use mock fixtures (no backend) |
| `EXPO_PUBLIC_API_BASE_URL` | `http://10.0.2.2:3005/api` | Express proxy URL |

> `10.0.2.2` is the Android emulator's alias for `localhost` on the host machine.

## Running with Real Backend

1. Start the Express proxy: `cd ../server && npm start`
2. Start the AI service: `cd ../ai-service && uvicorn app.main:app --port 8011`
3. Set `.env`:
   ```
   EXPO_PUBLIC_USE_MOCKS=false
   EXPO_PUBLIC_API_BASE_URL=http://10.0.2.2:3005/api
   ```

## Running Tests

```bash
cd mobile
node_modules/.bin/jest "src/__tests__"
```

Tests cover:
- `auth.test.ts` — mock API client (fetchNews, fetchArticle, pagination, tab filtering)
- `stream.test.ts` — SSE streaming (token delivery, abort, response routing)
- `ArticleCard.test.tsx` — renders outlet/headline, sparkle callback, gradient fallback
- `AiPanel.test.tsx` — unverified badge, quick-action chips, message display

## Building APK (Android)

Requires [EAS CLI](https://docs.expo.dev/eas/):

```bash
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

This produces a `.apk` you can install directly on any Android device.

## Production App Bundle

```bash
eas build --platform android --profile production
```

## Design System

| Token | Light | Dark |
|---|---|---|
| Background | `#FAFAFA` | `#0F172A` |
| Card | `#FFFFFF` | `#1E293B` |
| Accent | `#2563EB` | `#3B82F6` |
| Text | `#111111` | `#F8FAFC` |

**Fonts:** DM Serif Display (headlines) · DM Mono (metadata) · Outfit Light (UI)

## Key Features

- **AI Panel** — Bottom sheet (40%/92% snaps) with SSE streaming, quick-action chips, citation pills, "Unverified" badge
- **Mock mode** — 24 diverse articles from BBC, Reuters, Guardian, Al Jazeera, NDTV etc. Work offline
- **Cases** — Pin articles, track claims (verified/disputed/unverified), export source log as CSV
- **Themes** — Light / Dark / System with AsyncStorage persistence
- **Auth** — JWT in `expo-secure-store`, auto-refresh on 401

