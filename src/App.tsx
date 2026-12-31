import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  FileText,
  Layers,
  PlusSquare,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';
import type {
  CalibrationKind,
  CalibrationSubTab,
  ConvParams,
  CustomPressTestConfig,
  MainTab,
  NoticeState,
  PenProfile,
  PlotElement,
  PlotSettingKey,
  PlotSettings,
  PlotTextStyle,
  SettingsSubTab,
  ShapeType,
  StripParams,
} from './types/plotter';
import {
  buildShapeLines,
  generateCustomPressElement,
  generateShadeStrip,
  getPaperCenter,
  normalizeLines,
  optimizePaths,
  parseNum,
} from './core/geometry';
import {
  buildCalibrationPaths,
  generateGCode,
  validateSettings,
} from './core/gcode';
import { DEFAULT_CONV_PARAMS } from './core/imageConvert';
import {
  ALL_FIELDS,
  createProfile,
  deleteProfile,
  duplicateProfile,
  patchProfileSettings,
  PROFILE_COLORS,
  renameProfile,
  sanitizeImportedProfiles,
  SETTING_LABELS,
  updateProfileSetting,
  DEFAULT_SETTINGS,
} from './core/profiles';
import {
  loadProfilesState,
  loadSavedElements,
  saveProfilesState,
  saveWorkspaceElements,
} from './core/storage';
import { getPlotFont } from './core/fonts';
import {
  fileToOptimizedDataUrl,
  parseSvgText,
  traceTextStyleToLines,
  triggerDownload,
} from './core/svgParser';
import { wrapTextLines } from './core/textSkeleton';
import { useImageWorker } from './hooks/useImageWorker';
import { useCentauriPrinter } from './hooks/useCentauriPrinter';
import { BedCanvas } from './components/BedCanvas';
import { CalibrationTab } from './components/CalibrationTab';
import { CropModal } from './components/CropModal';
import { ElementsTab } from './components/ElementsTab';
import { HeaderExportMenu } from './components/HeaderExportMenu';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PaperTab } from './components/PaperTab';
import { PrinterTab } from './components/PrinterTab';
import { ProfileSwitcher } from './components/ProfileBar';
import { PWAInstallButton } from './components/PWAInstallButton';
import { AddProjectTab } from './components/AddProjectTab';
import { SettingsTab } from './components/SettingsTab';

const TABS: Array<{ id: MainTab; label: string; icon: typeof Layers }> = [
  { id: 'elements', label: 'العناصر', icon: Layers },
  { id: 'add', label: 'إضافة', icon: PlusSquare },
  { id: 'printer', label: 'الطابعة', icon: Wifi },
  { id: 'paper', label: 'الورقة', icon: FileText },
  { id: 'settings', label: 'إعدادات', icon: SlidersHorizontal },
  { id: 'calibration', label: 'معايرة', icon: Crosshair },
];

type ConvSliderKey = keyof Pick<
  ConvParams,
  'br' | 'ct' | 'bl' | 'th' | 'sp' | 'an' | 'lv' | 'lay' | 'pg' | 'rp' | 'mn'
>;

export default function App() {
  const initialProfilesState = useMemo(() => loadProfilesState(), []);
  const [profiles, setProfiles] = useState<PenProfile[]>(initialProfilesState.profiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(
    initialProfilesState.activeProfileId
  );

  const [elements, setElements] = useState<PlotElement[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [elementsHydrated, setElementsHydrated] = useState(false);

  const [activeTab, setActiveTab] = useState<MainTab>('elements');
  const printer = useCentauriPrinter();
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('pen');
  const [calibSubTab, setCalibSubTab] = useState<CalibrationSubTab>('steps');
  const [mobileCanvasBig, setMobileCanvasBig] = useState(false);

  const [simValue, setSimValue] = useState(1000);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [activeConvKey, setActiveConvKey] = useState<ConvSliderKey>('sp');
  const [statsVersion, setStatsVersion] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [croppingId, setCroppingId] = useState<string | null>(null);

  const undoRef = useRef<PlotElement[][]>([]);
  const redoRef = useRef<PlotElement[][]>([]);
  const [historyMeta, setHistoryMeta] = useState({ undo: 0, redo: 0 });
  const saveTimerRef = useRef<number>(0);

  const { runNow, convertCoalesced } = useImageWorker();

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || profiles[0];
  const settings = activeProfile.settings;

  const elementsRef = useRef(elements);
  elementsRef.current = elements;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  // Persist profiles synchronously whenever they change
  useEffect(() => {
    saveProfilesState(profiles, activeProfile.id);
  }, [profiles, activeProfile.id]);

  // Restore saved workspace elements from IndexedDB on boot
  useEffect(() => {
    let active = true;
    loadSavedElements().then((saved) => {
      if (!active) return;
      if (saved.length > 0) {
        setElements(saved);
      }
      setElementsHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced auto-save workspace elements to IndexedDB (handles large base64 images offline)
  const scheduleWorkspaceSave = useCallback((els: PlotElement[]) => {
    if (!elementsHydrated) return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void saveWorkspaceElements(els);
    }, 350);
  }, [elementsHydrated]);

  useEffect(() => {
    if (elementsHydrated) {
      scheduleWorkspaceSave(elements);
    }
  }, [elements, statsVersion, elementsHydrated, scheduleWorkspaceSave]);

  const snapshotElements = (els: PlotElement[]): PlotElement[] =>
    els.map((o) => ({ ...o, c: null }));

  const keepHistory = useCallback(() => {
    undoRef.current.push(snapshotElements(elementsRef.current));
    if (undoRef.current.length > 40) undoRef.current.shift();
    redoRef.current = [];
    setHistoryMeta({ undo: undoRef.current.length, redo: 0 });
  }, []);

  const handleUndo = useCallback(() => {
    if (!undoRef.current.length) return;
    redoRef.current.push(snapshotElements(elementsRef.current));
    const prev = undoRef.current.pop()!;
    setElements(prev);
    setSelectedId(null);
    setHistoryMeta({ undo: undoRef.current.length, redo: redoRef.current.length });
  }, []);

  const handleRedo = useCallback(() => {
    if (!redoRef.current.length) return;
    undoRef.current.push(snapshotElements(elementsRef.current));
    const next = redoRef.current.pop()!;
    setElements(next);
    setSelectedId(null);
    setHistoryMeta({ undo: undoRef.current.length, redo: redoRef.current.length });
  }, []);

  const invalidateAllCaches = useCallback(() => {
    setElements((prev) => prev.map((o) => ({ ...o, c: null })));
    setStatsVersion((v) => v + 1);
  }, []);

  const handleChangeSetting = useCallback(
    (key: PlotSettingKey, value: string) => {
      setProfiles((prev) => updateProfileSetting(prev, activeProfile.id, key, value));
      if (key === 'pen' || key === 'lap') {
        invalidateAllCaches();
      } else {
        setStatsVersion((v) => v + 1);
      }
    },
    [activeProfile.id, invalidateAllCaches]
  );

  const handlePatchSettings = useCallback(
    (patch: Partial<PlotSettings>) => {
      setProfiles((prev) => patchProfileSettings(prev, activeProfile.id, patch));
      if ('pen' in patch || 'lap' in patch) {
        invalidateAllCaches();
      } else {
        setStatsVersion((v) => v + 1);
      }
    },
    [activeProfile.id, invalidateAllCaches]
  );

  const handleSaveWorkspaceNow = useCallback(async () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = 0;
    }
    await saveWorkspaceElements(elementsRef.current);
    saveProfilesState(profiles, activeProfile.id);
    setNotice({ type: 'success', text: 'تم حفظ إعدادات العنصر بنجاح.' });
  }, [profiles, activeProfile.id]);

  const handleSelectProfile = useCallback(
    (id: string) => {
      setActiveProfileId(id);
      invalidateAllCaches();
      const target = profiles.find((p) => p.id === id);
      if (target) {
        setNotice({ type: 'info', text: `تم التبديل إلى بروفايل: ${target.name}` });
      }
    },
    [profiles, invalidateAllCaches]
  );

  const handleCreateProfile = useCallback(
    (name: string, color?: string, description = '', copyCurrent = true) => {
      const nextColor = color || PROFILE_COLORS[profiles.length % PROFILE_COLORS.length];
      const created = createProfile(
        name,
        copyCurrent ? activeProfile.settings : DEFAULT_SETTINGS,
        nextColor,
        description
      );
      setProfiles((prev) => [...prev, created]);
      setActiveProfileId(created.id);
      invalidateAllCaches();
      setNotice({ type: 'success', text: `تم إنشاء البروفايل: ${created.name}` });
    },
    [profiles.length, activeProfile.settings, invalidateAllCaches]
  );

  const handleDuplicateProfile = useCallback(
    (id: string) => {
      const src = profiles.find((p) => p.id === id);
      if (!src) return;
      const copy = duplicateProfile(src);
      setProfiles((prev) => [...prev, copy]);
      setActiveProfileId(copy.id);
      invalidateAllCaches();
      setNotice({ type: 'success', text: `تم نسخ البروفايل: ${copy.name}` });
    },
    [profiles, invalidateAllCaches]
  );

  const handleRenameProfile = useCallback(
    (id: string, name: string, color: string, description: string) => {
      setProfiles((prev) => renameProfile(prev, id, name, color, description));
      setNotice({ type: 'success', text: 'تم تحديث بيانات البروفايل.' });
    },
    []
  );

  const handleUpdateProfileTip = useCallback((id: string, tip: string) => {
    setProfiles((prev) => updateProfileSetting(prev, id, 'tip', tip));
  }, []);

  const handleDeleteProfile = useCallback(
    (id: string) => {
      const res = deleteProfile(profiles, id);
      if (!res.removed) {
        setNotice({ type: 'warning', text: 'لازم يبقى فيه بروفايل واحد على الأقل.' });
        return;
      }
      setProfiles(res.profiles);
      if (activeProfileId === id) {
        setActiveProfileId(res.profiles[0].id);
        invalidateAllCaches();
      }
      setNotice({ type: 'info', text: 'تم حذف البروفايل.' });
    },
    [profiles, activeProfileId, invalidateAllCaches]
  );

  const handleExportProfiles = useCallback(() => {
    triggerDownload(
      'plotter-profiles.json',
      JSON.stringify({ version: 1, profiles }, null, 2),
      'application/json'
    );
    setNotice({ type: 'success', text: 'تم تصدير كل البروفايلات.' });
  }, [profiles]);

  const handleImportProfiles = useCallback(async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const imported = sanitizeImportedProfiles(parsed);
      if (!imported) {
        setNotice({ type: 'error', text: 'ملف البروفايلات مش سليم.' });
        return;
      }
      setProfiles((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const merged = imported.map((p) =>
          existingIds.has(p.id)
            ? { ...p, id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` }
            : p
        );
        return [...prev, ...merged];
      });
      setNotice({ type: 'success', text: `تم استيراد ${imported.length} بروفايل.` });
    } catch {
      setNotice({ type: 'error', text: 'مقدرتش أقرأ ملف البروفايلات.' });
    }
  }, []);

  const addElementFromLines = useCallback(
    (
      name: string,
      lines: [number, number][][],
      fill: boolean,
      extra?: Partial<PlotElement>
    ): PlotElement | null => {
      const filtered = lines.filter((l) => l.length > 1);
      if (!filtered.length) {
        setNotice({ type: 'warning', text: 'مفيش خطوط في ' + name });
        return null;
      }
      const { base, h } = normalizeLines(filtered);
      const [mx, my] = getPaperCenter(settings);
      const offset = (elementsRef.current.length % 5) * 6;
      const el: PlotElement = {
        id: `el_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        base,
        x: mx + offset,
        y: my - offset,
        w: Math.min(100, 100 / (h || 1)),
        rot: 0,
        m: 1,
        fill,
        wt: 2,
        passes: 1,
        c: null,
        ...extra,
      };
      keepHistory();
      setElements((prev) => [...prev, el]);
      setSelectedId(el.id);
      return el;
    },
    [settings, keepHistory]
  );

  const handleRebuildImage = useCallback(
    (el: PlotElement, newConv: ConvParams, newW?: number) => {
      if (!el.img) return;
      setIsConverting(true);
      convertCoalesced(el.id, el.img, newConv, newW ?? el.w, (res) => {
        setIsConverting(false);
        setElements((prev) =>
          prev.map((item) => {
            if (item.id !== el.id) return item;
            return {
              ...item,
              base: res.base,
              wts: res.wts,
              tone: res.tone,
              prT: res.prT,
              fill: res.wts ? true : item.fill && newConv.mode === 'outline',
              cv: newConv,
              c: null,
            };
          })
        );
        setNotice(res.warning ? { type: 'warning', text: res.warning } : null);
        setStatsVersion((v) => v + 1);
      });
    },
    [convertCoalesced]
  );

  const handleAddFiles = useCallback(
    async (fileList: FileList) => {
      setNotice(null);
      for (const f of Array.from(fileList)) {
        try {
          if (/\.svg$/i.test(f.name) || f.type === 'image/svg+xml') {
            const { lines, warning } = parseSvgText(await f.text());
            if (warning) setNotice({ type: 'warning', text: warning });
            addElementFromLines(f.name, lines, false);
            setActiveTab('elements');
            setMobileCanvasBig(false);
          } else {
            const { dataUrl, width, height } = await fileToOptimizedDataUrl(f, 700);
            const pw = parseNum(settings.pw) || 210;
            const ph = parseNum(settings.ph) || 148;
            const mg = parseNum(settings.mg) || 5;
            const w = Math.max(20, Math.min(pw - 2 * mg, ((ph - 2 * mg) * width) / height)) || 100;
            const [mx, my] = getPaperCenter(settings);
            const cv = DEFAULT_CONV_PARAMS();
            const id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const el: PlotElement = {
              id,
              name: f.name,
              base: [],
              x: mx,
              y: my,
              w,
              rot: 0,
              m: 1,
              fill: false,
              wt: 2,
              passes: 1,
              img: dataUrl,
              cv,
              c: null,
            };
            keepHistory();
            setElements((prev) => [...prev, el]);
            setSelectedId(id);
            setActiveTab('elements');
            setMobileCanvasBig(false);
            setIsConverting(true);
            const res = await runNow(dataUrl, cv, w);
            setIsConverting(false);
            setElements((prev) =>
              prev.map((item) =>
                item.id === id
                  ? {
                      ...item,
                      base: res.base,
                      wts: res.wts,
                      tone: res.tone,
                      prT: res.prT,
                      fill: res.wts ? true : false,
                      c: null,
                    }
                  : item
              )
            );
            setNotice(res.warning ? { type: 'warning', text: res.warning } : null);
            setStatsVersion((v) => v + 1);
          }
        } catch {
          setIsConverting(false);
          setNotice({ type: 'error', text: 'مقدرتش أفتح ' + f.name });
        }
      }
    },
    [settings, addElementFromLines, keepHistory, runNow]
  );

  const textRebindTimerRef = useRef<number | null>(null);
  const textJobSeqRef = useRef(0);

  const handleAddText = useCallback(
    async (style: PlotTextStyle) => {
      const clean = style.text.trim();
      if (!clean) return;
      const fontDef = getPlotFont(style.fontId);
      const strokeMode = style.strokeMode || fontDef.recommendedMode || 'single';
      const normalizedStyle: PlotTextStyle = {
        ...style,
        text: clean,
        strokeMode,
      };
      const lines = await traceTextStyleToLines(normalizedStyle);
      const filtered = lines.filter((l) => l.length > 1);
      if (!filtered.length) {
        setNotice({ type: 'warning', text: 'مفيش خطوط ناتجة من النص ده.' });
        return;
      }
      const { h } = normalizeLines(filtered);
      const pw = parseNum(settings.pw) || 210;
      const ph = parseNum(settings.ph) || 148;
      const mg = parseNum(settings.mg) || 5;
      const availW = Math.max(40, pw - 2 * mg);
      const availH = Math.max(30, ph - 2 * mg);
      const maxWByH = availH / (h || 1);
      const wrapped = wrapTextLines(clean, normalizedStyle.wrapCols ?? 48);
      const targetW =
        wrapped.length >= 2 || clean.length >= 45
          ? Math.min(availW * 0.9, maxWByH * 0.92)
          : Math.min(availW * 0.78, maxWByH * 0.85, Math.max(48, clean.length * 4.5));
      const firstLine = clean.split('\n')[0].slice(0, 28);
      addElementFromLines(firstLine || 'نص', filtered, strokeMode === 'outline', {
        w: Math.max(25, Number(targetW.toFixed(1))),
        txt: normalizedStyle,
      });
      setActiveTab('elements');
      setMobileCanvasBig(false);
    },
    [addElementFromLines, settings]
  );

  const handleUpdateTextStyle = useCallback((id: string, nextStyle: PlotTextStyle) => {
    const firstLine = nextStyle.text.trim().split('\n')[0].slice(0, 28) || 'نص';
    const fontDef = getPlotFont(nextStyle.fontId);
    const strokeMode = nextStyle.strokeMode || fontDef.recommendedMode || 'single';
    setElements((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              name: firstLine,
              fill: strokeMode === 'outline',
              txt: { ...nextStyle, strokeMode },
            }
          : item
      )
    );
    if (textRebindTimerRef.current) window.clearTimeout(textRebindTimerRef.current);
    const jobId = ++textJobSeqRef.current;
    textRebindTimerRef.current = window.setTimeout(async () => {
      if (!nextStyle.text.trim()) return;
      const resolvedStyle: PlotTextStyle = { ...nextStyle, strokeMode };
      const lines = await traceTextStyleToLines(resolvedStyle);
      if (jobId !== textJobSeqRef.current) return;
      const filtered = lines.filter((l) => l.length > 1);
      if (!filtered.length) return;
      const { base } = normalizeLines(filtered);
      setElements((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                base,
                fill: strokeMode === 'outline',
                txt: resolvedStyle,
                c: null,
              }
            : item
        )
      );
      setStatsVersion((v) => v + 1);
    }, 160);
  }, []);

  const handleUpdateElement = useCallback(
    (fn: (el: PlotElement) => void, recordHistory = false) => {
      const id = selectedIdRef.current;
      if (!id) return;
      if (recordHistory) keepHistory();
      setElements((prev) =>
        prev.map((item) => {
          if (item.id !== id) return item;
          const copy: PlotElement = { ...item };
          fn(copy);
          return copy;
        })
      );
      setStatsVersion((v) => v + 1);
    },
    [keepHistory]
  );

  const handleAddShape = useCallback(
    (
      type: ShapeType,
      label: string,
      w: number,
      h: number,
      r: number,
      n: number,
      d: number,
      updateSelected: boolean
    ) => {
      if (!(w > 1 && h > 1)) return;
      const lines = buildShapeLines(type, w, h, r, n, d);
      let minX = Infinity;
      let maxX = -Infinity;
      for (const l of lines) {
        for (const [x] of l) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
      const width = maxX - minX;
      const { base } = normalizeLines(lines);
      const [mx, my] = getPaperCenter(settings);
      const curSel = updateSelected
        ? elementsRef.current.find((o) => o.id === selectedIdRef.current)
        : null;

      keepHistory();
      const newEl: PlotElement = {
        id: `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: label,
        base,
        x: curSel ? curSel.x : mx,
        y: curSel ? curSel.y : my,
        w: width,
        rot: curSel ? curSel.rot : 0,
        m: 1,
        fill: false,
        wt: 2,
        passes: 1,
        shape: true,
        c: null,
      };
      setElements((prev) =>
        curSel ? [...prev.filter((o) => o.id !== curSel.id), newEl] : [...prev, newEl]
      );
      setSelectedId(newEl.id);
      setActiveTab('elements');
      setMobileCanvasBig(false);
      setNotice(null);
    },
    [settings, keepHistory]
  );

  const handleNewProject = useCallback(() => {
    if (elementsRef.current.length > 0) {
      keepHistory();
    }
    setElements([]);
    setSelectedId(null);
    setSimValue(1000);
    setNotice({ type: 'success', text: 'تم إنشاء مشروع جديد فاضي.' });
    setActiveTab('elements');
    setMobileCanvasBig(false);
  }, [keepHistory]);

  const handleSaveProject = useCallback(() => {
    const payload = {
      version: 2,
      profileName: activeProfile.name,
      O: snapshotElements(elementsRef.current),
      set: Object.fromEntries(ALL_FIELDS.map((f) => [f.key, settings[f.key]])),
    };
    triggerDownload('project.json', JSON.stringify(payload), 'application/json');
    setNotice({ type: 'success', text: 'تم حفظ المشروع كملف project.json' });
  }, [activeProfile.name, settings]);

  const handleLoadProject = useCallback(
    async (file: File) => {
      try {
        const d = JSON.parse(await file.text());
        const importedEls: PlotElement[] = (d.O || [])
          .filter((o: Partial<PlotElement>) => Array.isArray(o.base))
          .map((o: Partial<PlotElement>, idx: number) => ({
            ...(o as PlotElement),
            id: o.id || `ld_${Date.now()}_${idx}`,
            name: String(o.name || 'عنصر'),
            c: null,
          }));
        keepHistory();
        setElements(importedEls);
        setSelectedId(null);
        if (d.set && typeof d.set === 'object') {
          const patch: Partial<PlotSettings> = {};
          for (const f of ALL_FIELDS) {
            if (f.key in d.set && d.set[f.key] !== undefined) {
              patch[f.key] = String(d.set[f.key]);
            }
          }
          handlePatchSettings(patch);
        }
        setNotice({ type: 'success', text: 'تم فتح المشروع بنجاح.' });
        setActiveTab('elements');
        setMobileCanvasBig(false);
      } catch {
        setNotice({ type: 'error', text: 'ملف المشروع مش سليم.' });
      }
    },
    [keepHistory, handlePatchSettings]
  );

  const handleRunGCode = useCallback(
    (kind?: CalibrationKind, customPress?: CustomPressTestConfig) => {
      setNotice(null);
      const errors = validateSettings(settings, kind !== 'cross');
      let lines = kind ? [] : optimizePaths(elementsRef.current, settings);
      let ox = parseNum(settings.ox);
      let oy = parseNum(settings.oy);

      if (kind) {
        const built = buildCalibrationPaths(kind, settings, customPress);
        lines = built.lines;
        ox = built.ox;
        oy = built.oy;
        errors.push(...built.extraErrors);
      }

      if (!lines.length) {
        errors.push('ضيف رسمة أو صورة أو نص.');
      }

      if (errors.length > 0) {
        setNotice({ type: 'error', text: errors.join('\n') });
        return;
      }

      const res = generateGCode(lines, ox, oy, settings);
      if (!res.gcode) {
        setNotice({ type: 'error', text: res.error || 'حدث خطأ أثناء إنشاء الملف.' });
        return;
      }
      triggerDownload(`${kind || 'drawing'}.gcode`, res.gcode, 'text/plain;charset=utf-8');
      setNotice({ type: 'success', text: `تم تنزيل ${kind || 'drawing'}.gcode` });
    },
    [settings]
  );

  const buildCurrentGCode = useCallback((): { gcode: string | null; error?: string } => {
    const errors = validateSettings(settings, true);
    const lines = optimizePaths(elementsRef.current, settings);
    if (!lines.length) errors.push('ضيف رسمة أو صورة أو نص.');
    if (errors.length > 0) return { gcode: null, error: errors.join('\n') };
    return generateGCode(lines, parseNum(settings.ox), parseNum(settings.oy), settings);
  }, [settings]);

  const handleSaveCalculated = useCallback(
    (key: PlotSettingKey, value: number) => {
      const rounded = String(+value.toFixed(2));
      if (key === 'tip') {
        handlePatchSettings({ tip: rounded, th: '0' });
        setNotice({
          type: 'success',
          text: `اتحفظ في «${activeProfile.name}»: ${SETTING_LABELS.tip} = ${rounded} (وتصفّر ارتفاع اللوح الإضافي لـ 0)`,
        });
        return;
      }
      handleChangeSetting(key, rounded);
      setNotice({
        type: 'success',
        text: `اتحفظ في «${activeProfile.name}»: ${SETTING_LABELS[key]} = ${rounded}`,
      });
    },
    [handleChangeSetting, handlePatchSettings, activeProfile.name]
  );

  const handleAddShadeStrip = useCallback(
    (params: StripParams) => {
      keepHistory();
      const { element, warning } = generateShadeStrip(params, settings);
      setElements((prev) => [...prev.filter((o) => !o.strip), element]);
      setSelectedId(element.id);
      setActiveTab('elements');
      setNotice(
        warning
          ? { type: 'warning', text: warning }
          : { type: 'success', text: 'تمت إضافة شريط الدرجات على البيد.' }
      );
    },
    [keepHistory, settings]
  );

  const handleAddCustomPressTest = useCallback(
    (config: CustomPressTestConfig) => {
      keepHistory();
      const { element, warning } = generateCustomPressElement(config, settings);
      setElements((prev) => [...prev.filter((o) => !o.id.startsWith('cpress_')), element]);
      setSelectedId(element.id);
      setActiveTab('elements');
      setNotice(
        warning
          ? { type: 'warning', text: warning }
          : { type: 'success', text: 'تمت إضافة اختبار الضغط المخصص على البيد.' }
      );
    },
    [keepHistory, settings]
  );

  // Global keyboard shortcuts (undo, nudge, delete)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const sel = elementsRef.current.find((o) => o.id === selectedIdRef.current);
      if (!sel || sel.lock) return;

      const step = e.shiftKey ? 10 : 1;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, step],
        ArrowDown: [0, -step],
      };
      if (moves[e.key]) {
        e.preventDefault();
        const [dx, dy] = moves[e.key];
        keepHistory();
        setElements((prev) =>
          prev.map((o) => (o.id === sel.id ? { ...o, x: o.x + dx, y: o.y + dy } : o))
        );
        setStatsVersion((v) => v + 1);
      } else if (e.key === 'Delete') {
        keepHistory();
        setElements((prev) => prev.filter((o) => o.id !== sel.id));
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, keepHistory]);

  const selectedEl = elements.find((e) => e.id === selectedId) || null;
  const croppingEl = elements.find((e) => e.id === croppingId) || null;

  const showMobileCanvas = activeTab === 'elements' || activeTab === 'paper';

  return (
    <div
      dir="rtl"
      className="flex h-dvh flex-col overflow-hidden bg-[#f3f5f8] text-slate-900"
    >
      {/* Top Bar: Clean non-overlapping header */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 md:h-14 md:gap-6 md:px-6">
        <span dir="ltr" className="hidden text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 md:inline">
          Plotter GCode G
        </span>

        <div className="flex min-w-0 flex-1 justify-start md:flex-none md:justify-center">
          <ProfileSwitcher
            profiles={profiles}
            activeProfile={activeProfile}
            onSelectProfile={handleSelectProfile}
            onCreateProfile={(name) => handleCreateProfile(name)}
            onOpenManager={() => {
              setActiveTab('settings');
              setSettingsSubTab('profiles');
              setMobileCanvasBig(false);
            }}
          />
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden md:block">
            <PWAInstallButton compact />
          </div>
          <HeaderExportMenu
            printerConnected={printer.connState === 'connected'}
            canStart={printer.canStart}
            uploading={printer.uploading}
            uploadPct={printer.uploadPct}
            onDownloadLocal={() => handleRunGCode()}
            onOpenPrinterTab={() => {
              setActiveTab('printer');
              setMobileCanvasBig(false);
            }}
            onBuildGCode={buildCurrentGCode}
            onUploadOnly={printer.uploadOnly}
            onUploadAndStart={printer.uploadAndStart}
          />
        </div>
      </header>

      {/* Main Responsive Workspace */}
      {activeTab === 'printer' ? (
        <main className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#f3f5f8] pb-[calc(56px+env(safe-area-inset-bottom))] md:pb-0">
          {/* Desktop Top 6-Tab Bar (keeps seamless switching with full-screen Device view) */}
          <nav
            aria-label="أقسام التحكم"
            className="hidden shrink-0 justify-center border-b border-slate-200 bg-white px-4 md:flex"
          >
            <div className="grid w-full max-w-3xl grid-cols-6 pt-1.5">
              {TABS.map((t) => {
                const Icon = t.icon;
                const isActive = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`flex items-center justify-center gap-1.5 border-b-2 px-3 pb-2.5 pt-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'border-blue-700 text-blue-800'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span className="relative">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                      {t.id === 'printer' && printer.connState === 'connected' && (
                        <span
                          aria-hidden="true"
                          className="absolute -left-1 -top-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
                        />
                      )}
                    </span>
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* Full-Page Printer Control Center */}
          <div className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4 md:px-6 md:py-5">
            <PrinterTab
              env={printer.env}
              lnaPerm={printer.lnaPerm}
              config={printer.config}
              onUpdateConfig={printer.updateConfig}
              connState={printer.connState}
              connError={printer.connError}
              mainboardId={printer.mainboardId}
              status={printer.status}
              attributes={printer.attributes}
              lastAckText={printer.lastAckText}
              uploading={printer.uploading}
              uploadPct={printer.uploadPct}
              lastUpload={printer.lastUpload}
              awaitingStartConfirm={printer.awaitingStartConfirm}
              canStart={printer.canStart}
              logs={printer.logs}
              probing={printer.probing}
              probeResult={printer.probeResult}
              files={printer.files}
              fileStorage={printer.fileStorage}
              history={printer.history}
              cameraEnabled={printer.cameraEnabled}
              cameraUrl={printer.cameraUrl}
              rawCameraUrl={printer.rawCameraUrl}
              onConnect={printer.connect}
              onDisconnect={printer.disconnect}
              onRunProbe={printer.runProbe}
              onRequestStatus={printer.requestStatus}
              onRequestAttributes={printer.requestAttributes}
              onBuildGCode={buildCurrentGCode}
              onUploadOnly={printer.uploadOnly}
              onUploadAndStart={printer.uploadAndStart}
              onPause={printer.pausePrint}
              onResume={printer.resumePrint}
              onStop={printer.stopPrint}
              onSetCameraStream={printer.setCameraStream}
              onRefreshCamera={printer.refreshCameraFrame}
              onSetLight={printer.setLight}
              onSetTargetTemps={printer.setTargetTemps}
              onSetFanSpeed={printer.setFanSpeed}
              onSetPrintSpeedPct={printer.setPrintSpeedPct}
              onListFiles={printer.listFiles}
              onDeleteFile={printer.deletePrinterFile}
              onStartExistingFile={printer.startExistingFile}
              onRequestHistory={printer.requestHistory}
              onClearLogs={printer.clearLogs}
            />
          </div>
        </main>
      ) : (
      <main className="flex min-h-0 flex-1 flex-col overflow-hidden pb-[calc(56px+env(safe-area-inset-bottom))] md:grid md:grid-cols-[400px_1fr] md:pb-0">
        {/* Right Sidebar (RTL start) on Desktop / Bottom Panel on Mobile */}
        <aside
          aria-label="لوحة التحكم"
          className={`order-2 flex min-h-0 flex-1 flex-col bg-white md:order-1 md:border-t-0 md:border-l md:border-slate-200 ${
            showMobileCanvas ? 'border-t border-slate-200' : ''
          } ${mobileCanvasBig && showMobileCanvas ? 'hidden md:flex' : 'flex'}`}
        >
          {/* Desktop 6-Tab Bar */}
          <nav
            aria-label="أقسام التحكم"
            className="hidden shrink-0 grid-cols-6 border-b border-slate-200 bg-white px-1.5 pt-2 md:grid"
          >
            {TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex flex-col items-center justify-center gap-1 border-b-2 pb-2.5 pt-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-blue-700 text-blue-800'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span className="relative">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {t.id === 'printer' && printer.connState === 'connected' && (
                      <span
                        aria-hidden="true"
                        className="absolute -left-1 -top-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
                      />
                    )}
                  </span>
                  <span>{t.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Tab Body */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 md:px-5">
            {activeTab === 'elements' && (
              <ElementsTab
                elements={elements}
                selectedId={selectedId}
                settings={settings}
                canUndo={historyMeta.undo > 0}
                canRedo={historyMeta.redo > 0}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onOpenAdd={() => {
                  setActiveTab('add');
                  setMobileCanvasBig(false);
                }}
                onSelectElement={setSelectedId}
                onToggleHide={(id) => {
                  setElements((prev) =>
                    prev.map((o) => (o.id === id ? { ...o, hide: !o.hide } : o))
                  );
                  setStatsVersion((v) => v + 1);
                }}
                onDeleteById={(id) => {
                  keepHistory();
                  setElements((prev) => prev.filter((o) => o.id !== id));
                  setSelectedId((prev) => (prev === id ? null : prev));
                  setStatsVersion((v) => v + 1);
                }}
                onDuplicate={() => {
                  if (!selectedEl) return;
                  keepHistory();
                  const copy: PlotElement = {
                    ...selectedEl,
                    id: `dup_${Date.now()}`,
                    x: selectedEl.x + 10,
                    y: selectedEl.y - 10,
                    c: null,
                  };
                  setElements((prev) => [...prev, copy]);
                  setSelectedId(copy.id);
                }}
                onMirror={() =>
                  handleUpdateElement((o) => {
                    o.m *= -1;
                    o.c = null;
                  }, true)
                }
                onMoveEarlier={() => {
                  if (!selectedId) return;
                  setElements((prev) => {
                    const idx = prev.findIndex((o) => o.id === selectedId);
                    if (idx <= 0) return prev;
                    const next = prev.slice();
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    return next;
                  });
                }}
                onMoveFirst={() => {
                  if (!selectedId) return;
                  keepHistory();
                  setElements((prev) => {
                    const target = prev.find((o) => o.id === selectedId);
                    if (!target) return prev;
                    return [target, ...prev.filter((o) => o.id !== selectedId)];
                  });
                }}
                onMoveLast={() => {
                  if (!selectedId) return;
                  keepHistory();
                  setElements((prev) => {
                    const target = prev.find((o) => o.id === selectedId);
                    if (!target) return prev;
                    return [...prev.filter((o) => o.id !== selectedId), target];
                  });
                }}
                onApplyStyleToAll={() => {
                  if (!selectedEl) return;
                  keepHistory();
                  const keys: Array<keyof PlotElement> = [
                    'ob', 'seq', 'bp', 'bsel', 'bn', 'bw', 'bo', 'bv',
                    'bpr', 'ov', 'pat', 'an', 'ins', 'fpr', 'pen', 'fill', 'gap',
                  ];
                  setElements((prev) =>
                    prev.map((o) => {
                      const next = { ...o, c: null };
                      for (const k of keys) {
                        (next as Record<string, unknown>)[k] = selectedEl[k];
                      }
                      return next;
                    })
                  );
                  setNotice({ type: 'success', text: 'اتطبقت الإعدادات على كل العناصر.' });
                  setStatsVersion((v) => v + 1);
                }}
                onDelete={() => {
                  if (!selectedId) return;
                  keepHistory();
                  setElements((prev) => prev.filter((o) => o.id !== selectedId));
                  setSelectedId(null);
                }}
                onUpdateElement={handleUpdateElement}
                onRebuildImage={handleRebuildImage}
                onUpdateTextStyle={handleUpdateTextStyle}
                onKeepHistory={keepHistory}
                onArrayGrid={(rows, cols, gap) => {
                  if (!selectedEl) return;
                  keepHistory();
                  const R = Math.max(1, Math.min(10, rows | 0));
                  const C = Math.max(1, Math.min(10, cols | 0));
                  const hw = selectedEl.hw || 0;
                  const hh = selectedEl.hh || 0;
                  const extras: PlotElement[] = [];
                  for (let r = 0; r < R; r++) {
                    for (let c = 0; c < C; c++) {
                      if (r === 0 && c === 0) continue;
                      extras.push({
                        ...selectedEl,
                        id: `arr_${Date.now()}_${r}_${c}`,
                        x: selectedEl.x + c * (2 * hw + gap),
                        y: selectedEl.y - r * (2 * hh + gap),
                        c: null,
                      });
                    }
                  }
                  if (extras.length) {
                    setElements((prev) => [...prev, ...extras]);
                    setStatsVersion((v) => v + 1);
                  }
                }}
                activeConvKey={activeConvKey}
                onSelectConvKey={setActiveConvKey}
                onSaveElementSettings={handleSaveWorkspaceNow}
              />
            )}

            {activeTab === 'add' && (
              <AddProjectTab
                elementsCount={elements.length}
                selectedElement={selectedEl}
                settings={settings}
                onAddFiles={handleAddFiles}
                onAddText={handleAddText}
                onAddShape={handleAddShape}
                onNewProject={handleNewProject}
                onSaveProject={handleSaveProject}
                onLoadProject={handleLoadProject}
              />
            )}

            {activeTab === 'paper' && (
              <PaperTab
                profileId={activeProfile.id}
                profileName={activeProfile.name}
                settings={settings}
                onSavePaperSettings={(patch) => {
                  handlePatchSettings(patch);
                  setNotice({
                    type: 'success',
                    text: `تم حفظ إعدادات الورقة في «${activeProfile.name}» بنجاح.`,
                  });
                }}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                subTab={settingsSubTab}
                onSubTabChange={setSettingsSubTab}
                profiles={profiles}
                activeProfile={activeProfile}
                onSaveSettings={(patch, sectionLabel) => {
                  handlePatchSettings(patch);
                  setNotice({
                    type: 'success',
                    text: `تم حفظ إعدادات ${sectionLabel} في «${activeProfile.name}» بنجاح.`,
                  });
                }}
                onSelectProfile={handleSelectProfile}
                onCreateProfile={handleCreateProfile}
                onDuplicateProfile={handleDuplicateProfile}
                onRenameProfile={handleRenameProfile}
                onUpdateProfileTip={handleUpdateProfileTip}
                onDeleteProfile={handleDeleteProfile}
                onExportProfiles={handleExportProfiles}
                onImportProfiles={handleImportProfiles}
              />
            )}

            {activeTab === 'calibration' && (
              <CalibrationTab
                subTab={calibSubTab}
                onSubTabChange={setCalibSubTab}
                settings={settings}
                profileName={activeProfile.name}
                onRunCalibration={handleRunGCode}
                onSaveCalculated={handleSaveCalculated}
                onError={(msg) => setNotice({ type: 'error', text: msg })}
                onAddShadeStrip={handleAddShadeStrip}
                onSaveStripSettings={() =>
                  setNotice({ type: 'success', text: 'تم حفظ إعدادات شريط الدرجات بنجاح.' })
                }
                onAddCustomPressTest={handleAddCustomPressTest}
                onSaveCustomPressSettings={() =>
                  setNotice({ type: 'success', text: 'تم حفظ إعدادات اختبار الضغط المخصص بنجاح.' })
                }
              />
            )}
          </div>
        </aside>

        {/* Left Interactive Bed Stage (RTL end) on Desktop / Top on Mobile (elements & paper only) */}
        <div
          className={`order-1 min-h-0 flex-col overflow-hidden md:order-2 md:flex ${
            showMobileCanvas ? 'flex' : 'hidden'
          } ${mobileCanvasBig && showMobileCanvas ? 'flex-1' : 'shrink-0 md:flex-1'}`}
        >
          <BedCanvas
            elements={elements}
            selectedId={selectedId}
            settings={settings}
            notice={notice}
            simValue={simValue}
            onSimChange={setSimValue}
            onSelectElement={setSelectedId}
            onKeepHistory={keepHistory}
            onTransformChange={() => {
              setStatsVersion((v) => v + 1);
            }}
            onRequestCrop={() => {
              if (!selectedEl?.img) {
                setNotice({ type: 'warning', text: 'اختار صورة الأول (القص للصور بس).' });
                return;
              }
              setCroppingId(selectedEl.id);
            }}
            activeTab={activeTab}
            activeConvKey={activeConvKey}
            onSelectConvKey={setActiveConvKey}
            onConvValueChange={(key, val) => {
              if (!selectedEl?.cv) return;
              const nextConv = { ...selectedEl.cv, [key]: val };
              handleUpdateElement((el) => {
                el.cv = nextConv;
              }, false);
              handleRebuildImage(selectedEl, nextConv);
            }}
            statsVersion={statsVersion}
            isConverting={isConverting}
            onClearNotice={() => setNotice(null)}
          />
        </div>
      </main>
      )}

      {/* Mobile Bottom 6-Tab Navigation Bar (56px height) */}
      <nav
        aria-label="التنقل السفلي"
        className="fixed bottom-0 left-0 right-0 z-30 grid h-[calc(56px+env(safe-area-inset-bottom))] grid-cols-6 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const isActive = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (isActive) {
                  setMobileCanvasBig((v) => !v);
                } else {
                  setActiveTab(t.id);
                  setMobileCanvasBig(false);
                }
              }}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer min-h-[48px] ${
                isActive ? 'text-blue-700 font-semibold' : 'text-slate-500'
              }`}
            >
              <span className="relative">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                {t.id === 'printer' && printer.connState === 'connected' && (
                  <span
                    aria-hidden="true"
                    className="absolute -left-1 -top-0.5 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white"
                  />
                )}
              </span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Crop Modal */}
      {croppingEl && (
        <CropModal
          element={croppingEl}
          onClose={() => setCroppingId(null)}
          onApply={(newUrl, partRatio, fullSource) => {
            keepHistory();
            const oldPart = croppingEl.part || 1;
            const newW = (croppingEl.w / oldPart) * partRatio;
            const updated: PlotElement = {
              ...croppingEl,
              full: fullSource,
              img: newUrl,
              w: newW,
              part: partRatio,
              c: null,
            };
            setElements((prev) => prev.map((o) => (o.id === croppingEl.id ? updated : o)));
            setCroppingId(null);
            if (updated.cv) {
              handleRebuildImage(updated, updated.cv, newW);
            }
          }}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
