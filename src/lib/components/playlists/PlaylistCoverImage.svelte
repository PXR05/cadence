<script lang="ts">
  import { getPlaylistImageUrl } from "$lib/backend/services/media";
  import type { PlaylistItem } from "$lib/schemas";
  import { playlistsStore } from "$lib/stores/playlists.svelte";
  import {
    getPlaylistFallbackCoverUrls,
    isAlbumPlaylist,
    isArtistPlaylist,
    isSpecialPlaylist,
    isTidalCollectionPlaylist,
    isYoutubeCollectionPlaylist,
    SPECIAL_PLAYLIST_IDS,
  } from "$lib/utils/playlist";
  import {
    CloudCheck as CloudCheckIcon,
    Disc3 as Disc3Icon,
    Library as LibraryIcon,
    Music as MusicIcon,
    User as UserIcon,
    SquarePlay as SquarePlayIcon,
  } from "@lucide/svelte";
  import { Image } from "../ui/image";

  interface PlaylistCoverData {
    id: string;
    name: string;
    coverImage?: string | null;
    itemCount?: number;
    items?: PlaylistItem[];
  }

  interface Props {
    playlist: PlaylistCoverData;
    iconSize?: number;
    youtubeIconSize?: number;
    strokeWidth?: number;
    useAbsoluteStrokeWidth?: boolean;
    containerClass?: string;
    iconWrapperClass?: string;
    imageClass?: string;
    fallbackIconClass?: string;
    tidalIconClass?: string;
  }

  let {
    playlist,
    iconSize = 48,
    youtubeIconSize,
    strokeWidth = 2,
    useAbsoluteStrokeWidth = true,
    containerClass = "relative grid place-items-center",
    iconWrapperClass = "absolute inset-0 grid place-items-center",
    imageClass = "w-full h-full object-cover relative z-10",
    fallbackIconClass = "text-muted-foreground",
  }: Props = $props();

  const isYoutube = $derived(isYoutubeCollectionPlaylist(playlist.id));
  const isTidal = $derived(isTidalCollectionPlaylist(playlist.id));
  const isArtist = $derived(isArtistPlaylist(playlist.id));
  const isAlbum = $derived(isAlbumPlaylist(playlist.id));
  const isSpecial = $derived(isSpecialPlaylist(playlist.id));
  const shouldUseFallbackCovers = $derived(
    !playlist.coverImage && !isSpecial && !isArtist && !isAlbum,
  );
  const detail = $derived(
    playlist.items ? undefined : playlistsStore.getPlaylistDetail(playlist.id),
  );
  const items = $derived(playlist.items ?? detail?.items ?? []);
  const fallbackImages = $derived(
    shouldUseFallbackCovers ? getPlaylistFallbackCoverUrls(items) : [],
  );

  $effect(() => {
    if (
      shouldUseFallbackCovers &&
      !playlist.items &&
      !detail &&
      (playlist.itemCount ?? 1) > 0
    ) {
      void playlistsStore.ensurePlaylistCoverDetail(playlist.id);
    }
  });
</script>

<div class={containerClass}>
  <div class={iconWrapperClass}>
    {#if playlist.id === SPECIAL_PLAYLIST_IDS.ALL_SONGS}
      <LibraryIcon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else if playlist.id === SPECIAL_PLAYLIST_IDS.DOWNLOADED}
      <CloudCheckIcon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else if isArtist}
      <UserIcon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else if isAlbum}
      <Disc3Icon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else if isYoutube}
      <SquarePlayIcon
        size={youtubeIconSize ?? iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else if isTidal}
      <MusicIcon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {:else}
      <MusicIcon
        size={iconSize}
        {strokeWidth}
        absoluteStrokeWidth={useAbsoluteStrokeWidth}
        class={fallbackIconClass}
      />
    {/if}
  </div>

  {#if playlist.coverImage}
    <Image
      loading="lazy"
      crossorigin="use-credentials"
      src={playlist.coverImage.startsWith("http")
        ? playlist.coverImage
        : getPlaylistImageUrl(playlist.id)}
      alt={playlist.name}
      class={imageClass}
    />
  {:else if fallbackImages.length >= 4}
    <div
      class="grid grid-cols-2 grid-rows-2 size-full relative z-10 overflow-clip"
      role="img"
      aria-label={playlist.name}
    >
      {#each fallbackImages.slice(0, 4) as imageUrl (imageUrl)}
        <Image
          loading="lazy"
          crossorigin="use-credentials"
          src={imageUrl}
          alt=""
          class="size-full min-w-0 min-h-0 object-cover block"
        />
      {/each}
    </div>
  {:else if fallbackImages.length === 3}
    <div
      class="grid grid-cols-2 grid-rows-2 size-full relative z-10 overflow-clip"
      role="img"
      aria-label={playlist.name}
    >
      <Image
        loading="lazy"
        crossorigin="use-credentials"
        src={fallbackImages[0]}
        alt=""
        class="col-start-1 row-start-1 size-full min-w-0 min-h-0 object-cover block"
      />
      <Image
        loading="lazy"
        crossorigin="use-credentials"
        src={fallbackImages[1]}
        alt=""
        class="col-start-1 row-start-2 size-full min-w-0 min-h-0 object-cover block"
      />
      <Image
        loading="lazy"
        crossorigin="use-credentials"
        src={fallbackImages[2]}
        alt=""
        class="col-start-2 row-start-1 row-span-2 size-full min-w-0 min-h-0 object-cover block"
      />
    </div>
  {:else if fallbackImages.length === 2}
    <div
      class="grid grid-cols-2 grid-rows-1 size-full relative z-10 overflow-clip"
      role="img"
      aria-label={playlist.name}
    >
      {#each fallbackImages as imageUrl (imageUrl)}
        <Image
          loading="lazy"
          crossorigin="use-credentials"
          src={imageUrl}
          alt=""
          class="size-full min-w-0 min-h-0 object-cover block"
        />
      {/each}
    </div>
  {:else if fallbackImages.length === 1}
    <Image
      loading="lazy"
      crossorigin="use-credentials"
      src={fallbackImages[0]}
      alt={playlist.name}
      class={imageClass}
    />
  {/if}
</div>
