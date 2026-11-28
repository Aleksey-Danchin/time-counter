const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Миграции Drizzle лежат в .sql-файлах и импортируются из drizzle/migrations.js
config.resolver.sourceExts.push('sql');

module.exports = config;
