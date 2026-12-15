const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);

// The ride API contract is shared with the web app from the repository root.
config.watchFolders = ["../shared", "../components"].map(folder => path.resolve(projectRoot, folder));

module.exports = config;
