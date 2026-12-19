import type { BackendConfig } from "./types";
import { demoMode } from "./demo-mode";

/**
 * Change routes and capabilities here to match an AudioStream-compatible
 * backend. For incompatible response shapes, add an adapter in
 * `backend/adapters` and use it from the relevant service.
 */
export const backendConfig: BackendConfig = {
  defaultBaseUrl:
    import.meta.env.PUBLIC_API_URL || "https://audiostream.pxr0.dev",
  auth: {
    mode: "cookie-or-bearer",
    credentials: "include",
    bearerHeader: "Authorization",
  },
  capabilities: {
    auth: {
      enabled: !demoMode,
      registration: !demoMode,
      passwordChange: !demoMode,
      userManagement: !demoMode,
    },
    library: {
      enabled: true,
      search: true,
      suggestions: true,
      random: true,
      radio: !demoMode,
      delete: !demoMode,
    },
    playlists: {
      enabled: true,
      create: !demoMode,
      edit: !demoMode,
      delete: !demoMode,
      manageItems: !demoMode,
      reorder: !demoMode,
    },
    media: {
      streaming: true,
      images: true,
      streamTickets: !demoMode,
      replayGain: false,
    },
    uploads: {
      file: !demoMode,
      fileRequiresAdmin: true,
      maxFileSizeMb: 100,
      maxImageSizeMb: 10,
      remote: !demoMode,
    },
    offline: !demoMode,
    settingsSync: !demoMode,
    backendUrlSelection: !demoMode,
    remoteProviders: {
      youtube: { search: !demoMode, import: !demoMode },
      tidal: { search: !demoMode, import: !demoMode },
    },
  },
  routes: {
    health: "/health",
    capabilities: "/v1/capabilities",
    auth: {
      me: "/v1/auth/me",
      login: "/v1/auth/login",
      register: "/v1/auth/register",
      logout: "/v1/auth/logout",
      changePassword: "/v1/auth/change-password",
      users: "/v1/auth/users",
      user: (id) => `/v1/auth/users/${encodeURIComponent(id)}`,
      userPassword: (id) =>
        `/v1/auth/users/${encodeURIComponent(id)}/password`,
    },
    audio: {
      root: "/v1/audio",
      item: (id) => `/v1/audio/${encodeURIComponent(id)}`,
      search: "/v1/audio/search",
      suggestions: "/v1/audio/search/suggestions",
      random: "/v1/audio/random",
      radio: "/v1/audio/radio",
      radioStatus: "/v1/audio/radio/status",
      stream: (id) => `/v1/audio/${encodeURIComponent(id)}/stream`,
      ticket: (id) => `/v1/audio/${encodeURIComponent(id)}/ticket`,
      image: (id) => `/v1/audio/${encodeURIComponent(id)}/image`,
      upload: "/v1/audio/upload",
      remoteSearch: (provider) => `/v1/audio/search/${provider}`,
      remoteImport: (provider) => `/v1/audio/upload/${provider}`,
      remoteImportCancel: (provider, streamId) =>
        `/v1/audio/upload/${provider}/${encodeURIComponent(streamId)}`,
    },
    playlists: {
      root: "/v1/playlist",
      item: (id) => `/v1/playlist/${encodeURIComponent(id)}`,
      image: (id) => `/v1/playlist/${encodeURIComponent(id)}/image`,
      items: (id) => `/v1/playlist/${encodeURIComponent(id)}/items`,
      playlistItem: (playlistId, itemId) =>
        `/v1/playlist/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}`,
      itemPosition: (playlistId, itemId) =>
        `/v1/playlist/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}/position`,
    },
    settings: {
      item: (key) => `/v1/user/settings/${encodeURIComponent(key)}`,
    },
  },
};

export const backendCapabilities = backendConfig.capabilities;

