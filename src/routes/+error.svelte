<script lang="ts">
  import { page } from "$app/state";
  import { Button } from "$lib/components/ui/button";
  import { playerStore } from "$lib/stores/player.svelte";

  const status = $derived(page.status || 500);
  const isNotFound = $derived(status === 404);
  const isForbidden = $derived(status === 403);
  const rawMessage = $derived(page.error?.message?.trim() ?? "");

  const title = $derived(
    isNotFound
      ? "Page not found"
      : isForbidden
        ? "Access denied"
        : "Something went wrong",
  );

  const description = $derived(
    isNotFound
      ? "The page you're looking for doesn't exist or may have been moved."
      : isForbidden
        ? "You don't have permission to view this page."
        : rawMessage && rawMessage !== "Internal Error"
          ? rawMessage
          : "An unexpected error occurred while loading this page.",
  );
</script>

<svelte:head>
  <title
    >{playerStore.isPlaying && playerStore.currentTrack?.metadata?.title
      ? playerStore.currentTrack.metadata?.title
      : `Error ${status}`} | Cadence</title
  >
</svelte:head>

<div class="error-page flex-1 flex flex-col items-center justify-center p-6 text-center">
  <p
    class="error-code font-semibold select-none {isNotFound
      ? 'text-foreground'
      : 'text-destructive'}"
  >
    {status}
  </p>
  <h1 class="text-xl font-semibold mt-4">{title}</h1>
  <p class="error-description text-sm text-muted-foreground">
    {description}
  </p>
  <Button href="/">Go Home</Button>
</div>

<style>
  .error-page {
    padding-bottom: 9rem;
  }

  @media (width >= 48rem) {
    .error-page {
      padding-bottom: 4rem;
    }
  }

  .error-code {
    font-size: clamp(5rem, 20vw, 8rem);
    line-height: 1;
    letter-spacing: -0.05em;
  }

  .error-description {
    margin-top: 0.375rem;
    margin-bottom: 1.5rem;
    max-width: 24rem;
    text-wrap: balance;
  }
</style>
