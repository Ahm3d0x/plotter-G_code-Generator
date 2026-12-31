import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BellRing,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Fan,
  FileCode2,
  FolderOpen,
  Gauge,
  HardDrive,
  History,
  Info,
  Lightbulb,
  Pause,
  Play,
  RefreshCw,
  ScrollText,
  Settings2,
  Square,
  Thermometer,
  Trash2,
  Upload,
  Usb,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  describeStatus,
  extractPrinterHost,
  formatBytes,
  formatTicks,
  safeGCodeFilename,
  type HttpProbeResult,
  type PrinterAttributesSnapshot,
  type PrinterFileEntry,
  type PrinterHistoryEntry,
  type PrinterStatusSnapshot,
  type UploadResult,
} from '../core/centauriLan';
import {
  generateLocalBridgeScript,
  type LanEnvironmentInfo,
  type LnaPermissionState,
} from '../core/lanDiagnostics';
import { formatCountdown, type BrowserNotifPermission } from '../core/alerts';
import { triggerDownload } from '../core/svgParser';
import type {
  PrinterConnectionConfig,
  PrinterLogEntry,
  TipReminderConfig,
} from '../hooks/useCentauriPrinter';

type PrinterSubTab = 'dashboard' | 'send' | 'files' | 'logs';

interface PrinterTabProps {
  env: LanEnvironmentInfo;
  lnaPerm: LnaPermissionState;
  config: PrinterConnectionConfig;
  onUpdateConfig: (patch: Partial<PrinterConnectionConfig>) => void;
  connState: 'disconnected' | 'connecting' | 'connected' | 'error';
  connError: string;
  mainboardId: string;
  status: PrinterStatusSnapshot | null;
  attributes: PrinterAttributesSnapshot | null;
  lastAckText: string;
  uploading: boolean;
  uploadPct: number;
  lastUpload: UploadResult | null;
  awaitingStartConfirm: boolean;
  canStart: boolean;
  logs: PrinterLogEntry[];
  probing: boolean;
  probeResult: HttpProbeResult | null;
  files: PrinterFileEntry[];
  fileStorage: '/local' | '/usb';
  history: PrinterHistoryEntry[];
  cameraEnabled: boolean;
  cameraUrl: string | null;
  rawCameraUrl: string | null;
  onConnect: () => void;
  onDisconnect: () => void;
  onRunProbe: () => Promise<HttpProbeResult>;
  onRequestStatus: () => void;
  onRequestAttributes: () => void;
  onBuildGCode: () => { gcode: string | null; error?: string };
  onUploadOnly: (filename: string, gcode: string) => Promise<UploadResult>;
  onUploadAndStart: (filename: string, gcode: string) => Promise<{ ok: boolean; message: string }>;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onSetCameraStream: (enabled: boolean) => void;
  onRefreshCamera: () => void;
  onSetLight: (on: boolean) => boolean;
  onSetTargetTemps: (temps: { nozzle?: number; bed?: number }) => boolean;
  onSetFanSpeed: (fans: { model?: number; auxiliary?: number; box?: number }) => boolean;
  onSetPrintSpeedPct: (pct: number) => boolean;
  onListFiles: (storage?: '/local' | '/usb') => boolean;
  onDeleteFile: (fullName: string) => boolean;
  onStartExistingFile: (filename: string) => boolean;
  onRequestHistory: () => boolean;
  onClearLogs: () => void;
  tipReminder: TipReminderConfig;
  tipRemainingSec: number;
  tipAlertActive: boolean;
  notifPerm: BrowserNotifPermission;
  onUpdateTipReminder: (patch: Partial<TipReminderConfig>) => void;
  onDismissTipAlert: () => void;
  onTestTipAlert: () => void;
  onEnableTipNotifications: () => Promise<BrowserNotifPermission>;
  initialSubTab?: PrinterSubTab;
}

const SUB_TABS: Array<{ id: PrinterSubTab; label: string; icon: typeof Gauge }> = [
  { id: 'dashboard', label: 'لوحة التحكم', icon: Gauge },
  { id: 'send', label: 'إرسال', icon: Upload },
  { id: 'files', label: 'الملفات', icon: FolderOpen },
  { id: 'logs', label: 'السجل', icon: ScrollText },
];

export const PrinterTab: React.FC<PrinterTabProps> = ({
  env,
  lnaPerm,
  config,
  onUpdateConfig,
  connState,
  connError,
  mainboardId,
  status,
  attributes,
  lastAckText,
  uploading,
  uploadPct,
  lastUpload,
  awaitingStartConfirm,
  canStart,
  logs,
  probing,
  probeResult,
  files,
  fileStorage,
  history,
  cameraEnabled,
  cameraUrl,
  rawCameraUrl,
  onConnect,
  onDisconnect,
  onRunProbe,
  onRequestStatus,
  onRequestAttributes,
  onBuildGCode,
  onUploadOnly,
  onUploadAndStart,
  onPause,
  onResume,
  onStop,
  onSetCameraStream,
  onRefreshCamera,
  onSetLight,
  onSetTargetTemps,
  onSetFanSpeed,
  onSetPrintSpeedPct,
  onListFiles,
  onDeleteFile,
  onStartExistingFile,
  onRequestHistory,
  onClearLogs,
  tipReminder,
  tipRemainingSec,
  tipAlertActive,
  notifPerm,
  onUpdateTipReminder,
  onDismissTipAlert,
  onTestTipAlert,
  onEnableTipNotifications,
  initialSubTab = 'dashboard',
}) => {
  const [subTab, setSubTab] = useState<PrinterSubTab>(initialSubTab);
  const [showConnPanel, setShowConnPanel] = useState(() => connState !== 'connected');
  const [filename, setFilename] = useState(() => safeGCodeFilename());
  const [penRemovedChecked, setPenRemovedChecked] = useState(false);
  const [fileStartChecked, setFileStartChecked] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [confirmDeleteFile, setConfirmDeleteFile] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [copiedLogs, setCopiedLogs] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBridgeCmd, setCopiedBridgeCmd] = useState(false);
  const [camError, setCamError] = useState(false);

  // Editable local inputs for temps / speed / fans (synced nicely on demand)
  const [nozzleDraft, setNozzleDraft] = useState('0');
  const [bedDraft, setBedDraft] = useState('0');
  const [speedDraft, setSpeedDraft] = useState(100);
  const [modelFanDraft, setModelFanDraft] = useState(0);
  const [auxFanDraft, setAuxFanDraft] = useState(0);
  const [boxFanDraft, setBoxFanDraft] = useState(0);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (connState === 'connected') {
      setShowConnPanel(false);
    } else if (connState === 'error') {
      setShowConnPanel(true);
    }
  }, [connState]);

  useEffect(() => {
    if (status?.tempTargetNozzle != null) setNozzleDraft(String(Math.round(status.tempTargetNozzle)));
  }, [status?.tempTargetNozzle]);

  useEffect(() => {
    if (status?.tempTargetHotbed != null) setBedDraft(String(Math.round(status.tempTargetHotbed)));
  }, [status?.tempTargetHotbed]);

  useEffect(() => {
    if (status?.printSpeedPct != null) setSpeedDraft(Math.round(status.printSpeedPct));
  }, [status?.printSpeedPct]);

  useEffect(() => {
    if (status?.targetFans.model != null) setModelFanDraft(Math.round(status.targetFans.model));
    else if (status?.fans.model != null) setModelFanDraft(Math.round(status.fans.model));
  }, [status?.targetFans.model, status?.fans.model]);

  useEffect(() => {
    if (status?.targetFans.auxiliary != null) setAuxFanDraft(Math.round(status.targetFans.auxiliary));
    else if (status?.fans.auxiliary != null) setAuxFanDraft(Math.round(status.fans.auxiliary));
  }, [status?.targetFans.auxiliary, status?.fans.auxiliary]);

  useEffect(() => {
    if (status?.targetFans.box != null) setBoxFanDraft(Math.round(status.targetFans.box));
    else if (status?.fans.box != null) setBoxFanDraft(Math.round(status.fans.box));
  }, [status?.targetFans.box, status?.fans.box]);

  useEffect(() => {
    setCamError(false);
  }, [cameraUrl, cameraEnabled]);

  const isConnected = connState === 'connected';
  const isHttpPage = env.protocol === 'http:' && !env.isLocalhost;
  const parsedHost = extractPrinterHost(config.ip) || '192.168.1.3';
  const bridgeCmd = `node centauri-bridge.mjs ${parsedHost}`;

  const handleCopyText = async (text: string, setFlag: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setFlag(true);
      window.setTimeout(() => setFlag(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadBridge = () => {
    triggerDownload(
      'centauri-bridge.mjs',
      generateLocalBridgeScript(parsedHost),
      'text/javascript;charset=utf-8'
    );
  };

  const handleUploadOnly = async () => {
    setActionMsg(null);
    const built = onBuildGCode();
    if (!built.gcode) {
      setActionMsg({ type: 'error', text: built.error || 'تعذر تجهيز ملف G-code.' });
      return;
    }
    const cleanName = safeGCodeFilename(filename);
    setFilename(cleanName);
    const res = await onUploadOnly(cleanName, built.gcode);
    setActionMsg({ type: res.ok ? (res.opaque ? 'info' : 'success') : 'error', text: res.message });
  };

  const handleStart = async () => {
    setActionMsg(null);
    if (!penRemovedChecked) {
      setActionMsg({
        type: 'error',
        text: 'لازم تأكد الأول إنك شِلت القلم وإنك واقف جنب الطابعة.',
      });
      return;
    }
    const built = onBuildGCode();
    if (!built.gcode) {
      setActionMsg({ type: 'error', text: built.error || 'تعذر تجهيز ملف G-code.' });
      return;
    }
    const cleanName = safeGCodeFilename(filename);
    setFilename(cleanName);
    const res = await onUploadAndStart(cleanName, built.gcode);
    setActionMsg({ type: res.ok ? 'info' : 'error', text: res.message });
    if (res.ok) setPenRemovedChecked(false);
  };

  const handleStopClick = () => {
    if (!confirmStop) {
      setConfirmStop(true);
      return;
    }
    setConfirmStop(false);
    onStop();
  };

  const handleCopyLogs = () => {
    const text = logs
      .slice()
      .reverse()
      .map((l) => `[${l.time}] ${l.dir.toUpperCase()}: ${l.text}`)
      .join('\n');
    void handleCopyText(text, setCopiedLogs);
  };

  const handleOpenSubTab = (tab: PrinterSubTab) => {
    setSubTab(tab);
    if (isConnected && tab === 'files' && files.length === 0) {
      onListFiles(fileStorage);
    }
    if (isConnected && tab === 'logs' && history.length === 0) {
      onRequestHistory();
      onRequestAttributes();
    }
  };

  const applyNozzleTemp = (val?: number) => {
    const target = val !== undefined ? val : Number(nozzleDraft);
    if (!Number.isFinite(target)) return;
    const clamped = Math.max(0, Math.min(280, Math.round(target)));
    setNozzleDraft(String(clamped));
    onSetTargetTemps({ nozzle: clamped });
  };

  const applyBedTemp = (val?: number) => {
    const target = val !== undefined ? val : Number(bedDraft);
    if (!Number.isFinite(target)) return;
    const clamped = Math.max(0, Math.min(110, Math.round(target)));
    setBedDraft(String(clamped));
    onSetTargetTemps({ bed: clamped });
  };

  const stateBadge =
    connState === 'connected'
      ? { dot: 'bg-emerald-500', label: 'متصل', text: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' }
      : connState === 'connecting'
        ? { dot: 'bg-amber-500 animate-pulse', label: 'جاري الاتصال…', text: 'text-amber-700', bg: 'bg-amber-50 border-amber-200' }
        : connState === 'error'
          ? { dot: 'bg-red-500', label: 'خطأ اتصال', text: 'text-red-700', bg: 'bg-red-50 border-red-200' }
          : { dot: 'bg-slate-400', label: 'غير متصل', text: 'text-slate-600', bg: 'bg-slate-100 border-slate-200' };

  const lightOn = Boolean(status?.secondLightOn);

  const formatTimestamp = (ts?: number | null) => {
    if (!ts) return '—';
    const ms = ts > 1e12 ? ts : ts * 1000;
    try {
      return new Date(ms).toLocaleString('ar-EG', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      {/* Top Iframe Notice (only shown inside preview iframe) */}
      {env.inIframe && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-950">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>
              التطبيق مفتوح داخل نافذة معاينة. افتحه في صفحة مستقلة في Chrome عشان يتوصل بالطابعة والكاميرا مباشرة على الواي فاي.
            </span>
          </p>
          <div className="flex shrink-0 gap-2">
            {env.pageUrl && (
              <a
                href={env.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 min-h-[34px]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>فتح في صفحة مستقلة</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleCopyText(env.pageUrl, setCopiedLink)}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100 cursor-pointer min-h-[34px]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copiedLink ? 'تم' : 'نسخ'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Slicer-Style Printer Header Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-3.5 md:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold text-slate-900 md:text-lg">
                {attributes?.machineName || 'Elegoo Centauri Carbon'}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stateBadge.bg} ${stateBadge.text}`}
              >
                <span className={`h-2 w-2 rounded-full ${stateBadge.dot}`} aria-hidden="true" />
                <span>{stateBadge.label}</span>
              </span>
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
              <bdi dir="ltr" className="font-mono text-slate-700">
                {config.mode === 'direct' ? parsedHost : config.bridgeUrl || 'Bridge'}
              </bdi>
              {status && <span className="font-medium text-slate-700">{describeStatus(status)}</span>}
              {attributes?.firmwareVersion && (
                <span>
                  الإصدار: <bdi dir="ltr" className="font-mono">{attributes.firmwareVersion}</bdi>
                </span>
              )}
              {lastAckText && <span className="text-blue-700">رد الطابعة: {lastAckText}</span>}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isConnected ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onRequestStatus();
                    onRequestAttributes();
                  }}
                  title="تحديث الحالة والمواصفات"
                  aria-label="تحديث الحالة والمواصفات"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-600 cursor-pointer"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[36px]"
                >
                  <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>قطع الاتصال</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onConnect}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[36px]"
              >
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>اتصال بالطابعة</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowConnPanel((v) => !v)}
              aria-expanded={showConnPanel}
              aria-label="إعدادات الاتصال"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[36px]"
            >
              <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">إعدادات الاتصال</span>
              {showConnPanel ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Connection Config Drawer */}
        {showConnPanel && (
          <div className="mt-3.5 space-y-3 border-t border-slate-100 pt-3.5">
            <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
              <div className="space-y-2.5">
                <div className="inline-grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ mode: 'direct' })}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      config.mode === 'direct' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    اتصال مباشر (LAN)
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateConfig({ mode: 'bridge' })}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                      config.mode === 'bridge' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    جسر محلي (Bridge)
                  </button>
                </div>

                {config.mode === 'direct' ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600">عنوان IP للطابعة</span>
                      <input
                        type="text"
                        dir="ltr"
                        value={config.ip}
                        onChange={(e) => onUpdateConfig({ ip: e.target.value })}
                        placeholder="192.168.1.3"
                        aria-label="عنوان IP للطابعة"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none min-h-[40px]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600">MainboardID يدوي (اختياري)</span>
                      <input
                        type="text"
                        dir={config.manualMainboardId ? 'ltr' : 'rtl'}
                        value={config.manualMainboardId}
                        onChange={(e) => onUpdateConfig({ manualMainboardId: e.target.value })}
                        placeholder="يُقرأ تلقائياً"
                        aria-label="MainboardID يدوي"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none min-h-[40px]"
                      />
                    </label>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-600">رابط الجسر المحلي</span>
                      <input
                        type="url"
                        dir="ltr"
                        value={config.bridgeUrl}
                        onChange={(e) => onUpdateConfig({ bridgeUrl: e.target.value })}
                        placeholder="http://192.168.1.10:8080"
                        aria-label="رابط الجسر المحلي"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none min-h-[40px]"
                      />
                    </label>
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-700">
                      <button
                        type="button"
                        onClick={handleDownloadBridge}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 cursor-pointer min-h-[34px]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>تنزيل ملف الجسر (Node.js)</span>
                      </button>
                      <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
                        <code dir="ltr" className="min-w-0 flex-1 truncate text-left font-mono text-[10px] text-slate-800">
                          {bridgeCmd}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(bridgeCmd, setCopiedBridgeCmd)}
                          aria-label="نسخ أمر تشغيل الجسر"
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-blue-700 hover:bg-blue-50 cursor-pointer"
                        >
                          {copiedBridgeCmd ? 'تم' : 'نسخ'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={config.autoConnect}
                    onChange={(e) => onUpdateConfig({ autoConnect: e.target.checked })}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>اتصال تلقائي بالطابعة عند فتح التطبيق في صفحة مستقلة</span>
                </label>
              </div>

              {config.mode === 'direct' && (
                <button
                  type="button"
                  disabled={probing}
                  onClick={() => void onRunProbe()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-blue-600 disabled:opacity-50 cursor-pointer min-h-[40px]"
                >
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{probing ? 'جاري الفحص…' : 'اختبار الوصول'}</span>
                </button>
              )}
            </div>

            {connError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-800">
                {connError}
              </p>
            )}

            {lnaPerm === 'denied' && !env.inIframe && (
              <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>إذن الشبكة المحلية (Local Network Access) مرفوض في المتصفح. فعّله من أيقونة الإعدادات جنب الرابط وأعد تحميل الصفحة.</span>
              </p>
            )}

            {isHttpPage && (
              <p className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>متصفح Chrome يمنع الوصول للشبكة المحلية من صفحة HTTP غير مشفرة. استخدم HTTPS أو الجسر المحلي.</span>
              </p>
            )}

            {config.mode === 'direct' && probeResult && (
              <div role="status" className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] sm:max-w-md">
                <div className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    الويب (<bdi dir="ltr" className="font-mono">80</bdi>)
                  </span>
                  <div className="mt-0.5 flex items-center gap-1 whitespace-nowrap">
                    {probeResult.webPortOk ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                    )}
                    <strong className={probeResult.webPortOk ? 'text-emerald-700' : 'text-red-700'}>
                      {probeResult.webPortOk ? 'متاح' : 'محجوب'}
                    </strong>
                  </div>
                </div>
                <div className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5">
                  <span className="block text-[10px] text-slate-500">
                    التحكم (<bdi dir="ltr" className="font-mono">3030</bdi>)
                  </span>
                  <div className="mt-0.5 flex items-center gap-1 whitespace-nowrap">
                    {probeResult.apiPortOk ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-3.5 w-3.5 shrink-0 text-red-500" aria-hidden="true" />
                    )}
                    <strong className={probeResult.apiPortOk ? 'text-emerald-700' : 'text-red-700'}>
                      {probeResult.apiPortOk ? 'متاح' : 'محجوب'}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Sub-Navigation Pills */}
      <div
        role="tablist"
        aria-label="أقسام الطابعة"
        className="flex gap-1.5 overflow-x-auto pb-0.5"
      >
        {SUB_TABS.map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleOpenSubTab(t.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[38px] ${
                active
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ═══════════════ 1. DASHBOARD (CAMERA + LIVE CONTROLS) ═══════════════ */}
      {subTab === 'dashboard' && (
        <div className="grid gap-4 lg:grid-cols-[1.25fr_0.95fr]">
          {/* Column A: Camera Monitor + Active Job & Transport */}
          <div className="space-y-4">
            {/* Live Camera Feed */}
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Camera className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900">الكاميرا المباشرة</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  {cameraEnabled ? (
                    <>
                      <button
                        type="button"
                        onClick={onRefreshCamera}
                        aria-label="تحديث البث"
                        title="تحديث البث"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-blue-600 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetCameraStream(false)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer min-h-[32px]"
                      >
                        <CameraOff className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>إيقاف</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setCamError(false);
                        onSetCameraStream(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer min-h-[32px]"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تشغيل الكاميرا</span>
                    </button>
                  )}
                  {rawCameraUrl && (
                    <a
                      href={rawCameraUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="فتح البث في تاب مستقل"
                      aria-label="فتح البث في تاب مستقل"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-600"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              <div className="relative aspect-video w-full bg-slate-950">
                {cameraEnabled && cameraUrl && !camError ? (
                  <img
                    src={cameraUrl}
                    alt="بث كاميرا Elegoo Centauri Carbon"
                    onError={() => setCamError(true)}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center text-slate-300">
                    {camError ? (
                      <>
                        <CameraOff className="h-8 w-8 text-amber-400" aria-hidden="true" />
                        <p className="text-xs font-medium text-white">تعذر تحميل بث الكاميرا داخل الصفحة</p>
                        <p className="max-w-sm text-[11px] text-slate-400">
                          تأكد إن الطابعة متصلة على نفس الشبكة وإن البورت <bdi dir="ltr" className="font-mono">3031</bdi> مفتوح، أو افتح البث مباشرة في تاب مستقل.
                        </p>
                        <div className="mt-1 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setCamError(false);
                              onRefreshCamera();
                            }}
                            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                          >
                            إعادة المحاولة
                          </button>
                          {rawCameraUrl && (
                            <a
                              href={rawCameraUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>فتح البث</span>
                            </a>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        <Camera className="h-8 w-8 text-slate-500" aria-hidden="true" />
                        <p className="text-xs font-medium text-slate-200">الكاميرا متوقفة حالياً</p>
                        <p className="text-[11px] text-slate-400">
                          اضغط «تشغيل الكاميرا» لعرض البث المباشر من الطابعة
                        </p>
                      </>
                    )}
                  </div>
                )}

                {status && (
                  <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="rounded-md bg-black/65 px-2 py-0.5 font-mono text-white backdrop-blur-sm">
                      {status.tempNozzle != null ? `N ${status.tempNozzle.toFixed(0)}°` : 'N —'}{' '}
                      · {status.tempHotbed != null ? `B ${status.tempHotbed.toFixed(0)}°` : 'B —'}
                      {status.tempBox != null ? ` · C ${status.tempBox.toFixed(0)}°` : ''}
                    </span>
                    {status.curPosition && (
                      <span dir="ltr" className="rounded-md bg-black/65 px-2 py-0.5 font-mono text-slate-200 backdrop-blur-sm">
                        {status.curPosition}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </section>

            {/* Active Job & Transport Card */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">حالة المهمة والتحكم في التشغيل</h2>
                <span className="text-xs font-semibold text-blue-800">{describeStatus(status)}</span>
              </div>

              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="shrink-0 text-slate-500">الملف الحالي</span>
                  {status?.filename ? (
                    <bdi dir="ltr" className="truncate font-mono font-semibold text-slate-900">
                      {status.filename}
                    </bdi>
                  ) : (
                    <span className="font-medium text-slate-500">لا يوجد ملف قيد التشغيل</span>
                  )}
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-blue-700 transition-all"
                    style={{ width: `${status?.progress ?? 0}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-600">
                  <span>{status?.progress ?? 0}%</span>
                  {status?.totalLayer != null && status.totalLayer > 0 && (
                    <span>
                      طبقة {status.currentLayer ?? 0} / {status.totalLayer}
                    </span>
                  )}
                  <span>
                    {formatTicks(status?.currentTicks ?? 0)}
                    {status && status.totalTicks > 0 ? ` / ${formatTicks(status.totalTicks)}` : ''}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={onPause}
                  className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:border-amber-500 disabled:opacity-40 cursor-pointer min-h-[54px]"
                >
                  <Pause className="h-4 w-4 text-amber-600" aria-hidden="true" />
                  <span>توقف مؤقت</span>
                </button>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={onResume}
                  className="inline-flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:border-emerald-500 disabled:opacity-40 cursor-pointer min-h-[54px]"
                >
                  <Play className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span>استكمال</span>
                </button>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={handleStopClick}
                  className={`inline-flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold disabled:opacity-40 cursor-pointer min-h-[54px] ${
                    confirmStop
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-red-200 bg-red-50/70 text-red-700 hover:bg-red-50'
                  }`}
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  <span>{confirmStop ? 'تأكيد الإيقاف!' : 'إيقاف'}</span>
                </button>
              </div>
              {confirmStop && (
                <button
                  type="button"
                  onClick={() => setConfirmStop(false)}
                  className="w-full py-1 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  إلغاء الإيقاف
                </button>
              )}
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
                <span>انتبه: الإيقاف المؤقت أو النهائي قد يحرّك الرأس والقلم راكب.</span>
              </p>
            </section>
          </div>

          {/* Column B: Temperatures + Light & Speed + Fans */}
          <div className="space-y-4">
            {/* Temperatures Card */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Thermometer className="h-4 w-4 text-rose-600" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900">درجات الحرارة</h2>
                </div>
                {status?.tempBox != null && (
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-mono text-slate-700">
                    الغرفة: {status.tempBox.toFixed(1)} °C
                  </span>
                )}
              </div>

              {/* Nozzle */}
              <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">النوزل (Nozzle)</span>
                  <bdi dir="ltr" className="font-mono text-sm font-bold tabular-nums text-rose-700">
                    {status?.tempNozzle != null ? `${status.tempNozzle.toFixed(1)}°` : '—'}
                    <span className="text-xs font-normal text-slate-500">
                      {' '}
                      / {status?.tempTargetNozzle != null ? `${status.tempTargetNozzle.toFixed(0)}°C` : '—'}
                    </span>
                  </bdi>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={280}
                    dir="ltr"
                    value={nozzleDraft}
                    onChange={(e) => setNozzleDraft(e.target.value)}
                    aria-label="درجة حرارة النوزل المستهدفة"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 min-h-[34px]"
                  />
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={() => applyNozzleTemp()}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer min-h-[34px]"
                  >
                    ضبط
                  </button>
                  {[0, 170, 200].map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={!isConnected}
                      onClick={() => applyNozzleTemp(v)}
                      className="flex-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-mono font-medium text-slate-700 hover:border-blue-600 disabled:opacity-40 cursor-pointer min-h-[34px]"
                    >
                      {v}°
                    </button>
                  ))}
                </div>
              </div>

              {/* Hotbed */}
              <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">البيد (Hotbed)</span>
                  <bdi dir="ltr" className="font-mono text-sm font-bold tabular-nums text-amber-700">
                    {status?.tempHotbed != null ? `${status.tempHotbed.toFixed(1)}°` : '—'}
                    <span className="text-xs font-normal text-slate-500">
                      {' '}
                      / {status?.tempTargetHotbed != null ? `${status.tempTargetHotbed.toFixed(0)}°C` : '—'}
                    </span>
                  </bdi>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={110}
                    dir="ltr"
                    value={bedDraft}
                    onChange={(e) => setBedDraft(e.target.value)}
                    aria-label="درجة حرارة البيد المستهدفة"
                    className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 min-h-[34px]"
                  />
                  <button
                    type="button"
                    disabled={!isConnected}
                    onClick={() => applyBedTemp()}
                    className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 cursor-pointer min-h-[34px]"
                  >
                    ضبط
                  </button>
                  {[0, 40, 60].map((v) => (
                    <button
                      key={v}
                      type="button"
                      disabled={!isConnected}
                      onClick={() => applyBedTemp(v)}
                      className="flex-1 rounded-lg border border-slate-200 bg-white py-1.5 text-[11px] font-mono font-medium text-slate-700 hover:border-blue-600 disabled:opacity-40 cursor-pointer min-h-[34px]"
                    >
                      {v}°
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Chamber Light & Speed Card */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lightbulb className={`h-4 w-4 ${lightOn ? 'text-amber-500' : 'text-slate-500'}`} aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-slate-900">الإضاءة وسرعة الحركة</h2>
                </div>
                <button
                  type="button"
                  disabled={!isConnected}
                  onClick={() => onSetLight(!lightOn)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer min-h-[34px] ${
                    lightOn
                      ? 'border-amber-400 bg-amber-100 text-amber-900'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lightOn ? 'إضاءة الغرفة: شغّالة' : 'تشغيل الإضاءة'}</span>
                </button>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">السرعة (Print Speed)</span>
                  <span className="font-mono font-bold tabular-nums text-blue-800">{speedDraft}%</span>
                </div>
                <input
                  type="range"
                  min={50}
                  max={160}
                  step={5}
                  disabled={!isConnected}
                  value={speedDraft}
                  onChange={(e) => setSpeedDraft(Number(e.target.value))}
                  onPointerUp={() => onSetPrintSpeedPct(speedDraft)}
                  aria-label="نسبة سرعة الطباعة"
                  className="w-full accent-blue-700"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  {[50, 100, 120, 160].map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      disabled={!isConnected}
                      onClick={() => {
                        setSpeedDraft(pct);
                        onSetPrintSpeedPct(pct);
                      }}
                      className={`rounded-lg border py-1 text-[11px] font-mono font-semibold disabled:opacity-40 cursor-pointer ${
                        speedDraft === pct
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-500'
                      }`}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Offline Sound + Notification + Light Tip-Check Reminder */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BellRing
                    className={`h-4 w-4 shrink-0 ${tipReminder.enabled ? 'text-blue-700' : 'text-slate-500'}`}
                    aria-hidden="true"
                  />
                  <h2 className="truncate text-sm font-semibold text-slate-900">
                    مذكّر مراجعة سن القلم
                  </h2>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={tipReminder.enabled}
                  onClick={() => onUpdateTipReminder({ enabled: !tipReminder.enabled })}
                  className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer min-h-[32px] ${
                    tipReminder.enabled
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {tipReminder.enabled ? 'مفعّل' : 'تشغيل'}
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-600">
                طابعة Centauri Carbon مفيهاش سماعة صوت، فالمذكّر ده بيعمل <strong>صوت تنبيه + اهتزاز + إشعار</strong> على جهازك{isConnected ? ' ووميض لإضاءة الغرفة' : ''} علشان تعرف وتراجع السن حتى لو مش باصص للطابعة.
              </p>

              <div className="grid grid-cols-4 gap-1.5">
                {[15, 30, 45, 60].map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => onUpdateTipReminder({ minutes: min })}
                    className={`rounded-lg border py-1.5 text-xs font-semibold cursor-pointer min-h-[34px] ${
                      tipReminder.minutes === min
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-blue-500'
                    }`}
                  >
                    كل {min}د
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="flex cursor-pointer items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={tipReminder.flashLight}
                    onChange={(e) => onUpdateTipReminder({ flashLight: e.target.checked })}
                    className="h-4 w-4 accent-blue-700"
                  />
                  <span>وميض إضاءة الطابعة</span>
                </label>
                {tipReminder.enabled && !tipAlertActive && (
                  <span className="font-mono font-semibold tabular-nums text-blue-700">
                    متبقي: {formatCountdown(tipRemainingSec)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onTestTipAlert}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[36px]"
                >
                  <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>تجربة التنبيه</span>
                </button>
                {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void onEnableTipNotifications()}
                    className="inline-flex flex-1 items-center justify-center rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 cursor-pointer min-h-[36px]"
                  >
                    تفعيل إشعارات الجهاز
                  </button>
                )}
                {tipAlertActive && (
                  <button
                    type="button"
                    onClick={onDismissTipAlert}
                    className="inline-flex flex-1 items-center justify-center rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer min-h-[36px]"
                  >
                    إيقاف التنبيه
                  </button>
                )}
              </div>
            </section>

            {/* Cooling Fans Card */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5">
              <div className="flex items-center gap-2">
                <Fan className="h-4 w-4 text-sky-600" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">المراوح (Fans)</h2>
              </div>

              {(
                [
                  {
                    key: 'model' as const,
                    label: 'مروحة التبريد (Model)',
                    value: modelFanDraft,
                    set: setModelFanDraft,
                    cur: status?.fans.model,
                  },
                  {
                    key: 'auxiliary' as const,
                    label: 'المروحة المساعدة (Aux)',
                    value: auxFanDraft,
                    set: setAuxFanDraft,
                    cur: status?.fans.auxiliary,
                  },
                  {
                    key: 'box' as const,
                    label: 'مروحة الصندوق (Chamber)',
                    value: boxFanDraft,
                    set: setBoxFanDraft,
                    cur: status?.fans.box,
                  },
                ] as const
              ).map((fan) => (
                <div key={fan.key} className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/70 p-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-800">{fan.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-700">
                      {fan.value}%
                      {fan.cur != null && fan.cur !== fan.value && (
                        <span className="text-[10px] text-slate-400"> (فعلي {fan.cur}%)</span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={!isConnected}
                      value={fan.value}
                      onChange={(e) => fan.set(Number(e.target.value))}
                      onPointerUp={() => onSetFanSpeed({ [fan.key]: fan.value })}
                      aria-label={fan.label}
                      className="min-w-0 flex-1 accent-sky-600"
                    />
                    <button
                      type="button"
                      disabled={!isConnected}
                      onClick={() => {
                        fan.set(0);
                        onSetFanSpeed({ [fan.key]: 0 });
                      }}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-mono font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      0%
                    </button>
                    <button
                      type="button"
                      disabled={!isConnected}
                      onClick={() => {
                        fan.set(100);
                        onSetFanSpeed({ [fan.key]: 100 });
                      }}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[10px] font-mono font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      100%
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {/* ═══════════════ 2. SEND CURRENT PLOT ═══════════════ */}
      {subTab === 'send' && (
        <section className="mx-auto max-w-xl space-y-3.5 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-base font-bold text-slate-900">إرسال الرسمة الحالية للطابعة</h2>
          <p className="text-xs leading-relaxed text-slate-600">
            يُجهّز ملف G-code من العناصر الموجودة على البيد بنفس إعدادات البروفايل الحالي، ثم يرفعه مباشرة عبر Wi-Fi.
          </p>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-600">اسم الملف على الطابعة</span>
            <div className="flex gap-1.5">
              <input
                type="text"
                dir="ltr"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                aria-label="اسم الملف على الطابعة"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none min-h-[40px]"
              />
              <button
                type="button"
                onClick={() => setFilename(safeGCodeFilename())}
                className="shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                تلقائي
              </button>
            </div>
          </label>

          {uploading && (
            <div className="space-y-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div className="h-full bg-blue-700 transition-all" style={{ width: `${uploadPct}%` }} />
              </div>
              <p className="text-center text-xs font-mono tabular-nums text-blue-700">
                جاري الرفع… {uploadPct}%
              </p>
            </div>
          )}

          <button
            type="button"
            disabled={uploading}
            onClick={() => void handleUploadOnly()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50/70 px-4 py-2.5 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-45 cursor-pointer min-h-[44px]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>رفع الملف فقط (للمراجعة على شاشة الطابعة)</span>
          </button>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs leading-relaxed text-amber-950">
            <input
              type="checkbox"
              checked={penRemovedChecked}
              onChange={(e) => setPenRemovedChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700"
            />
            <span>
              أؤكد إني <strong>شِلت القلم</strong> وواقف جنب الطابعة. الطابعة بتعمل Home بلمس النوزل للبيد، وممنوع القلم يكون راكب وقتها.
            </span>
          </label>

          <button
            type="button"
            disabled={!canStart || !penRemovedChecked || uploading}
            onClick={() => void handleStart()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-40 cursor-pointer min-h-[44px]"
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            <span>رفع وابدأ الرسم (بدون معايرة بيد)</span>
          </button>

          {!canStart && (
            <p className="text-[11px] text-slate-500">
              زر البدء بيتفعل فقط لما الطابعة تكون متصلة وحالتها جاهزة (Idle).
            </p>
          )}

          {awaitingStartConfirm && (
            <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
              اترسل أمر البدء (بدون إعادة تلقائية). تابع «لوحة التحكم» للتأكد إن الرسم بدأ.
            </p>
          )}

          {(actionMsg || lastUpload?.message) && (
            <p
              role={actionMsg?.type === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
                actionMsg?.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : actionMsg?.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-blue-200 bg-blue-50 text-blue-900'
              }`}
            >
              {actionMsg?.text || lastUpload?.message}
            </p>
          )}
        </section>
      )}

      {/* ═══════════════ 3. FILE MANAGER (/local & /usb) ═══════════════ */}
      {subTab === 'files' && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => onListFiles('/local')}
                disabled={!isConnected}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                  fileStorage === '/local' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>الذاكرة الداخلية</span>
              </button>
              <button
                type="button"
                onClick={() => onListFiles('/usb')}
                disabled={!isConnected}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer ${
                  fileStorage === '/usb' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Usb className="h-3.5 w-3.5" aria-hidden="true" />
                <span>فلاشة USB</span>
              </button>
            </div>
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => onListFiles(fileStorage)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-blue-600 disabled:opacity-40 cursor-pointer min-h-[34px]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>تحديث القائمة</span>
            </button>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-950">
            <input
              type="checkbox"
              checked={fileStartChecked}
              onChange={(e) => setFileStartChecked(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-blue-700"
            />
            <span>تفعيل أزرار «تشغيل» (أؤكد إني شِلت القلم قبل عمل Home)</span>
          </label>

          {!isConnected ? (
            <p className="py-8 text-center text-xs text-slate-500">
              اتصل بالطابعة الأول عشان تعرض الملفات الموجودة عليها.
            </p>
          ) : files.length === 0 ? (
            <div className="space-y-2 py-8 text-center text-xs text-slate-500">
              <p>مفيش ملفات معروضة حالياً من {fileStorage}.</p>
              <button
                type="button"
                onClick={() => onListFiles(fileStorage)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                جلب الملفات الآن
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {files.map((file) => {
                const shortName = file.name.split('/').pop() || file.name;
                const isConfirming = confirmDeleteFile === file.name;
                return (
                  <div
                    key={file.name}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <FileCode2 className="h-4 w-4 shrink-0 text-blue-700" aria-hidden="true" />
                      <div className="min-w-0">
                        <bdi dir="ltr" className="block truncate font-mono font-semibold text-slate-900">
                          {shortName}
                        </bdi>
                        <span className="text-[11px] text-slate-500">
                          {formatBytes(file.size)}
                          {file.createTime ? ` · ${formatTimestamp(file.createTime)}` : ''}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {file.type === 1 && (
                        <button
                          type="button"
                          disabled={!canStart || !fileStartChecked}
                          onClick={() => {
                            onStartExistingFile(shortName);
                            setFileStartChecked(false);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-blue-800 disabled:opacity-35 cursor-pointer"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          <span>تشغيل</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (!isConfirming) {
                            setConfirmDeleteFile(file.name);
                            return;
                          }
                          setConfirmDeleteFile(null);
                          onDeleteFile(file.name);
                        }}
                        aria-label={`حذف ${shortName}`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer ${
                          isConfirming
                            ? 'border-red-600 bg-red-600 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-red-300 hover:text-red-700'
                        }`}
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        <span>{isConfirming ? 'تأكيد' : 'حذف'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ═══════════════ 4. HISTORY, ATTRIBUTES & RAW LOG ═══════════════ */}
      {subTab === 'logs' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Device Specs / Attributes */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-blue-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">مواصفات وإعدادات الطابعة</h2>
              </div>
              <button
                type="button"
                disabled={!isConnected}
                onClick={onRequestAttributes}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-600 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>تحديث</span>
              </button>
            </div>

            <dl className="divide-y divide-slate-100 text-xs">
              {[
                { label: 'الموديل', val: attributes?.machineName || attributes?.name },
                { label: 'الشركة', val: attributes?.brandName },
                { label: 'إصدار الفيرموير', val: attributes?.firmwareVersion, mono: true },
                { label: 'إصدار البروتوكول', val: attributes?.protocolVersion, mono: true },
                { label: 'حجم الطباعة (XYZ)', val: attributes?.xyzSize, mono: true },
                { label: 'MainboardID', val: mainboardId || attributes?.mainboardId, mono: true },
                { label: 'عنوان IP', val: attributes?.mainboardIp || parsedHost, mono: true },
                { label: 'عنوان MAC', val: attributes?.macAddress, mono: true },
                {
                  label: 'الذاكرة المتبقية',
                  val: attributes?.remainingMemory != null ? formatBytes(attributes.remainingMemory) : undefined,
                  mono: true,
                },
                {
                  label: 'حالة USB',
                  val:
                    attributes?.usbDiskStatus != null
                      ? attributes.usbDiskStatus > 0
                        ? 'متصل'
                        : 'غير متصل'
                      : undefined,
                },
                {
                  label: 'الأجهزة المتصلة محلياً',
                  val: attributes?.numLocalClients != null ? String(attributes.numLocalClients) : undefined,
                  mono: true,
                },
                {
                  label: 'مشاهدي الكاميرا',
                  val:
                    attributes?.videoStreamConnected != null
                      ? String(attributes.videoStreamConnected)
                      : undefined,
                  mono: true,
                },
              ]
                .filter((row) => Boolean(row.val))
                .map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-3 py-2">
                    <dt className="text-slate-500">{row.label}</dt>
                    <dd className={`text-slate-900 ${row.mono ? 'font-mono text-[11px]' : 'font-semibold'}`}>
                      <bdi dir="ltr">{row.val}</bdi>
                    </dd>
                  </div>
                ))}
            </dl>
            {!attributes && !mainboardId && (
              <p className="py-4 text-center text-xs text-slate-500">
                اتصل بالطابعة واضغط «تحديث» لعرض كل البيانات التقنية للجهاز.
              </p>
            )}
          </section>

          {/* Print History */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-slate-700" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">سجل المهام السابقة</h2>
              </div>
              <button
                type="button"
                disabled={!isConnected}
                onClick={onRequestHistory}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-blue-600 disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>تحديث</span>
              </button>
            </div>

            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                {isConnected
                  ? 'اضغط «تحديث» لجلب سجل الرسومات والمهام من ذاكرة الطابعة.'
                  : 'اتصل بالطابعة لعرض سجل المهام السابقة.'}
              </p>
            ) : (
              <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                {history.map((item) => (
                  <div key={item.id || item.taskName} className="space-y-0.5 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <bdi dir="ltr" className="truncate font-mono font-semibold text-slate-900">
                        {item.taskName || item.id}
                      </bdi>
                      {item.timeTotal != null && (
                        <span className="shrink-0 font-mono text-[11px] text-slate-500">
                          {formatTicks(item.timeTotal)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{formatTimestamp(item.beginTime)}</span>
                      {item.taskStatus != null && (
                        <span>
                          {item.taskStatus === 1
                            ? 'مكتمل'
                            : item.taskStatus === 2
                              ? 'متوقف/ملغي'
                              : `كود ${item.taskStatus}`}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Raw SDCP Log */}
          <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                سجل الرسائل المباشر (SDCP · {logs.length})
              </h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={!logs.length}
                  onClick={handleCopyLogs}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>{copiedLogs ? 'تم النسخ' : 'نسخ السجل'}</span>
                </button>
                <button
                  type="button"
                  disabled={!logs.length}
                  onClick={onClearLogs}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  <span>مسح</span>
                </button>
              </div>
            </div>
            <div
              dir="ltr"
              className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[10px] leading-relaxed text-slate-800"
            >
              {logs.length === 0 ? (
                <div className="py-4 text-center text-slate-400">لا توجد رسائل بعد</div>
              ) : (
                logs.map((entry) => (
                  <div key={entry.id} className="break-all border-b border-slate-200/70 pb-1 last:border-b-0">
                    <span className="text-slate-400">[{entry.time}]</span>{' '}
                    <span
                      className={
                        entry.dir === 'in'
                          ? 'font-bold text-emerald-700'
                          : entry.dir === 'out'
                            ? 'font-bold text-blue-700'
                            : 'font-bold text-amber-700'
                      }
                    >
                      {entry.dir === 'in' ? '←' : entry.dir === 'out' ? '→' : '•'}
                    </span>{' '}
                    {entry.text}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
