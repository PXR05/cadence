import { backendConfig } from "../config";
import { playlistDetails, tracks } from "./catalog";
import { getDemoLyrics } from "./lyrics";

type Track = (typeof tracks)[number];

const { audio, playlists } = backendConfig.routes;
const playlistSummaries = playlistDetails.map(({ items, ...summary }) => summary);
const searchFields = ["title", "artist", "album"] as const;

function positiveInteger(params: URLSearchParams, key: string, fallback: number) {
  const value = Number(params.get(key));
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

function trackList(files: Track[], params: URLSearchParams) {
  const page = positiveInteger(params, "page", 1);
  const limit = positiveInteger(params, "limit", 20);
  const start = (page - 1) * limit;
  const totalPages = Math.ceil(files.length / limit);
  return Response.json({
    files: files.slice(start, start + limit),
    deletedIds: [],
    count: files.length,
    page,
    limit,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  });
}

function listTracks(params: URLSearchParams) {
  const lastFetchedAt = Number(params.get("lastFetchedAt"));
  const files = tracks.filter((track) => Date.parse(track.uploadedAt) > lastFetchedAt);
  const sortBy = params.get("sortBy");
  const direction = params.get("sortOrder") === "asc" ? 1 : -1;
  files.sort((a, b) => {
    if (sortBy === "title") return direction * a.metadata.title.localeCompare(b.metadata.title);
    if (sortBy === "filename") return direction * a.filename.localeCompare(b.filename);
    if (sortBy === "size") return direction * (a.size - b.size);
    return direction * a.uploadedAt.localeCompare(b.uploadedAt);
  });
  return trackList(files, params);
}

function randomTracks(params: URLSearchParams) {
  const firstTrackId = params.get("firstTrackId");
  const seed = params.get("seed") ?? "cadence-demo";
  function score(id: string) {
    let hash = 0;
    for (const character of `${id}:${seed}`) {
      hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
    }
    return hash;
  }
  const files = tracks.toSorted((a, b) =>
    Number(b.id === firstTrackId) - Number(a.id === firstTrackId) || score(a.id) - score(b.id),
  );
  return trackList(files, params);
}

export function demoRequest(path: string, method: string): Response {
  if (method.toUpperCase() !== "GET") {
    return new Response("The demo library is read-only.", { status: 405 });
  }

  const [pathname, query] = path.split("?", 2);
  const params = new URLSearchParams(query);
  const search = (params.get("q") ?? "").trim().toLowerCase();

  if (pathname === audio.root) return listTracks(params);
  if (pathname === audio.random) return randomTracks(params);

  if (pathname === audio.search) {
    const words = search.split(/\s+/).filter(Boolean);
    const results = tracks.filter(({ metadata }) => {
      const text = searchFields.map((field) => metadata[field]).join(" ").toLowerCase();
      return words.every((word) => text.includes(word));
    });
    return trackList(results, params);
  }

  if (pathname === audio.suggestions) {
    const suggestions = searchFields.flatMap((type) => {
      const values = new Set(tracks.map((track) => track.metadata[type]));
      return [...values]
        .filter((value) => search && value.toLowerCase().includes(search))
        .map((value) => ({ type, value, score: Number(value.toLowerCase().startsWith(search)) }));
    });
    suggestions.sort((a, b) => b.score - a.score || a.value.localeCompare(b.value));
    return Response.json({ suggestions: suggestions.slice(0, positiveInteger(params, "limit", 5)) });
  }

  if (pathname === playlists.root) {
    const type = params.get("type");
    const lastFetchedAt = Number(params.get("lastFetchedAt"));
    const matching = !type || type === "user"
      ? playlistSummaries.filter((playlist) => Date.parse(playlist.updatedAt) > lastFetchedAt)
      : [];
    return Response.json({
      playlists: matching.slice(0, positiveInteger(params, "limit", matching.length)),
      deletedIds: [],
    });
  }

  const playlist = playlistDetails.find(({ id }) => pathname === playlists.item(id));
  if (playlist) return Response.json({ playlist, deletedItemIds: [] });

  const lyricTrack = tracks.find(({ id }) => pathname === `${audio.item(id)}/lyrics`);
  if (lyricTrack) return Response.json(getDemoLyrics(lyricTrack.id));

  return new Response("Demo resource not found.", { status: 404 });
}
