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
  import { demoMode } from "$lib/backend/demo-mode";
  import { nativeBridgeStore } from "$lib/stores/nativeBridge.svelte";
  import { goto } from "$app/navigation";
  import { onMount } from "svelte";
  import { innerWidth } from "svelte/reactivity/window";
  import { Toaster } from "$lib/components/ui/sonner";
  import * as Sidebar from "$lib/components/ui/sidebar";
  import { ArrowUpRightFromSquare } from "@lucide/svelte";
  import { Button } from "$lib/components/ui/button";

  let { children } = $props();

  let showSplash = $state(true);
  let updateWorker = $state<ServiceWorker | null>(null);

  onMount(async () => {
    nativeBridgeStore.refreshNativeInfo();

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

{#if authStore.canAccessApp}
  <TrackInfoDialog />
  <TrackMenuDialog />
  <PlaylistMenuDialog />
  <div class="app-shell" class:demo-shell={demoMode}>
    {#if demoMode}
      <aside
        aria-label="Demo mode"
        class="select-none fixed inset-x-0 top-0 z-51 grid grid-cols-[1fr_auto_1fr] items-center h-(--app-top-inset) pt-[env(safe-area-inset-top)] px-3 sm:px-4 border-b border-border/60 bg-background/80 backdrop-blur-md text-xs"
      >
        <div class="flex items-center justify-start">
          <span
            class="h-6 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2.5 text-[11px] font-medium text-muted-foreground"
          >
            <span class="size-1.5 rounded-full bg-muted-foreground/70"></span>
            Demo Mode
          </span>
        </div>
        <div class="text-center">
          <span class="hidden sm:inline text-xs text-muted-foreground">Read-only preview</span>
        </div>
        <div class="flex items-center justify-end">
          <Button
            variant="ghost"
            size="sm"
            href="https://github.com/PXR05/cadence"
            target="_blank"
            rel="noreferrer"
            class="h-6 gap-1.5 rounded-full border border-border/60 bg-muted/40 px-2.5 text-[11px] font-medium text-muted-foreground hover:bg-muted/80 hover:text-foreground"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="14"
              height="14"
              fill="currentColor"
              class="bi bi-github"
              viewBox="0 0 16 16"
            >
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8"
              />
            </svg>
            GitHub
            <ArrowUpRightFromSquare class="size-3 opacity-60" />
          </Button>
        </div>
      </aside>
    {/if}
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

  .demo-shell {
    --app-top-inset: calc(2.5rem + env(safe-area-inset-top, 0px));
    padding-top: var(--app-top-inset);
  }

  .demo-shell :global([data-slot="sidebar-container"]) {
    top: var(--app-top-inset);
    height: calc(100svh - var(--app-top-inset));
  }
</style>
