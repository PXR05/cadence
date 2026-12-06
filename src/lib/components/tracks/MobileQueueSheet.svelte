<script lang="ts">
  import { playerStore } from "$lib/stores/player.svelte";
  import { appearanceStore } from "$lib/stores/appearance.svelte";
  import { useMenuDialogState } from "$lib/hooks";
  import { VirtualScroll } from "../ui/virtual-scroll";
  import QueueItem from "./QueueItem.svelte";
  import { ChevronUp as ChevronUpIcon } from "@lucide/svelte";
  import { innerHeight } from "svelte/reactivity/window";
  import { onDestroy, onMount } from "svelte";

  interface Props {
    isPlayerOpen: boolean;
    isPanelAnimating?: boolean;
    isHidden?: boolean;
  }

  let {
    isPlayerOpen,
    isPanelAnimating = false,
    isHidden = false,
  }: Props = $props();

  const OPEN_POSITION = 0;
  const PEEK_HEIGHT = 88;
  const SHEET_ANIMATION_DURATION_MS = 400;
  const SHEET_ANIMATION_MIN_DURATION_MS = 200;
  const SETTLE_FINISH_BUFFER_MS = 34;
  const DIRECTION_THRESHOLD = 8;
  const TAP_MOVE_THRESHOLD = 3;
  const ROW_HEIGHT = 74;

  const dialogState = useMenuDialogState({
    paramName: "queue-dialog",
  });

  const sheetHeight = $derived(
    Math.max(
      PEEK_HEIGHT + 1,
      Math.round(
        (innerHeight.current ||
          (typeof window !== "undefined" ? window.innerHeight : 800)) * 0.90,
      ),
    ),
  );
  const closedPosition = $derived(sheetHeight - PEEK_HEIGHT);

  let dragging = false;
  let isSettling = $state(false);
  let startY = 0;
  let currentY = 0;
  let lastMoveY = 0;
  let lastMoveTime = 0;
  let didDrag = false;
  let panelTranslateY = Number.NaN;
  let dragStartPanelY = 0;
  let dragSettleTargetY: number | null = null;
  let settleTimeoutId: number | null = null;
  let dragFrameId: number | null = null;
  let pendingTranslateY: number | null = null;

  let gestureStartX = 0;
  let gestureStartY = 0;
  let gestureDirection: "none" | "horizontal" | "vertical" = "none";
  let closedHeaderCandidate = false;
  let listCandidate = false;
  let suppressNextClick = false;
  let suppressResetTimeout: number | null = null;

  let sheetEl: HTMLDivElement | null = $state(null);
  let sheetBgEl: HTMLDivElement | null = $state(null);
  let fadeOverlayEl: HTMLDivElement | null = $state(null);
  let listWrapperEl: HTMLDivElement | null = $state(null);
  let headerBgEl: HTMLDivElement | null = $state(null);
  let chevronEl: HTMLDivElement | null = $state(null);
  let labelEl: HTMLSpanElement | null = $state(null);
  let backdropEl: HTMLDivElement | null = $state(null);
  let virtualScroll: any = $state(null);

  let queueContentReady = $state(false);
  const isSheetMounted = $derived(queueContentReady || dialogState.isOpen);
  const isSheetActive = $derived(dialogState.isOpen || isSettling);
  const isPeekHidden = $derived(isHidden && !dialogState.isOpen && !isSettling);

  function clampSheetY(value: number): number {
    return Math.max(OPEN_POSITION, Math.min(closedPosition, value));
  }

  function getKnownSheetY(): number {
    return Number.isFinite(panelTranslateY)
      ? panelTranslateY
      : dialogState.isOpen
        ? OPEN_POSITION
        : closedPosition;
  }

  function parseTranslate(transform: string): number | null {
    const matrix3d = transform.match(/^matrix3d\((.+)\)$/);
    if (matrix3d) {
      const values = matrix3d[1]
        .split(",")
        .map((value) => Number(value.trim()));
      if (values.length === 16 && Number.isFinite(values[13])) {
        return values[13];
      }
    }

    const matrix2d = transform.match(/^matrix\((.+)\)$/);
    if (matrix2d) {
      const values = matrix2d[1]
        .split(",")
        .map((value) => Number(value.trim()));
      if (values.length === 6 && Number.isFinite(values[5])) {
        return values[5];
      }
    }

    return null;
  }

  function getRenderedTranslateY(): number {
    if (!sheetEl) return getKnownSheetY();
    const transform = window.getComputedStyle(sheetEl).transform;
    if (!transform || transform === "none") return getKnownSheetY();
    return parseTranslate(transform) ?? getKnownSheetY();
  }

  function applyPosition(translateY: number) {
    const clamped = clampSheetY(translateY);
    panelTranslateY = clamped;

    const progress =
      1 - Math.max(0, Math.min(1, clamped / (closedPosition || 1)));

    if (sheetEl) {
      sheetEl.style.transform = `translate3d(0, ${clamped}px, 0)`;
    }
    if (backdropEl) {
      backdropEl.style.opacity = String(progress);
    }
    if (sheetBgEl) {
      sheetBgEl.style.opacity = String(Math.min(1, progress * 5));
    }
    if (fadeOverlayEl) {
      fadeOverlayEl.style.opacity = String(Math.min(1, progress * 4));
    }
    if (listWrapperEl) {
      listWrapperEl.style.opacity = String(Math.min(1, progress * 4));
    }
    if (headerBgEl) {
      headerBgEl.style.opacity = String(Math.min(1, progress * 3));
    }
    if (chevronEl) {
      chevronEl.style.opacity = String(Math.max(0, 1 - progress * 3));
    }
    if (labelEl) {
      labelEl.style.transform = `translate3d(0, ${(1 - progress) * 14}px, 0)`;
    }
  }

  function setTransitionDuration(durationMs: number) {
    const safeDuration = `${Math.max(0, Math.round(durationMs))}ms`;
    if (sheetEl) sheetEl.style.transitionDuration = safeDuration;
    if (backdropEl) backdropEl.style.transitionDuration = safeDuration;
    if (sheetBgEl) sheetBgEl.style.transitionDuration = safeDuration;
    if (fadeOverlayEl) fadeOverlayEl.style.transitionDuration = safeDuration;
    if (listWrapperEl) listWrapperEl.style.transitionDuration = safeDuration;
    if (headerBgEl) headerBgEl.style.transitionDuration = safeDuration;
    if (chevronEl) chevronEl.style.transitionDuration = safeDuration;
    if (labelEl) labelEl.style.transitionDuration = safeDuration;
  }

  function clearSettleTimeout() {
    if (settleTimeoutId !== null) {
      window.clearTimeout(settleTimeoutId);
      settleTimeoutId = null;
    }
  }

  function flushPendingPosition() {
    if (dragFrameId !== null) {
      window.cancelAnimationFrame(dragFrameId);
      dragFrameId = null;
    }
    if (pendingTranslateY === null) return;
    applyPosition(pendingTranslateY);
    pendingTranslateY = null;
  }

  function queuePosition(translateY: number) {
    pendingTranslateY = translateY;
    if (dragFrameId !== null) return;
    dragFrameId = window.requestAnimationFrame(() => {
      dragFrameId = null;
      if (pendingTranslateY === null) return;
      applyPosition(pendingTranslateY);
      pendingTranslateY = null;
    });
  }

  function stopSettlingSyncToCurrent() {
    if (!isSettling) {
      clearSettleTimeout();
      return;
    }
    const renderedY = clampSheetY(getRenderedTranslateY());
    clearSettleTimeout();
    isSettling = false;
    setTransitionDuration(0);
    applyPosition(renderedY);
  }

  function settleTo(targetY: number, durationMs?: number) {
    const startPos = clampSheetY(getRenderedTranslateY());
    const distance = Math.abs(targetY - startPos);

    clearSettleTimeout();

    if (appearanceStore.disableAnimations || distance < 0.5) {
      isSettling = false;
      setTransitionDuration(0);
      applyPosition(targetY);
      return;
    }

    const settleDuration =
      durationMs ??
      Math.min(
        SHEET_ANIMATION_DURATION_MS,
        Math.max(SHEET_ANIMATION_MIN_DURATION_MS, distance),
      );

    isSettling = true;
    setTransitionDuration(settleDuration);
    applyPosition(targetY);

    settleTimeoutId = window.setTimeout(() => {
      isSettling = false;
      setTransitionDuration(0);
      settleTimeoutId = null;
    }, settleDuration + SETTLE_FINISH_BUFFER_MS);
  }

  function beginDragAt(
    anchorY: number,
    dragStartPointerY: number,
    currentPointerY: number,
  ) {
    stopSettlingSyncToCurrent();
    dragStartPanelY = clampSheetY(anchorY);
    setTransitionDuration(0);
    applyPosition(dragStartPanelY + (currentPointerY - dragStartPointerY));

    dragging = true;
    didDrag =
      Math.abs(currentPointerY - dragStartPointerY) > TAP_MOVE_THRESHOLD;
    startY = dragStartPointerY;
    currentY = currentPointerY;
    lastMoveY = dragStartPointerY;
    lastMoveTime = Date.now();
  }

  function markSuppressClick() {
    suppressNextClick = true;
    if (suppressResetTimeout !== null) {
      window.clearTimeout(suppressResetTimeout);
    }
    suppressResetTimeout = window.setTimeout(() => {
      suppressNextClick = false;
      suppressResetTimeout = null;
    }, 300);
  }

  function handleDragEnd() {
    closedHeaderCandidate = false;
    listCandidate = false;
    gestureDirection = "none";

    if (!dragging) return;

    flushPendingPosition();
    const wasRealDrag = didDrag;
    didDrag = false;
    dragging = false;

    if (!wasRealDrag) {
      return;
    }

    markSuppressClick();

    const timeDelta = Date.now() - lastMoveTime;
    const moveDelta = currentY - lastMoveY;
    const velocityPxPerMs = timeDelta > 0 ? moveDelta / timeDelta : 0;

    let shouldOpen = false;
    if (Math.abs(velocityPxPerMs) > 0.3) {
      shouldOpen = moveDelta < 0;
    } else {
      const threshold = closedPosition * 0.15;
      const currentPos = getKnownSheetY();
      if (dialogState.isOpen) {
        shouldOpen = currentPos < threshold;
      } else {
        shouldOpen = currentPos < closedPosition - threshold;
      }
    }

    const targetPos = shouldOpen ? OPEN_POSITION : closedPosition;
    let durationMs = SHEET_ANIMATION_DURATION_MS;
    if (Math.abs(velocityPxPerMs) > 0.5) {
      durationMs = Math.max(
        SHEET_ANIMATION_MIN_DURATION_MS,
        SHEET_ANIMATION_DURATION_MS - Math.abs(velocityPxPerMs) * 50,
      );
    }

    dragSettleTargetY = targetPos;
    settleTo(targetPos, durationMs);

    if (shouldOpen) {
      dialogState.open("queue-dialog");
    } else {
      dialogState.close();
    }
  }

  function handleDragCancel() {
    closedHeaderCandidate = false;
    listCandidate = false;
    gestureDirection = "none";
    didDrag = false;

    if (!dragging) return;

    flushPendingPosition();
    dragging = false;
    dragSettleTargetY = null;
    settleTo(dialogState.isOpen ? OPEN_POSITION : closedPosition);
  }

  function moveActiveDrag(clientY: number) {
    if (Math.abs(clientY - startY) > TAP_MOVE_THRESHOLD) {
      didDrag = true;
    }
    const deltaY = clientY - startY;
    const nextY = clampSheetY(dragStartPanelY + deltaY);
    queuePosition(nextY);
    lastMoveY = currentY;
    currentY = clientY;
    lastMoveTime = Date.now();
  }

  function handleHeaderClick() {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    if (dialogState.isOpen) {
      dialogState.close();
    } else {
      dialogState.open("queue-dialog");
    }
  }

  function handleBackdropClick() {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    if (dialogState.isOpen) {
      dialogState.close();
    }
  }

  function handleBackdropTouchStart(e: TouchEvent) {
    if (!dialogState.isOpen && !isSettling) return;
    e.stopPropagation();
    if (e.touches.length === 0) return;
    beginDragAt(
      getRenderedTranslateY(),
      e.touches[0].clientY,
      e.touches[0].clientY,
    );
  }

  function handleBackdropTouchMove(e: TouchEvent) {
    if (!dragging && !dialogState.isOpen && !isSettling) return;
    e.stopPropagation();
    if (!dragging || e.touches.length === 0) return;
    e.preventDefault();
    moveActiveDrag(e.touches[0].clientY);
  }

  function handleBackdropTouchEnd(e: TouchEvent) {
    if (!dragging && !dialogState.isOpen && !isSettling) return;
    e.stopPropagation();
    if (e.type === "touchcancel") {
      handleDragCancel();
      return;
    }
    handleDragEnd();
  }

  function handleBackdropMouseDown(e: MouseEvent) {
    if (e.button !== 0 || (!dialogState.isOpen && !isSettling)) return;
    e.stopPropagation();
    beginDragAt(getRenderedTranslateY(), e.clientY, e.clientY);
  }

  function handleSheetTouchStart(e: TouchEvent) {
    if (isPeekHidden || e.touches.length === 0) return;

    const target = e.target;
    const isHeader =
      target instanceof Element &&
      target.closest("[data-queue-drag-handle]") !== null;

    const clientX = e.touches[0].clientX;
    const clientY = e.touches[0].clientY;

    if (dialogState.isOpen || isSettling) {
      e.stopPropagation();

      if (target instanceof Element && target.closest("[data-vaul-no-drag]")) {
        return;
      }

      if (isHeader) {
        beginDragAt(getRenderedTranslateY(), clientY, clientY);
        return;
      }

      gestureStartX = clientX;
      gestureStartY = clientY;
      gestureDirection = "none";

      const container = virtualScroll?.getContainerRef?.();
      if (!container || container.scrollTop <= 0) {
        listCandidate = true;
      }
      return;
    }

    if (!isHeader) return;

    gestureStartX = clientX;
    gestureStartY = clientY;
    gestureDirection = "none";
    closedHeaderCandidate = true;
  }

  function handleSheetTouchMove(e: TouchEvent) {
    if (isPeekHidden || e.touches.length === 0) return;

    const clientX = e.touches[0].clientX;
    const clientY = e.touches[0].clientY;

    if (dragging) {
      e.preventDefault();
      e.stopPropagation();
      moveActiveDrag(clientY);
      return;
    }

    if (closedHeaderCandidate) {
      const dy = clientY - gestureStartY;
      if (dy < 0) {
        closedHeaderCandidate = false;
        e.preventDefault();
        e.stopPropagation();
        beginDragAt(closedPosition, gestureStartY, clientY);
        return;
      }
      if (dy > 0) {
        closedHeaderCandidate = false;
      }
      return;
    }

    if (!isSheetActive) return;
    e.stopPropagation();

    if (!listCandidate || gestureDirection !== "none") return;

    const dx = clientX - gestureStartX;
    const dy = clientY - gestureStartY;
    if (
      Math.abs(dx) < DIRECTION_THRESHOLD &&
      Math.abs(dy) < DIRECTION_THRESHOLD
    ) {
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      gestureDirection = "horizontal";
      listCandidate = false;
      return;
    }

    gestureDirection = "vertical";
    const container = virtualScroll?.getContainerRef?.();
    const atTop = !container || container.scrollTop <= 0;
    if (atTop && dy > 0) {
      e.preventDefault();
      listCandidate = false;
      beginDragAt(getRenderedTranslateY(), gestureStartY, clientY);
    } else {
      listCandidate = false;
    }
  }

  function handleSheetTouchEnd(e: TouchEvent) {
    if (!isSheetActive && !closedHeaderCandidate && !dragging) return;
    if (isSheetActive || dragging) {
      e.stopPropagation();
    }
    if (e.type === "touchcancel") {
      handleDragCancel();
      return;
    }
    handleDragEnd();
  }

  function handleHeaderMouseDown(e: MouseEvent) {
    if (e.button !== 0 || isPeekHidden) return;

    if (dialogState.isOpen || isSettling) {
      e.stopPropagation();
      beginDragAt(getRenderedTranslateY(), e.clientY, e.clientY);
      return;
    }

    gestureStartX = e.clientX;
    gestureStartY = e.clientY;
    closedHeaderCandidate = true;
  }

  function handleWindowMouseMove(e: MouseEvent) {
    if (dragging) {
      moveActiveDrag(e.clientY);
      return;
    }

    if (closedHeaderCandidate) {
      const dy = e.clientY - gestureStartY;
      if (dy < 0) {
        closedHeaderCandidate = false;
        beginDragAt(closedPosition, gestureStartY, e.clientY);
      } else if (dy > 0) {
        closedHeaderCandidate = false;
      }
    }
  }

  function handleWindowMouseUp() {
    if (dragging || closedHeaderCandidate) {
      handleDragEnd();
    }
  }

  $effect(() => {
    if (!dragging && sheetEl) {
      const targetY = dialogState.isOpen ? OPEN_POSITION : closedPosition;

      if (dragSettleTargetY !== null && dragSettleTargetY === targetY) {
        dragSettleTargetY = null;
        return;
      }

      dragSettleTargetY = null;
      settleTo(targetY);
    }
  });

  $effect(() => {
    if (!isPlayerOpen && dialogState.isOpen) {
      dialogState.close();
    }
  });

  $effect(() => {
    if (dialogState.isOpen) {
      queueContentReady = true;
      return;
    }

    if (!isPlayerOpen) {
      queueContentReady = false;
      return;
    }

    if (isPanelAnimating) {
      return;
    }

    let timeoutId: number | null = null;
    let idleId: number | null = null;

    if (
      typeof window !== "undefined" &&
      typeof window.requestIdleCallback === "function"
    ) {
      idleId = window.requestIdleCallback(
        () => {
          queueContentReady = true;
        },
        { timeout: 150 },
      );
    } else if (typeof window !== "undefined") {
      timeoutId = window.setTimeout(() => {
        queueContentReady = true;
      }, 60);
    }

    return () => {
      if (idleId !== null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  });

  $effect(() => {
    if (isSheetMounted && (fadeOverlayEl || listWrapperEl)) {
      applyPosition(getKnownSheetY());
    }
  });

  $effect(() => {
    const queueIdx = playerStore.queueIndex;
    const ready = isSheetMounted;

    if (ready && virtualScroll && !dragging) {
      requestAnimationFrame(() => {
        virtualScroll?.scrollToIndex(queueIdx, false);
      });
    }
  });

  onMount(() => {
    applyPosition(dialogState.isOpen ? OPEN_POSITION : closedPosition);

    window.addEventListener("mousemove", handleWindowMouseMove);
    window.addEventListener("mouseup", handleWindowMouseUp);

    const cleanups: Array<() => void> = [
      () => {
        window.removeEventListener("mousemove", handleWindowMouseMove);
        window.removeEventListener("mouseup", handleWindowMouseUp);
      },
    ];

    if (sheetEl) {
      sheetEl.addEventListener("touchstart", handleSheetTouchStart, {
        passive: false,
      });
      sheetEl.addEventListener("touchmove", handleSheetTouchMove, {
        passive: false,
      });
      cleanups.push(() => {
        sheetEl?.removeEventListener("touchstart", handleSheetTouchStart);
        sheetEl?.removeEventListener("touchmove", handleSheetTouchMove);
      });
    }

    if (backdropEl) {
      backdropEl.addEventListener("touchstart", handleBackdropTouchStart, {
        passive: false,
      });
      backdropEl.addEventListener("touchmove", handleBackdropTouchMove, {
        passive: false,
      });
      backdropEl.addEventListener("touchend", handleBackdropTouchEnd, {
        passive: false,
      });
      backdropEl.addEventListener("touchcancel", handleBackdropTouchEnd, {
        passive: false,
      });
      cleanups.push(() => {
        backdropEl?.removeEventListener("touchstart", handleBackdropTouchStart);
        backdropEl?.removeEventListener("touchmove", handleBackdropTouchMove);
        backdropEl?.removeEventListener("touchend", handleBackdropTouchEnd);
        backdropEl?.removeEventListener("touchcancel", handleBackdropTouchEnd);
      });
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  });

  onDestroy(() => {
    clearSettleTimeout();
    flushPendingPosition();
    if (suppressResetTimeout !== null) {
      window.clearTimeout(suppressResetTimeout);
    }
  });
</script>

<div
  bind:this={backdropEl}
  role="presentation"
  class="absolute inset-0 z-30 bg-black/50 transition-opacity"
  style="opacity: 0; transition-property: opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
  style:pointer-events={dialogState.isOpen ? "auto" : "none"}
  onclick={handleBackdropClick}
  onmousedown={handleBackdropMouseDown}
></div>

<div
  bind:this={sheetEl}
  role="dialog"
  aria-label="Queue"
  tabindex="-1"
  class="absolute inset-x-0 bottom-0 z-40 h-[90dvh] rounded-t-2xl overflow-clip will-change-transform overscroll-none transition-opacity duration-200"
  class:opacity-0={isPeekHidden}
  style="transform: translate3d(0, calc(90dvh - 88px), 0); transition-property: transform, opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
  style:pointer-events={isPeekHidden ? "none" : "auto"}
  ontouchend={handleSheetTouchEnd}
  ontouchcancel={handleSheetTouchEnd}
>
  <div
    bind:this={sheetBgEl}
    class="absolute inset-0 bg-background rounded-t-2xl border-t border-muted-foreground/10 pointer-events-none"
    style="opacity: 0; transition-property: opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
  ></div>

  {#if isSheetMounted}
    <div
      bind:this={fadeOverlayEl}
      class="absolute z-10 inset-0 flex flex-col h-[90dvh] pointer-events-none"
      style="
        opacity: 0;
        transition-property: opacity;
        transition-duration: 0ms;
        transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);
        background: linear-gradient(
          to top,
          color-mix(in oklab, var(--background) 100%, transparent) 0%,
          color-mix(in oklab, var(--background) 0%, transparent) 10%,
          color-mix(in oklab, var(--background) 0%, transparent) 90%,
          color-mix(in oklab, var(--background) 100%, transparent) 100%
        );
      "
    ></div>
  {/if}

  <button
    type="button"
    data-queue-drag-handle
    onclick={handleHeaderClick}
    onmousedown={handleHeaderMouseDown}
    class="relative z-20 mx-auto w-full h-18 cursor-grab active:cursor-grabbing bg-transparent"
  >
    <div
      bind:this={headerBgEl}
      class="absolute inset-x-2 top-2 h-14 rounded-3xl border border-muted-foreground/10 pointer-events-none
      {appearanceStore.disableBlur
        ? 'bg-muted'
        : 'bg-muted-foreground/10 dark:bg-muted/60 backdrop-blur-md'}"
      style="opacity: 0; transition-property: opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
    ></div>

    <div
      bind:this={chevronEl}
      class="absolute left-1/2 -translate-x-1/2 top-4 z-10 text-foreground pointer-events-none"
      style="opacity: 1; transition-property: opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
    >
      <ChevronUpIcon size={22} />
    </div>

    <span
      bind:this={labelEl}
      class="absolute inset-x-0 top-2 h-14 z-10 flex items-center justify-center text-sm text-muted-foreground pointer-events-none"
      style="transform: translate3d(0, 14px, 0); transition-property: transform; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
    >
      {playerStore.queueLength} track{playerStore.queueLength !== 1 ? "s" : ""} in
      queue
    </span>
  </button>

  {#if isSheetMounted}
    <div
      bind:this={listWrapperEl}
      class="absolute inset-0"
      style="opacity: 0; transition-property: opacity; transition-duration: 0ms; transition-timing-function: cubic-bezier(0.32, 0.72, 0, 1);"
      style:pointer-events={dialogState.isOpen ? "auto" : "none"}
    >
      <VirtualScroll
        bind:this={virtualScroll}
        items={playerStore.trackQueue}
        rowHeight={ROW_HEIGHT}
        class="overscroll-y-contain h-[90dvh] absolute inset-0"
        topOffset={68}
        leftPadding={8}
        rightPadding={8}
        itemGap={4}
        getItemKey={(track) => track.id ?? track.filename}
        enableDragReorder
        onReorder={(from, to) => playerStore.reorderQueue(from, to)}
      >
        {#snippet emptyState()}
          <div class="text-center py-8 text-muted-foreground pt-15.5">
            No tracks in queue
          </div>
        {/snippet}

        {#snippet children({ item: track, index, dragHandleProps })}
          {@const isCurrentTrack = index === playerStore.queueIndex}
          <QueueItem {index} {track} {isCurrentTrack} {dragHandleProps} />
        {/snippet}
      </VirtualScroll>
    </div>
  {/if}
</div>
