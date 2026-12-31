import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShapeLines,
  computeDrawingStats,
  generateCustomPressElement,
  generateShadeStrip,
  hatchLoops,
  isClosed,
  isInside,
  march,
  normalizeLines,
  optimizePaths,
  rdp,
} from './geometry';
import {
  FAN_GUARD_INTERVAL_SEC,
  buildCalibrationPaths,
  buildCustomPressTestSpec,
  generateGCode,
  isPointOutOfBounds,
  validateSettings,
} from './gcode';
import { PLOT_FONTS, suggestFontForText } from './fonts';
import { isPureVectorText, renderSingleLineVectorLines } from './singleLineFonts';
import { skeletonizeBinary, traceSkeletonToPolylines, wrapTextLines } from './textSkeleton';
import { md5Text } from './md5';
import {
  buildPrinterEndpoints,
  buildSdcpEnvelope,
  buildStartPrintData,
  canStartPrint,
  extractPrinterHost,
  parseSdcpMessage,
  safeGCodeFilename,
} from './centauriLan';
import { explainConnectionFailure, type LanEnvironmentInfo } from './lanDiagnostics';
import {
  CONV_CONTROLS,
  DEFAULT_CONV_PARAMS,
  GRAY_PRESET,
  clampAndSnap,
  convertRgbaToPaths,
  verticalPointerToValue,
} from './imageConvert';
import {
  createInitialProfiles,
  createProfile,
  DEFAULT_SETTINGS,
  deleteProfile,
  duplicateProfile,
  getProfileTipClearance,
  hasSettingChanges,
  pickSettingsPatch,
  readLegacySettingsFromStorage,
  renameProfile,
  sanitizeImportedProfiles,
  updateProfileSetting,
} from './profiles';
import type { LinePath, PlotElement, PlotSettings } from '../types/plotter';

const calibratedSettings = (): PlotSettings => ({
  ...DEFAULT_SETTINGS,
  tip: '4.5',
  oy: '-25',
  ox: '1.5',
  press: '0.9',
  pl: '0.4',
  phv: '1.5',
  hop: '2.5',
  th: '1.1',
  temp: '170',
  vd: '50',
  vt: '200',
});

test('profiles: initial, create, duplicate, rename, update, delete guard', () => {
  const initial = createInitialProfiles({ tip: '3.2', oy: '-22' }, 1000);
  assert.equal(initial.length, 2);
  assert.equal(initial[0].settings.tip, '3.2');
  assert.equal(initial[0].settings.oy, '-22');

  // Built-in detailed HB pencil profile inherits calibrated offsets and uses slower draw speed
  const pencil = initial[1];
  assert.equal(pencil.id, 'default-pencil-hb');
  assert.equal(pencil.settings.tip, '3.2');
  assert.equal(pencil.settings.oy, '-22');
  assert.ok(Number(pencil.settings.vd) < Number(initial[0].settings.vd));

  // Delete guard + update setting
  const delSingle = deleteProfile([initial[0]], initial[0].id);
  assert.equal(delSingle.removed, false);
  assert.equal(delSingle.profiles.length, 1);

  // Create third profile
  const marker = createProfile('فلوماستر 1.0', { ...initial[0].settings, pen: '1' }, '#B91C1C', 'ورق كرتون', 2000);
  let list = [...initial, marker];
  list = updateProfileSetting(list, marker.id, 'press', '1.2', 2001);
  assert.equal(list[2].settings.press, '1.2');
  assert.equal(list[0].settings.press, '0.8'); // Original unchanged

  // Duplicate
  const dup = duplicateProfile(marker, 3000);
  assert.ok(dup.name.includes('نسخة'));
  assert.equal(dup.settings.pen, '1');
  list = [...list, dup];

  // Rename
  list = renameProfile(list, dup.id, 'جاف 0.7', '#0F766E', 'دفتري', 3001);
  assert.equal(list[3].name, 'جاف 0.7');
  assert.equal(list[3].description, 'دفتري');

  // Delete succeeds when >1 profile exists
  const delOk = deleteProfile(list, dup.id);
  assert.equal(delOk.removed, true);
  assert.equal(delOk.profiles.length, 3);
});

test('profiles: legacy pp2_* migration and JSON import sanitization', () => {
  const store: Record<string, string> = { pp2_tip: '5.1', pp2_oy: '-24.5', pp2_vd: '60' };
  const legacy = readLegacySettingsFromStorage((k) => store[k] ?? null);
  assert.deepEqual(legacy, { tip: '5.1', oy: '-24.5', vd: '60' });

  const imported = sanitizeImportedProfiles({
    profiles: [
      { name: 'قلم رصاص', color: '#111111', settings: { pen: '1.1', press: '0.8' } },
      { name: '   ' }, // invalid empty name filtered out
    ],
  });
  assert.ok(imported);
  assert.equal(imported.length, 1);
  assert.equal(imported[0].settings.pen, '1.1');
  assert.equal(imported[0].settings.bw, '256'); // Default filled
});

test('geometry: shapes, closure, point-in-polygon, hatching, rdp', () => {
  const frame = buildShapeLines('frame', 80, 60, 5, 6, 4);
  assert.equal(frame.length, 2); // Outer + double inner frame
  assert.equal(isClosed(frame[0]), true);
  assert.equal(isInside([0, 0], frame[0]), true);
  assert.equal(isInside([60, 0], frame[0]), false);

  const hatched = hatchLoops([frame[0]], 4, 0, 0.5, 'lines');
  assert.ok(hatched.length >= 10);

  const simplified = rdp(
    [
      [0, 0],
      [5, 0.01],
      [10, 0],
    ],
    0.5
  );
  assert.equal(simplified.length, 2);

  const grid = buildShapeLines('grid', 40, 40, 0, 4, 0);
  assert.equal(grid.length, 10); // 5 horizontal + 5 vertical

  const star = buildShapeLines('star', 40, 40, 0, 5, 0);
  assert.equal(star.length, 1);
  assert.equal(star[0].length, 11);
});

test('geometry: marching squares and image conversion pipeline', () => {
  const W = 40;
  const H = 40;
  const contours = march(W, H, (i, j) => i >= 10 && i <= 30 && j >= 10 && j <= 30);
  assert.ok(contours.length >= 1);

  const rgba = new Uint8ClampedArray(W * H * 4);
  rgba.fill(255);
  for (let j = 10; j <= 30; j++) {
    for (let i = 10; i <= 30; i++) {
      const idx = (j * W + i) * 4;
      rgba[idx] = 0;
      rgba[idx + 1] = 0;
      rgba[idx + 2] = 0;
      rgba[idx + 3] = 255;
    }
  }
  const res = convertRgbaToPaths(rgba, W, H, { ...DEFAULT_CONV_PARAMS(), mode: 'outline', mn: 0 }, 50);
  assert.ok(res.lineCount >= 1);
  assert.equal(res.warning, '');

  const dotsRes = convertRgbaToPaths(rgba, W, H, { ...DEFAULT_CONV_PARAMS(), mode: 'dots', sp: 2 }, 50);
  assert.ok(dotsRes.lineCount > 0);

  // Grayscale preset enables progressive pressure, strong contrast, tight spacing, and solid black boost
  assert.equal(GRAY_PRESET.pg, 1);
  assert.equal(GRAY_PRESET.blk, true);
  assert.ok((GRAY_PRESET.sp ?? 9) <= 1.0);
  assert.ok((GRAY_PRESET.ct ?? 0) >= 40);

  // Horizontal gradient (pure white on left -> pure black on right)
  const gradRgba = new Uint8ClampedArray(60 * 30 * 4);
  for (let j = 0; j < 30; j++) {
    for (let i = 0; i < 60; i++) {
      const v = Math.round(255 * (1 - i / 59));
      const idx = (j * 60 + i) * 4;
      gradRgba[idx] = v;
      gradRgba[idx + 1] = v;
      gradRgba[idx + 2] = v;
      gradRgba[idx + 3] = 255;
    }
  }
  const grayRes = convertRgbaToPaths(
    gradRgba,
    60,
    30,
    { ...DEFAULT_CONV_PARAMS(), ...GRAY_PRESET, mode: 'gray', sp: 1.5, mn: 0, blk: true },
    80
  );
  assert.ok(grayRes.tone && grayRes.tone.length === grayRes.base.length);
  assert.ok(grayRes.prT && grayRes.prT.length === grayRes.base.length);
  assert.ok(grayRes.tone.includes(1), 'gray gradient should emit light tone');
  assert.ok(grayRes.tone.includes(2), 'gray gradient should emit medium tone');
  assert.ok(grayRes.tone.includes(3), 'gray gradient should emit heavy tone');
  assert.ok(grayRes.prT.some((v) => v === 0), 'lightest layer starts at 0.0');
  assert.ok(grayRes.prT.some((v) => v === 1), 'black core reaches full 1.0');
  assert.ok(new Set(grayRes.prT).size >= 5, '5-layer gray gradient must emit >= 5 distinct pressure steps');

  // Black boost emits significantly more strokes in the dark core than blk=false
  const flatGrayRes = convertRgbaToPaths(
    gradRgba,
    60,
    30,
    { ...DEFAULT_CONV_PARAMS(), ...GRAY_PRESET, mode: 'gray', sp: 1.5, mn: 0, blk: false },
    80
  );
  assert.ok(grayRes.lineCount > flatGrayRes.lineCount, 'blk=true must add dense black burnish passes');

  // Continuous prT pressure interpolation scales smoothly from pl to phv (up to 6mm safe limit)
  const highPressSettings: PlotSettings = {
    ...calibratedSettings(),
    tip: '6.0',
    pl: '0.2',
    press: '1.5',
    phv: '3.2',
    hop: '4.0',
  };
  assert.deepEqual(validateSettings(highPressSettings, true), []);
  const elGray: PlotElement = {
    id: 'gray_t',
    name: 'gray',
    base: grayRes.base,
    tone: grayRes.tone,
    prT: grayRes.prT,
    x: 128,
    y: 128,
    w: 80,
    rot: 0,
    m: 1,
    fill: false,
    wt: 2,
    passes: 1,
  };
  const optimizedGray = optimizePaths([elGray], highPressSettings);
  const prs = optimizedGray.map((l) => Number((l.pr ?? 0).toFixed(2)));
  assert.ok(prs.includes(0.2), 'lightest stroke hits pl=0.2');
  assert.ok(prs.includes(3.2), 'black core stroke hits phv=3.2 (> 3.0 old cap!)');
  assert.ok(new Set(prs).size >= 5, 'G-code receives >= 5 distinct Z pressure depths');
});

test('gcode: validation catches missing tip, positive oy, and unsafe nozzle clearance', () => {
  const missing = validateSettings(DEFAULT_SETTINGS, true);
  assert.ok(missing.length > 0);

  const posOy = validateSettings({ ...calibratedSettings(), oy: '12' }, true);
  assert.ok(posOy.some((m) => m.includes('offset Y')));

  const lowTip = validateSettings({ ...calibratedSettings(), tip: '1.0', press: '0.9' }, true);
  assert.ok(lowTip.length > 0);

  const valid = validateSettings(calibratedSettings(), true);
  assert.deepEqual(valid, []);
});

test('gcode: respects Centauri Carbon red purge zone and emits valid header/footer', () => {
  const s = calibratedSettings();
  // Point lands in purge chute (nx > 246 && ny < 20)
  assert.equal(isPointOutOfBounds(250, 5, 0, 0, 256, 256), true);
  assert.equal(isPointOutOfBounds(128, 128, 0, 0, 256, 256), false);

  const cross = buildCalibrationPaths('cross', s);
  assert.equal(cross.lines.length, 2);
  const out = generateGCode(cross.lines, cross.ox, cross.oy, s);
  assert.ok(out.gcode);
  assert.ok(out.gcode.includes('; filament_type = ABS'));
  assert.ok(out.gcode.includes('M106 P3 S0'));
  assert.ok(out.gcode.includes('G28'));
  assert.ok(out.gcode.includes('M104 S170'));
  assert.ok(out.gcode.includes('M84'));

  const badOut = generateGCode([[[250, 5], [254, 10]]], 0, 0, s);
  assert.equal(badOut.gcode, null);
  assert.ok(badOut.error?.includes('الحمرا'));
});

test('geometry: shade strip and path optimizer compute stats accurately', () => {
  const s = calibratedSettings();
  const { element } = generateShadeStrip(
    { n: 4, sz: 12, ly: 3, sp: 1.5, pn: 0.5, pr: 0.4, pr2: 0.9, rp: 1, an: 45, sameAngle: false },
    s
  );
  assert.ok(element.base.length > 10);
  const optimized = optimizePaths([element], s);
  assert.ok(optimized.length > 10);
  const stats = computeDrawingStats([element], s);
  assert.ok(stats.drawLenMm > 0);
  assert.ok(stats.estMinutes >= 1);

  const box = normalizeLines(buildShapeLines('frame', 50, 50, 0, 4, 0));
  const el: PlotElement = {
    id: 'test1',
    name: 'box',
    base: box.base,
    x: 128,
    y: 100,
    w: 50,
    rot: 0,
    m: 1,
    fill: false,
    wt: 2,
    passes: 1,
  };
  assert.equal(optimizePaths([el], s).length, 1);
});

test('sliders: exact step snapping, decimal safety, and vertical drag mapping', () => {
  // Left order slider: 1% step (10 units on 0..1000)
  assert.equal(verticalPointerToValue(100, 100, 200, 0, 1000, 10), 1000);
  assert.equal(verticalPointerToValue(300, 100, 200, 0, 1000, 10), 0);
  assert.equal(verticalPointerToValue(200, 100, 200, 0, 1000, 10), 500);
  assert.equal(verticalPointerToValue(102, 100, 200, 0, 1000, 10), 990);

  // Float precision for sp (0.1 step) and mn (0.5 step)
  assert.equal(clampAndSnap(1.1 + 0.2, 0.5, 6, 0.1), 1.3);
  assert.equal(clampAndSnap(0.5 + 0.5, 0, 8, 0.5), 1);
  assert.equal(clampAndSnap(99, 0, 6, 1), 6);
  assert.equal(clampAndSnap(-5, 0, 6, 1), 0);

  // Every control has a reasonable positive step within its range
  for (const c of CONV_CONTROLS) {
    assert.ok(c.step > 0, `${c.key} step must be positive`);
    assert.ok(c.step <= c.max - c.min, `${c.key} step must fit range`);
    assert.equal(clampAndSnap(c.min + c.step, c.min, c.max, c.step), Number((c.min + c.step).toFixed(2)));
  }
});

test('gcode: generates clean continuous paths without mid-print pause commands', () => {
  const s = calibratedSettings();
  const strokes = [
    [[50, 80], [110, 80]],
    [[50, 90], [110, 90]],
    [[50, 100], [110, 100]],
  ] as [number, number][][];
  const res = generateGCode(strokes, 1.5, -25, s);
  assert.ok(res.gcode);
  assert.ok(!res.gcode.includes('AUTO_PAUSE'));
  assert.ok(!res.gcode.includes('SAFE_PARK_CENTER'));
  assert.ok(!res.gcode.includes('M600'));
  assert.ok(!res.gcode.includes('M25'));
  assert.ok(res.gcode.includes('G4 P25000')); // keeps initial pen-mount wait only
});

test('fonts: offline catalog has unique Arabic & English styles and smart language suggestion', () => {
  assert.ok(PLOT_FONTS.length >= 30);
  const ids = new Set(PLOT_FONTS.map((f) => f.id));
  assert.equal(ids.size, PLOT_FONTS.length);
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'ar' && f.category === 'ballpoint'));
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'ar' && f.category === 'ruqaa'));
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'ar' && f.category === 'naskh'));
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'en' && f.category === 'ballpoint' && f.vectorSingleLine));
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'en' && f.category === 'gift'));
  assert.ok(PLOT_FONTS.some((f) => f.lang === 'en' && f.category === 'hand'));
  assert.equal(suggestFontForText('Hello Gift', 'aref-ruqaa'), 'ballpoint-print');
  assert.equal(suggestFontForText('أهلاً بك', 'caveat'), 'tajawal');
});

test('lan: RFC 1321 MD5 vectors match exactly', () => {
  assert.equal(md5Text(''), 'd41d8cd98f00b204e9800998ecf8427e');
  assert.equal(md5Text('abc'), '900150983cd24fb0d6963f7d28e17f72');
  assert.equal(md5Text('message digest'), 'f96b697d7cb7938d525a2f31aaf161d0');
});

test('lan: SDCP envelope enforces Calibration_switch=0, safe endpoints, and idle guard', () => {
  // Endpoints (including pasted browser URLs and MJPEG videoUrl)
  assert.deepEqual(buildPrinterEndpoints('direct', '192.168.1.3', ''), {
    host: '192.168.1.3',
    wsUrl: 'ws://192.168.1.3:3030/websocket',
    uploadUrl: 'http://192.168.1.3:3030/uploadFile/upload',
    videoUrl: 'http://192.168.1.3:3031/video',
  });
  assert.deepEqual(buildPrinterEndpoints('direct', 'http://192.168.1.3/', ''), {
    host: '192.168.1.3',
    wsUrl: 'ws://192.168.1.3:3030/websocket',
    uploadUrl: 'http://192.168.1.3:3030/uploadFile/upload',
    videoUrl: 'http://192.168.1.3:3031/video',
  });
  assert.equal(buildPrinterEndpoints('direct', 'not valid!', ''), null);
  assert.deepEqual(buildPrinterEndpoints('bridge', '', 'http://192.168.1.10:8080/'), {
    host: '192.168.1.10',
    wsUrl: 'ws://192.168.1.10:8080/ws',
    uploadUrl: 'http://192.168.1.10:8080/upload',
    videoUrl: 'http://192.168.1.10:8080/video',
  });

  // Start print payload enforces all 6 fields and Calibration_switch = 0
  const startData = buildStartPrintData('my drawing!!.gcode');
  assert.equal(startData.Filename, 'my_drawing.gcode');
  assert.equal(startData.Calibration_switch, 0);
  assert.equal(startData.StartLayer, 0);
  assert.equal(startData.PrintPlatformType, 0);
  assert.equal(startData.Tlp_Switch, 0);
  assert.deepEqual(startData.slot_map, []);

  // Even if caller passes Calibration_switch: 1, buildSdcpEnvelope overrides to 0
  const env = buildSdcpEnvelope(
    128,
    'MB123',
    { Filename: 'test.gcode', Calibration_switch: 1 } as unknown as Record<string, unknown>,
    'req1',
    'env1',
    100
  );
  assert.equal(env.Topic, 'sdcp/request/MB123');
  assert.equal((env.Data.Data as { Calibration_switch: number }).Calibration_switch, 0);

  // Parse status with CurrentStatus array and verify idle guard
  const statusMsg = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/status/MB_REAL',
      Status: {
        CurrentStatus: [0],
        TempOfNozzle: 28.5,
        TempOfHotbed: 24.0,
        PrintInfo: { Status: 0, Progress: 0, CurrentTicks: 0, TotalTicks: 0, Filename: '' },
      },
    })
  );
  assert.ok(statusMsg?.status);
  assert.equal(statusMsg.mainboardId, 'MB_REAL');
  assert.equal(statusMsg.status.isIdle, true);
  assert.equal(canStartPrint(true, statusMsg.status), true);
  assert.equal(canStartPrint(false, statusMsg.status), false);

  // Non-idle printing status blocks start
  const printingMsg = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/status/MB_REAL',
      Status: {
        CurrentStatus: 1,
        PrintInfo: { Status: 13, Progress: 42, CurrentTicks: 120, TotalTicks: 300, Filename: 'pen_1.gcode' },
      },
    })
  );
  assert.equal(printingMsg?.status?.isPrinting, true);
  assert.equal(canStartPrint(true, printingMsg?.status || null), false);

  // Filename sanitizer
  assert.equal(safeGCodeFilename('pen test#1.gcode'), 'pen_test_1.gcode');
});

test('lan diagnostics: extracts host from pasted URLs and explains connection blocks accurately', () => {
  assert.equal(extractPrinterHost('192.168.1.3'), '192.168.1.3');
  assert.equal(extractPrinterHost('http://192.168.1.3/'), '192.168.1.3');
  assert.equal(extractPrinterHost('http://192.168.1.3:3030/uploadFile/upload'), '192.168.1.3');
  assert.equal(extractPrinterHost('ws://192.168.1.3:3030/websocket'), '192.168.1.3');
  assert.equal(extractPrinterHost('192.168.1.3:80'), '192.168.1.3');

  const baseEnv: LanEnvironmentInfo = {
    inIframe: false,
    protocol: 'https:',
    isLocalhost: false,
    isSecureContext: true,
    isChrome: true,
    isIOS: false,
    pageUrl: 'https://example.app/',
  };

  assert.ok(explainConnectionFailure({ ...baseEnv, inIframe: true }, 'prompt', 1006, '192.168.1.3').includes('iframe'));
  assert.ok(explainConnectionFailure(baseEnv, 'denied', 1006, '192.168.1.3').includes('Local Network Access'));
  assert.ok(explainConnectionFailure({ ...baseEnv, protocol: 'http:' }, 'prompt', 1006, '192.168.1.3').includes('HTTP'));
  assert.ok(explainConnectionFailure({ ...baseEnv, isIOS: true }, 'unsupported', 1006, '192.168.1.3').includes('iOS'));
  assert.ok(explainConnectionFailure({ ...baseEnv, isChrome: false }, 'unsupported', 1006, '192.168.1.3').includes('Chrome'));
  assert.ok(explainConnectionFailure(baseEnv, 'granted', 1006, '192.168.1.3').includes('192.168.1.3:3030'));
});

test('lan v3: hardware control clamping, camera, file list, and history parsing', () => {
  // Cmd 403 clamps temperatures, fans, and print speed strictly
  const hw = buildSdcpEnvelope(
    403,
    'MB1',
    {
      LightStatus: { SecondLight: 1 },
      TempTargetNozzle: 999,
      TempTargetHotbed: -20,
      TargetFanSpeed: { ModelFan: 150, AuxiliaryFan: -5, BoxFan: 75 },
      PrintSpeedPct: 300,
    },
    'r1',
    'e1',
    10
  );
  assert.deepEqual(hw.Data.Data, {
    LightStatus: { SecondLight: 1 },
    TempTargetNozzle: 280,
    TempTargetHotbed: 0,
    TargetFanSpeed: { ModelFan: 100, AuxiliaryFan: 0, BoxFan: 75 },
    PrintSpeedPct: 160,
  });

  // Cmd 386 camera enable
  const camEnv = buildSdcpEnvelope(386, 'MB1', { Enable: 1 }, 'r2', 'e2', 11);
  assert.deepEqual(camEnv.Data.Data, { Enable: 1 });

  // Cmd 258 file list request & response parsing
  const listEnv = buildSdcpEnvelope(258, 'MB1', { Url: '/usb' }, 'r3', 'e3', 12);
  assert.deepEqual(listEnv.Data.Data, { Url: '/usb' });
  const listParsed = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/response/MB1',
      Data: {
        Cmd: 258,
        Data: {
          FileList: [{ name: '/local/pen_1.gcode', type: 1, size: 4096 }],
        },
      },
    })
  );
  assert.equal(listParsed?.fileList?.length, 1);
  assert.equal(listParsed?.fileList?.[0].name, '/local/pen_1.gcode');

  // Cmd 320/321 history parsing
  const hIds = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/response/MB1',
      Data: { Cmd: 320, Data: { HistoryData: ['t1', 't2'] } },
    })
  );
  assert.deepEqual(hIds?.historyIds, ['t1', 't2']);

  const hDetail = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/response/MB1',
      Data: {
        Cmd: 321,
        Data: {
          HistoryDetailList: [
            { TaskId: 't1', TaskName: 'square.gcode', TaskStatus: 1, TaskTime: 185 },
          ],
        },
      },
    })
  );
  assert.equal(hDetail?.historyDetails?.[0].taskName, 'square.gcode');
  assert.equal(hDetail?.historyDetails?.[0].timeTotal, 185);

  // Extended status fields (light, fans, target temps, chamber temp, speed)
  const st = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/status/MB1',
      Status: {
        CurrentStatus: [1],
        TempOfNozzle: 170.2,
        TempTargetNozzle: 170,
        TempOfHotbed: 25.0,
        TempTargetHotbed: 0,
        TempOfBox: 29.4,
        LightStatus: { SecondLight: 1 },
        CurrentFanSpeed: { ModelFan: 80, AuxiliaryFan: 0, BoxFan: 40 },
        TargetFanSpeed: { ModelFan: 100, AuxiliaryFan: 0, BoxFan: 50 },
        PrintInfo: {
          Status: 13,
          Progress: 65,
          CurrentLayer: 1,
          TotalLayer: 1,
          PrintSpeedPct: 120,
          Filename: 'draw.gcode',
        },
      },
    })
  );
  assert.equal(st?.status?.secondLightOn, true);
  assert.equal(st?.status?.tempTargetNozzle, 170);
  assert.equal(st?.status?.tempBox, 29.4);
  assert.equal(st?.status?.printSpeedPct, 120);
  assert.equal(st?.status?.fans.model, 80);
  assert.equal(st?.status?.targetFans.box, 50);

  // Camera URL response parsing
  const camResp = parseSdcpMessage(
    JSON.stringify({
      Topic: 'sdcp/response/MB1',
      Data: { Cmd: 386, Data: { Ack: 0, VideoUrl: 'http://192.168.1.3:3031/video' } },
    })
  );
  assert.equal(camResp?.videoUrl, 'http://192.168.1.3:3031/video');
});

test('profiles: per-profile tip clearance calculation and independent tip isolation', () => {
  const profiles = createInitialProfiles({ tip: '1.8', oy: '-25' }, 1000);
  const ballpoint = profiles[0];
  const pencil = profiles[1];

  // Default speeds are 100+ mm/s, th defaults to 0, light pressure is gentler, and heavy dark pressure is stronger
  assert.ok(Number(DEFAULT_SETTINGS.vd) >= 100);
  assert.ok(Number(pencil.settings.vd) >= 100);
  assert.equal(DEFAULT_SETTINGS.th, '0');
  assert.equal(pencil.settings.th, '0');
  assert.ok(Number(DEFAULT_SETTINGS.pl) <= 0.15);
  assert.ok(Number(DEFAULT_SETTINGS.phv) >= 2.0);
  assert.equal(pencil.settings.pl, '0.1');
  assert.equal(pencil.settings.phv, '2.4');
  assert.ok((GRAY_PRESET.sp ?? 9) <= 0.8);

  // Ballpoint (max press 2.0) flags tip=1.8 as unsafe and recommends whole mm = 3
  const bpInfo = getProfileTipClearance(ballpoint.settings);
  assert.equal(bpInfo.maxPress, 2.0);
  assert.equal(bpInfo.minTip, 2.5);
  assert.equal(bpInfo.recommendedTip, 3);
  assert.equal(bpInfo.status, 'unsafe');

  // Pencil HB (soft 0.1 start -> stronger 2.4 max press) flags tip=1.8 as unsafe and recommends whole mm = 4
  const pencilUnsafe = getProfileTipClearance(pencil.settings);
  assert.equal(pencilUnsafe.maxPress, 2.4);
  assert.equal(pencilUnsafe.minTip, 2.9);
  assert.equal(pencilUnsafe.recommendedTip, 4);
  assert.equal(Number.isInteger(pencilUnsafe.recommendedTip), true);
  assert.equal(Number.isInteger(bpInfo.recommendedTip), true);
  assert.equal(pencilUnsafe.status, 'unsafe');

  // Missing tip reports missing status cleanly
  const missingInfo = getProfileTipClearance({ ...pencil.settings, tip: '' });
  assert.equal(missingInfo.status, 'missing');
  assert.equal(missingInfo.tip, null);

  // Updating pencil tip independently leaves ballpoint tip completely untouched (tip=3 keeps minTip=2.9 safe!)
  const updated = updateProfileSetting(profiles, pencil.id, 'tip', '3', 2000);
  assert.equal(updated[0].settings.tip, '1.8');
  assert.equal(updated[1].settings.tip, '3');
  const pencilSafe = getProfileTipClearance(updated[1].settings);
  assert.equal(pencilSafe.status, 'ok');
  assert.equal(pencilSafe.clearance, 0.6);

  // Shade strip uses closer light-box hatching, gentler light pressure, and stronger dark pressure + retracing
  const stripRes = generateShadeStrip(
    { n: 6, sz: 15, ly: 5, sp: 0.8, pn: 0.6, pr: 0.1, pr2: 2.4, rp: 2, an: 45, sameAngle: false },
    updated[1].settings
  );
  assert.equal(stripRes.element.passes, 1);
  assert.ok(stripRes.element.prT && stripRes.element.prT.length === stripRes.element.base.length);
  const prTs = stripRes.element.prT;
  assert.ok(prTs.includes(0), 'lightest strokes stay at gentle starting pressure');
  assert.ok(prTs.some((v) => v > 0 && v < 0.15), 'second tone stays extra soft (< 0.15 ratio)');
  assert.ok(prTs.includes(1), 'darkest burnished core reaches full 1.0 ratio');

  // Box 1 (lightest hatched box) has denser closer lines (>= 28 points / >= 14 hatch segments across 15mm box)
  const box1HatchPts = stripRes.element.base.find((l, idx) => idx > 0 && l.length > 6);
  assert.ok(box1HatchPts && box1HatchPts.length >= 26, 'light box hatching lines are packed closer together');

  // Higher rp step (e.g. +2 vs 0) significantly increases drawing path length on darker boxes without adding Z-lifts
  const stripNoRetrace = generateShadeStrip(
    { n: 6, sz: 15, ly: 5, sp: 0.8, pn: 0.6, pr: 0.1, pr2: 2.4, rp: 0, an: 45, sameAngle: false },
    updated[1].settings
  );
  assert.equal(stripRes.element.base.length, stripNoRetrace.element.base.length, 'retracing folds back-and-forth inside each path (zero extra pen lifts)');
  const statsRetraced = computeDrawingStats([stripRes.element], updated[1].settings);
  const statsBase = computeDrawingStats([stripNoRetrace.element], updated[1].settings);
  assert.ok(statsRetraced.drawLenMm > statsBase.drawLenMm * 3, 'step +2 retracing multiplies ink/graphite coverage on darker tones');
});

test('gray mode: progressive per-level retracing (+1/+2) multiplies strokes on dark tones without adding pen lifts', () => {
  const W = 40;
  const H = 30;
  const gradRgba = new Uint8ClampedArray(W * H * 4);
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const v = Math.round(255 * (1 - i / (W - 1)));
      const idx = (j * W + i) * 4;
      gradRgba[idx] = v;
      gradRgba[idx + 1] = v;
      gradRgba[idx + 2] = v;
      gradRgba[idx + 3] = 255;
    }
  }
  const pathLen = (lines: number[][][]): number =>
    lines.reduce(
      (sum, l) =>
        sum +
        l.slice(1).reduce((s, p, idx) => s + Math.hypot(p[0] - l[idx][0], p[1] - l[idx][1]), 0),
      0
    );

  const r0 = convertRgbaToPaths(
    gradRgba,
    W,
    H,
    { ...DEFAULT_CONV_PARAMS(), ...GRAY_PRESET, mode: 'gray', sp: 1.5, mn: 0, rp: 0 },
    80
  );
  const r2 = convertRgbaToPaths(
    gradRgba,
    W,
    H,
    { ...DEFAULT_CONV_PARAMS(), ...GRAY_PRESET, mode: 'gray', sp: 1.5, mn: 0, rp: 2 },
    80
  );
  assert.equal(r2.lineCount, r0.lineCount, 'retracing folds inside each path instead of fragmenting lines');
  assert.ok(pathLen(r2.base) > pathLen(r0.base) * 3, 'rp=2 retracing draws dark tones 3x+ longer');
});

test('gcode: keeps pen down continuously across touching strokes and ensures th=0 paper contact', () => {
  const s: PlotSettings = {
    ...calibratedSettings(),
    tip: '3',
    th: '0',
    pl: '0.2',
    press: '0.7',
    hop: '2.5',
    vd: '105',
  };
  const touchSegs: LinePath[] = [
    [
      [40, 80],
      [70, 80],
    ],
    [
      [70, 80],
      [70, 100],
    ],
  ];
  touchSegs[0].pr = 0.2;
  touchSegs[1].pr = 0.2;
  const gcodeRes = generateGCode(touchSegs, 0, 0, s);
  assert.ok(gcodeRes.gcode);
  const lines = gcodeRes.gcode.split('\n');
  // First segment drops to Z2.80 (below tip=3.0, contacting paper cleanly!), second touches at same spot with ZERO Z lift!
  const drawBodyStart = lines.indexOf(';LAYER:0') + 1;
  const drawBodyEnd = lines.indexOf('G1 Z60 F1200');
  const body = lines.slice(drawBodyStart, drawBodyEnd);
  const zHopsUp = body.filter((l) => l.startsWith('G1 Z4.80'));
  const zPlunges = body.filter((l) => l.startsWith('G1 Z2.80'));
  assert.equal(zPlunges.length, 1, 'touching segments plunge only once');
  assert.equal(zHopsUp.length, 2, 'only initial safe-height drop before travel and final lift at end');

  // Solid rectangle fill produces chained continuous zigzag polyline(s) instead of per-row Z-bounces
  const rect = normalizeLines(buildShapeLines('frame', 30, 20, 0, 4, 0));
  const filledEl: PlotElement = {
    id: 'fill_zig',
    name: 'filled',
    base: rect.base.slice(0, 1), // outer loop
    x: 120,
    y: 100,
    w: 30,
    rot: 0,
    m: 1,
    fill: true,
    pat: 'lines',
    gap: 1.0,
    wt: 2,
    passes: 1,
  };
  const opt = optimizePaths([filledEl], s);
  // 1 border + 1 continuous chained zigzag fill = 2 paths total (vs ~20 fragmented lines!)
  assert.equal(opt.length, 2, 'filled square chains all scanlines into 1 continuous fill path');
});

test('profiles: draft dirty detection and scoped settings patch extraction', () => {
  const committed = calibratedSettings();
  const cleanDraft = { ...committed };
  assert.equal(hasSettingChanges(cleanDraft, committed, ['pw', 'ph', 'px', 'py']), false);

  const editedDraft = { ...committed, pw: '190', vd: '115' };
  assert.equal(hasSettingChanges(editedDraft, committed, ['pw', 'ph', 'px', 'py']), true);
  assert.equal(hasSettingChanges(editedDraft, committed, ['tip', 'pen']), false);
  assert.equal(hasSettingChanges(editedDraft, committed, ['vd', 'vt']), true);

  assert.deepEqual(pickSettingsPatch(editedDraft, ['pw', 'ph']), {
    pw: '190',
    ph: committed.ph,
  });
});

test('gcode: injects M106 P3 S0 frequently (~0.8s intervals) even across long continuous zigzags', () => {
  assert.ok(FAN_GUARD_INTERVAL_SEC <= 1.0);
  const s: PlotSettings = {
    ...calibratedSettings(),
    vd: '100',
    vt: '200',
  };
  // Single continuous 1500mm zigzag polyline (~15 seconds of drawing at 100mm/s without lifting)
  const pts: [number, number][] = [];
  for (let i = 0; i <= 30; i++) {
    pts.push([40 + (i % 2) * 50, 60 + i * 2]);
  }
  const res = generateGCode([pts], 0, 0, s);
  assert.ok(res.gcode);
  const layerIdx = res.gcode.indexOf(';LAYER:0');
  const body = res.gcode.slice(layerIdx);
  const p3Count = (body.match(/M106 P3 S0/g) || []).length;
  // Total continuous draw ~1500mm (~15s at 100mm/s): should emit ~15+ periodic silences in body
  assert.ok(p3Count >= 12, `expected >= 12 periodic M106 P3 S0 commands, got ${p3Count}`);
});

test('calibration: custom pressure + repeat test builds exact steps, folded passes, safety guard, and bed element', () => {
  const cfg = {
    startPress: 0.2,
    stepPress: 0.4,
    count: 5,
    repeatsStart: 1,
    repeatsStep: 1,
    lineLength: 70,
  };
  const specs = buildCustomPressTestSpec(cfg);
  assert.equal(specs.length, 5);
  assert.deepEqual(
    specs.map((s) => [s.press, s.repeats, s.label]),
    [
      [0.2, 1, '1-0.2'],
      [0.6, 2, '2-0.6x2'],
      [1, 3, '3-1x3'],
      [1.4, 4, '4-1.4x4'],
      [1.8, 5, '5-1.8x5'],
    ]
  );

  // Safe tip (2.5mm >= 1.8 + 0.5) builds cleanly with folded continuous passes
  const safeS: PlotSettings = { ...calibratedSettings(), tip: '2.5', th: '0' };
  const built = buildCalibrationPaths('customPress', safeS, cfg);
  assert.deepEqual(built.extraErrors, []);
  const testedLines = built.lines.filter((l) => l.length >= 2 && l[0][1] === l[1][1] && Math.abs(l[1][0] - l[0][0]) >= 60);
  assert.equal(testedLines.length, 5);
  // Line 5 (repeats=5) folds back and forth into 6 vertices (5 passes) without lifting!
  assert.equal(testedLines[4].length, 6);
  assert.equal(testedLines[4].pr, 1.8);

  // Unsafe tip (1.5mm < 1.8 + 0.5) flags clear error
  const unsafeBuilt = buildCalibrationPaths('customPress', { ...safeS, tip: '1.5' }, cfg);
  assert.ok(unsafeBuilt.extraErrors.length >= 1);

  // Canvas element reproduces all exact mm pressures via pls + prT
  const { element, warning } = generateCustomPressElement(cfg, safeS);
  assert.equal(warning, '');
  const opt = optimizePaths([element], safeS);
  const prs = opt.map((l) => Number((l.pr ?? 0).toFixed(2)));
  assert.ok(prs.includes(0.2));
  assert.ok(prs.includes(1.8));
});

test('single-line vector fonts: pure ASCII ballpoint, continuous cursive joins, and drafting glyphs', () => {
  assert.equal(isPureVectorText('Basics of electronics & 70-0 CLEAR!'), true);
  assert.equal(isPureVectorText('نص عربي'), false);

  const printStrokes = renderSingleLineVectorLines(['Experiment No. 07', 'Focal length = 12.5'], {
    variant: 'ballpoint-print',
    align: 'left',
  });
  assert.ok(printStrokes.length >= 15);
  // Every stroke must be an open pen polyline (no double-wall closed contour loops on 'l' or 'i' or 'T')
  const draftStrokes = renderSingleLineVectorLines(['TI'], {
    variant: 'drafting-mono',
    align: 'left',
  });
  // T has 2 strokes, I has 3 strokes (with serifs) -> 5 simple 2-point lines
  assert.equal(draftStrokes.length, 5);
  assert.ok(draftStrokes.every((s) => s.length === 2));

  // Cursive script joins lowercase words ('hello') into a single continuous word stroke
  const cursiveStrokes = renderSingleLineVectorLines(['hello'], {
    variant: 'ballpoint-script',
    align: 'left',
  });
  assert.equal(cursiveStrokes.length, 1);
  assert.ok(cursiveStrokes[0].length > 20);

  // Verify rounded arc bowls on b, u, U, 6 actually render smooth curved vertices
  for (const ch of ['b', 'u', 'U', '6']) {
    const chStrokes = renderSingleLineVectorLines([ch], {
      variant: 'ballpoint-print',
      align: 'left',
    });
    assert.ok(chStrokes[0].length >= 10, `expected smooth rounded curve on '${ch}', got ${chStrokes[0].length} pts`);
  }
});

test('text skeleton: wraps long paragraphs cleanly and reduces thick strokes to 1px centerline while preserving dots', () => {
  const longPara =
    'Green plants make their own food through photosynthesis using sunlight water and carbon dioxide in leaves.';
  const wrapped = wrapTextLines(longPara, 34);
  assert.ok(wrapped.length >= 3);
  assert.ok(wrapped.every((row) => row.length <= 34));

  const arabicPara = 'بسم الله الرحمن الرحيم الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين';
  const arWrapped = wrapTextLines(arabicPara, 28);
  assert.ok(arWrapped.length >= 2);

  // Build 48x24 binary mask: a 5px-thick horizontal bar (x=6..36, y=10..14) + a 4x4 isolated dot (x=20..23, y=3..6)
  const w = 48;
  const h = 24;
  const mask = new Uint8Array(w * h);
  for (let y = 10; y <= 14; y++) {
    for (let x = 6; x <= 36; x++) mask[y * w + x] = 1;
  }
  for (let y = 3; y <= 6; y++) {
    for (let x = 20; x <= 23; x++) mask[y * w + x] = 1;
  }

  const skel = skeletonizeBinary(mask, w, h);
  const strokes = traceSkeletonToPolylines(skel, w, h, { rtl: false });
  // Must produce 2 clean strokes: the centerline of the bar and the preserved dot!
  assert.equal(strokes.length, 2);
  const bar = strokes.find((s) => Math.abs(s[s.length - 1][0] - s[0][0]) > 20);
  assert.ok(bar, 'expected 1 single centerline stroke for the thick bar');
  assert.ok(bar.every(([, py]) => py >= 11 && py <= 13));
});


