import type { ConvParams } from '../types/plotter';
import { convertRgbaToPaths } from '../core/imageConvert';

export interface ConvertWorkerRequest {
  id: number;
  rgbaBuffer: ArrayBuffer;
  width: number;
  height: number;
  params: ConvParams;
  mm: number;
}

export interface ConvertWorkerResponse {
  id: number;
  result?: ReturnType<typeof convertRgbaToPaths>;
  error?: string;
}

self.onmessage = (event: MessageEvent<ConvertWorkerRequest>) => {
  const { id, rgbaBuffer, width, height, params, mm } = event.data;
  try {
    const rgba = new Uint8ClampedArray(rgbaBuffer);
    const result = convertRgbaToPaths(rgba, width, height, params, mm);
    const response: ConvertWorkerResponse = { id, result };
    self.postMessage(response);
  } catch (err) {
    const response: ConvertWorkerResponse = {
      id,
      error: err instanceof Error ? err.message : 'Conversion failed',
    };
  }
};
