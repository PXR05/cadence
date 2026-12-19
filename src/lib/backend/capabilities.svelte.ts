import { backendJson } from "./client";
import { backendConfig } from "./config";
import type { components } from "./contract.generated";
import { demoMode } from "./demo-mode";
import type { BackendCapabilities } from "./types";

type ServerCapabilities = components["schemas"]["CapabilitiesResponse"];

function cloneDefaultCapabilities(): BackendCapabilities {
  return structuredClone(backendConfig.capabilities);
}

export const backendCapabilities = $state<BackendCapabilities>(
  cloneDefaultCapabilities(),
);

function applyCapabilities(server: ServerCapabilities): void {
  const playlistsEnabled = Boolean(server.playlists) && !demoMode;
  const yt = server.remoteProviders?.youtube;
  const tidal = server.remoteProviders?.tidal;

  const updates = {
    auth: {
      registration: Boolean(server.auth.registration) && !demoMode,
      passwordChange: Boolean(server.auth.passwordChange) && !demoMode,
    },
    library: {
      radio: Boolean(server.library.radio) && !demoMode,
      delete: Boolean(server.library.delete) && !demoMode,
    },
    playlists: {
      enabled: true,
      create: playlistsEnabled,
      edit: playlistsEnabled,
      delete: playlistsEnabled,
      manageItems: playlistsEnabled,
      reorder: playlistsEnabled,
    },
    media: {
      replayGain: Boolean(server.media?.replayGain) && !demoMode,
    },
    uploads: {
      file: Boolean(server.uploads.file) && !demoMode,
      fileRequiresAdmin: Boolean(server.uploads.fileRequiresAdmin),
      maxFileSizeMb: server.uploads.maxFileSizeMb,
      maxImageSizeMb: server.uploads.maxImageSizeMb,
      remote: Boolean(server.uploads.remote) && !demoMode,
    },
    settingsSync: Boolean(server.settingsSync) && !demoMode,
    remoteProviders: {
      youtube: {
        search: Boolean(yt?.search) && !demoMode,
        import: Boolean(yt?.import) && !demoMode,
      },
      tidal: {
        search: Boolean(tidal?.search) && !demoMode,
        import: Boolean(tidal?.import) && !demoMode,
      },
    },
  };

  for (const target of [backendCapabilities, backendConfig.capabilities]) {
    Object.assign(target.auth, updates.auth);
    Object.assign(target.library, updates.library);
    Object.assign(target.playlists, updates.playlists);
    Object.assign(target.media, updates.media);
    Object.assign(target.uploads, updates.uploads);
    target.settingsSync = updates.settingsSync;
    Object.assign(target.remoteProviders.youtube, updates.remoteProviders.youtube);
    Object.assign(target.remoteProviders.tidal, updates.remoteProviders.tidal);
  }
}

export async function refreshBackendCapabilities(): Promise<BackendCapabilities> {
  if (demoMode) return backendCapabilities;
  try {
    const server = await backendJson<ServerCapabilities>(
      backendConfig.routes.capabilities,
      { authenticated: false },
    );
    applyCapabilities(server);
  } catch {
    for (const target of [backendCapabilities, backendConfig.capabilities]) {
      target.media.replayGain = false;
    }
  }
  return backendCapabilities;
}
