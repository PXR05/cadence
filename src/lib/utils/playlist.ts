import { getTrackImageUrl } from "$lib/backend/services/media";
import type { Playlist, PlaylistItem } from "$lib/schemas";

export function getPlaylistDisplayName(playlist: Playlist): string {
  if (playlist.name.startsWith("artist:")) {
    return playlist.name.replace("artist:", "");
  }
  if (playlist.name.startsWith("album:")) {
    return playlist.name.replace("album:", "");
  }
  return playlist.name;
}

export function handlePlaylistImageError(e: Event): void {
  const img = e.currentTarget as HTMLImageElement;
  img.style.display = "none";
  img.nextElementSibling?.classList.remove("hidden");
  img.nextElementSibling?.classList.add("grid");
}

export function isArtistPlaylist(playlistId: string): boolean {
  return playlistId.startsWith("artist_");
}

export function isYoutubePlaylist(playlistId: string): boolean {
  return playlistId.startsWith("youtube_PL");
}

export function isYoutubeAlbumPlaylist(playlistId: string): boolean {
  return playlistId.startsWith("youtube_OLAK5uy");
}

export function isYoutubeCollectionPlaylist(playlistId: string): boolean {
  return (
    isYoutubePlaylist(playlistId) ||
    isYoutubeAlbumPlaylist(playlistId) ||
    playlistId.startsWith("youtube_")
  );
}

export function isTidalPlaylist(playlistId: string): boolean {
  return playlistId.startsWith("tidal_playlist");
}

export function isTidalAlbumPlaylist(playlistId: string): boolean {
  return playlistId.startsWith("tidal_album");
}

export function isTidalCollectionPlaylist(playlistId: string): boolean {
  return (
    isTidalPlaylist(playlistId) ||
    isTidalAlbumPlaylist(playlistId) ||
    playlistId.startsWith("tidal_")
  );
}

export function getTidalCollectionId(playlistId: string): string {
  if (isTidalPlaylist(playlistId)) {
    return playlistId.replace(/^tidal_playlist_?/, "");
  }

  if (isTidalAlbumPlaylist(playlistId)) {
    return playlistId.replace(/^tidal_album_?/, "");
  }

  if (playlistId.startsWith("tidal_")) {
    return playlistId.replace(/^tidal_/, "");
  }

  return playlistId;
}

export function isAlbumPlaylist(playlistId: string): boolean {
  return (
    playlistId.startsWith("album_") ||
    isYoutubeAlbumPlaylist(playlistId) ||
    isTidalAlbumPlaylist(playlistId)
  );
}

export function isPlaylistPlaylist(playlistId: string): boolean {
  return (
    playlistId.startsWith("playlist_") ||
    isYoutubePlaylist(playlistId) ||
    isTidalPlaylist(playlistId)
  );
}

export const SPECIAL_PLAYLIST_IDS = {
  ALL_SONGS: "special_all_songs",
  DOWNLOADED: "special_downloaded",
} as const;

export type SpecialPlaylistId =
  (typeof SPECIAL_PLAYLIST_IDS)[keyof typeof SPECIAL_PLAYLIST_IDS];

export function isSpecialPlaylist(playlistId: string): boolean {
  return Object.values(SPECIAL_PLAYLIST_IDS).includes(
    playlistId as SpecialPlaylistId,
  );
}

export function getSpecialPlaylist(playlistId: string): Playlist | undefined {
  const now = new Date();
  if (playlistId === SPECIAL_PLAYLIST_IDS.ALL_SONGS) {
    return {
      id: SPECIAL_PLAYLIST_IDS.ALL_SONGS,
      name: "All Songs",
      userId: "system",
      createdAt: now,
      updatedAt: now,
      itemCount: 0,
    };
  } else if (playlistId === SPECIAL_PLAYLIST_IDS.DOWNLOADED) {
    return {
      id: SPECIAL_PLAYLIST_IDS.DOWNLOADED,
      name: "Downloaded Songs",
      userId: "system",
      createdAt: now,
      updatedAt: now,
      itemCount: 0,
    };
  }
  return undefined;
}

export function getPlaylistFallbackCoverUrls(
  items: readonly PlaylistItem[],
  maxCount = 4,
): string[] {
  const seenImageFiles = new Set<string>();
  const seenAlbums = new Set<string>();
  const seenUrls = new Set<string>();
  const urls: string[] = [];

  for (const item of items) {
    const imageFile = item.audio.imageFile?.trim();
    if (!imageFile || seenImageFiles.has(imageFile)) continue;

    const albumKey = item.audio.metadata?.album?.trim().toLowerCase();
    if (albumKey && seenAlbums.has(albumKey)) continue;

    const url = getTrackImageUrl(item.audio.id);
    if (!url || seenUrls.has(url)) continue;

    seenImageFiles.add(imageFile);
    if (albumKey) seenAlbums.add(albumKey);
    seenUrls.add(url);
    urls.push(url);

    if (urls.length >= maxCount) break;
  }

  return urls;
}
