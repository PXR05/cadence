<script lang="ts">
  import { Music } from "@lucide/svelte";
  import {
    resetPlaybackClock,
    type Lyric,
    type LyricPart,
  } from "@braccato/core";
  import "@braccato/core/styles/variables.css";
  import "@braccato/core/styles/lyrics.css";
  import "@braccato/core/styles/instrumental.css";
  import {
    fetchTrackLyrics,
    onTrackLyricsRefreshed,
    type TrackLyrics,
  } from "$lib/backend/services/lyrics";
  import { appearanceStore } from "$lib/stores/appearance.svelte";
  import { playerStore } from "$lib/stores/player.svelte";

  let {
    trackId,
    renderReady = true,
  }: { trackId: string; renderReady?: boolean } = $props();

  let result = $state.raw<TrackLyrics | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let rendererFailed = $state(false);
  let mount = $state<HTMLDivElement>();
  const attribution = $derived(
    result?.attribution ??
      (result?.source === "lrclib"
        ? { name: "LRCLIB", url: "https://lrclib.net/" }
        : undefined),
  );
  const hasExternalLyrics = $derived(result?.status === "unavailable" && !!result.attribution);
  const writers = $derived(result?.songwriters?.join(", "));
  function lyricParts(
    line: TrackLyrics["lines"][number],
  ): LyricPart[] | undefined {
    if (!line.words?.length) return;

    const parts: LyricPart[] = [];
    let offset = 0;
    let time = line.startMs;
    for (const word of line.words) {
      if (!word.text) continue;
      const index = line.text.indexOf(word.text, offset);
      if (index < 0) return;
      if (index > offset) {
        parts.push({
          words: line.text.slice(offset, index),
          startTimeMs: time,
          durationMs: 0,
        });
      }
      const end = word.endMs ?? word.startMs;
      parts.push({
        words: word.text,
        startTimeMs: word.startMs,
        durationMs: Math.max(0, end - word.startMs),
      });
      offset = index + word.text.length;
      time = end;
    }
    if (!parts.length) return;
    if (offset < line.text.length) {
      parts.push({
        words: line.text.slice(offset),
        startTimeMs: time,
        durationMs: 0,
      });
    }
    return parts;
  }

  const lines = $derived.by((): Lyric[] => {
    if (!renderReady || result?.status !== "synced") return [];
    const durationMs = Math.round(playerStore.duration * 1_000);
    const timedLines: Lyric[] = [];
    const minInstrumentalMs = 7_000;
    const estimatedLineMs = 4_000;
    let vocalsEndMs = 0;

    for (const [index, line] of result.lines.entries()) {
      if (!line.text.trim()) continue;

      const previousLine = timedLines[timedLines.length - 1];
      const gapMs = line.startMs - vocalsEndMs;
      if (previousLine && gapMs >= minInstrumentalMs) {
        previousLine.durationMs = Math.min(
          previousLine.durationMs,
          vocalsEndMs - previousLine.startTimeMs,
        );
        timedLines.push({
          startTimeMs: vocalsEndMs,
          durationMs: gapMs,
          words: "",
          isInstrumental: true,
        });
      }

      const nextTimeMs = result.lines[index + 1]?.startMs ?? durationMs;
      const timedEndMs =
        line.words?.reduce(
          (end, word) => Math.max(end, word.endMs ?? word.startMs),
          line.endMs ?? line.startMs,
        ) ??
        line.endMs ??
        line.startMs;
      const vocalEndMs =
        timedEndMs > line.startMs
          ? timedEndMs
          : Math.max(
              line.startMs,
              Math.min(nextTimeMs, line.startMs + estimatedLineMs),
            );
      vocalsEndMs = Math.max(vocalsEndMs, vocalEndMs);

      timedLines.push({
        startTimeMs: line.startMs,
        durationMs: Math.max(0, (line.endMs ?? nextTimeMs) - line.startMs),
        words: line.text,
        parts: lyricParts(line),
      });
    }
    return timedLines;
  });

  $effect(() => {
    const id = trackId;
    const request = new AbortController();
    resetPlaybackClock();
    result = null;
    rendererFailed = false;
    loading = true;
    error = null;

    void fetchTrackLyrics(id, false, request.signal)
      .then((lyrics) => {
        if (!request.signal.aborted) result = lyrics;
      })
      .catch(() => {
        if (!request.signal.aborted) error = "Couldn’t load lyrics.";
      })
      .finally(() => {
        if (!request.signal.aborted) loading = false;
      });

    const unsubscribe = onTrackLyricsRefreshed(id, (lyrics) => {
      request.abort();
      result = lyrics;
      rendererFailed = false;
      loading = false;
      error = null;
    });
    return () => {
      unsubscribe();
      request.abort();
    };
  });

  $effect(() => {
    const container = mount;
    const timedLines = lines;
    if (!container || !timedLines.length) return;

    let disposed = false;
    let frame = 0;
    let detach = () => {};

    void import("@braccato/core/element")
      .then(({ BraccatoLyricsElement }) => {
        if (disposed) return;
        const view = new BraccatoLyricsElement();
        view.className = "cadence-lyrics-view";
        if (
          timedLines.some((line) =>
            /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
              line.words,
            ),
          )
        ) {
          view.theme = "/* blyrics-long-word-wrap-threshold = 4; */";
        }
        view.lyrics = timedLines;
        view.tickOptions = {
          playbackRate: 1,
          followPausedSeeks: true,
          countEveryUserScroll: true,
        };

        let lastScrollInput = -Infinity;

        function seek(event: Event) {
          const time = (event as CustomEvent<{ timeS: number }>).detail?.timeS;
          if (!Number.isFinite(time)) return;
          lastScrollInput = -Infinity;
          view.renderer?.resumeAutoscroll();
          playerStore.seek(time);
        }

        function noteScrollInput() {
          lastScrollInput = performance.now();
          view.renderer?.noteUserScroll();
        }

        function noteScroll() {
          if (performance.now() - lastScrollInput < 500) noteScrollInput();
        }

        function noteScrollKey(event: KeyboardEvent) {
          if (
            event.defaultPrevented ||
            event.ctrlKey ||
            event.altKey ||
            event.metaKey
          )
            return;
          if (
            [
              "ArrowUp",
              "ArrowDown",
              "PageUp",
              "PageDown",
              "Home",
              "End",
              " ",
            ].includes(event.key)
          ) {
            noteScrollInput();
          }
        }

        function tick() {
          const position = playerStore.playbackPosition;
          view.currentTime = position;
          const playing = playerStore.isPlaying && !playerStore.isBuffering;
          view.playing = playing;
          view.toggleAttribute("data-playing", playing);

          const timeMs = position * 1_000;
          for (const { element, startMs, endMs } of lineStates) {
            const state =
              timeMs >= endMs
                ? "past"
                : timeMs >= startMs
                  ? "active"
                  : "upcoming";
            if (element.dataset.cadenceLyricState !== state)
              element.dataset.cadenceLyricState = state;
          }
          frame = requestAnimationFrame(tick);
        }

        const listeners = new AbortController();
        const { signal } = listeners;
        view.tabIndex = 0;
        view.addEventListener("braccato:line-click", seek, { signal });
        view.addEventListener("wheel", noteScrollInput, {
          passive: true,
          signal,
        });
        view.addEventListener("touchmove", noteScrollInput, {
          passive: true,
          signal,
        });
        view.addEventListener("keydown", noteScrollKey, { signal });
        view.addEventListener("scroll", noteScroll, { passive: true, signal });
        detach = () => {
          listeners.abort();
          view.remove();
        };
        container.append(view);
        const lineStates = Array.from(
          view.querySelectorAll<HTMLElement>(
            ".blyrics--line[data-line-number]",
          ),
          (element) => {
            const index = Number(element.dataset.lineNumber);
            const line = timedLines[index];
            return {
              element,
              startMs: line.startTimeMs,
              endMs: Math.max(
                line.startTimeMs + line.durationMs,
                timedLines[index + 1]?.startTimeMs ?? 0,
              ),
            };
          },
        );
        tick();
      })
      .catch(() => {
        if (!disposed) rendererFailed = true;
      });

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      detach();
    };
  });
</script>

<section
  data-lyrics-scroll
  aria-label="Lyrics"
  class="lyrics-panel flex h-full min-h-0 flex-col"
  class:lyrics-reduced-motion={appearanceStore.disableAnimations}
>
  {#if renderReady && error}
    <p role="status" class="px-2 pb-1 text-sm text-muted-foreground">{error}</p>
  {/if}

  {#if !renderReady || loading}
    <div
      role="status"
      class="grid min-h-0 flex-1 place-items-center text-muted-foreground"
    >
      <span class="sr-only">Loading lyrics…</span>
      <Music />
    </div>
  {:else if result?.status === "synced" && lines.length && !rendererFailed}
    <div class="min-h-0 flex-1" bind:this={mount}></div>
  {:else if result?.plainText}
    <p
      dir="auto"
      class="plain-lyrics min-h-0 flex-1 overflow-y-auto overscroll-contain whitespace-pre-wrap px-2 py-3"
    >
      {result.plainText}
    </p>
  {:else if hasExternalLyrics && attribution}
    <div class="grid min-h-0 flex-1 place-content-center justify-items-center gap-2 px-2 text-center text-sm">
      <a
        class="underline underline-offset-2 hover:text-muted-foreground"
        href={attribution.url}
        target="_blank"
        rel="noreferrer"
      >Read lyrics on {attribution.name}</a>
    </div>
  {:else}
    <p
      role="status"
      class="grid min-h-0 flex-1 place-items-center px-2 text-sm text-muted-foreground"
    >
      {result?.status === "instrumental"
        ? "Instrumental track"
        : error
          ? ""
          : "No lyrics available"}
    </p>
  {/if}
  {#if renderReady && !loading && ((attribution && !hasExternalLyrics) || writers)}
    <footer
      class="flex shrink-0 flex-wrap gap-x-3 gap-y-0.5 px-2 pb-1 pt-2 text-xs text-muted-foreground"
    >
      {#if attribution && !hasExternalLyrics}
        <span>
          Lyrics via <a
            class="underline underline-offset-2 hover:text-foreground"
            href={attribution.url}
            target="_blank"
            rel="noreferrer"
          >
            {attribution.name}
          </a>
        </span>
      {/if}
      {#if writers}
        <span>Written by {writers}</span>
      {/if}
    </footer>
  {/if}
</section>

<style>
  .lyrics-panel {
    --lyrics-font-size: clamp(1.875rem, 3.6vw, 2.375rem);
    --lyrics-font-weight: 700;
  }

  .plain-lyrics {
    font-size: var(--lyrics-font-size);
    font-weight: var(--lyrics-font-weight);
    line-height: 1.4;
    overflow-wrap: anywhere;
  }

  .plain-lyrics,
  :global(.cadence-lyrics-view) {
    scrollbar-width: none;
  }

  .plain-lyrics::-webkit-scrollbar,
  :global(.cadence-lyrics-view::-webkit-scrollbar) {
    display: none;
  }

  :global(.cadence-lyrics-view) {
    display: block;
    height: 100%;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    --blyrics-font-size: var(--lyrics-font-size);
    --blyrics-padding: 0.38em;
    --blyrics-font-weight: var(--lyrics-font-weight);
    --blyrics-line-height: 1.21;
    --blyrics-scale: 1;
    --blyrics-animate-line-scale: 0;
    --blyrics-lyric-active-color: var(--foreground);
    --blyrics-lyric-inactive-color: color-mix(
      in oklab,
      var(--foreground) 45%,
      transparent
    );
    --blyrics-animate-highlight-glow: 0;
    --blyrics-instrumental-fill-transform-from: translateX(-12px);
    --blyrics-instrumental-fill-transform-to: translateX(0px);
    mask-image: linear-gradient(
      to bottom,
      transparent,
      black 11%,
      black 87%,
      transparent
    );
    --blyrics-ui-text-color: var(--foreground);
  }

  :global(.cadence-lyrics-view .blyrics--line),
  :global(.cadence-lyrics-view .blyrics--line *) {
    font-weight: inherit;
  }

  :global(.cadence-lyrics-view .blyrics-container) {
    padding-top: var(--blyrics-padding-top, 2rem);
    padding-inline: 0.35em;
  }

  @media (prefers-reduced-motion: no-preference) {
    .lyrics-panel:not(.lyrics-reduced-motion)
      :global(.cadence-lyrics-view .blyrics--line) {
      transition: opacity 150ms ease-out;
    }

    .lyrics-panel:not(.lyrics-reduced-motion)
      :global(
        .cadence-lyrics-view
          .blyrics--instrumental[data-cadence-lyric-state="active"]
          .blyrics--instrumental-icon
      ) {
      animation: lyric-note-bounce 1s ease-in-out infinite;
      animation-play-state: paused;
    }

    .lyrics-panel:not(.lyrics-reduced-motion)
      :global(
        .cadence-lyrics-view[data-playing]
          .blyrics--instrumental[data-cadence-lyric-state="active"]
          .blyrics--instrumental-icon
      ) {
      animation-play-state: running;
    }
  }

  @keyframes lyric-note-bounce {
    0%,
    100% {
      transform: translateY(0) rotate(-4deg);
    }
    50% {
      transform: translateY(-3px) rotate(4deg);
    }
  }

  :global(.cadence-lyrics-view [data-cadence-lyric-state="past"]) {
    opacity: 0.55;
  }

  :global(.cadence-lyrics-view .blyrics--wave-rect) {
    d: path("M 6 0 H 18 V 24 H 6 Z");
  }

  :global(.cadence-lyrics-view .blyrics--wave-path) {
    display: none;
  }

  .lyrics-reduced-motion :global(.cadence-lyrics-view) {
    --blyrics-animate-instrumental: 0;
  }

  @media (max-width: 767px) {
    .lyrics-panel {
      --lyrics-font-size: clamp(1.75rem, 5.8vw, 2.125rem);
    }
  }
</style>
