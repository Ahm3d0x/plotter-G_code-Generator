import React, { useState } from 'react';
import {
  FilePlus2,
  FolderOpen,
  Save,
  Shapes,
  Type,
  Upload,
} from 'lucide-react';
import type {
  PlotElement,
  PlotSettings,
  PlotTextStyle,
  ShapeType,
} from '../types/plotter';
import { defaultTextStyle } from '../core/fonts';
import { ShapesTab } from './ShapesTab';
import { TextDesigner } from './TextDesigner';
import { PWAInstallButton } from './PWAInstallButton';

interface AddProjectTabProps {
  elementsCount: number;
  selectedElement: PlotElement | null;
  settings: PlotSettings;
  onAddFiles: (files: FileList) => void;
  onAddText: (style: PlotTextStyle) => Promise<void> | void;
  onAddShape: (
    type: ShapeType,
    label: string,
    w: number,
    h: number,
    r: number,
    n: number,
    d: number,
    updateSelected: boolean
  ) => void;
  onNewProject: () => void;
  onSaveProject: () => void;
  onLoadProject: (file: File) => void;
}

export const AddProjectTab: React.FC<AddProjectTabProps> = ({
  elementsCount,
  selectedElement,
  settings,
  onAddFiles,
  onAddText,
  onAddShape,
  onNewProject,
  onSaveProject,
  onLoadProject,
}) => {
  const [textStyle, setTextStyle] = useState<PlotTextStyle>(() => defaultTextStyle(''));
  const [busyText, setBusyText] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);

  const handleSubmitText = async () => {
    if (!textStyle.text.trim() || busyText) return;
    setBusyText(true);
    try {
      await onAddText(textStyle);
      setTextStyle((prev) => ({ ...prev, text: '' }));
    } finally {
      setBusyText(false);
    }
  };

  const handleConfirmNew = () => {
    if (elementsCount > 0 && !confirmNew) {
      setConfirmNew(true);
      return;
    }
    setConfirmNew(false);
    onNewProject();
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Add Element Section */}
      <section aria-labelledby="add-section-title" className="space-y-3">
        <h2 id="add-section-title" className="text-sm font-semibold text-slate-900">
          إضافة عنصر
        </h2>

        <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-blue-400 bg-blue-50/50 px-4 py-5 text-center transition-colors hover:border-blue-600 hover:bg-blue-50">
          <Upload className="h-5 w-5 text-blue-700" aria-hidden="true" />
          <span className="text-sm font-semibold text-blue-900">ضيف صورة أو ملف SVG</span>
          <span className="text-xs text-slate-500">PNG / JPG / SVG</span>
          <input
            type="file"
            accept=".svg,image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />
        </label>

        {/* Styled Text & Offline Fonts Drawer */}
        <details className="rounded-xl border border-slate-200 bg-white px-3 py-1">
          <summary className="flex cursor-pointer items-center gap-2 py-2.5 text-sm font-semibold text-slate-800 select-none">
            <Type className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>إضافة نص وخطوط (قلم جاف رفيع، نسخ، رقعة، هدايا)</span>
          </summary>
          <div className="pb-3 pt-1">
            <TextDesigner
              value={textStyle}
              onChange={setTextStyle}
              submitLabel="ضيف النص للرسمة"
              onSubmit={() => void handleSubmitText()}
              busy={busyText}
            />
          </div>
        </details>

        {/* Ready Shapes Drawer */}
        <details className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1">
          <summary className="flex cursor-pointer items-center gap-2 py-2.5 text-sm font-semibold text-slate-800 select-none">
            <Shapes className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>إضافة شكل جاهز</span>
          </summary>
          <div className="pb-3 pt-1">
            <ShapesTab
              selectedElement={selectedElement}
              settings={settings}
              onAddShape={onAddShape}
            />
          </div>
        </details>
      </section>

      {/* Project Management Section */}
      <section
        aria-labelledby="project-section-title"
        className="space-y-3 border-t border-slate-200 pt-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="project-section-title" className="text-sm font-semibold text-slate-900">
            المشروع
          </h2>
          <span className="text-xs text-slate-500">
            {elementsCount === 0 ? 'فاضي' : `${elementsCount} عنصر`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:grid-cols-1">
          <button
            type="button"
            onClick={handleConfirmNew}
            className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition-colors cursor-pointer min-h-[44px] ${
              confirmNew
                ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                : 'border-slate-200 bg-white text-slate-800 hover:border-blue-500'
            }`}
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>{confirmNew ? 'اضغط تاني لتأكيد المسح' : 'مشروع جديد'}</span>
          </button>

          {confirmNew && (
            <button
              type="button"
              onClick={() => setConfirmNew(false)}
              className="w-full rounded-lg py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              إلغاء
            </button>
          )}

          <button
            type="button"
            onClick={onSaveProject}
            disabled={elementsCount === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-blue-500 disabled:opacity-45 cursor-pointer min-h-[44px]"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>حفظ المشروع (JSON)</span>
          </button>

          <label className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-blue-500 min-h-[44px]">
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            <span>فتح مشروع محفوظ</span>
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onLoadProject(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>

        <div className="pt-2 md:hidden">
          <PWAInstallButton />
        </div>
      </section>
    </div>
  );
};
