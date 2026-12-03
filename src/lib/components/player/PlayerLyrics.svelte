<script lang="ts">
  import { Music } from "@lucide/svelte"
  import type { Lyric, LyricPart } from "@braccato/core";
  import "@braccato/core/styles/variables.css";
  import "@braccato/core/styles/lyrics.css";
  import "@braccato/core/styles/instrumental.css";
  import { fetchTrackLyrics, onTrackLyricsRefreshed, type TrackLyrics } from "$lib/backend/services/lyrics";
  import { appearanceStore } from "$lib/stores/appearance.svelte";
  import { playerStore } from "$lib/stores/player.svelte";

  let { trackId, renderReady = true }: { trackId: string; renderReady?: boolean } = $props();

  let result = $state.raw<TrackLyrics | null>(null);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let rendererFailed = $state(false);
  let mount = $state<HTMLDivElement>();
  const attribution = $derived(result?.attribution ?? (
    result?.source === "lrclib" ? { name: "LRCLIB", url: "https://lrclib.net/" } : undefined
  ));
  const writers = $derived(result?.songwriters?.join(", "));
  function lyricParts(line: TrackLyrics["lines"][number]): LyricPart[] | undefined {
    if (!line.words?.length) return;

    const parts: LyricPart[] = [];
    let offset = 0;
    let time = line.startMs;
    for (const word of line.words) {
      if (!word.text) continue;
      const index = line.text.indexOf(word.text, offset);
      if (index < 0) return;
      if (index > offset) {
        parts.push({ words: line.text.slice(offset, index), startTimeMs: time, durationMs: 0 });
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
      parts.push({ words: line.text.slice(offset), startTimeMs: time, durationMs: 0 });
    }
    return parts;
  }

  const lines = $derived.by((): Lyric[] => {
    if (!renderReady || result?.status !== "synced") return [];
    const durationMs = Math.round(playerStore.duration * 1_000);
    return result.lines.map((line, index) => ({
      startTimeMs: line.startMs,
      durationMs: Math.max(0, (line.endMs ?? result?.lines[index + 1]?.startMs ?? durationMs) - line.startMs),
      words: line.text,
      parts: lyricParts(line),
    }));
  });

  $effect(() => {
    const id = trackId;
    const request = new AbortController();
    result = null;
    rendererFailed = false;
    loading = true;
    error = null;

    void fetchTrackLyrics(id, false, request.signal).then((lyrics) => {
      if (!request.signal.aborted) result = lyrics;
    }).catch(() => {
      if (!request.signal.aborted) error = "Couldn’t load lyrics.";
    }).finally(() => {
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

    void import("@braccato/core/element").then(({ BraccatoLyricsElement }) => {
      if (disposed) return;
      const view = new BraccatoLyricsElement();
      view.className = "cadence-lyrics-view";
      if (timedLines.some((line) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(line.words))) {
        view.theme = "/* blyrics-long-word-wrap-threshold = 4; */";
      }
      view.lyrics = timedLines;
      view.tickOptions = { playbackRate: 1 };

      function seek(event: Event) {
        const time = (event as CustomEvent<{ timeS: number }>).detail?.timeS;
        if (Number.isFinite(time)) playerStore.seek(time);
      }

      function noteScroll() {
        view.renderer?.noteUserScroll();
      }

      function tick() {
        view.currentTime = playerStore.playbackPosition;
        view.playing = playerStore.isPlaying && !playerStore.isBuffering;
        frame = requestAnimationFrame(tick);
      }

      view.addEventListener("braccato:line-click", seek);
      view.addEventListener("scroll", noteScroll, { passive: true });
      detach = () => {
        view.removeEventListener("braccato:line-click", seek);
        view.removeEventListener("scroll", noteScroll);
        view.remove();
      };
      container.append(view);
      tick();
    }).catch(() => {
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
    <div role="status" class="grid min-h-0 flex-1 place-items-center text-muted-foreground">
      <span class="sr-only">Loading lyrics…</span>
      <Music />
    </div>
  {:else if result?.status === "synced" && lines.length && !rendererFailed}
    <div class="min-h-0 flex-1" bind:this={mount}></div>
  {:else if result?.plainText}
    <p dir="auto" class="plain-lyrics min-h-0 flex-1 overflow-y-auto overscroll-contain whitespace-pre-wrap px-2 py-3">{result.plainText}</p>
  {:else}
    <p role="status" class="grid min-h-0 flex-1 place-items-center px-2 text-sm text-muted-foreground">
      {result?.status === "instrumental" ? "Instrumental track" : error ? "" : "No lyrics available"}
    </p>
  {/if}
  {#if renderReady && !loading && (attribution || writers)}
    <footer class="flex shrink-0 flex-wrap gap-x-3 gap-y-0.5 px-2 pb-1 pt-2 text-xs text-muted-foreground">
      {#if attribution}
        <span>Lyrics via <a class="underline underline-offset-2 hover:text-foreground" href={attribution.url} target="_blank" rel="noreferrer">{attribution.name}</a></span>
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
    --blyrics-scale: 0.975;
    --blyrics-active-scale: 1;
    --blyrics-animate-line-scale: 1;
    --blyrics-lyric-active-color: var(--foreground);
    --blyrics-lyric-inactive-color: color-mix(in oklab, var(--foreground) 45%, transparent);
    --blyrics-glow-color: color-mix(in oklab, var(--foreground) 14%, transparent);
    mask-image: linear-gradient(to bottom, transparent, black 11%, black 87%, transparent);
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

  .lyrics-reduced-motion :global(.cadence-lyrics-view) {
    --blyrics-scale: 1;
    --blyrics-animate-line-scale: 0;
  }

  @media (max-width: 767px) {
    .lyrics-panel {
      --lyrics-font-size: clamp(1.75rem, 5.8vw, 2.125rem);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    :global(.cadence-lyrics-view) {
      --blyrics-scale: 1;
      --blyrics-animate-line-scale: 0;
    }
  }
</style>
