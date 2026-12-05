/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />
/// <reference types="@sveltejs/kit" />
/// <reference types="../.svelte-kit/ambient.d.ts" />

import { build, files, prerendered, version } from "$service-worker";
import Dexie from "dexie";
import { backendConfig } from "$lib/backend/config";
import { demoMode } from "$lib/backend/demo-mode";

const IMAGE_ID_SENTINEL = "cadence-image-resource-id";
const IMAGE_PATH_TEMPLATES = [
  backendConfig.routes.audio.image(IMAGE_ID_SENTINEL),
  backendConfig.routes.playlists.image(IMAGE_ID_SENTINEL),
].map((route) => new URL(route, globalThis.location.origin).pathname);

/** @param {string} pathname */
function getConfiguredImageId(pathname) {
  if (!backendConfig.capabilities.media.images) return null;

  for (const template of IMAGE_PATH_TEMPLATES) {
    const marker = encodeURIComponent(IMAGE_ID_SENTINEL);
    const markerIndex = template.indexOf(marker);
    if (markerIndex < 0) continue;

    const prefix = template.slice(0, markerIndex);
    const suffix = template.slice(markerIndex + marker.length);
    if (!pathname.startsWith(prefix) || !pathname.endsWith(suffix)) continue;

    const encodedId = pathname.slice(
      prefix.length,
      suffix ? -suffix.length : undefined,
    );
    if (!encodedId) continue;

    try {
      return decodeURIComponent(encodedId);
    } catch {
      return encodedId;
    }
  }

  return null;
}

const self = /** @type {ServiceWorkerGlobalScope} */ (
  /** @type {unknown} */ (globalThis.self)
);

const CACHE = `cache-${version}`;

/**
 * @param {string} trackId
 * @returns {Promise<Blob | null>}
 */
async function getImageFromIndexedDB(trackId) {
  try {
    const db = new Dexie("CadenceOfflineDB");
    db.version(4).stores({
      tracks: "id, downloadedAt",
      images: "id, downloadedAt",
    });
    const image = await db.table("images").get(trackId);
    if (image && image.imageBlob) {
      return image.imageBlob;
    }
    return null;
  } catch (err) {
    console.warn("Failed to get image from IndexedDB:", err);
    return null;
  }
}

/**
 * @param {string} trackId
 * @param {Blob} imageBlob
 * @returns {Promise<void>}
 */
async function saveImageToIndexedDB(trackId, imageBlob) {
  try {
    const db = new Dexie("CadenceOfflineDB");
    db.version(4).stores({
      tracks: "id, downloadedAt",
      images: "id, downloadedAt",
    });
    await db.table("images").put({
      id: trackId,
      imageBlob,
      mimeType: imageBlob.type || "image/jpeg",
      size: imageBlob.size,
      downloadedAt: Date.now(),
    });
  } catch (err) {
    console.warn("Failed to save image to IndexedDB:", err);
  }
}

const DEMO_AUDIO_FILE = /\.(mp3|wav|ogg|m4a|flac)$/i;

const ASSETS = [...build, ...files, ...prerendered].filter(
  (path) => !demoMode || !DEMO_AUDIO_FILE.test(path),
);

self.addEventListener("install", (event) => {
  async function addFilesToCache() {
    const cache = await caches.open(CACHE);
    await cache.addAll(ASSETS);
  }

  event.waitUntil(
    addFilesToCache().then(() => {
      notifyClientsOfUpdate();
    }),
  );
});

async function notifyClientsOfUpdate() {
  const clients = await self.clients.matchAll({ type: "window" });
  for (const client of clients) {
    client.postMessage({ type: "SW_UPDATE_AVAILABLE", version });
  }
}

self.addEventListener("activate", (event) => {
  async function deleteOldCaches() {
    for (const key of await caches.keys()) {
      if (key !== CACHE) await caches.delete(key);
    }
  }

  event.waitUntil(
    deleteOldCaches().then(() => {
      return self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (demoMode && DEMO_AUDIO_FILE.test(url.pathname)) return;
  const isCrossOrigin = url.origin !== self.location.origin;
  const imageRequestId = getConfiguredImageId(url.pathname);
  const isImageRequest = imageRequestId !== null;

  if (isCrossOrigin && !isImageRequest) {
    return;
  }

  async function respond() {
    const cache = await caches.open(CACHE);

    if (isImageRequest) {
      const trackId = imageRequestId;

      if (trackId) {
        const imageBlob = await getImageFromIndexedDB(trackId);
        if (imageBlob) {
          return new Response(imageBlob, {
            status: 200,
            headers: {
              "Content-Type": imageBlob.type || "image/jpeg",
              "Content-Length": String(imageBlob.size),
            },
          });
        }
      }

      try {
        const response = await fetch(event.request);
        if (response.status === 200 && response.type !== "opaque" && trackId) {
          response
            .clone()
            .blob()
            .then((blob) => {
              saveImageToIndexedDB(trackId, blob);
            });
        }
        return response;
      } catch (err) {
        throw err;
      }
    }

    if (ASSETS.includes(url.pathname)) {
      const response = await cache.match(url.pathname);

      if (response) {
        return response;
      }
    }

    try {
      const response = await fetch(event.request, {
        credentials: "include",
        mode: "cors",
      });
      if (!(response instanceof Response)) {
        throw new Error("invalid response from fetch");
      }

      const isAsset = ASSETS.includes(url.pathname)
      if (response.status === 200 && isAsset) {
        cache.put(event.request, response.clone());
      }

      return response;
    } catch (err) {
      const isAsset = ASSETS.includes(url.pathname)
      if (isAsset) {
        const response = await cache.match(event.request);
        if (response) {
          return response;
        }
      }

      throw err;
    }
  }

  event.respondWith(respond());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }

  if (event.data && event.data.type === "CHECK_FOR_UPDATE") {
    if (self.registration && self.registration.waiting) {
      notifyClientsOfUpdate();
    }
    return;
  }

  if (event.data && event.data.type === "CACHE_IMAGE") {
    const imageUrl = event.data.url;

    async function cacheImage() {
      try {
        const url = new URL(imageUrl, self.location.origin);

        const trackId = getConfiguredImageId(url.pathname);

        if (!trackId) return;

        const existing = await getImageFromIndexedDB(trackId);
        if (existing) return;

        const response = await fetch(imageUrl, {
          credentials: "include",
          mode: "cors",
        });
        if (response.status === 200 && response.type !== "opaque") {
          const blob = await response.blob();
          await saveImageToIndexedDB(trackId, blob);
        }
      } catch (err) {
        console.error("Failed to cache image:", err);
      }
    }

    event.waitUntil(cacheImage());
    return;
  }

  if (event.data && event.data.type === "GET_CACHE_INFO") {
    async function getCacheInfo() {
      try {
        const cacheNames = await caches.keys();
        const cacheInfo = [];

        for (const cacheName of cacheNames) {
          const cache = await caches.open(cacheName);
          const keys = await cache.keys();
          let totalSize = 0;

          for (const request of keys) {
            try {
              const response = await cache.match(request);
              if (response) {
                const blob = await response.clone().blob();
                totalSize += blob.size;
              }
            } catch {}
          }

          cacheInfo.push({
            name: cacheName,
            count: keys.length,
            size: totalSize,
          });
        }

        event.source?.postMessage({
          type: "CACHE_INFO_RESULT",
          caches: cacheInfo,
        });
      } catch (err) {
        console.error("Failed to get cache info:", err);
        event.source?.postMessage({
          type: "CACHE_INFO_RESULT",
          error: err.message,
          caches: [],
        });
      }
    }

    event.waitUntil(getCacheInfo());
    return;
  }

  if (event.data && event.data.type === "CLEAR_CACHE") {
    const cacheName = event.data.cacheName;

    async function clearCache() {
      try {
        if (cacheName) {
          await caches.delete(cacheName);
          if (cacheName === CACHE) {
            const cache = await caches.open(CACHE);
            await cache.addAll(ASSETS);
          }
        } else {
          const cacheNames = await caches.keys();
          for (const name of cacheNames) {
            if (name !== CACHE) {
              await caches.delete(name);
            }
          }
        }

        event.source?.postMessage({
          type: "CACHE_CLEARED",
          cacheName: cacheName || "all",
          success: true,
        });
      } catch (err) {
        console.error("Failed to clear cache:", err);
        event.source?.postMessage({
          type: "CACHE_CLEARED",
          cacheName: cacheName || "all",
          success: false,
          error: err.message,
        });
      }
    }

    event.waitUntil(clearCache());
    return;
  }
});
