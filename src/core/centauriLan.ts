import { md5Bytes } from './md5';

export const DEFAULT_PRINTER_IP = '192.168.1.3';
export const UPLOAD_CHUNK_BYTES = 1024 * 1024; // 1 MiB max per Elegoo SDCP spec

export type PrinterConnectionMode = 'direct' | 'bridge';

/** Strictly allowed verified Elegoo Centauri Carbon SDCP v3 commands. */
export type AllowedSdcpCmd =
  | 0
  | 1
  | 128
  | 129
  | 130
  | 131
  | 258
  | 259
  | 320
  | 321
  | 386
  | 403;

export interface StartPrintPayload {
  Filename: string;
  StartLayer: 0;
  Calibration_switch: 0; // MUST always stay 0 (no bed levelling with a pen!)
  PrintPlatformType: 0;
  Tlp_Switch: 0;
  slot_map: [];
}

export interface HardwareControlPayload {
  LightStatus?: { SecondLight: 0 | 1 };
  TempTargetNozzle?: number;
  TempTargetHotbed?: number;
  TargetFanSpeed?: {
    ModelFan?: number;
    AuxiliaryFan?: number;
    BoxFan?: number;
  };
  PrintSpeedPct?: number;
}

export interface SdcpEnvelope {
  Id: string;
  Topic: string;
  Data: {
    Cmd: AllowedSdcpCmd;
    Data: Record<string, unknown> | StartPrintPayload | HardwareControlPayload;
    RequestID: string;
    MainboardID: string;
    TimeStamp: number;
    From: 1;
  };
}

export interface PrinterFanSpeeds {
  model: number | null;
  auxiliary: number | null;
  box: number | null;
}

export interface PrinterStatusSnapshot {
  currentStatusCodes: number[];
  isIdle: boolean;
  isPrinting: boolean;
  isPaused: boolean;
  printInfoStatus: number | null;
  progress: number; // 0..100
  currentTicks: number; // seconds
  totalTicks: number; // seconds
  currentLayer: number | null;
  totalLayer: number | null;
  printSpeedPct: number | null;
  filename: string;
  tempNozzle: number | null;
  tempTargetNozzle: number | null;
  tempHotbed: number | null;
  tempTargetHotbed: number | null;
  tempBox: number | null;
  zOffset: number | null;
  curPosition: string | null;
  secondLightOn: boolean | null;
  fans: PrinterFanSpeeds;
  targetFans: PrinterFanSpeeds;
  updatedAt: number;
}

export interface PrinterAttributesSnapshot {
  name?: string;
  machineName?: string;
  brandName?: string;
  firmwareVersion?: string;
  xyzSize?: string;
  protocolVersion?: string;
  mainboardId?: string;
  mainboardIp?: string;
  macAddress?: string;
  remainingMemory?: number | null;
  usbDiskStatus?: number | null;
  videoStreamConnected?: number | null;
  numLocalClients?: number | null;
  numCloudClients?: number | null;
  capabilities?: string[];
}

export interface PrinterFileEntry {
  name: string;
  type: number; // 0 folder, 1 file (per SDCP)
  size: number;
  createTime: number | null;
  usedSize: number | null;
  totalSize: number | null;
}

export interface PrinterHistoryEntry {
  id: string;
  taskName?: string;
  beginTime?: number | null;
  endTime?: number | null;
  taskStatus?: number | null;
  totalLayers?: number | null;
  currentLayer?: number | null;
  timeTotal?: number | null;
}

export interface ParsedSdcpMessage {
  kind: 'status' | 'response' | 'attributes' | 'other';
  mainboardId: string | null;
  requestId: string | null;
  cmd: number | null;
  ack: number | null;
  status: PrinterStatusSnapshot | null;
  attributes: PrinterAttributesSnapshot | null;
  fileList: PrinterFileEntry[] | null;
  historyIds: string[] | null;
  historyDetails: PrinterHistoryEntry[] | null;
  videoUrl: string | null;
}

export const CURRENT_STATUS_LABELS: Record<number, string> = {
  0: 'جاهزة (Idle)',
  1: 'بترسم حالياً',
  2: 'جاري نقل ملف',
  8: 'جاري فحص الملف',
  9: 'بتعمل Home',
};

export const PRINT_INFO_STATUS_LABELS: Record<number, string> = {
  0: 'جاهزة (Idle)',
  1: 'بتعمل Home',
  5: 'جاري الإيقاف المؤقت',
  6: 'متوقفة مؤقتاً',
  7: 'جاري الإيقاف',
  8: 'متوقفة',
  9: 'اكتملت الرسمة',
  13: 'بترسم',
  14: 'خطأ في الطابعة',
  15: 'معايرة البيد',
  16: 'جاري التسخين',
};

export const ACK_LABELS: Record<number, string> = {
  0: 'تم قبول الأمر',
  1: 'الطابعة مشغولة حالياً',
  2: 'الملف غير موجود على الطابعة',
  3: 'فشل التحقق من MD5',
  4: 'فشل قراءة الملف',
  5: 'صيغة الملف غير صالحة',
  6: 'موديل الطابعة غير مطابق',
};

export function randomHex32(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function extractPrinterHost(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^[a-z]+:\/\//i.test(s)) {
    try {
      return new URL(s).hostname;
    } catch {
      return s;
    }
  }
  // Handle host:port like 192.168.1.3:3030 or 192.168.1.3/path
  const withoutPath = s.split('/')[0];
  return withoutPath.split(':')[0].trim();
}

export function isValidIpv4OrHost(raw: string): boolean {
  const s = extractPrinterHost(raw);
  if (!s) return false;
  // IPv4 literal (preferred for Chrome Local Network Access)
  const ipMatch = s.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipMatch) {
    return ipMatch.slice(1).every((part) => {
      const n = Number(part);
      return n >= 0 && n <= 255;
    });
  }
  // Allow simple LAN hostnames like centauri.local
  return /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+$/.test(s);
}

export function normalizeBridgeBase(raw: string): string | null {
  const s = raw.trim().replace(/\/+$/, '');
  if (!s) return null;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return `${u.protocol}//${u.host}${u.pathname === '/' ? '' : u.pathname}`;
  } catch {
    return null;
  }
}

export function buildPrinterEndpoints(
  mode: PrinterConnectionMode,
  ip: string,
  bridgeUrl: string
): { wsUrl: string; uploadUrl: string; videoUrl: string; host: string } | null {
  if (mode === 'direct') {
    const cleanIp = extractPrinterHost(ip);
    if (!isValidIpv4OrHost(cleanIp)) return null;
    return {
      host: cleanIp,
      wsUrl: `ws://${cleanIp}:3030/websocket`,
      uploadUrl: `http://${cleanIp}:3030/uploadFile/upload`,
      videoUrl: `http://${cleanIp}:3031/video`,
    };
  }
  const base = normalizeBridgeBase(bridgeUrl);
  if (!base) return null;
  const wsBase = base.replace(/^http/i, 'ws');
  return {
    host: new URL(base).hostname,
    wsUrl: `${wsBase}/ws`,
    uploadUrl: `${base}/upload`,
    videoUrl: `${base}/video`,
  };
}

export function safeGCodeFilename(raw?: string): string {
  const fallback = `pen_${Math.floor(Date.now() / 1000)}.gcode`;
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  const base = trimmed
    .replace(/\.gcode$/i, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${base || `pen_${Math.floor(Date.now() / 1000)}`}.gcode`;
}

export function buildStartPrintData(filename: string): StartPrintPayload {
  return {
    Filename: safeGCodeFilename(filename),
    StartLayer: 0,
    Calibration_switch: 0,
    PrintPlatformType: 0,
    Tlp_Switch: 0,
    slot_map: [],
  };
}

function clampInt(val: unknown, min: number, max: number): number | undefined {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function sanitizeHardwareControl(
  raw: Record<string, unknown>
): HardwareControlPayload {
  const out: HardwareControlPayload = {};
  if (raw.LightStatus && typeof raw.LightStatus === 'object') {
    const ls = raw.LightStatus as Record<string, unknown>;
    if ('SecondLight' in ls) {
      out.LightStatus = { SecondLight: ls.SecondLight ? 1 : 0 };
    }
  }
  if ('TempTargetNozzle' in raw) {
    const t = clampInt(raw.TempTargetNozzle, 0, 280);
    if (t !== undefined) out.TempTargetNozzle = t;
  }
  if ('TempTargetHotbed' in raw) {
    const t = clampInt(raw.TempTargetHotbed, 0, 110);
    if (t !== undefined) out.TempTargetHotbed = t;
  }
  if (raw.TargetFanSpeed && typeof raw.TargetFanSpeed === 'object') {
    const fs = raw.TargetFanSpeed as Record<string, unknown>;
    const clean: NonNullable<HardwareControlPayload['TargetFanSpeed']> = {};
    if ('ModelFan' in fs) {
      const v = clampInt(fs.ModelFan, 0, 100);
      if (v !== undefined) clean.ModelFan = v;
    }
    if ('AuxiliaryFan' in fs) {
      const v = clampInt(fs.AuxiliaryFan, 0, 100);
      if (v !== undefined) clean.AuxiliaryFan = v;
    }
    if ('BoxFan' in fs) {
      const v = clampInt(fs.BoxFan, 0, 100);
      if (v !== undefined) clean.BoxFan = v;
    }
    if (Object.keys(clean).length > 0) out.TargetFanSpeed = clean;
  }
  if ('PrintSpeedPct' in raw) {
    const pct = clampInt(raw.PrintSpeedPct, 50, 160);
    if (pct !== undefined) out.PrintSpeedPct = pct;
  }
  return out;
}

export function buildSdcpEnvelope(
  cmd: AllowedSdcpCmd,
  mainboardId: string,
  data: Record<string, unknown> | StartPrintPayload | HardwareControlPayload = {},
  requestId = randomHex32(),
  envelopeId = randomHex32(),
  timeStamp = Math.floor(Date.now() / 1000)
): SdcpEnvelope {
  let safeData: Record<string, unknown> | StartPrintPayload | HardwareControlPayload = {};
  const rec = data as Record<string, unknown>;

  if (cmd === 128) {
    // Guardrail: enforce Calibration_switch: 0 on Cmd 128 even if caller passed something else
    safeData = buildStartPrintData(String(rec.Filename || ''));
  } else if (cmd === 258) {
    const url = typeof rec.Url === 'string' && rec.Url.startsWith('/usb') ? '/usb' : '/local';
    safeData = { Url: url };
  } else if (cmd === 259) {
    const fileList = Array.isArray(rec.FileList)
      ? rec.FileList.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [];
    const folderList = Array.isArray(rec.FolderList)
      ? rec.FolderList.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
      : [];
    safeData = { FileList: fileList, FolderList: folderList };
  } else if (cmd === 321) {
    const ids = Array.isArray(rec.Id)
      ? rec.Id.filter((id): id is string => typeof id === 'string' && id.trim().length > 0).slice(0, 30)
      : [];
    safeData = { Id: ids };
  } else if (cmd === 386) {
    safeData = { Enable: rec.Enable ? 1 : 0 };
  } else if (cmd === 403) {
    safeData = sanitizeHardwareControl(rec);
  }

  return {
    Id: envelopeId,
    Topic: `sdcp/request/${mainboardId}`,
    Data: {
      Cmd: cmd,
      Data: safeData,
      RequestID: requestId,
      MainboardID: mainboardId,
      TimeStamp: timeStamp,
      From: 1,
    },
  };
}

function asNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function parseSdcpMessage(raw: string): ParsedSdcpMessage | null {
  let obj: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    obj = parsed as Record<string, unknown>;
  } catch {
    return null;
  }

  const topic = typeof obj.Topic === 'string' ? obj.Topic : '';
  const topicParts = topic.split('/');
  const topicId = topicParts.length >= 3 && topicParts[2] ? topicParts[2] : null;
  const dataWrap =
    obj.Data && typeof obj.Data === 'object' ? (obj.Data as Record<string, unknown>) : null;
  const innerData =
    dataWrap && dataWrap.Data && typeof dataWrap.Data === 'object'
      ? (dataWrap.Data as Record<string, unknown>)
      : null;

  const mainboardId =
    (typeof obj.MainboardID === 'string' && obj.MainboardID) ||
    (dataWrap && typeof dataWrap.MainboardID === 'string' && dataWrap.MainboardID) ||
    topicId ||
    null;

  const requestId =
    dataWrap && typeof dataWrap.RequestID === 'string' ? dataWrap.RequestID : null;
  const cmd = dataWrap ? asNum(dataWrap.Cmd) : null;
  const ack = innerData ? asNum(innerData.Ack) : null;

  // Status payload can live under obj.Status or innerData.Status or dataWrap.Status
  const statusObj =
    (obj.Status && typeof obj.Status === 'object' ? (obj.Status as Record<string, unknown>) : null) ||
    (dataWrap?.Status && typeof dataWrap.Status === 'object'
      ? (dataWrap.Status as Record<string, unknown>)
      : null) ||
    (innerData?.Status && typeof innerData.Status === 'object'
      ? (innerData.Status as Record<string, unknown>)
      : null);

  let status: PrinterStatusSnapshot | null = null;
  if (statusObj || topic.startsWith('sdcp/status/')) {
    const st = statusObj || (dataWrap as Record<string, unknown>) || {};
    const rawCurrent = st.CurrentStatus;
    let currentStatusCodes: number[] = [];
    if (Array.isArray(rawCurrent)) {
      currentStatusCodes = rawCurrent
        .map((x) => asNum(x))
        .filter((x): x is number => x !== null);
    } else {
      const single = asNum(rawCurrent);
      if (single !== null) currentStatusCodes = [single];
    }

    const printInfo =
      st.PrintInfo && typeof st.PrintInfo === 'object'
        ? (st.PrintInfo as Record<string, unknown>)
        : {};
    const printInfoStatus = asNum(printInfo.Status);
    const isIdle =
      currentStatusCodes.length > 0
        ? currentStatusCodes.every((c) => c === 0)
        : printInfoStatus === 0;
    const isPrinting =
      currentStatusCodes.includes(1) || printInfoStatus === 13;
    const isPaused = printInfoStatus === 5 || printInfoStatus === 6;

    const curFanObj =
      st.CurrentFanSpeed && typeof st.CurrentFanSpeed === 'object'
        ? (st.CurrentFanSpeed as Record<string, unknown>)
        : {};
    const tgtFanObj =
      st.TargetFanSpeed && typeof st.TargetFanSpeed === 'object'
        ? (st.TargetFanSpeed as Record<string, unknown>)
        : {};
    const lightObj =
      st.LightStatus && typeof st.LightStatus === 'object'
        ? (st.LightStatus as Record<string, unknown>)
        : null;

    let secondLightOn: boolean | null = null;
    if (lightObj && 'SecondLight' in lightObj) {
      const val = asNum(lightObj.SecondLight);
      if (val !== null) secondLightOn = val > 0;
    }

    const posStr =
      typeof st.CurrenCoord === 'string' && st.CurrenCoord.trim()
        ? st.CurrenCoord.trim()
        : typeof st.CurrentCoord === 'string' && st.CurrentCoord.trim()
          ? st.CurrentCoord.trim()
          : null;

    status = {
      currentStatusCodes,
      isIdle,
      isPrinting,
      isPaused,
      printInfoStatus,
      progress: Math.max(0, Math.min(100, asNum(printInfo.Progress) ?? 0)),
      currentTicks: Math.max(0, asNum(printInfo.CurrentTicks) ?? 0),
      totalTicks: Math.max(0, asNum(printInfo.TotalTicks) ?? 0),
      currentLayer: asNum(printInfo.CurrentLayer),
      totalLayer: asNum(printInfo.TotalLayer),
      printSpeedPct: asNum(printInfo.PrintSpeedPct),
      filename: typeof printInfo.Filename === 'string' ? printInfo.Filename : '',
      tempNozzle: asNum(st.TempOfNozzle),
      tempTargetNozzle: asNum(st.TempTargetNozzle),
      tempHotbed: asNum(st.TempOfHotbed),
      tempTargetHotbed: asNum(st.TempTargetHotbed),
      tempBox: asNum(st.TempOfBox),
      zOffset: asNum(st.ZOffset),
      curPosition: posStr,
      secondLightOn,
      fans: {
        model: asNum(curFanObj.ModelFan),
        auxiliary: asNum(curFanObj.AuxiliaryFan),
        box: asNum(curFanObj.BoxFan),
      },
      targetFans: {
        model: asNum(tgtFanObj.ModelFan),
        auxiliary: asNum(tgtFanObj.AuxiliaryFan),
        box: asNum(tgtFanObj.BoxFan),
      },
      updatedAt: Date.now(),
    };
  }

  let attributes: PrinterAttributesSnapshot | null = null;
  const attrsObj =
    (obj.Attributes && typeof obj.Attributes === 'object'
      ? (obj.Attributes as Record<string, unknown>)
      : null) ||
    (dataWrap?.Attributes && typeof dataWrap.Attributes === 'object'
      ? (dataWrap.Attributes as Record<string, unknown>)
      : null) ||
    (topic.startsWith('sdcp/attributes/') && dataWrap ? dataWrap : null) ||
    (cmd === 1 && innerData ? innerData : null);

  if (
    attrsObj &&
    ('Name' in attrsObj ||
      'MachineName' in attrsObj ||
      'FirmwareVersion' in attrsObj ||
      'MainboardIP' in attrsObj)
  ) {
    const rawCaps = attrsObj.Capabilities;
    attributes = {
      name: typeof attrsObj.Name === 'string' ? attrsObj.Name : undefined,
      machineName: typeof attrsObj.MachineName === 'string' ? attrsObj.MachineName : undefined,
      brandName: typeof attrsObj.BrandName === 'string' ? attrsObj.BrandName : undefined,
      firmwareVersion:
        typeof attrsObj.FirmwareVersion === 'string' ? attrsObj.FirmwareVersion : undefined,
      xyzSize: typeof attrsObj.XYZsize === 'string' ? attrsObj.XYZsize : undefined,
      protocolVersion:
        typeof attrsObj.ProtocolVersion === 'string' ? attrsObj.ProtocolVersion : undefined,
      mainboardId: mainboardId || undefined,
      mainboardIp:
        typeof attrsObj.MainboardIP === 'string' ? attrsObj.MainboardIP : undefined,
      macAddress:
        typeof attrsObj.MainboardMAC === 'string' ? attrsObj.MainboardMAC : undefined,
      remainingMemory: asNum(attrsObj.RemainingMemory),
      usbDiskStatus: asNum(attrsObj.UsbDiskStatus),
      videoStreamConnected: asNum(attrsObj.NumberOfVideoStreamConnected),
      numLocalClients: asNum(attrsObj.NumberOfLocalSDCPServicesConnected),
      numCloudClients: asNum(attrsObj.NumberOfCloudSDCPServicesConnected),
      capabilities: Array.isArray(rawCaps)
        ? rawCaps.filter((c): c is string => typeof c === 'string')
        : undefined,
    };
  }

  let fileList: PrinterFileEntry[] | null = null;
  if (cmd === 258 && innerData && Array.isArray(innerData.FileList)) {
    fileList = innerData.FileList.filter(
      (x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object'
    ).map((f) => ({
      name: typeof f.name === 'string' ? f.name : '',
      type: asNum(f.type) ?? 1,
      size: asNum(f.size) ?? 0,
      createTime: asNum(f.CreateTime),
      usedSize: asNum(f.usedSize),
      totalSize: asNum(f.totalSize),
    })).filter((f) => f.name.length > 0);
  }

  let historyIds: string[] | null = null;
  if (cmd === 320 && innerData && Array.isArray(innerData.HistoryData)) {
    historyIds = innerData.HistoryData.filter(
      (x): x is string => typeof x === 'string' && x.length > 0
    );
  }

  let historyDetails: PrinterHistoryEntry[] | null = null;
  if (cmd === 321 && innerData && Array.isArray(innerData.HistoryDetailList)) {
    historyDetails = innerData.HistoryDetailList.filter(
      (x): x is Record<string, unknown> => Boolean(x) && typeof x === 'object'
    ).map((h) => ({
      id: typeof h.TaskId === 'string' ? h.TaskId : typeof h.Id === 'string' ? h.Id : '',
      taskName: typeof h.TaskName === 'string' ? h.TaskName : undefined,
      beginTime: asNum(h.BeginTime),
      endTime: asNum(h.EndTime),
      taskStatus: asNum(h.TaskStatus),
      totalLayers: asNum(h.TotalLayer),
      currentLayer: asNum(h.CurrentLayer),
      timeTotal: asNum(h.TaskTime),
    })).filter((h) => h.id.length > 0 || Boolean(h.taskName));
  }

  let videoUrl: string | null = null;
  if (cmd === 386 && innerData && typeof innerData.VideoUrl === 'string' && innerData.VideoUrl.trim()) {
    videoUrl = innerData.VideoUrl.trim();
  }

  const kind: ParsedSdcpMessage['kind'] = topic.startsWith('sdcp/status/') || status
    ? 'status'
    : topic.startsWith('sdcp/attributes/') || attributes
      ? 'attributes'
      : topic.startsWith('sdcp/response/') || ack !== null
        ? 'response'
        : 'other';

  return {
    kind,
    mainboardId,
    requestId,
    cmd,
    ack,
    status,
    attributes,
    fileList,
    historyIds,
    historyDetails,
    videoUrl,
  };
}

export function canStartPrint(
  connected: boolean,
  status: PrinterStatusSnapshot | null
): boolean {
  return connected && status !== null && status.isIdle;
}

export function describeStatus(status: PrinterStatusSnapshot | null): string {
  if (!status) return 'في انتظار الحالة…';
  if (status.printInfoStatus !== null && status.printInfoStatus !== 0) {
    return PRINT_INFO_STATUS_LABELS[status.printInfoStatus] || `حالة ${status.printInfoStatus}`;
  }
  if (status.currentStatusCodes.length > 0) {
    return status.currentStatusCodes
      .map((c) => CURRENT_STATUS_LABELS[c] || `كود ${c}`)
      .join(' · ');
  }
  return 'جاهزة (Idle)';
}

export function formatTicks(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface UploadResult {
  ok: boolean;
  opaque: boolean;
  md5: string;
  filename: string;
  chunks: number;
  message: string;
}

type LocalNetworkFetchInit = RequestInit & { targetAddressSpace?: 'local' };

export async function uploadGCodeToPrinter(
  uploadUrl: string,
  filename: string,
  gcodeText: string,
  onProgress?: (pct: number, chunkIndex: number, totalChunks: number) => void
): Promise<UploadResult> {
  const cleanName = safeGCodeFilename(filename);
  const bytes = new TextEncoder().encode(gcodeText);
  const totalSize = bytes.length;
  const fileMd5 = md5Bytes(bytes);
  const uuid = randomHex32();
  const totalChunks = Math.max(1, Math.ceil(totalSize / UPLOAD_CHUNK_BYTES));
  let useNoCors = false;

  for (let i = 0; i < totalChunks; i++) {
    const offset = i * UPLOAD_CHUNK_BYTES;
    const end = Math.min(totalSize, offset + UPLOAD_CHUNK_BYTES);
    const slice = bytes.slice(offset, end);

    const buildForm = () => {
      const form = new FormData();
      form.append('S-File-MD5', fileMd5);
      form.append('Check', '1');
      form.append('Offset', String(offset));
      form.append('Uuid', uuid);
      form.append('TotalSize', String(totalSize));
      form.append('File', new Blob([slice], { type: 'application/octet-stream' }), cleanName);
      return form;
    };

    const doPost = async (mode: 'cors' | 'no-cors'): Promise<Response> => {
      const init: LocalNetworkFetchInit = {
        method: 'POST',
        body: buildForm(),
        mode,
        targetAddressSpace: 'local',
      };
      return fetch(uploadUrl, init);
    };

    let res: Response;
    if (!useNoCors) {
      try {
        res = await doPost('cors');
      } catch {
        // Fallback per guide Section 1: try no-cors once if printer lacks CORS headers
        useNoCors = true;
        res = await doPost('no-cors');
      }
    } else {
      res = await doPost('no-cors');
    }

    if (!useNoCors) {
      if (!res.ok) {
        return {
          ok: false,
          opaque: false,
          md5: fileMd5,
          filename: cleanName,
          chunks: totalChunks,
          message: `فشل الرفع في الجزء ${i + 1}/${totalChunks} (HTTP ${res.status}).`,
        };
      }
      try {
        const json = (await res.json()) as { code?: string; messages?: unknown };
        if (json && typeof json.code === 'string' && json.code !== '000000') {
          return {
            ok: false,
            opaque: false,
            md5: fileMd5,
            filename: cleanName,
            chunks: totalChunks,
            message: `الطابعة رفضت الملف (كود: ${json.code}).`,
          };
        }
      } catch {
        // Non-JSON 200 OK body accepted as readable success
      }
    }

    onProgress?.(Math.round(((i + 1) / totalChunks) * 100), i + 1, totalChunks);
  }

  return {
    ok: true,
    opaque: useNoCors,
    md5: fileMd5,
    filename: cleanName,
    chunks: totalChunks,
    message: useNoCors
      ? `تم إرسال ${cleanName} (الرد مخفي بسبب CORS — راجع وجوده على شاشة الطابعة).`
      : `تم رفع ${cleanName} بنجاح (${totalChunks} جزء).`,
  };
}

export interface HttpProbeResult {
  webPortOk: boolean;
  apiPortOk: boolean;
  elapsedMs: number;
}

export async function probePrinterHttp(rawIp: string): Promise<HttpProbeResult> {
  const host = extractPrinterHost(rawIp);
  const start = Date.now();
  const tryUrl = async (url: string): Promise<boolean> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    try {
      const init: LocalNetworkFetchInit = {
        method: 'GET',
        mode: 'no-cors',
        targetAddressSpace: 'local',
        signal: ctrl.signal,
      };
      await fetch(url, init);
      return true;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  };
  const [webPortOk, apiPortOk] = await Promise.all([
    tryUrl(`http://${host}/`),
    tryUrl(`http://${host}:3030/`),
  ]);
  return { webPortOk, apiPortOk, elapsedMs: Date.now() - start };
}
