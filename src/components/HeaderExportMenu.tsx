import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Send, Wifi, X, Play, Upload } from 'lucide-react';
import { safeGCodeFilename, type UploadResult } from '../core/centauriLan';

interface HeaderExportMenuProps {
  printerConnected: boolean;
  canStart: boolean;
  uploading: boolean;
  uploadPct: number;
  onDownloadLocal: () => void;
  onOpenPrinterTab: () => void;
  onBuildGCode: () => { gcode: string | null; error?: string };
  onUploadOnly: (filename: string, gcode: string) => Promise<UploadResult>;
  onUploadAndStart: (filename: string, gcode: string) => Promise<{ ok: boolean; message: string }>;
}

export const HeaderExportMenu: React.FC<HeaderExportMenuProps> = ({
  printerConnected,
  canStart,
  uploading,
  uploadPct,
  onDownloadLocal,
  onOpenPrinterTab,
  onBuildGCode,
  onUploadOnly,
  onUploadAndStart,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [filename, setFilename] = useState(() => safeGCodeFilename());
  const [penRemoved, setPenRemoved] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const handleChooseSend = () => {
    setMenuOpen(false);
    setStatusMsg(null);
    setFilename(safeGCodeFilename());
    setPenRemoved(false);
    setModalOpen(true);
  };

  const handleQuickUpload = async () => {
    setStatusMsg(null);
    const built = onBuildGCode();
    if (!built.gcode) {
      setStatusMsg({ type: 'error', text: built.error || 'تعذر تجهيز ملف G-code.' });
      return;
    }
    const clean = safeGCodeFilename(filename);
    setFilename(clean);
    const res = await onUploadOnly(clean, built.gcode);
    setStatusMsg({ type: res.ok ? (res.opaque ? 'info' : 'success') : 'error', text: res.message });
  };

  const handleQuickStart = async () => {
    setStatusMsg(null);
    if (!penRemoved) {
      setStatusMsg({ type: 'error', text: 'لازم تأكد إنك شِلت القلم الأول.' });
      return;
    }
    const built = onBuildGCode();
    if (!built.gcode) {
      setStatusMsg({ type: 'error', text: built.error || 'تعذر تجهيز ملف G-code.' });
      return;
    }
    const clean = safeGCodeFilename(filename);
    setFilename(clean);
    const res = await onUploadAndStart(clean, built.gcode);
    setStatusMsg({ type: res.ok ? 'info' : 'error', text: res.message });
    if (res.ok) setPenRemoved(false);
  };

  return (
    <>
      <div ref={menuRef} className="relative inline-flex shrink-0">
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onDownloadLocal();
          }}
          className="inline-flex items-center justify-center gap-1.5 rounded-r-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap cursor-pointer min-h-[36px] md:px-3.5 md:text-sm"
        >
          <Download className="h-3.5 w-3.5 md:h-4 md:w-4" aria-hidden="true" />
          <span className="hidden sm:inline">نزّل G-code</span>
          <span className="sm:hidden">نزّل</span>
        </button>
        <button
          type="button"
          onClick={() => setMenuOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="خيارات التنزيل والإرسال للطابعة"
          className="inline-flex items-center justify-center rounded-l-lg border-r border-blue-500/60 bg-blue-700 px-2 py-1.5 text-white transition-colors hover:bg-blue-800 cursor-pointer min-h-[36px]"
        >
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div
            role="menu"
            className="absolute left-0 top-full z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onDownloadLocal();
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
              <span className="flex-1">تنزيل على الجهاز (G-code)</span>
            </button>
            <div className="border-t border-slate-100" />
            <button
              type="button"
              role="menuitem"
              onClick={handleChooseSend}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-right text-xs font-semibold text-slate-800 hover:bg-blue-50 cursor-pointer"
            >
              <Send className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span className="flex-1">إرسال للطابعة (Wi-Fi)</span>
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${printerConnected ? 'bg-emerald-500' : 'bg-slate-300'}`}
              />
            </button>
          </div>
        )}
      </div>

      {/* Quick Send Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-send-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="w-full max-w-md space-y-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wifi className={`h-4 w-4 ${printerConnected ? 'text-emerald-600' : 'text-slate-400'}`} aria-hidden="true" />
                <h2 id="quick-send-title" className="text-sm font-bold text-slate-900">
                  إرسال الرسمة للطابعة (Wi-Fi)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="إغلاق"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {!printerConnected ? (
              <div className="space-y-3 text-xs text-slate-600">
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 leading-relaxed text-amber-900">
                  الطابعة غير متصلة حالياً. افتح صفحة «الطابعة» عشان تتصل الأول (أو ترفع الملف مباشرة من هناك).
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalOpen(false);
                      onOpenPrinterTab();
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[42px]"
                  >
                    <Wifi className="h-4 w-4" aria-hidden="true" />
                    <span>فتح صفحة الطابعة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-600">اسم الملف على الطابعة</span>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      dir="ltr"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none min-h-[38px]"
                    />
                    <button
                      type="button"
                      onClick={() => setFilename(safeGCodeFilename())}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 cursor-pointer"
                    >
                      تلقائي
                    </button>
                  </div>
                </label>

                {uploading && (
                  <div className="space-y-1">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full bg-blue-700 transition-all" style={{ width: `${uploadPct}%` }} />
                    </div>
                    <p className="text-center text-[11px] font-mono text-blue-700">جاري الرفع… {uploadPct}%</p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => void handleQuickUpload()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50/70 px-4 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-45 cursor-pointer min-h-[42px]"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>رفع الملف فقط</span>
                </button>

                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-950">
                  <input
                    type="checkbox"
                    checked={penRemoved}
                    onChange={(e) => setPenRemoved(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700"
                  />
                  <span>أؤكد إني <strong>شِلت القلم</strong> وواقف جنب الطابعة قبل بدء الرسم.</span>
                </label>

                <button
                  type="button"
                  disabled={!canStart || !penRemoved || uploading}
                  onClick={() => void handleQuickStart()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer min-h-[42px]"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>رفع وابدأ الرسم فوراً</span>
                </button>

                {statusMsg && (
                  <p
                    role={statusMsg.type === 'error' ? 'alert' : 'status'}
                    className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                      statusMsg.type === 'error'
                        ? 'border-red-200 bg-red-50 text-red-900'
                        : statusMsg.type === 'success'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                          : 'border-blue-200 bg-blue-50 text-blue-900'
                    }`}
                  >
                    {statusMsg.text}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    onOpenPrinterTab();
                  }}
                  className="w-full py-1 text-center text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  فتح لوحة الطابعة الكاملة والكاميرا ←
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
