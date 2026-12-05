import { assets } from "./demo-media-assets";

export interface DemoTrack {
  id: string;
  filename: string;
  size: number;
  uploadedAt: string;
  metadata: {
    title: string;
    artist: string;
    album: string;
    genre: string[];
    duration: number;
    bitDepth: number;
    bitrate: number;
    sampleRate: number;
    channels: number;
    format: string;
    year: number;
  };
  imageFile: string;
  color: string;
}

export interface DemoPlaylistItem {
  id: string;
  position: number;
  addedAt: string;
  audio: DemoTrack;
}

export interface DemoPlaylistDetail {
  id: string;
  name: string;
  userId: string;
  coverImage: string;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
  items: DemoPlaylistItem[];
}

export const tracks: DemoTrack[] = [];

export const playlistDetails: DemoPlaylistDetail[] = [];

const tracksById = new Map(tracks.map((track) => [track.id, track]));

export function getDemoTrackAsset(id: string, field: "filename" | "imageFile"): string {
  return assets[`./assets/${tracksById.get(id)?.[field]}`] ?? "";
}

export function hasDemoTrack(id: string): boolean {
  return tracksById.has(id);
}

export function getDemoPlaylistCover(id: string): string {
  const playlist = playlistDetails.find((playlist) => playlist.id === id);
  return assets[`./assets/${playlist?.coverImage}`] ?? "";
}
