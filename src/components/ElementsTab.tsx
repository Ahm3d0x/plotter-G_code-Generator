import React from 'react';
import {
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Lock,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Unlock,
} from 'lucide-react';
import type {
  BorderSelect,
  ConvParams,
  DrawSequence,
  FillPattern,
  ImageConvertMode,
  PlotElement,
  PlotSettings,
  PlotTextStyle,
  RepeatWhen,
} from '../types/plotter';
import {
  CONV_CONTROLS,
  CONVERT_MODES,
  DEFAULT_CONV_PARAMS,
  GRAY_PRESET,
  clampAndSnap,
} from '../core/imageConvert';
import { computeLocalPaths, getPaperCenter, parseNum } from '../core/geometry';
import { TextDesigner } from './TextDesigner';

interface ElementsTabProps {
  elements: PlotElement[];
  selectedId: string | null;
  settings: PlotSettings;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onOpenAdd: () => void;
  onSelectElement: (id: string | null) => void;
  onToggleHide: (id: string) => void;
  onDeleteById: (id: string) => void;
  onDuplicate: () => void;
  onMirror: () => void;
  onMoveEarlier: () => void;
  onMoveFirst: () => void;
  onMoveLast: () => void;
  onApplyStyleToAll: () => void;
  onDelete: () => void;
  onUpdateElement: (fn: (el: PlotElement) => void, recordHistory?: boolean) => void;
  onRebuildImage: (el: PlotElement, newConv: ConvParams, newW?: number) => void;
  onUpdateTextStyle: (id: string, style: PlotTextStyle) => void;
  onKeepHistory: () => void;
  onArrayGrid: (rows: number, cols: number, gap: number) => void;
  activeConvKey: keyof Pick<
    ConvParams,
    'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'rp' | 'mn'
  >;
  onSelectConvKey: (
    k: keyof Pick<ConvParams, 'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'rp' | 'mn'>
  ) => void;
  onSaveElementSettings: () => Promise<void> | void;
}

export const ElementsTab: React.FC<ElementsTabProps> = ({
  elements,
  selectedId,
  settings,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onOpenAdd,
  onSelectElement,
  onToggleHide,
  onDeleteById,
  onDuplicate,
  onMirror,
  onMoveEarlier,
  onMoveFirst,
  onMoveLast,
  onApplyStyleToAll,
  onDelete,
  onUpdateElement,
  onRebuildImage,
  onUpdateTextStyle,
  onKeepHistory,
  onArrayGrid,
  activeConvKey,
  onSelectConvKey,
  onSaveElementSettings,
}) => {
  const [arrRows, setArrRows] = React.useState(2);
  const [arrCols, setArrCols] = React.useState(2);
  const [arrGap, setArrGap] = React.useState(5);
  const [savedElId, setSavedElId] = React.useState<string | null>(null);

  const sel = elements.find((e) => e.id === selectedId) || null;
  const isGray = sel?.cv?.mode === 'gray';

  React.useEffect(() => {
    setSavedElId(null);
  }, [selectedId]);

  const setConvMode = (mode: ImageConvertMode) => {
    if (!sel || !sel.cv) return;
    onKeepHistory();
    const nextConv: ConvParams =
      mode === 'gray' ? { ...sel.cv, ...GRAY_PRESET, mode } : { ...sel.cv, mode };
    if (mode === 'gray') {
      onUpdateElement((el) => {
        el.wt = 1;
        el.fill = false;
        el.cv = nextConv;
      }, false);
    } else {
      onUpdateElement((el) => {
        el.cv = nextConv;
      }, false);
    }
    onRebuildImage(sel, nextConv);
  };

  const alignSelected = (dir: 'r' | 'l' | 't' | 'b') => {
    if (!sel) return;
    onUpdateElement((o) => {
      computeLocalPaths(o, settings);
      const px = parseNum(settings.px) || 0;
      const py = parseNum(settings.py) || 0;
      const pw = parseNum(settings.pw) || 210;
      const ph = parseNum(settings.ph) || 148;
      const mg = parseNum(settings.mg) || 0;
      const hw = o.hw || 0;
      const hh = o.hh || 0;
      if (dir === 'l') o.x = px + mg + hw;
      if (dir === 'r') o.x = px + pw - mg - hw;
      if (dir === 'b') o.y = py + mg + hh;
      if (dir === 't') o.y = py + ph - mg - hh;
    }, true);
  };

  return (
    <div className="space-y-4">
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600">
          العناصر ({elements.length})
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="تراجع"
            title="تراجع"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-600 hover:text-blue-700 disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="إعادة"
            title="إعادة"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-600 hover:text-blue-700 disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[32px]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>إضافة</span>
          </button>
        </div>
      </div>

      {/* Layers List or Calm Empty State */}
      {elements.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-700">لسه مفيش عناصر</p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>ضيف عنصر أو افتح مشروع</span>
          </button>
        </div>
      ) : (
        <ul className="max-h-52 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {elements.map((el) => {
            const isSelected = el.id === selectedId;
            return (
              <li
                key={el.id}
                className={`flex items-center gap-1 px-2.5 py-1.5 text-sm transition-colors ${
                  isSelected ? 'bg-blue-50/90 text-blue-900' : 'hover:bg-slate-50 text-slate-800'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectElement(el.id)}
                  className={`flex flex-1 min-w-0 items-center gap-2 px-1 text-right cursor-pointer min-h-[36px] ${
                    el.hide ? 'text-slate-400 line-through' : 'font-medium'
                  }`}
                >
                  <span className="truncate">{el.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleHide(el.id)}
                  aria-label={el.hide ? `إظهار ${el.name}` : `إخفاء ${el.name}`}
                  title={el.hide ? 'إظهار' : 'إخفاء'}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 hover:text-slate-900 cursor-pointer"
                >
                  {el.hide ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteById(el.id)}
                  aria-label={`حذف ${el.name}`}
                  title="حذف"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Selected Element Properties */}
      {sel && (
        <div className="space-y-3 border-t border-slate-200 pt-3">
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={onDuplicate}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[38px]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>نسخة</span>
            </button>
            <button
              type="button"
              onClick={onMirror}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[38px]"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>اقلب</span>
            </button>
            <button
              type="button"
              onClick={onMoveEarlier}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[38px]"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>أبدر</span>
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50/50 px-2 py-2 text-xs font-medium text-red-700 hover:bg-red-50 cursor-pointer min-h-[38px]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>امسح</span>
            </button>
          </div>

          {/* Editable Text & Offline Font */}
          {sel.txt && (
            <details className="border-t border-slate-100 pt-2">
              <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900 select-none">
                تعديل النص والخط
              </summary>
              <div className="mt-2">
                <TextDesigner
                  value={sel.txt}
                  onChange={(nextStyle) => onUpdateTextStyle(sel.id, nextStyle)}
                />
              </div>
            </details>
          )}

          {/* Image Conversion */}
          {sel.img && sel.cv && (
            <details open className="border-t border-slate-100 pt-2">
              <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900 select-none">
                تحويل الصورة
              </summary>
              <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {CONVERT_MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setConvMode(m.key)}
                    className={`rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer min-h-[36px] ${
                      sel.cv!.mode === m.key
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-500'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {isGray && (
                <p className="mt-2 rounded-lg border border-blue-100 bg-blue-50/70 px-2.5 py-1.5 text-[11px] leading-relaxed text-blue-900">
                  كل درجة أغمق تعيد الرسم فوق نفسها تدريجيًا (مثلاً <strong>1 ← 3 ← 5 ← 7 ← 9 مرات</strong> عند خطوة <strong className="font-mono">+2</strong>، أو <strong>1 ← 2 ← 3…</strong> عند <strong className="font-mono">+1</strong>) مع رفع الضغط حتى أقصى ضغط في الدرجات الغامقة (<strong>0.1 ← 2.4 مم</strong> في رصاص HB).
                </p>
              )}

              <div className="mt-3 space-y-2.5">
                {CONV_CONTROLS.filter((c) => !c.grayOnly || isGray).map((c) => (
                  <div
                    key={c.key}
                    onClick={() => onSelectConvKey(c.key)}
                    className={`rounded-lg px-2 py-1 transition-colors ${
                      activeConvKey === c.key ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label htmlFor={`conv-${c.key}`} className="font-medium text-slate-700">
                        {c.label}
                      </label>
                      <output className="font-mono tabular-nums text-slate-900 font-semibold">
                        {sel.cv![c.key] ?? c.defaultValue}
                      </output>
                    </div>
                    <input
                      id={`conv-${c.key}`}
                      type="range"
                      min={c.min}
                      max={c.max}
                      step={c.step}
                      value={sel.cv![c.key] ?? c.defaultValue}
                      onPointerDown={onKeepHistory}
                      onChange={(e) => {
                        const val = clampAndSnap(Number(e.target.value), c.min, c.max, c.step);
                        const next = { ...sel.cv!, [c.key]: val };
                        onUpdateElement((el) => {
                          el.cv = next;
                        }, false);
                        onRebuildImage(sel, next);
                      }}
                      className="mt-1 w-full accent-blue-700 cursor-pointer"
                    />
                  </div>
                ))}

                {isGray && (
                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-2 text-xs font-medium text-slate-800">
                    <span>تشبيع الأسود وإعادة التمرير على الظلال الغامقة</span>
                    <input
                      type="checkbox"
                      checked={sel.cv.blk !== false}
                      onChange={(e) => {
                        onKeepHistory();
                        const next = { ...sel.cv!, blk: e.target.checked };
                        onUpdateElement((el) => {
                          el.cv = next;
                        }, false);
                        onRebuildImage(sel, next);
                      }}
                      className="h-4 w-4 accent-blue-700"
                    />
                  </label>
                )}

                <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-sm text-slate-700">
                  <span>اعكس (أبيض ↔ أسود)</span>
                  <input
                    type="checkbox"
                    checked={sel.cv.inv}
                    onChange={(e) => {
                      onKeepHistory();
                      const next = { ...sel.cv!, inv: e.target.checked };
                      onUpdateElement((el) => {
                        el.cv = next;
                      }, false);
                      onRebuildImage(sel, next);
                    }}
                    className="h-5 w-5 accent-blue-700"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    onKeepHistory();
                    const reset = { ...DEFAULT_CONV_PARAMS(), mode: sel.cv!.mode };
                    onUpdateElement((el) => {
                      el.cv = reset;
                    }, false);
                    onRebuildImage(sel, reset);
                  }}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[38px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>رجّع إعدادات الصورة</span>
                </button>
              </div>
            </details>
          )}

          {/* Position & Size */}
          <details open={!sel.img} className="border-t border-slate-100 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900 select-none">
              المكان والمقاس
            </summary>
            <div className="mt-2 space-y-2">
              <FieldRow label="الاسم">
                <input
                  type="text"
                  value={sel.name}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.name = e.target.value;
                    }, false)
                  }
                  className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </FieldRow>
              <FieldRow label="من الشمال (مم)">
                <NumInput
                  value={+sel.x.toFixed(1)}
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.x = v;
                    }, false)
                  }
                />
              </FieldRow>
              <FieldRow label="من قدّام (مم)">
                <NumInput
                  value={+sel.y.toFixed(1)}
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.y = v;
                    }, false)
                  }
                />
              </FieldRow>
              <FieldRow label="العرض (مم)">
                <NumInput
                  value={+sel.w.toFixed(1)}
                  min={2}
                  onChange={(v) => {
                    if (v < 2) return;
                    onUpdateElement((o) => {
                      o.w = v;
                      o.c = null;
                    }, false);
                    if (sel.img && sel.cv) onRebuildImage(sel, sel.cv, v);
                  }}
                />
              </FieldRow>
              <FieldRow label="الدوران (°)">
                <NumInput
                  value={sel.rot}
                  step={15}
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.rot = v;
                      o.c = null;
                    }, false)
                  }
                />
              </FieldRow>
              <label className="flex cursor-pointer items-center justify-between gap-2 py-1 text-sm text-slate-700">
                <span className="inline-flex items-center gap-1.5">
                  {sel.lock ? (
                    <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  ) : (
                    <Unlock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  قفل المكان
                </span>
                <input
                  type="checkbox"
                  checked={!!sel.lock}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.lock = e.target.checked;
                    }, false)
                  }
                  className="h-5 w-5 accent-blue-700"
                />
              </label>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateElement((o) => {
                      const [mx, my] = getPaperCenter(settings);
                      o.x = mx;
                      o.y = my;
                    }, true)
                  }
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[38px]"
                >
                  وسّط
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateElement((o) => {
                      computeLocalPaths(o, settings);
                      const pw = parseNum(settings.pw) || 210;
                      const ph = parseNum(settings.ph) || 148;
                      const mg = parseNum(settings.mg) || 0;
                      const scale = Math.min(
                        (pw / 2 - mg) / (o.hw || 1),
                        (ph / 2 - mg) / (o.hh || 1)
                      );
                      o.w = Math.max(2, o.w * scale);
                      const [mx, my] = getPaperCenter(settings);
                      o.x = mx;
                      o.y = my;
                      o.c = null;
                    }, true)
                  }
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[38px]"
                >
                  املا الورقة
                </button>
              </div>
            </div>
          </details>

          {/* Drawing Style & Order */}
          <details className="border-t border-slate-100 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900 select-none">
              طريقة الرسم والترتيب والتعبئة
            </summary>
            <div className="mt-2 space-y-2">
              <FieldRow label="تقل الخط">
                <select
                  disabled={!!sel.wts}
                  value={sel.wt || 2}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.wt = Number(e.target.value);
                      o.c = null;
                    }, true)
                  }
                  className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 disabled:opacity-50"
                >
                  <option value={1}>خفيف</option>
                  <option value={2}>متوسط</option>
                  <option value={3}>تقيل</option>
                </select>
              </FieldRow>

              <label className="flex cursor-pointer items-center justify-between py-1 text-sm text-slate-700">
                <span>تظليل من جوه</span>
                <input
                  type="checkbox"
                  checked={sel.fill}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.fill = e.target.checked;
                      o.c = null;
                    }, true)
                  }
                  className="h-5 w-5 accent-blue-700"
                />
              </label>

              <FieldRow label="مسافة التظليل (مم)">
                <OptNumInput
                  value={sel.gap}
                  step={0.1}
                  placeholder="تلقائي"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.gap = v;
                      o.c = null;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="سرعة خاصة (مم/ث)">
                <OptNumInput
                  value={sel.v}
                  placeholder="العامة"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.v = v && v > 0 ? Math.min(v, 150) : undefined;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="عدد مرات الرسم">
                <NumInput
                  value={sel.passes}
                  min={1}
                  max={5}
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.passes = Math.max(1, Math.min(5, v | 0));
                    }, true)
                  }
                />
              </FieldRow>

              <div className="my-2 border-t border-slate-100 pt-2">
                <label className="flex cursor-pointer items-center justify-between py-1 text-sm text-slate-700">
                  <span>ارسم البوردرز</span>
                  <input
                    type="checkbox"
                    checked={sel.ob !== false}
                    onChange={(e) =>
                      onUpdateElement((o) => {
                        o.ob = e.target.checked;
                        o.c = null;
                      }, true)
                    }
                    className="h-5 w-5 accent-blue-700"
                  />
                </label>
              </div>

              <FieldRow label="الترتيب">
                <select
                  value={sel.seq || 'near'}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.seq = e.target.value as DrawSequence;
                    }, true)
                  }
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                >
                  <option value="near">الأقرب فالأقرب</option>
                  <option value="bf">البوردرز ثم التعبئة</option>
                  <option value="fb">التعبئة ثم البوردرز</option>
                </select>
              </FieldRow>

              <FieldRow label="عدد مرات البوردر">
                <OptNumInput
                  value={sel.bp}
                  placeholder="1"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.bp = v;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="أنهي بوردرز تتعاد">
                <select
                  value={sel.bsel || 'all'}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.bsel = e.target.value as BorderSelect;
                    }, true)
                  }
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                >
                  <option value="all">كلها</option>
                  <option value="outer">الخارجية بس</option>
                  <option value="inner">الداخلية بس</option>
                  <option value="heavy">التقيلة بس</option>
                  <option value="custom">أرقام أختارها</option>
                </select>
              </FieldRow>

              {sel.bsel === 'custom' && (
                <FieldRow label="أرقام البوردرز (1,3)">
                  <input
                    type="text"
                    value={sel.bn || ''}
                    placeholder="1,3"
                    onChange={(e) =>
                      onUpdateElement((o) => {
                        o.bn = e.target.value || undefined;
                      }, false)
                    }
                    className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono text-slate-900"
                  />
                </FieldRow>
              )}

              <FieldRow label="الإعادة إمتى">
                <select
                  value={sel.bw || 'now'}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.bw = e.target.value as RepeatWhen;
                    }, true)
                  }
                  className="w-36 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
                >
                  <option value="now">بعد العنصر مباشرة</option>
                  <option value="end">في آخر الملف خالص</option>
                </select>
              </FieldRow>

              <FieldRow label="إزاحة الإعادة (مم)">
                <OptNumInput
                  value={sel.bo}
                  step={0.05}
                  placeholder="0"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.bo = v;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="سرعة البوردر (مم/ث)">
                <OptNumInput
                  value={sel.bv}
                  placeholder="العامة"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.bv = v;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="ضغط البوردر (مم)">
                <OptNumInput
                  value={sel.bpr}
                  step={0.1}
                  placeholder="حسب التقل"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.bpr = v;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="تكملة بعد القفل (مم)">
                <OptNumInput
                  value={sel.ov}
                  step={0.1}
                  placeholder="0"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.ov = v;
                      o.c = null;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="شكل التعبئة">
                <select
                  value={sel.pat || 'lines'}
                  onChange={(e) =>
                    onUpdateElement((o) => {
                      o.pat = e.target.value as FillPattern;
                      o.c = null;
                    }, true)
                  }
                  className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900"
                >
                  <option value="lines">خطوط</option>
                  <option value="cross">متقاطع</option>
                  <option value="zig">زجزاج متصل</option>
                  <option value="wave">موج</option>
                </select>
              </FieldRow>

              <FieldRow label="زاوية التعبئة (°)">
                <OptNumInput
                  value={sel.an}
                  placeholder="0"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.an = v;
                      o.c = null;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="بعد التعبئة عن البوردر">
                <OptNumInput
                  value={sel.ins}
                  step={0.1}
                  placeholder="نص السن"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.ins = v;
                      o.c = null;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="ضغط التعبئة (مم)">
                <OptNumInput
                  value={sel.fpr}
                  step={0.1}
                  placeholder="حسب التقل"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.fpr = v;
                    }, true)
                  }
                />
              </FieldRow>

              <FieldRow label="سن خاص للعنصر (مم)">
                <OptNumInput
                  value={sel.pen}
                  step={0.05}
                  placeholder="العام"
                  onChange={(v) =>
                    onUpdateElement((o) => {
                      o.pen = v;
                      o.c = null;
                    }, true)
                  }
                />
              </FieldRow>

              <div className="grid grid-cols-3 gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={onMoveFirst}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[36px]"
                >
                  ارسمه الأول
                </button>
                <button
                  type="button"
                  onClick={onMoveLast}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[36px]"
                >
                  ارسمه الآخر
                </button>
                <button
                  type="button"
                  onClick={onApplyStyleToAll}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-2 text-xs font-medium text-blue-800 hover:bg-blue-100 cursor-pointer min-h-[36px]"
                >
                  طبّق على الكل
                </button>
              </div>
            </div>
          </details>

          {/* Alignment & Array */}
          <details className="border-t border-slate-100 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900 select-none">
              محاذاة وتكرار في شبكة
            </summary>
            <div className="mt-2 space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['r', 'يمين'],
                    ['l', 'شمال'],
                    ['t', 'فوق'],
                    ['b', 'تحت'],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => alignSelected(k)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs font-medium text-slate-700 hover:border-blue-600 cursor-pointer min-h-[36px]"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <FieldRow label="صفوف">
                <NumInput value={arrRows} min={1} max={10} onChange={setArrRows} />
              </FieldRow>
              <FieldRow label="أعمدة">
                <NumInput value={arrCols} min={1} max={10} onChange={setArrCols} />
              </FieldRow>
              <FieldRow label="المسافة (مم)">
                <NumInput value={arrGap} step={0.5} onChange={setArrGap} />
              </FieldRow>
              <button
                type="button"
                onClick={() => onArrayGrid(arrRows, arrCols, arrGap)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 hover:border-blue-600 hover:text-blue-700 cursor-pointer min-h-[40px]"
              >
                كرّر في شبكة
              </button>
            </div>
          </details>

          {/* Explicit Save Element Settings Bar */}
          <div className="sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-slate-200 bg-white px-4 pt-3 pb-4 md:-mx-5 md:px-5">
            {savedElId === sel.id && (
              <p className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>تم حفظ إعدادات العنصر بنجاح.</span>
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                await onSaveElementSettings();
                setSavedElId(sel.id);
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer min-h-[42px]"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>حفظ تعديلات العنصر</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const FieldRow: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-center justify-between gap-3">
    <span className="text-sm text-slate-700">{label}</span>
    {children}
  </div>
);

const NumInput: React.FC<{
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onChange: (val: number) => void;
}> = ({ value, min, max, step = 1, onChange }) => (
  <input
    type="number"
    value={Number.isNaN(value) ? '' : value}
    min={min}
    max={max}
    step={step}
    onChange={(e) => {
      const n = parseFloat(e.target.value);
      if (!Number.isNaN(n)) onChange(n);
    }}
    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
  />
);

const OptNumInput: React.FC<{
  value: number | undefined;
  step?: number;
  placeholder: string;
  onChange: (val: number | undefined) => void;
}> = ({ value, step = 1, placeholder, onChange }) => (
  <input
    type="number"
    value={value ?? ''}
    step={step}
    placeholder={placeholder}
    onChange={(e) => {
      if (e.target.value === '') return onChange(undefined);
      const n = parseFloat(e.target.value);
      if (!Number.isNaN(n)) onChange(n);
    }}
    className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 placeholder:font-sans placeholder:text-xs placeholder:text-slate-400 focus:border-blue-600 focus:outline-none min-h-[38px]"
  />
);
