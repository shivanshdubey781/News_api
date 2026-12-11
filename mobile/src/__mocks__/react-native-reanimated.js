/**
 * Manual mock for react-native-reanimated v4 in Jest.
 * The official mock.js breaks in Jest because it transitively requires
 * 'react-native-worklets' which doesn't exist in the test environment.
 * This file stubs out exactly what our components use.
 */
'use strict';

const React = require('react');
const { View, Text, ScrollView, FlatList, TextInput, Animated: RNAnimated } = require('react-native');

// ── Shared values ────────────────────────────────────────────────────────────
const useSharedValue = (init) => ({ value: init });
const useDerivedValue = (fn) => ({ value: fn() });

// ── Animation builders (no-ops in tests) ────────────────────────────────────
const withTiming = (toValue, _config, callback) => {
  if (callback) callback(true);
  return toValue;
};
const withSpring = (toValue, _config, callback) => {
  if (callback) callback(true);
  return toValue;
};
const withRepeat = (animation) => animation;
const withSequence = (...animations) => animations[animations.length - 1];
const withDelay = (_delay, animation) => animation;
const cancelAnimation = jest.fn();
const runOnJS = (fn) => fn;
const runOnUI = (fn) => fn;

// ── Hooks ────────────────────────────────────────────────────────────────────
const useAnimatedStyle = (fn) => fn();
const useAnimatedScrollHandler = () => jest.fn();
const useAnimatedRef = () => ({ current: null });
const useAnimatedReaction = jest.fn();

// ── Animated components ───────────────────────────────────────────────────────
function createAnimatedComponent(Component) {
  const Animated = React.forwardRef((props, ref) =>
    React.createElement(Component, { ...props, ref })
  );
  Animated.displayName = `Animated(${Component.displayName || Component.name || 'Component'})`;
  return Animated;
}

const AnimatedView = createAnimatedComponent(View);
const AnimatedText = createAnimatedComponent(Text);
const AnimatedScrollView = createAnimatedComponent(ScrollView);
const AnimatedFlatList = createAnimatedComponent(FlatList);
const AnimatedImage = createAnimatedComponent(View); // expo-image → View in tests

// ── Worklet decorator (no-op) ────────────────────────────────────────────────
const worklet = (fn) => fn;

// ── Easing ───────────────────────────────────────────────────────────────────
const Easing = {
  linear: (t) => t,
  ease: (t) => t,
  inOut: (_easing) => (t) => t,
  in: (_easing) => (t) => t,
  out: (_easing) => (t) => t,
  bezier: () => (t) => t,
  elastic: () => (t) => t,
  back: () => (t) => t,
  bounce: (t) => t,
  sin: (t) => t,
  circle: (t) => t,
  exp: (t) => t,
  poly: () => (t) => t,
  quad: (t) => t,
  cubic: (t) => t,
};

// ── interpolate ──────────────────────────────────────────────────────────────
const interpolate = (value, inputRange, outputRange) => {
  if (inputRange.length < 2) return outputRange[0];
  const ratio = (value - inputRange[0]) / (inputRange[inputRange.length - 1] - inputRange[0]);
  return outputRange[0] + ratio * (outputRange[outputRange.length - 1] - outputRange[0]);
};

const interpolateColor = jest.fn(() => 'rgba(0,0,0,0)');

// ── Gesture ──────────────────────────────────────────────────────────────────
const useAnimatedGestureHandler = () => ({});

// ── Reanimated 2/3 Gesture Handler integration ────────────────────────────
const GestureDetector = ({ children }) => children;

module.exports = {
  __esModule: true,
  default: {
    View: AnimatedView,
    Text: AnimatedText,
    ScrollView: AnimatedScrollView,
    FlatList: AnimatedFlatList,
    Image: AnimatedImage,
    createAnimatedComponent,
    timing: withTiming,
    spring: withSpring,
    event: jest.fn(),
    add: jest.fn(),
    subtract: jest.fn(),
    multiply: jest.fn(),
    divide: jest.fn(),
    modulo: jest.fn(),
    Value: class Value { constructor(v) { this._value = v; } setValue(v) { this._value = v; } },
  },
  // Named exports
  useSharedValue,
  useDerivedValue,
  useAnimatedStyle,
  useAnimatedScrollHandler,
  useAnimatedRef,
  useAnimatedReaction,
  useAnimatedGestureHandler,
  withTiming,
  withSpring,
  withRepeat,
  withSequence,
  withDelay,
  cancelAnimation,
  runOnJS,
  runOnUI,
  createAnimatedComponent,
  interpolate,
  interpolateColor,
  Easing,
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  GestureDetector,
  // Common animated components
  View: AnimatedView,
  Text: AnimatedText,
  ScrollView: AnimatedScrollView,
  FlatList: AnimatedFlatList,
  Image: AnimatedImage,
};

