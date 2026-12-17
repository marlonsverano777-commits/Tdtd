export function isPortraitDimensions(width: number, height: number): boolean {
  return width > 0 && height > width;
}

export function shouldShowLandscapeWarning(
  width: number,
  height: number,
  dismissed: boolean
): boolean {
  if (dismissed) return false;
  return isPortraitDimensions(width, height) && width <= 900;
}

export function didRotateToLandscape(
  prevWidth: number,
  prevHeight: number,
  nextWidth: number,
  nextHeight: number
): boolean {
  return prevHeight > prevWidth && nextWidth > nextHeight;
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as Document & { webkitFullscreenElement?: Element | null };
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export async function enterLandscapeFullscreen(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
  };
  let fsOk = isFullscreenActive();

  if (!fsOk) {
    try {
      if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen();
        fsOk = true;
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await root.webkitRequestFullscreen();
        fsOk = true;
      }
    } catch {
      fsOk = isFullscreenActive();
    }
  }

  try {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: 'landscape' | 'landscape-primary') => Promise<void>;
    };
    if (orientation && typeof orientation.lock === 'function') {
      await orientation.lock('landscape');
    }
  } catch {
    // Orientation lock is only supported on mobile/fullscreen contexts; ignore unsupported browsers
  }

  return fsOk || isFullscreenActive();
}

export async function exitLandscapeFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as Document & {
    webkitFullscreenElement?: Element | null;
    webkitExitFullscreen?: () => Promise<void> | void;
  };
  try {
    if (doc.fullscreenElement && typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // ignore
  }
  try {
    const orientation = screen.orientation as ScreenOrientation & { unlock?: () => void };
    if (orientation && typeof orientation.unlock === 'function') {
      orientation.unlock();
    }
  } catch {
    // ignore
  }
}

export async function toggleLandscapeFullscreen(): Promise<{
  active: boolean;
  blocked: boolean;
}> {
  if (isFullscreenActive()) {
    await exitLandscapeFullscreen();
    return { active: isFullscreenActive(), blocked: false };
  }
  const ok = await enterLandscapeFullscreen();
  return { active: ok, blocked: !ok };
}
