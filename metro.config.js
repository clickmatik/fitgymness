// Learn more: https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// expo-sqlite on web runs wa-sqlite (WebAssembly) inside a worker that needs
// SharedArrayBuffer, which browsers only expose on cross-origin-isolated pages.
// NOTE: in SDK 58 this middleware wraps Metro's bundle routes but NOT the HTML
// page served by Expo CLI, so `expo start --web` is not isolated. Use
// `npm run web:preview` (scripts/serve-web.js) for a working web preview.
config.resolver.assetExts.push('wasm');
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

module.exports = config;
