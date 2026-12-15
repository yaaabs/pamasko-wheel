const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Expo's file map checks project-relative paths as well as absolute paths.
const root = __dirname
  .split(/[\\/]/)
  .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  .join(String.raw`[\\/]`);
config.resolver.blockList.push(
  /^website([\\/]|$)/,
  new RegExp(String.raw`^${root}[\\/]website([\\/]|$)`),
);

module.exports = config;
