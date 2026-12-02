const { withPlugins } = require('expo/config-plugins');

module.exports = ({ config }) => {
  const androidGoogleMapsApiKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY?.trim();
  if (!androidGoogleMapsApiKey) return config;
  return withPlugins(config, [['react-native-maps', { androidGoogleMapsApiKey }]]);
};
