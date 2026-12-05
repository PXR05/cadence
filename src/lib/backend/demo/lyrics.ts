import type { TrackLyrics } from "../services/lyrics";

export function getDemoLyrics(_id: string): TrackLyrics {
  return { status: "unavailable", plainText: null, lines: [] };
}
