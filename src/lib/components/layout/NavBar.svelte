<script lang="ts">
  import { page } from "$app/state";
  import { goto } from "$app/navigation";
  import { flip } from "svelte/animate";
  import { isActive, navItems } from "./navItems";
  import { appearanceStore } from "$lib/stores/appearance.svelte";
  import { demoMode } from "$lib/backend/demo-mode";
  import * as Dialog from "$lib/components/ui/dialog";
  import { Button } from "$lib/components/ui/button";
  import {
    ArrowUpRightFromSquare,
    WrenchIcon,
  } from "@lucide/svelte";

  const {
    size = 36,
  }: {
    size?: number;
  } = $props();

  let demoDialogOpen = $state(false);

  const tabs = $derived(navItems);
  const totalTabs = $derived(tabs.length + (demoMode ? 1 : 0));

  const isTopRoute = $derived(page.url.pathname.split("/").length <= 2);

  const activeTabIndex = $derived(tabs.findIndex((tab) => isActive(tab.path)));

  async function handleTabClick(e: MouseEvent, tabIndex: number) {
    if (tabIndex === activeTabIndex) {
      await tabs[tabIndex].action?.();
      return;
    }

    e.preventDefault();
    goto(tabs[tabIndex].path);
  }
</script>

{#if isTopRoute}
  <nav class="overflow-clip flex relative px-2 py-3 gap-1.5 select-none">
    {#if activeTabIndex >= 0}
      <div
        class="absolute rounded-full pointer-events-none z-10
        {appearanceStore.disableAnimations
          ? ''
          : 'transition-all duration-300 ease-vaul'}"
        style="
        background-color: color-mix(in oklab, var(--muted-foreground) 15%, transparent);
        top: 0.5rem;
        bottom: 0.5rem;
        left: 0.5rem;
        width: calc((100% - 1rem) / {totalTabs} - 0.375rem);
        transform: translate3d(calc({activeTabIndex} * (100% + 0.5rem)), 0, 0);
        "
      ></div>
      <!-- top, bottom, left = padding, 1rem = total side padding -->
    {/if}

    {#each tabs as tab, i (tab.path)}
      {@const active = isActive(tab.path)}
      <button
        draggable="false"
        animate:flip={{ duration: appearanceStore.disableAnimations ? 0 : 200 }}
        onclick={(e) => handleTabClick(e, i)}
        class="relative flex-1 z-20 grid place-items-center cursor-pointer"
      >
        <div
          class="grid place-items-center"
          style="width: {size}px; height: {size}px;"
        >
          <tab.icon
            absoluteStrokeWidth
            strokeWidth={2}
            class="size-5 m-auto"
            style="color: {active
              ? 'var(--foreground)'
              : 'var(--muted-foreground)'} !important;"
          />
        </div>
      </button>
    {/each}

    {#if demoMode}
      <button
        type="button"
        onclick={() => (demoDialogOpen = true)}
        aria-label="Demo Mode info"
        class="relative flex-1 z-20 grid place-items-center cursor-pointer"
      >
        <div
          class="inline-flex flex-col items-center justify-center gap-0.5 rounded-full px-2.5 py-1 border border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 transition-colors"
        >
          <WrenchIcon class="size-3.5 shrink-0" />
          <span class="text-[9px] font-semibold leading-none">Demo</span>
        </div>
      </button>
    {/if}
  </nav>
{/if}

{#if demoMode}
  <Dialog.Root bind:open={demoDialogOpen}>
    <Dialog.Content class="max-w-sm rounded-3xl">
      <div class="flex items-center">
        <span
          class="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-600 dark:text-amber-400"
        >
          <span class="size-1.5 rounded-full bg-amber-500"></span>
          Demo Mode
        </span>
      </div>

      <Dialog.Header class="text-left">
        <Dialog.Title>Cadence Demo</Dialog.Title>
        <Dialog.Description>
          You're exploring a read-only preview with a bundled sample library and
          word-synced lyrics. Uploads, playlist edits, and account sync are
          disabled in demo mode.
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex flex-col gap-2 pt-1">
        <Button
          variant="outline"
          href="https://github.com/PXR05/cadence"
          target="_blank"
          rel="noreferrer"
          class="w-full justify-between rounded-2xl"
        >
          <span class="inline-flex items-center gap-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 16 16"
              fill="currentColor"
              class="size-4 shrink-0"
            >
              <path
                d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8"
              />
            </svg>
            View on GitHub
          </span>
          <ArrowUpRightFromSquare class="size-3.5 opacity-60" />
        </Button>

        <Button
          variant="ghost"
          href="https://github.com/PXR05/cadence#readme"
          target="_blank"
          rel="noreferrer"
          class="w-full justify-between rounded-2xl"
        >
          <span>Self-Hosting Guide</span>
          <ArrowUpRightFromSquare class="size-3.5 opacity-60" />
        </Button>

        <Button
          onclick={() => (demoDialogOpen = false)}
          class="w-full rounded-2xl mt-1"
        >
          Close
        </Button>
      </div>
    </Dialog.Content>
  </Dialog.Root>
{/if}
