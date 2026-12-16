import * as v from "valibot";
import { backendJson } from "../client";
import { backendConfig } from "../config";
import type { components } from "../contract.generated";
import type { SchemaOutputMatchesContract } from "$lib/schemas/contract";

const timedText = {
  text: v.string(),
  startMs: v.number(),
  endMs: v.optional(v.number()),
};
const lyricsSchema = v.object({
  status: v.picklist(["synced", "plain", "instrumental", "unavailable"]),
  plainText: v.nullable(v.string()),
  lines: v.array(v.object({
    ...timedText,
    words: v.optional(v.array(v.object(timedText))),
  })),
  source: v.optional(v.nullable(v.string())),
  songwriters: v.optional(v.array(v.string())),
  attribution: v.optional(v.object({
    name: v.string(),
    url: v.pipe(v.string(), v.url(), v.startsWith("https://")),
    text: v.optional(v.string()),
  })),
});

export type TrackLyrics = v.InferOutput<typeof lyricsSchema>;
type _CheckLyrics = SchemaOutputMatchesContract<
  typeof lyricsSchema,
  Omit<components["schemas"]["LyricsResponse"], "source" | "lines"> & {
    source?: string | null;
    lines: Array<{
      text: string;
      startMs: number;
      endMs?: number;
      words?: Array<{ text: string; startMs: number; endMs?: number }>;
    }>;
  }
>;
const _checkLyrics: _CheckLyrics = true;
void _checkLyrics;

type RefreshListener = (lyrics: TrackLyrics) => void;
const refreshListeners = new Map<string, Set<RefreshListener>>();

export function onTrackLyricsRefreshed(id: string, listener: RefreshListener) {
  const listeners = refreshListeners.get(id) ?? new Set<RefreshListener>();
  listeners.add(listener);
  refreshListeners.set(id, listeners);

  return () => {
    listeners.delete(listener);
    if (!listeners.size) refreshListeners.delete(id);
  };
}

export async function refreshTrackLyrics(id: string) {
  const lyrics = await fetchTrackLyrics(id, true, AbortSignal.timeout(35_000));
  if (lyrics.status !== "unavailable") {
    for (const listener of refreshListeners.get(id) ?? []) listener(lyrics);
  }
  return lyrics;
}

export async function fetchTrackLyrics(id: string, refetch: boolean, signal: AbortSignal) {
  const path = backendConfig.routes.audio.item(id) + "/lyrics";
  const data = await backendJson<unknown>(refetch ? path + "?refetch=true" : path, { signal });
  return v.parse(lyricsSchema, data);
}
