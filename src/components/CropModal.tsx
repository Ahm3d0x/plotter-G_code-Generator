import React, { useEffect, useRef, useState } from 'react';
import { Crop, Maximize2, X } from 'lucide-react';
import type { PlotElement } from '../types/plotter';

interface CropModalProps {
  element: PlotElement;
  onApply: (newImgUrl: string, partRatio: number, fullSource: string) => void;
  onClose: () => void;
}

export const CropModal: React.FC<CropModalProps> = ({ element, onApply, onClose }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const startRef = useRef<[number, number] | null>(null);
  const rectRef = useRef<[number, number, number, number] | null>(null);
  const [hasSelection, setHasSelection] = useState(false);

  const src = element.full || element.img || '';

  const paint = () => {
    const canvas = canvasRef.current;
    const im = imgRef.current;
    if (!canvas || !im) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(im, 0, 0);
    const R = rectRef.current;
    if (R) {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(im, R[0], R[1], R[2], R[3], R[0], R[1], R[2], R[3]);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2, canvas.width / 200);
      ctx.strokeRect(R[0], R[1], R[2], R[3]);
    }
  };

  useEffect(() => {
    const im = new Image();
    im.onload = () => {
      imgRef.current = im;
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = im.width;
      canvas.height = im.height;
      paint();
    };
    im.src = src;
  }, [src]);

  const toCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): [number, number] => {
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * canvas.width,
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) * canvas.height,
    ];
  };

  const handleConfirm = () => {
    const R = rectRef.current;
    const im = imgRef.current;
    if (!R || !im || R[2] < 10 || R[3] < 10) return;
    const out = document.createElement('canvas');
    out.width = Math.round(R[2]);
    out.height = Math.round(R[3]);
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(im, R[0], R[1], R[2], R[3], 0, 0, out.width, out.height);
    onApply(out.toDataURL('image/jpeg', 0.92), R[2] / im.width, src);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="قص الصورة"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-slate-950/90 p-4"
    >
      <p className="text-sm font-medium text-white">اسحب على الجزء اللي عايز ترسمه</p>
      <div className="flex max-h-[70dvh] w-full max-w-3xl items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            startRef.current = toCanvasPoint(e);
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!startRef.current) return;
            const b = toCanvasPoint(e);
            const a = startRef.current;
            rectRef.current = [
              Math.min(a[0], b[0]),
              Math.min(a[1], b[1]),
              Math.abs(a[0] - b[0]),
              Math.abs(a[1] - b[1]),
            ];
            setHasSelection(rectRef.current[2] >= 10 && rectRef.current[3] >= 10);
            paint();
          }}
          onPointerUp={() => {
            startRef.current = null;
          }}
          className="max-h-[70dvh] max-w-full cursor-crosshair rounded-lg bg-white touch-none"
        />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleConfirm}
          disabled={!hasSelection}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40 cursor-pointer"
        >
          <Crop className="h-4 w-4" aria-hidden="true" />
          <span>قص</span>
        </button>
        <button
          type="button"
          onClick={() => onApply(src, 1, src)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-700 cursor-pointer"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
          <span>الصورة كاملة</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-transparent px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          <span>إلغاء</span>
        </button>
      </div>
    </div>
  );
};
