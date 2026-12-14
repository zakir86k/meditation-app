// Adds settings that depend on where the app is built, on top of app.json.
// EXPO_BASE_URL: the sub-path the web build is served from.
// The GitHub Pages workflow sets it to /meditation-app; local builds leave it empty.
module.exports = ({ config }) => ({
  ...config,
  experiments: {
    ...config.experiments,
    ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}),
  },
});
