import { useCallback, useEffect, useRef } from 'react';
import type { ConvParams } from '../types/plotter';
import { convertRgbaToPaths, type ConvertResult } from '../core/imageConvert';
import { extractRgbaFromImage } from '../core/svgParser';
import type { ConvertWorkerRequest, ConvertWorkerResponse } from '../workers/imageWorker';

interface CachedGrayInput {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
}

export function useImageWorker() {
  const workerRef = useRef<Worker | null>(null);
  const imgCacheRef = useRef<Map<string, CachedGrayInput>>(new Map());
  const reqIdRef = useRef(0);
  const pendingRef = useRef<Map<number, (res: ConvertResult) => void>>(new Map());
  const busyMapRef = useRef<Map<string, boolean>>(new Map());
  const queuedRef = useRef<
    Map<string, { url: string; params: ConvParams; mm: number; onDone: (res: ConvertResult) => void }>
  >(new Map());

  useEffect(() => {
    try {
      const w = new Worker(new URL('../workers/imageWorker.ts', import.meta.url), {
        type: 'module',
      });
      w.onmessage = (e: MessageEvent<ConvertWorkerResponse>) => {
        const { id, result } = e.data;
        const resolver = pendingRef.current.get(id);
        pendingRef.current.delete(id);
        if (resolver && result) resolver(result);
      };
      w.onerror = () => {
        // Worker fallback will run synchronously on main thread if blocked
        workerRef.current = null;
      };
      workerRef.current = w;
    } catch {
      workerRef.current = null;
    }
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      pendingRef.current.clear();
    };
  }, []);

  const getCachedRgba = useCallback(async (url: string): Promise<CachedGrayInput> => {
    const existing = imgCacheRef.current.get(url);
    if (existing) return existing;

    const im = new Image();
    im.src = url;
    await im.decode();
    const extracted = extractRgbaFromImage(im, 500);
    // Cap memory cache cleanly for offline mobile stability
    if (imgCacheRef.current.size > 16) {
      const firstKey = imgCacheRef.current.keys().next().value;
      if (firstKey) imgCacheRef.current.delete(firstKey);
    }
    imgCacheRef.current.set(url, extracted);
    return extracted;
  }, []);

  const runNow = useCallback(
    async (url: string, params: ConvParams, mm: number): Promise<ConvertResult> => {
      const { rgba, width, height } = await getCachedRgba(url);
      const worker = workerRef.current;

      if (worker) {
        const id = ++reqIdRef.current;
        const copy = new Uint8ClampedArray(rgba);
        return new Promise<ConvertResult>((resolve) => {
          pendingRef.current.set(id, resolve);
          const msg: ConvertWorkerRequest = {
            id,
            rgbaBuffer: copy.buffer,
            width,
            height,
            params,
            mm,
          };
          worker.postMessage(msg, [copy.buffer]);
        });
      }

      return convertRgbaToPaths(rgba, width, height, params, mm);
    },
    [getCachedRgba]
  );

  /** Latest-wins coalesced queue per element so rapid slider drags stay buttery smooth. */
  const convertCoalesced = useCallback(
    (
      elementId: string,
      url: string,
      params: ConvParams,
      mm: number,
      onDone: (res: ConvertResult) => void
    ) => {
      if (busyMapRef.current.get(elementId)) {
        queuedRef.current.set(elementId, { url, params, mm, onDone });
        return;
      }

      busyMapRef.current.set(elementId, true);
      runNow(url, params, mm)
        .then((res) => {
          // If a newer request arrived while computing, drop stale output and run latest
          if (!queuedRef.current.has(elementId)) {
            onDone(res);
          }
        })
        .catch(() => {
          // Ignore transient decode cancel
        })
        .finally(() => {
          setTimeout(() => {
            busyMapRef.current.set(elementId, false);
            const next = queuedRef.current.get(elementId);
            if (next) {
              queuedRef.current.delete(elementId);
              convertCoalesced(elementId, next.url, next.params, next.mm, next.onDone);
            }
          }, 16);
        });
    },
    [runNow]
  );

  return { runNow, convertCoalesced };
}
