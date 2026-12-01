import { useEffect, useState } from 'react';
import { LayoutMode, ResolvedLayoutMode } from '../types';

export interface ViewportInfo {
  width: number;
  height: number;
  aspectRatio: number;
  dpr: number;
}

export function getViewportInfo(): ViewportInfo {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, aspectRatio: 1.78, dpr: 1 };
  }
  const width = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1280);
  const height = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 720);
  return {
    width,
    height,
    aspectRatio: width / height,
    dpr: window.devicePixelRatio || 1,
  };
}

export function resolveLayoutMode(
  viewport: ViewportInfo,
  preference: LayoutMode,
): ResolvedLayoutMode {
  const { width, height, aspectRatio } = viewport;

  if (preference === 'phone') {
    if (height < 500 || width > height) return 'phone-landscape';
    if (width < 320) return 'narrow';
    return 'phone-portrait';
  }
  if (preference === 'laptop') {
    return 'laptop';
  }
  if (preference === 'ultrawide') {
    return 'ultrawide';
  }

  // Auto mode based on size, height, and aspect ratio
  if (width < 320) return 'narrow';
  if (height < 500) return 'phone-landscape';
  if (aspectRatio < 0.8 && width < 640) return 'phone-portrait';
  if (aspectRatio <= 1.35) return 'tablet';
  if (aspectRatio >= 1.95) return 'ultrawide';
  return 'laptop';
}

export function useViewportInfo(): ViewportInfo {
  const [info, setInfo] = useState<ViewportInfo>(() => getViewportInfo());

  useEffect(() => {
    let rafId: number | null = null;
    let dprMedia: MediaQueryList | null = null;

    const scheduleUpdate = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        setInfo(getViewportInfo());
      });
    };

    const watchDpr = () => {
      if (dprMedia) {
        dprMedia.removeEventListener('change', onDprChange);
      }
      if (typeof window.matchMedia === 'function') {
        dprMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        dprMedia.addEventListener('change', onDprChange);
      }
    };

    const onDprChange = () => {
      scheduleUpdate();
      watchDpr();
    };

    watchDpr();
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    window.addEventListener('orientationchange', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('orientationchange', scheduleUpdate);
      if (dprMedia) {
        dprMedia.removeEventListener('change', onDprChange);
      }
    };
  }, []);

  return info;
}
