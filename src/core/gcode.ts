import type { CalibrationKind, CustomPressTestConfig, LinePath, PlotSettings, Point } from '../types/plotter';
import { getBedSize, parseNum } from './geometry';
import { SETTING_LABELS } from './profiles';

export interface GCodeValidationResult {
  errors: string[];
}

export interface CustomPressLineSpec {
  index: number;
  press: number;
  repeats: number;
  label: string;
}

export function buildCustomPressTestSpec(config: CustomPressTestConfig): CustomPressLineSpec[] {
  const count = Math.max(2, Math.min(12, Math.round(config.count || 6)));
  const startPress = Math.max(0, Math.min(6, Number(config.startPress) || 0));
  const stepPress = Math.max(0, Math.min(3, Number(config.stepPress) || 0));
  const repeatsStart = Math.max(1, Math.min(10, Math.round(config.repeatsStart || 1)));
  const repeatsStep = Math.max(0, Math.min(5, Math.round(config.repeatsStep || 0)));

  const lines: CustomPressLineSpec[] = [];
  for (let i = 0; i < count; i++) {
    const press = +Math.min(6, startPress + i * stepPress).toFixed(2);
    const repeats = Math.min(12, repeatsStart + i * repeatsStep);
    const pressStr = Number.isInteger(press) ? String(press) : press.toFixed(2).replace(/0$/, '');
    const label = repeats > 1 ? `${i + 1}-${pressStr}x${repeats}` : `${i + 1}-${pressStr}`;
    lines.push({ index: i + 1, press, repeats, label });
  }
  return lines;
}

/** Re-emit `M106 P3 S0` every ~0.8s of motion so the chamber fan cannot spin up mid-print. */
export const FAN_GUARD_INTERVAL_SEC = 0.8;

export function validateSettings(settings: PlotSettings, checkAll: boolean): string[] {
  const V = (k: keyof PlotSettings) => parseNum(settings[k]);
  const errors: string[] = [];

  if (checkAll && V('oy') > 0) {
    errors.push('offset Y موجب. القلم قدّام النوزل، فالمفروض يكون بالسالب.');
  }

  const keys = Object.keys(SETTING_LABELS) as Array<keyof PlotSettings>;
  for (const k of keys) {
    if (!checkAll && (k === 'ox' || k === 'oy')) continue;
    if (Number.isNaN(V(k))) {
      errors.push('اكتب: ' + SETTING_LABELS[k]);
    }
  }
  if (errors.length > 0) return errors;

  if (!(V('pen') >= 0.1 && V('pen') <= 3)) {
    errors.push('عرض سن القلم من 0.1 لـ 3 مم.');
  }
  if (V('press') < 0 || V('press') > 6) {
    errors.push('ضغط القلم لازم يكون من 0 لـ 6 مم.');
  }
  if (
    [V('pl'), V('phv')].some((v) => v < 0 || v > 6) ||
    V('tip') < Math.max(V('phv'), V('pl')) + 0.5
  ) {
    errors.push(
      'ضغط الخفيف والتقيل من 0 لـ 6 مم، وأقل من سن القلم تحت النوزل بنص مم على الأقل.'
    );
  }
  if (V('tip') < V('press') + 0.5) {
    errors.push(
      'النوزل هيبقى قريب جدًا من الورقة. لازم سن القلم يكون تحت النوزل بمسافة أكبر من الضغط + 0.5.'
    );
  }
  if (V('tip') > 20) {
    errors.push('سن القلم تحت النوزل بأكتر من 20 مم. راجع الرقم.');
  }
  if (V('hop') < V('press') + 0.5 || V('hop') > 8) {
    errors.push('الرفع لازم يكون أكبر من الضغط بنص مم ومش أكتر من 8.');
  }
  if (V('th') < 0 || V('th') > 2.5) {
    errors.push('اللوح + الورقة لازم يكون من 0 لـ 2.5 مم.');
  }
  if (V('temp') && (V('temp') < 170 || V('temp') > 200)) {
    errors.push('الحرارة: 170 (المجرّبة) لحد 200، أو 0 من غير تسخين.');
  }
  if (!(V('vd') > 0 && V('vt') > 0 && V('acc') > 0 && V('acct') > 0 && V('wait') >= 15)) {
    errors.push('السرعات لازم تكون موجبة والمهلة 15 ثانية على الأقل.');
  }

  return errors;
}

/** 7-segment stroke labels drawn directly with the pen next to calibration tests. */
export function buildCalibrationPaths(
  kind: CalibrationKind,
  settings: PlotSettings,
  customPress?: CustomPressTestConfig
): { lines: LinePath[]; ox: number; oy: number; extraErrors: string[] } {
  const V = (k: keyof PlotSettings) => parseNum(settings[k]);
  const lines: LinePath[] = [];
  const extraErrors: string[] = [];
  let ox = V('ox');
  let oy = V('oy');

  const ln = (...pts: Point[]): LinePath => {
    const l: LinePath = pts;
    lines.push(l);
    return l;
  };

  const txt = (text: string, x0: number, y: number) => {
    let x = x0;
    const P: Record<string, [number, number, number, number]> = {
      a: [0, 4, 2.2, 4],
      b: [2.2, 4, 2.2, 2],
      c: [2.2, 2, 2.2, 0],
      d: [0, 0, 2.2, 0],
      e: [0, 0, 0, 2],
      f: [0, 2, 0, 4],
      g: [0, 2, 2.2, 2],
    };
    const D: Record<string, string> = {
      '0': 'abcdef',
      '1': 'bc',
      '2': 'abged',
      '3': 'abgcd',
      '4': 'fgbc',
      '5': 'afgcd',
      '6': 'afgedc',
      '7': 'abc',
      '8': 'abcdefg',
      '9': 'abfgcd',
      '-': 'g',
    };
    for (const ch of text) {
      const addSeg = (a: number, b: number, c: number, d: number) => {
        const l: LinePath = [
          [x + a, y + b],
          [x + c, y + d],
        ];
        l.v = 20;
        lines.push(l);
      };
      if (ch === '.') {
        addSeg(0.8, 0, 1.3, 0);
        x += 3;
        continue;
      }
      if (ch === 'x') {
        addSeg(0, 0, 2.2, 3);
        addSeg(0, 3, 2.2, 0);
      } else {
        for (const k of D[ch] || '') addSeg(...P[k]);
      }
      x += 3.5;
    }
  };

  const square = () => {
    ln([108, 80], [148, 80], [148, 120], [108, 120], [108, 80]);
    txt('40x40', 119, 98);
  };

  const press = (x0: number, x1: number, lx: number) => {
    for (let i = 0; i < 5; i++) {
      const v = +(0.3 * (i + 1)).toFixed(1);
      const y = 80 + i * 10;
      ln([x0, y], [x1, y]).pr = v;
      txt(`${i + 1}-${v.toFixed(1)}`, lx, y - 2);
    }
    if (V('tip') < 2) {
      extraErrors.push('لاختبار الضغط سن القلم لازم يكون 2 مم أو أكتر تحت النوزل.');
    }
  };

  const speed = (y0: number) => {
    [20, 35, 50, 70, 90].forEach((v, i) => {
      const l: LinePath = [];
      const y = y0 + i * 10;
      for (let x = 0; x <= 80; x += 5) {
        l.push([88 + x, y + ((x / 5) % 2) * 4]);
      }
      l.v = v;
      lines.push(l);
      txt(`${i + 1}-${v}`, 173, y);
    });
  };

  if (kind === 'cross') {
    ox = 0;
    oy = 0;
    ln([118, 128], [138, 128]);
    ln([128, 118], [128, 138]);
  } else if (kind === 'square') {
    square();
  } else if (kind === 'press') {
    press(88, 168, 66);
  } else if (kind === 'speed') {
    speed(80);
  } else if (kind === 'all') {
    square();
    press(48, 93, 28);
    speed(132);
  } else if (kind === 'three') {
    (['pl', 'press', 'phv'] as const).forEach((k, i) => {
      const d = V('dbl');
      const y = 80 + i * 10;
      const offs = i === 2 && d > 0 ? [0, d] : [0];
      for (const o of offs) {
        ln([88 + o, y + o], [168 + o, y + o]).pr = V(k);
      }
      if (!Number.isNaN(V(k))) txt(`${i + 1}-${V(k).toFixed(1)}`, 66, y - 2);
    });
  } else if (kind === 'customPress') {
    const cfg: CustomPressTestConfig = customPress || {
      startPress: 0.2,
      stepPress: 0.4,
      count: 6,
      repeatsStart: 1,
      repeatsStep: 1,
      lineLength: 75,
    };
    const specs = buildCustomPressTestSpec(cfg);
    const maxPress = Math.max(...specs.map((s) => s.press));
    const tip = V('tip');
    if (Number.isNaN(tip) || tip < maxPress + 0.5) {
      extraErrors.push(
        `أعلى ضغط في الاختبار (${maxPress} مم) محتاج بروز للقلم على الأقل ${+(maxPress + 0.5).toFixed(2)} مم (الحالي ${Number.isNaN(tip) ? 'غير محدد' : tip} مم).`
      );
    }
    const len = Math.max(20, Math.min(160, Number(cfg.lineLength) || 75));
    const dy = specs.length <= 6 ? 10 : specs.length <= 9 ? 8 : 7;
    const totalH = (specs.length - 1) * dy;
    const y0 = Math.max(40, Math.round(115 - totalH / 2));
    const x0 = Math.max(54, Math.round(135 - len / 2));
    const x1 = Math.min(238, x0 + len);
    const labelPr = Math.min(
      Math.max(0.2, Number.isNaN(tip) ? 0.5 : Math.max(0.2, tip - 0.5)),
      Math.max(0.35, Number.isNaN(V('press')) ? 0.5 : V('press'))
    );
    specs.forEach((sp, i) => {
      const y = y0 + i * dy;
      const pts: Point[] = [[x0, y]];
      for (let r = 0; r < sp.repeats; r++) {
        pts.push([r % 2 === 0 ? x1 : x0, y]);
      }
      const line = ln(...pts);
      line.pr = sp.press;
      const lx = Math.max(8, x0 - sp.label.length * 3.5 - 4);
      const beforeCount = lines.length;
      txt(sp.label, lx, y - 2);
      for (let k = beforeCount; k < lines.length; k++) {
        lines[k].pr = labelPr;
      }
    });
  }

  return { lines, ox, oy, extraErrors };
}

export function isPointOutOfBounds(
  x: number,
  y: number,
  ox: number,
  oy: number,
  bw: number,
  bh: number
): boolean {
  const nx = x - ox;
  const ny = y - oy;
  return (
    x < 0 ||
    x > bw ||
    y < 0 ||
    y > bh ||
    nx < 0 ||
    nx > bw ||
    ny < 0 ||
    ny > bh ||
    // Elegoo Centauri Carbon purge chute / red exclusion zone
    (nx > 246 && ny < 20)
  );
}

export function generateGCode(
  lines: LinePath[],
  ox: number,
  oy: number,
  settings: PlotSettings
): { gcode: string | null; error?: string } {
  const V = (k: keyof PlotSettings) => parseNum(settings[k]);
  const [bw, bh] = getBedSize(settings);

  const outOfBounds = lines.some((l) =>
    l.some(([x, y]) => isPointOutOfBounds(x, y, ox, oy, bw, bh))
  );
  if (outOfBounds) {
    return {
      gcode: null,
      error: 'جزء من الرسمة في المنطقة الحمرا أو برّه البيد. حرّكه أو صغّره.',
    };
  }

  const base = V('tip') + V('th');
  const zDown = base - V('press');
  const down = zDown.toFixed(2);
  const upNum = zDown + V('hop');
  const up = upNum.toFixed(2);
  const T = V('temp');
  const vt = (V('vt') * 60) | 0;
  const vd = (V('vd') * 60) | 0;
  const acc = V('acc');
  const acct = V('acct');
  const waitMs = (V('wait') * 1000) | 0;

  const xy = ([x, y]: Point) => `X${(x - ox).toFixed(2)} Y${(y - oy).toFixed(2)}`;

  const out: string[] = [
    '; filament_type = ABS',
    'M400',
    'M220 S100',
    'M221 S100',
    'M140 S0',
    'M106 S0',
    'M106 P2 S0',
    'M106 P3 S0',
    'G90',
    'G28',
    'G1 Z30 F600',
    'G1 X128 Y128 F6000',
    T ? `M104 S${T}` : 'M104 S0',
    'M400',
    `G4 P${waitMs}`,
    ...(T ? [`M109 S${T}`] : []),
    'M106 S0',
    'M106 P2 S0',
    'M106 P3 S0',
    'M83',
    'G92 E0',
    ';LAYER_COUNT:1',
    ';LAYER:0',
  ];

  const zHopFeed = 1200;
  const zRapidFeed = 1800;
  let penDown = false;
  let curZ = '';
  let curAccel = -1;
  let curPos: Point | null = null;
  let secSinceFanGuard = 0;

  const addFanTime = (distMm: number, speedMmPerMin: number) => {
    const mmPerSec = Math.max(10, speedMmPerMin / 60);
    secSinceFanGuard += distMm / mmPerSec;
  };

  const flushFanGuard = () => {
    if (secSinceFanGuard >= FAN_GUARD_INTERVAL_SEC) {
      out.push('M106 P3 S0');
      secSinceFanGuard = 0;
    }
  };

  const setAccel = (s: number) => {
    if (curAccel !== s) {
      out.push(`M204 S${s}`);
      curAccel = s;
    }
  };

  lines.forEach((l, i) => {
    if (!l.length) return;
    const targetZ = l.pr == null ? down : (base - l.pr).toFixed(2);
    const feed = l.v ? (l.v * 60) | 0 : vd;
    const startPt = l[0];
    const endPt = l[l.length - 1];
    const distFromPrev = curPos
      ? Math.hypot(startPt[0] - curPos[0], startPt[1] - curPos[1])
      : Infinity;

    if (penDown && distFromPrev <= 0.35) {
      // Keep pen on the paper instead of bouncing Z up and down at the same spot
      flushFanGuard();
      setAccel(acc);
      if (targetZ !== curZ) {
        out.push(`G1 Z${targetZ} F${zHopFeed}`);
        curZ = targetZ;
      }
      if (distFromPrev > 0.015) {
        out.push(`G1 ${xy(startPt)} F${feed}`);
        addFanTime(distFromPrev, feed);
        flushFanGuard();
      }
    } else {
      if (penDown) {
        out.push(`G1 Z${up} F${zHopFeed}`);
        penDown = false;
        curZ = up;
      }
      flushFanGuard();
      const travelDist = curPos
        ? distFromPrev
        : Math.hypot(startPt[0] - 128, startPt[1] - 128);
      setAccel(acct);
      out.push(`G1 ${xy(startPt)} F${vt}`);
      addFanTime(travelDist, vt);
      flushFanGuard();
      if (i === 0) {
        out.push(`G1 Z${up} F${zRapidFeed}`);
      }
      out.push(`G1 Z${targetZ} F${zHopFeed}`);
      penDown = true;
      curZ = targetZ;
      setAccel(acc);
    }

    for (let j = 1; j < l.length; j++) {
      out.push(`G1 ${xy(l[j])} F${feed}`);
      addFanTime(Math.hypot(l[j][0] - l[j - 1][0], l[j][1] - l[j - 1][1]), feed);
      flushFanGuard();
    }
    curPos = endPt;
  });

  if (penDown) {
    out.push(`G1 Z${up} F${zHopFeed}`);
  }

  out.push(
    'M400',
    'G90',
    'G1 Z60 F1200',
    'G1 X128 Y250 F6000',
    'M104 S0',
    'M140 S0',
    'M106 S0',
    'M106 P2 S0',
    'M106 P3 S0',
    'M84'
  );

  return { gcode: out.join('\n') + '\n' };
}
