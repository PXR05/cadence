import type { BackendConfig } from "./types";
import { demoMode } from "./demo-mode";

/**
 * Change routes and capabilities here to match an AudioStream-compatible
 * backend. For incompatible response shapes, add an adapter in
 * `backend/adapters` and use it from the relevant service.
 */
export const backendConfig: BackendConfig = {
  defaultBaseUrl:
    import.meta.env.PUBLIC_API_URL || "https://audiostream.pxr.dpdns.org",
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
    },
    uploads: {
      file: !demoMode,
      fileRequiresAdmin: true,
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
    auth: {
      me: "/auth/me",
      login: "/auth/login",
      register: "/auth/register",
      logout: "/auth/logout",
      changePassword: "/auth/change-password",
      users: "/auth/users",
      user: (id) => `/auth/users/${encodeURIComponent(id)}`,
      userPassword: (id) =>
        `/auth/users/${encodeURIComponent(id)}/password`,
    },
    audio: {
      root: "/audio",
      item: (id) => `/audio/${encodeURIComponent(id)}`,
      search: "/audio/search",
      suggestions: "/audio/search/suggestions",
      random: "/audio/random",
      radio: "/audio/radio",
      radioStatus: "/audio/radio/status",
      stream: (id) => `/audio/${encodeURIComponent(id)}/stream`,
      ticket: (id) => `/audio/${encodeURIComponent(id)}/ticket`,
      image: (id) => `/audio/${encodeURIComponent(id)}/image`,
      upload: "/audio/upload",
      remoteSearch: (provider) => `/audio/search/${provider}`,
      remoteImport: (provider) => `/audio/upload/${provider}`,
      remoteImportCancel: (provider, streamId) =>
        `/audio/upload/${provider}/${encodeURIComponent(streamId)}`,
    },
    playlists: {
      root: "/playlist",
      item: (id) => `/playlist/${encodeURIComponent(id)}`,
      image: (id) => `/playlist/${encodeURIComponent(id)}/image`,
      items: (id) => `/playlist/${encodeURIComponent(id)}/items`,
      playlistItem: (playlistId, itemId) =>
        `/playlist/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}`,
      itemPosition: (playlistId, itemId) =>
        `/playlist/${encodeURIComponent(playlistId)}/items/${encodeURIComponent(itemId)}/position`,
    },
    settings: {
      item: (key) => `/user/settings/${encodeURIComponent(key)}`,
    },
  },
};

export const backendCapabilities = backendConfig.capabilities;

