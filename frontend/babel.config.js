module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    plugins: [
      [
        'module-resolver',
        {
          root: ['.'],
          alias: { '@': './src' },
        },
      ],
      // Reanimated 4 / react-native-worklets plugin is added by babel-preset-expo.
    ],
  };
};
