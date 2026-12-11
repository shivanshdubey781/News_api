module.exports = function (api) {
  api.cache(true);
  const isTest = process.env.NODE_ENV === 'test';
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      // Only load reanimated plugin in non-test environments
      // (requires react-native-worklets which isn't available in jest)
      ...(isTest ? [] : ['react-native-reanimated/plugin']),
    ],
  };
};
