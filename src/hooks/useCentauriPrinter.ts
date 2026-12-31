import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACK_LABELS,
  buildPrinterEndpoints,
  buildSdcpEnvelope,
  buildStartPrintData,
  canStartPrint,
  DEFAULT_PRINTER_IP,
  parseSdcpMessage,
  probePrinterHttp,
  uploadGCodeToPrinter,
  type AllowedSdcpCmd,
  type HttpProbeResult,
  type PrinterAttributesSnapshot,
  type PrinterConnectionMode,
  type PrinterFileEntry,
  type PrinterHistoryEntry,
  type PrinterStatusSnapshot,
  type UploadResult,
} from '../core/centauriLan';
import {
  detectLanEnvironment,
  explainConnectionFailure,
  queryLocalNetworkPermission,
  type LnaPermissionState,
} from '../core/lanDiagnostics';

import {
  fireTipCheckAlert,
  getBrowserNotifPermission,
  requestBrowserNotifPermission,
  type BrowserNotifPermission,
} from '../core/alerts';

const STORAGE_KEY = 'pp_printer_lan_v1';
const TIP_REMINDER_KEY = 'pp_tip_reminder_v1';
const POLL_INTERVAL_MS = 10_000; // Keep alive inside ~60s printer idle timeout
const POST_UPLOAD_WAIT_MS = 1_500; // Guide Section 7: wait >= 1s (1.5s) before Cmd 128
const MAX_LOGS = 80;
const MAX_INITIAL_RETRIES = 2; // Stop cleanly if browser/network blocks initial open

export interface PrinterLogEntry {
  id: number;
  time: string;
  dir: 'in' | 'out' | 'sys';
  text: string;
}

export interface PrinterConnectionConfig {
  mode: PrinterConnectionMode;
  ip: string;
  bridgeUrl: string;
  manualMainboardId: string;
  autoConnect: boolean;
}

export interface TipReminderConfig {
  enabled: boolean;
  minutes: number;
  flashLight: boolean;
}

function loadTipReminder(): TipReminderConfig {
  const defaults: TipReminderConfig = { enabled: false, minutes: 30, flashLight: true };
  try {
    const raw = localStorage.getItem(TIP_REMINDER_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<TipReminderConfig>;
    const mins = Number(parsed.minutes);
    return {
      enabled: Boolean(parsed.enabled),
      minutes: Number.isFinite(mins) && mins >= 1 && mins <= 240 ? Math.round(mins) : 30,
      flashLight: parsed.flashLight !== false,
    };
  } catch {
    return defaults;
  }
}

function loadConfig(): PrinterConnectionConfig {
  const defaults: PrinterConnectionConfig = {
    mode: 'direct',
    ip: DEFAULT_PRINTER_IP,
    bridgeUrl: '',
    manualMainboardId: '',
    autoConnect: false,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PrinterConnectionConfig>;
    return {
      mode: parsed.mode === 'bridge' ? 'bridge' : 'direct',
      ip: typeof parsed.ip === 'string' && parsed.ip.trim() ? parsed.ip.trim() : DEFAULT_PRINTER_IP,
      bridgeUrl: typeof parsed.bridgeUrl === 'string' ? parsed.bridgeUrl : '',
      manualMainboardId:
        typeof parsed.manualMainboardId === 'string' ? parsed.manualMainboardId : '',
      autoConnect: Boolean(parsed.autoConnect),
    };
  } catch {
    return defaults;
  }
}

export function useCentauriPrinter() {
  const env = useMemo(() => detectLanEnvironment(), []);
  const [lnaPerm, setLnaPerm] = useState<LnaPermissionState>('unsupported');
  const [config, setConfig] = useState<PrinterConnectionConfig>(() => loadConfig());
  const [connState, setConnState] = useState<'disconnected' | 'connecting' | 'connected' | 'error'>(
    'disconnected'
  );
  const [connError, setConnError] = useState('');
  const [mainboardId, setMainboardId] = useState('');
  const [status, setStatus] = useState<PrinterStatusSnapshot | null>(null);
  const [attributes, setAttributes] = useState<PrinterAttributesSnapshot | null>(null);
  const [lastAckText, setLastAckText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [lastUpload, setLastUpload] = useState<UploadResult | null>(null);
  const [awaitingStartConfirm, setAwaitingStartConfirm] = useState(false);
  const [logs, setLogs] = useState<PrinterLogEntry[]>([]);
  const [probing, setProbing] = useState(false);
  const [probeResult, setProbeResult] = useState<HttpProbeResult | null>(null);
  const [files, setFiles] = useState<PrinterFileEntry[]>([]);
  const [fileStorage, setFileStorage] = useState<'/local' | '/usb'>('/local');
  const [history, setHistory] = useState<PrinterHistoryEntry[]>([]);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraUrl, setCameraUrl] = useState<string | null>(null);
  const [cameraNonce, setCameraNonce] = useState(0);
  const [tipReminder, setTipReminder] = useState<TipReminderConfig>(() => loadTipReminder());
  const [tipRemainingSec, setTipRemainingSec] = useState(0);
  const [tipAlertActive, setTipAlertActive] = useState(false);
  const [notifPerm, setNotifPerm] = useState<BrowserNotifPermission>(() =>
    getBrowserNotifPermission()
  );
  const autoConnectAttemptedRef = useRef(false);
  const lightTimersRef = useRef<number[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const pollRef = useRef<number | null>(null);
  const reconnectRef = useRef<number | null>(null);
  const wantConnectedRef = useRef(false);
  const hadOpenRef = useRef(false);
  const mainboardIdRef = useRef('');
  const configRef = useRef(config);
  const logSeqRef = useRef(1);
  const reconnectAttemptsRef = useRef(0);
  const lnaPermRef = useRef<LnaPermissionState>('unsupported');

  useEffect(() => {
    void queryLocalNetworkPermission().then((p) => {
      lnaPermRef.current = p;
      setLnaPerm(p);
    });
  }, []);

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  useEffect(() => {
    if (mainboardId) mainboardIdRef.current = mainboardId;
  }, [mainboardId]);

  useEffect(() => {
    try {
      localStorage.setItem(TIP_REMINDER_KEY, JSON.stringify(tipReminder));
    } catch {
      // Ignore storage quota errors
    }
  }, [tipReminder]);

  const addLog = useCallback((dir: PrinterLogEntry['dir'], text: string) => {
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false });
    const entry: PrinterLogEntry = { id: logSeqRef.current++, time, dir, text };
    setLogs((prev) => [entry, ...prev].slice(0, MAX_LOGS));
  }, []);

  const clearTimers = useCallback(() => {
    if (pollRef.current !== null) {
      window.clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (reconnectRef.current !== null) {
      window.clearTimeout(reconnectRef.current);
      reconnectRef.current = null;
    }
  }, []);

  const sendCmd = useCallback(
    (cmd: AllowedSdcpCmd, data: Record<string, unknown> = {}): boolean => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return false;
      const effectiveId =
        mainboardIdRef.current || configRef.current.manualMainboardId.trim() || '';
      const envelope = buildSdcpEnvelope(cmd, effectiveId, data);
      const serialized = JSON.stringify(envelope);
      try {
        ws.send(serialized);
        addLog('out', serialized);
        return true;
      } catch {
        return false;
      }
    },
    [addLog]
  );

  const openSocketRef = useRef<() => void>(() => {});

  const openSocket = useCallback(() => {
    const cfg = configRef.current;
    const endpoints = buildPrinterEndpoints(cfg.mode, cfg.ip, cfg.bridgeUrl);
    if (!endpoints) {
      setConnState('error');
      setConnError(
        cfg.mode === 'direct' ? 'عنوان IP غير صحيح.' : 'رابط الجسر المحلي غير صحيح.'
      );
      return;
    }

    clearTimers();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }

    setConnState('connecting');
    setConnError('');
    addLog('sys', `اتصال بـ ${endpoints.wsUrl}`);

    let ws: WebSocket;
    try {
      // Do NOT pass targetAddressSpace to WebSocket per Chrome guide Section 1
      ws = new WebSocket(endpoints.wsUrl);
    } catch (err) {
      wantConnectedRef.current = false;
      setConnState('error');
      const reason = explainConnectionFailure(env, lnaPermRef.current, null, endpoints.host);
      setConnError(reason);
      addLog('sys', `فشل إنشاء WebSocket: ${err instanceof Error ? err.message : 'blocked'}`);
      return;
    }

    wsRef.current = ws;

    ws.onopen = () => {
      hadOpenRef.current = true;
      reconnectAttemptsRef.current = 0;
      setConnState('connected');
      setConnError('');
      addLog('sys', 'تم فتح الاتصال — جاري طلب الحالة والمواصفات');
      sendCmd(0);
      sendCmd(1);
      pollRef.current = window.setInterval(() => {
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          sendCmd(0);
        }
      }, POLL_INTERVAL_MS);
    };

    ws.onmessage = (ev) => {
      const raw = typeof ev.data === 'string' ? ev.data : '';
      if (!raw) return;
      addLog('in', raw);
      const parsed = parseSdcpMessage(raw);
      if (!parsed) return;

      if (parsed.mainboardId && parsed.mainboardId !== mainboardIdRef.current) {
        mainboardIdRef.current = parsed.mainboardId;
        setMainboardId(parsed.mainboardId);
      }

      if (parsed.status) {
        setStatus(parsed.status);
        if (
          parsed.status.isPrinting ||
          parsed.status.printInfoStatus === 1 ||
          parsed.status.printInfoStatus === 13 ||
          parsed.status.printInfoStatus === 16
        ) {
          setAwaitingStartConfirm(false);
        }
      }

      if (parsed.attributes) {
        setAttributes(parsed.attributes);
      }

      if (parsed.fileList) {
        setFiles(parsed.fileList);
      }

      if (parsed.historyIds && parsed.historyIds.length > 0) {
        // Fetch rich task details for the latest 20 entries
        sendCmd(321, { Id: parsed.historyIds.slice(0, 20) });
      }

      if (parsed.historyDetails) {
        setHistory(parsed.historyDetails);
      }

      if (parsed.videoUrl) {
        setCameraUrl(parsed.videoUrl);
      }

      if (parsed.ack !== null) {
        const label = ACK_LABELS[parsed.ack] || `Ack ${parsed.ack}`;
        setLastAckText(label);
      }
    };

    ws.onerror = () => {
      addLog('sys', `خطأ في اتصال WebSocket مع ${endpoints.wsUrl}`);
    };

    ws.onclose = (ev) => {
      clearTimers();
      wsRef.current = null;
      addLog('sys', `أُغلق الاتصال (code: ${ev.code}${ev.reason ? `, ${ev.reason}` : ''})`);

      if (!wantConnectedRef.current) {
        setConnState('disconnected');
        return;
      }

      const attempt = ++reconnectAttemptsRef.current;

      // Refresh LNA permission state so diagnosis is accurate
      void queryLocalNetworkPermission().then((p) => {
        lnaPermRef.current = p;
        setLnaPerm(p);
      });

      // If the socket NEVER opened, stop after 2 quick attempts and explain exact cause
      if (!hadOpenRef.current && attempt >= MAX_INITIAL_RETRIES) {
        wantConnectedRef.current = false;
        setConnState('error');
        setConnError(explainConnectionFailure(env, lnaPermRef.current, ev.code, endpoints.host));
        return;
      }

      const delay = Math.min(15_000, 1_500 * attempt);
      setConnState('connecting');
      setConnError(
        hadOpenRef.current
          ? 'انقطع الاتصال، جاري إعادة المحاولة…'
          : `فشلت المحاولة ${attempt}/${MAX_INITIAL_RETRIES}، جاري إعادة المحاولة…`
      );
      reconnectRef.current = window.setTimeout(() => {
        if (wantConnectedRef.current) openSocketRef.current();
      }, delay);
    };
  }, [addLog, clearTimers, env, sendCmd]);

  useEffect(() => {
    openSocketRef.current = openSocket;
  }, [openSocket]);

  const connect = useCallback(() => {
    wantConnectedRef.current = true;
    hadOpenRef.current = false;
    reconnectAttemptsRef.current = 0;
    setProbeResult(null);
    if (configRef.current.manualMainboardId.trim()) {
      mainboardIdRef.current = configRef.current.manualMainboardId.trim();
      setMainboardId(configRef.current.manualMainboardId.trim());
    }
    openSocket();
  }, [openSocket]);

  const disconnect = useCallback(() => {
    wantConnectedRef.current = false;
    clearTimers();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close error
      }
      wsRef.current = null;
    }
    setConnState('disconnected');
    setConnError('');
    setAwaitingStartConfirm(false);
  }, [clearTimers]);

  const runProbe = useCallback(async () => {
    setProbing(true);
    setProbeResult(null);
    const cfg = configRef.current;
    addLog('sys', `اختبار الوصول إلى ${cfg.ip} (بورت 80 وبورت 3030)…`);
    try {
      const p = await queryLocalNetworkPermission();
      lnaPermRef.current = p;
      setLnaPerm(p);
      const res = await probePrinterHttp(cfg.ip);
      setProbeResult(res);
      addLog(
        'sys',
        `نتيجة الاختبار: ويب(80)=${res.webPortOk ? 'مفتوح' : 'محجوب/مغلق'} · تحكم(3030)=${res.apiPortOk ? 'مفتوح' : 'محجوب/مغلق'} (${res.elapsedMs}ms)`
      );
      return res;
    } finally {
      setProbing(false);
    }
  }, [addLog]);

  useEffect(() => {
    // Auto-connect seamlessly when opened standalone (not inside an iframe) and enabled by user
    if (autoConnectAttemptedRef.current) return;
    if (env.inIframe) return;
    if (!configRef.current.autoConnect) return;
    autoConnectAttemptedRef.current = true;
    const t = window.setTimeout(() => {
      wantConnectedRef.current = true;
      hadOpenRef.current = false;
      reconnectAttemptsRef.current = 0;
      openSocketRef.current();
    }, 350);
    return () => window.clearTimeout(t);
  }, [env.inIframe]);

  useEffect(() => {
    return () => {
      wantConnectedRef.current = false;
      clearTimers();
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [clearTimers]);

  const updateConfig = useCallback((patch: Partial<PrinterConnectionConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
    if (typeof patch.manualMainboardId === 'string' && patch.manualMainboardId.trim()) {
      mainboardIdRef.current = patch.manualMainboardId.trim();
      setMainboardId(patch.manualMainboardId.trim());
    }
  }, []);

  const uploadOnly = useCallback(
    async (filename: string, gcodeText: string): Promise<UploadResult> => {
      const endpoints = buildPrinterEndpoints(
        configRef.current.mode,
        configRef.current.ip,
        configRef.current.bridgeUrl
      );
      if (!endpoints) {
        const fail: UploadResult = {
          ok: false,
          opaque: false,
          md5: '',
          filename,
          chunks: 0,
          message: 'عنوان الطابعة غير صحيح.',
        };
        setLastUpload(fail);
        return fail;
      }

      setUploading(true);
      setUploadPct(0);
      setLastUpload(null);
      addLog('sys', `رفع ${filename} إلى ${endpoints.uploadUrl}`);
      try {
        const res = await uploadGCodeToPrinter(
          endpoints.uploadUrl,
          filename,
          gcodeText,
          (pct) => setUploadPct(pct)
        );
        setLastUpload(res);
        addLog('sys', `${res.message} (MD5: ${res.md5.slice(0, 8)}…)`);
        return res;
      } catch {
        const fail: UploadResult = {
          ok: false,
          opaque: false,
          md5: '',
          filename,
          chunks: 0,
          message:
            'فشل الوصول للطابعة (Local Network Access أو iframe أو CORS). افتح التطبيق في تاب مستقل بمتصفح Chrome أو استخدم جسر محلي.',
        };
        setLastUpload(fail);
        addLog('sys', fail.message);
        return fail;
      } finally {
        setUploading(false);
      }
    },
    [addLog]
  );

  const uploadAndStart = useCallback(
    async (filename: string, gcodeText: string): Promise<{ ok: boolean; message: string }> => {
      if (!canStartPrint(connState === 'connected', status)) {
        return {
          ok: false,
          message: 'لا يمكن البدء إلا والطابعة متصلة وحالتها جاهزة (Idle).',
        };
      }
      const res = await uploadOnly(filename, gcodeText);
      if (!res.ok) return { ok: false, message: res.message };

      addLog('sys', 'انتظار 1.5 ثانية قبل إرسال أمر البدء (Cmd 128)…');
      await new Promise((r) => window.setTimeout(r, POST_UPLOAD_WAIT_MS));

      // Send Cmd 128 ONCE (never auto-resend) with Calibration_switch strictly 0
      const sent = sendCmd(
        128,
        buildStartPrintData(res.filename) as unknown as Record<string, unknown>
      );
      if (!sent) {
        return { ok: false, message: 'انقطع الاتصال قبل إرسال أمر البدء.' };
      }
      setAwaitingStartConfirm(true);
      addLog('sys', 'تم إرسال أمر البدء — بانتظار تأكيد حالة الطابعة.');
      return {
        ok: true,
        message: 'تم رفع الملف وإرسال أمر البدء. تابع الحالة للتأكد من بدء الرسم.',
      };
    },
    [addLog, connState, sendCmd, status, uploadOnly]
  );

  const requestStatus = useCallback(() => sendCmd(0), [sendCmd]);
  const requestAttributes = useCallback(() => sendCmd(1), [sendCmd]);
  const pausePrint = useCallback(() => sendCmd(129), [sendCmd]);
  const resumePrint = useCallback(() => sendCmd(131), [sendCmd]);
  const stopPrint = useCallback(() => sendCmd(130), [sendCmd]);
  const clearLogs = useCallback(() => setLogs([]), []);

  const defaultVideoUrl = useMemo(() => {
    const endpoints = buildPrinterEndpoints(config.mode, config.ip, config.bridgeUrl);
    return endpoints?.videoUrl || null;
  }, [config.mode, config.ip, config.bridgeUrl]);

  const setCameraStream = useCallback(
    (enabled: boolean) => {
      setCameraEnabled(enabled);
      if (enabled) {
        setCameraNonce((n) => n + 1);
      }
      sendCmd(386, { Enable: enabled ? 1 : 0 });
    },
    [sendCmd]
  );

  const refreshCameraFrame = useCallback(() => {
    setCameraNonce((n) => n + 1);
  }, []);

  const setLight = useCallback(
    (on: boolean) => sendCmd(403, { LightStatus: { SecondLight: on ? 1 : 0 } }),
    [sendCmd]
  );

  const flashChamberLight = useCallback(
    (cycles = 3) => {
      lightTimersRef.current.forEach((id) => window.clearTimeout(id));
      lightTimersRef.current = [];
      if (wsRef.current?.readyState !== WebSocket.OPEN) return;
      const originalOn = Boolean(status?.secondLightOn);
      for (let i = 0; i < cycles; i++) {
        const onId = window.setTimeout(() => {
          sendCmd(403, { LightStatus: { SecondLight: originalOn ? 0 : 1 } });
        }, i * 700);
        const offId = window.setTimeout(() => {
          sendCmd(403, { LightStatus: { SecondLight: originalOn ? 1 : 0 } });
        }, i * 700 + 350);
        lightTimersRef.current.push(onId, offId);
      }
    },
    [sendCmd, status?.secondLightOn]
  );

  const triggerTipCheckNow = useCallback(
    (isTest = false) => {
      setTipAlertActive(true);
      fireTipCheckAlert(
        isTest ? 'تجربة تنبيه سن القلم' : 'حان وقت مراجعة سن القلم',
        isTest
          ? 'التنبيه شغال تمام — هيصدر نفس الصوت والإشعار أثناء الرسم.'
          : 'تأكد إن سن القلم الرصاص لسه سليم وطايل الورقة، ولو محتاج وقت اضغط إيقاف مؤقت.'
      );
      if (tipReminder.flashLight) {
        flashChamberLight(3);
      }
      if (!isTest) {
        addLog('sys', 'تنبيه: حان وقت مراجعة سن القلم');
      }
    },
    [addLog, flashChamberLight, tipReminder.flashLight]
  );

  const triggerTipRef = useRef(triggerTipCheckNow);
  useEffect(() => {
    triggerTipRef.current = triggerTipCheckNow;
  }, [triggerTipCheckNow]);

  useEffect(() => {
    if (!tipReminder.enabled) {
      setTipRemainingSec(0);
      return;
    }
    setTipRemainingSec(tipReminder.minutes * 60);
  }, [tipReminder.enabled, tipReminder.minutes]);

  useEffect(() => {
    if (!tipReminder.enabled || tipAlertActive) return;
    let remaining = tipRemainingSec > 0 ? tipRemainingSec : tipReminder.minutes * 60;
    const id = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        remaining = tipReminder.minutes * 60;
        setTipRemainingSec(remaining);
        triggerTipRef.current(false);
      } else {
        setTipRemainingSec(remaining);
      }
    }, 1000);
    return () => window.clearInterval(id);
    // Restart interval only when enabled, minutes, or alert dismissal changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipAlertActive, tipReminder.enabled, tipReminder.minutes]);

  useEffect(() => {
    return () => {
      lightTimersRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const updateTipReminder = useCallback((patch: Partial<TipReminderConfig>) => {
    setTipReminder((prev) => ({ ...prev, ...patch }));
  }, []);

  const dismissTipAlert = useCallback(() => {
    setTipAlertActive(false);
    setTipRemainingSec(tipReminder.minutes * 60);
  }, [tipReminder.minutes]);

  const enableTipNotifications = useCallback(async () => {
    const p = await requestBrowserNotifPermission();
    setNotifPerm(p);
    return p;
  }, []);

  const setTargetTemps = useCallback(
    (temps: { nozzle?: number; bed?: number }) => {
      const payload: Record<string, unknown> = {};
      if (temps.nozzle !== undefined) payload.TempTargetNozzle = temps.nozzle;
      if (temps.bed !== undefined) payload.TempTargetHotbed = temps.bed;
      return sendCmd(403, payload);
    },
    [sendCmd]
  );

  const setFanSpeed = useCallback(
    (fans: { model?: number; auxiliary?: number; box?: number }) => {
      const target: Record<string, number> = {};
      if (fans.model !== undefined) target.ModelFan = fans.model;
      if (fans.auxiliary !== undefined) target.AuxiliaryFan = fans.auxiliary;
      if (fans.box !== undefined) target.BoxFan = fans.box;
      return sendCmd(403, { TargetFanSpeed: target });
    },
    [sendCmd]
  );

  const setPrintSpeedPct = useCallback(
    (pct: number) => sendCmd(403, { PrintSpeedPct: pct }),
    [sendCmd]
  );

  const listFiles = useCallback(
    (storage: '/local' | '/usb' = fileStorage) => {
      setFileStorage(storage);
      return sendCmd(258, { Url: storage });
    },
    [fileStorage, sendCmd]
  );

  const deletePrinterFile = useCallback(
    (fullName: string) => {
      const sent = sendCmd(259, { FileList: [fullName], FolderList: [] });
      if (sent) {
        window.setTimeout(() => sendCmd(258, { Url: fileStorage }), 600);
      }
      return sent;
    },
    [fileStorage, sendCmd]
  );

  const startExistingFile = useCallback(
    (filename: string) => {
      if (!canStartPrint(connState === 'connected', status)) return false;
      const sent = sendCmd(
        128,
        buildStartPrintData(filename) as unknown as Record<string, unknown>
      );
      if (sent) setAwaitingStartConfirm(true);
      return sent;
    },
    [connState, sendCmd, status]
  );

  const requestHistory = useCallback(() => sendCmd(320), [sendCmd]);

  const activeCameraUrl = useMemo(() => {
    const base = cameraUrl || defaultVideoUrl;
    if (!base) return null;
    if (cameraUrl && /^https?:\/\//i.test(cameraUrl)) {
      return cameraNonce > 0 ? `${cameraUrl}${cameraUrl.includes('?') ? '&' : '?'}t=${cameraNonce}` : cameraUrl;
    }
    if (cameraUrl && defaultVideoUrl) {
      const origin = new URL(defaultVideoUrl).origin;
      const resolved = `${origin}${cameraUrl.startsWith('/') ? '' : '/'}${cameraUrl}`;
      return cameraNonce > 0 ? `${resolved}${resolved.includes('?') ? '&' : '?'}t=${cameraNonce}` : resolved;
    }
    return cameraNonce > 0 ? `${base}${base.includes('?') ? '&' : '?'}t=${cameraNonce}` : base;
  }, [cameraNonce, cameraUrl, defaultVideoUrl]);

  return {
    env,
    lnaPerm,
    config,
    updateConfig,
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
    logs,
    probing,
    probeResult,
    files,
    fileStorage,
    history,
    cameraEnabled,
    cameraUrl: activeCameraUrl,
    rawCameraUrl: cameraUrl || defaultVideoUrl,
    canStart: canStartPrint(connState === 'connected', status),
    connect,
    disconnect,
    runProbe,
    requestStatus,
    requestAttributes,
    uploadOnly,
    uploadAndStart,
    pausePrint,
    resumePrint,
    stopPrint,
    setCameraStream,
    refreshCameraFrame,
    setLight,
    setTargetTemps,
    setFanSpeed,
    setPrintSpeedPct,
    listFiles,
    deletePrinterFile,
    startExistingFile,
    requestHistory,
    clearLogs,
    tipReminder,
    tipRemainingSec,
    tipAlertActive,
    notifPerm,
    updateTipReminder,
    dismissTipAlert,
    testTipAlert: () => triggerTipCheckNow(true),
    enableTipNotifications,
  };
}
