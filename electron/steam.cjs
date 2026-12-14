'use strict';

// Steamworks integration boundary. The prototype intentionally ships without
// the Steamworks SDK or an AppID. Future implementation should initialize the
// SDK in the main process and expose narrowly scoped IPC methods via preload.
function getSteamStatus() {
  const configuredAppId = process.env.STEAM_APP_ID || '';
  return {
    available: false,
    status: configuredAppId ? 'sdk-not-installed' : 'not-configured',
    appIdConfigured: Boolean(configuredAppId),
    achievements: false,
    cloudSaves: false
  };
}

module.exports = { getSteamStatus };
