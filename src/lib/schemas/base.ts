import * as v from "valibot";
import type {
  ContractSchemas,
  SchemaInputMatchesContract,
  SchemaOutputMatchesContract,
} from "./contract";

export const ReplayGainSchema = v.object({
  trackGain: v.optional(v.number()),
  trackPeak: v.optional(v.number()),
  albumGain: v.optional(v.number()),
  albumPeak: v.optional(v.number()),
});

export const AudioMetadataSchema = v.object({
  title: v.optional(v.string()),
  artist: v.optional(v.string()),
  album: v.optional(v.string()),
  year: v.optional(v.number()),
  genre: v.optional(v.array(v.string())),
  duration: v.optional(v.number()),
  bitDepth: v.optional(v.number()),
  bitrate: v.optional(v.number()),
  sampleRate: v.optional(v.number()),
  channels: v.optional(v.number()),
  format: v.optional(v.string()),
  replayGain: v.optional(ReplayGainSchema),
});

export const AudioFileSchema = v.object({
  id: v.string(),
  filename: v.string(),
  size: v.number(),
  uploadedAt: v.pipe(
    v.string(),
    v.transform((s) => new Date(s)),
  ),
  metadata: v.optional(AudioMetadataSchema),
  imageFile: v.optional(v.string()),
  color: v.optional(v.string()),
  youtubeId: v.optional(v.string()),
  tidalId: v.optional(v.string()),
  isrc: v.optional(v.string()),
});

export type ReplayGain = ContractSchemas["ReplayGain"];
export type AudioMetadata = ContractSchemas["AudioMetadata"];
export type AudioFile = v.InferOutput<typeof AudioFileSchema>;

type _CheckAudioMetadata = SchemaOutputMatchesContract<
  typeof AudioMetadataSchema,
  ContractSchemas["AudioMetadata"]
>;
type _CheckAudioFileInput = SchemaInputMatchesContract<
  typeof AudioFileSchema,
  Omit<ContractSchemas["AudioFile"], "updatedAt"> & { color?: string }
>;
const _checkBaseSchemas: [_CheckAudioMetadata, _CheckAudioFileInput] = [
  true,
  true,
];
void _checkBaseSchemas;
