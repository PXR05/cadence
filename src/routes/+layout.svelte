<script lang="ts">
  import "../app.css";
  import { ModeWatcher } from "mode-watcher";
  import {
    AuthDialog,
    BottomBar,
    SplashScreen,
    UpdateNotification,
    AppSidebar,
    TrackInfoDialog,
  } from "$lib/components";
  import { TrackMenuDialog } from "$lib/components/tracks";
  import { PlaylistMenuDialog } from "$lib/components/playlists";
  import { playerStore } from "$lib/stores/player.svelte";
  import { tracksStore } from "$lib/stores/tracks.svelte";
  import { playlistsStore } from "$lib/stores/playlists.svelte";
  import { authStore } from "$lib/stores/auth.svelte";
  import {
    backendCapabilities,
    backendCompatibility,
    checkBackendCompatibility,
    dismissBackendCompatibilityNotice,
    refreshBackendCapabilities,
  } from "$lib/backend";
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { innerWidth } from "svelte/reactivity/window";
  import { Toaster } from "$lib/components/ui/sonner";
  import * as Sidebar from "$lib/components/ui/sidebar";
  import { Button } from "$lib/components/ui/button";
  import { TriangleAlert as AlertTriangleIcon, X as XIcon } from "@lucide/svelte";

  let { children } = $props();

  let showSplash = $state(true);
  let updateWorker = $state<ServiceWorker | null>(null);

  $effect(() => {
    void backendCapabilities.media.replayGain;
    void playerStore.currentTrackReplayGain;
    playerStore.syncNormalizationGain();
  });

  onMount(async () => {
    void checkBackendCompatibility();
    void refreshBackendCapabilities();

    if (authStore.canAccessApp) {
      loadInitialData();
    }

    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;

      if (registration.waiting) {
        updateWorker = registration.waiting;
      }

      registration.addEventListener("updatefound", () => {
        const newWorker = registration.installing;
        if (newWorker) {
          newWorker.addEventListener("statechange", () => {
            if (
              newWorker.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              updateWorker = newWorker;
            }
          });
        }
      });

      navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data?.type === "SW_UPDATE_AVAILABLE") {
          if (registration.waiting) {
            updateWorker = registration.waiting;
          }
        }
      });

      navigator.serviceWorker.addEventListener("controllerchange", () => {
        window.location.reload();
      });
    }
  });

  function handleUpdate() {
    if (updateWorker) {
      updateWorker.postMessage({ type: "SKIP_WAITING" });
      updateWorker = null;
    }
  }

  function loadInitialData() {
    playerStore
      .hydrateEqPresetsFromBackend()
      .then(() => console.log("EQ presets loaded"))
      .catch((error) => {
        console.error(
          "Failed to hydrate EQ presets on app initialization:",
          error,
        );
      });
    tracksStore
      .loadAllTracks()
      .then(() => console.log("Tracks loaded"))
      .catch((error) => {
        console.error("Failed to load tracks on app initialization:", error);
      });
    playlistsStore
      .loadAllPlaylists()
      .then(() => console.log("Playlists loaded"))
      .catch((error) => {
        console.error("Failed to load playlists on app initialization:", error);
      });
  }

  function handleKeyboardEvent(e: KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (
      target &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "BUTTON" ||
        target.tagName === "A" ||
        target.isContentEditable)
    ) {
      return;
    }

    if (e.code === "Space" && playerStore.currentTrack) {
      e.preventDefault();
      playerStore.togglePlayPause();
    }

    if (e.ctrlKey || e.metaKey) {
      switch (e.key) {
        case "ArrowRight":
          e.preventDefault();
          playerStore.playNext();
          break;
        case "ArrowLeft":
          e.preventDefault();
          playerStore.playPrevious();
          break;
        case "k":
          e.preventDefault();
          goto("/search");
      }
    }

    if (e.shiftKey) {
      switch (e.key) {
        case "ArrowRight":
          e.preventDefault();
          playerStore.seek(playerStore.currentTime + 5);
          break;
        case "ArrowLeft":
          e.preventDefault();
          playerStore.seek(playerStore.currentTime - 5);
          break;
        case "ArrowUp":
          e.preventDefault();
          playerStore.volume = Math.min(playerStore.volume + 0.05, 1);
          break;
        case "ArrowDown":
          e.preventDefault();
          playerStore.volume = Math.max(playerStore.volume - 0.05, 0);
          break;
      }
    }
  }
</script>

<svelte:window onkeydown={(e) => handleKeyboardEvent(e)} />

<Toaster position="top-right" richColors />
<ModeWatcher />

{#if showSplash}
  <SplashScreen onComplete={() => (showSplash = false)} />
{:else if !authStore.canAccessApp}
  <AuthDialog
    onAuthenticated={() => {
      playerStore.onAuthStateChanged();
      loadInitialData();
    }}
  />
{/if}

{#if updateWorker}
  <UpdateNotification onUpdate={handleUpdate} />
{/if}

{#if authStore.canAccessApp && backendCompatibility.message && !backendCompatibility.dismissed}
  <div
    role="alert"
    class="fixed top-2 max-md:left-1/2 max-md:-translate-x-1/2 right-2 z-100 w-[calc(100%-1rem)] max-w-md"
  >
    <div
      class="flex items-start gap-3 p-3 rounded-xl border bg-background text-foreground shadow-lg {backendCompatibility.status === 'contract-outdated'
        ? 'border-amber-500/30'
        : 'border-destructive/30'}"
    >
      <div
        class="flex items-center justify-center size-10 rounded-lg shrink-0 {backendCompatibility.status === 'contract-outdated'
          ? 'bg-amber-500/10 text-amber-500'
          : 'bg-destructive/10 text-destructive'}"
      >
        <AlertTriangleIcon class="size-5" />
      </div>
      <div class="flex-1 min-w-0">
        <p class="font-semibold text-sm text-foreground">
          {backendCompatibility.status === "server-outdated"
            ? "Server Update Required"
            : backendCompatibility.status === "client-outdated"
              ? "Cadence Update Required"
              : "Server Slightly Behind"}
        </p>
        <p class="text-xs text-muted-foreground mt-0.5 leading-relaxed">
          {backendCompatibility.message}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-8 shrink-0 text-muted-foreground hover:text-foreground"
        onclick={dismissBackendCompatibilityNotice}
        aria-label="Dismiss"
      >
        <XIcon class="size-4" />
      </Button>
    </div>
  </div>
{/if}

{#if authStore.canAccessApp}
  <TrackInfoDialog />
  <TrackMenuDialog />
  <PlaylistMenuDialog />
  <div class="app-shell">
    <Sidebar.Provider class="min-h-[calc(100svh-var(--app-top-inset))]">
      {#if innerWidth.current ?? window.innerWidth > 768}
        <AppSidebar />
      {/if}
      <Sidebar.Inset
        class="min-h-[calc(100dvh-var(--app-top-inset))] grid grid-rows-1 grid-cols-1 grow overflow-x-hidden"
      >
        <div
          class="@container row-start-1 col-start-1 relative overflow-x-hidden overflow-y-scroll h-[calc(100dvh-var(--app-top-inset))] flex flex-col transition-[width] duration-200
            {Sidebar.useSidebar().state === 'collapsed'
            ? 'md:w-[calc(100dvw-64px)]'
            : 'md:w-[calc(100dvw-256px)]'}
            {playerStore.queueLength > 0
            ? 'md:h-[calc(100dvh-var(--app-top-inset)-88px)]'
            : ''}"
        >
          {@render children?.()}
        </div>
        <BottomBar />
      </Sidebar.Inset>
    </Sidebar.Provider>
  </div>
{/if}

<style>
  .app-shell {
    --app-top-inset: 0px;
  }
</style>
