import type { CalibrationKind, LinePath, PlotSettings, Point } from '../types/plotter';
import { getBedSize, parseNum } from './geometry';
import { SETTING_LABELS } from './profiles';

export interface GCodeValidationResult {
  errors: string[];
}

export function validateSettings(settings: PlotSettings, checkAll: boolean): string[] {
  const V = (k: keyof PlotSettings) => parseNum(settings[k]);
  const errors: string[] = [];

  if (checkAll && V('oy') > 0) {
    errors.push('offset Y موجب. القلم قدّام النوزل، فالمفروض يكون بالسالب.');
  }

  const keys = Object.keys(SETTING_LABELS) as Array<keyof PlotSettings>;
  for (const k of keys) {
    if (k === 'pauseCmd') continue;
    if (!checkAll && (k === 'ox' || k === 'oy')) continue;
    if ((k === 'pauseMm' || k === 'pauseZ') && (settings[k] === '' || settings[k] == null)) continue;
    if (Number.isNaN(V(k))) {
      errors.push('اكتب: ' + SETTING_LABELS[k]);
    }
  }
  if (errors.length > 0) return errors;

  if (!(V('pen') >= 0.1 && V('pen') <= 3)) {
    errors.push('عرض سن القلم من 0.1 لـ 3 مم.');
  }
  if (V('press') < 0 || V('press') > 3) {
    errors.push('ضغط القلم لازم يكون من 0 لـ 3 مم.');
  }
  if (
    [V('pl'), V('phv')].some((v) => v < 0 || v > 3) ||
    V('tip') < Math.max(V('phv'), V('pl')) + 0.5
  ) {
    errors.push(
      'ضغط الخفيف والتقيل من 0 لـ 3 مم، وأقل من سن القلم تحت النوزل بنص مم على الأقل.'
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
  if (V('hop') < V('press') + 0.5 || V('hop') > 5) {
    errors.push('الرفع لازم يكون أكبر من الضغط بنص مم ومش أكتر من 5.');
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

  const pauseMmVal = parseNum(settings.pauseMm || '0');
  const pauseZVal = parseNum(settings.pauseZ || '25');
  if (pauseMmVal < 0) {
    errors.push('مسافة التوقف التلقائي لازم تكون 0 أو أكبر.');
  }
  if (pauseMmVal > 0 && (pauseZVal < 5 || pauseZVal > 200)) {
    errors.push('ارتفاع الرفع وقت التوقف لازم يكون من 5 لـ 200 مم.');
  }

  return errors;
}

/** 7-segment stroke labels drawn directly with the pen next to calibration tests. */
export function buildCalibrationPaths(
  kind: CalibrationKind,
  settings: PlotSettings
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

export function estimatePauseCount(drawLenMm: number, pauseMm: number): number {
  if (!(pauseMm > 0) || !(drawLenMm > pauseMm)) return 0;
  return Math.max(0, Math.floor((drawLenMm - 0.01) / pauseMm));
}

/**
 * Returns a safe bed-center park position for the nozzle so BOTH the nozzle and
 * a tall front-mounted pencil holder (oy < 0) stay well clear of the front wall,
 * back wall, and right-front purge chute.
 */
export function getSafeParkPosition(
  ox: number,
  oy: number,
  bw: number,
  bh: number
): [number, number] {
  const safeOx = Number.isFinite(ox) ? ox : 0;
  const safeOy = Number.isFinite(oy) ? oy : 0;
  const targetX = bw / 2 - safeOx;
  const targetY = bh / 2 - safeOy;
  const minX = Math.min(60, bw * 0.25);
  const maxX = Math.max(minX, bw - 60);
  // Keep nozzle at least 110mm back from front wall (Y=0) and 65mm from back wall
  const minY = Math.min(110, bh * 0.45);
  const maxY = Math.max(minY, bh - 65);
  const parkX = Math.round(Math.max(minX, Math.min(maxX, targetX)));
  const parkY = Math.round(Math.max(minY, Math.min(maxY, targetY)));
  return [parkX, parkY];
}

export interface PauseScheduleEntry {
  index: number;
  atSec: number;
  drawnMm: number;
  waitSec: number;
}

export interface PauseScheduleSummary {
  totalSec: number;
  drawLenMm: number;
  travelLenMm: number;
  pauses: PauseScheduleEntry[];
}

export function getPauseWaitSeconds(rawPauseCmd?: string): number {
  const cmd = String(rawPauseCmd || 'G4_60').toUpperCase();
  if (cmd === 'G4_30') return 30;
  if (cmd === 'G4_60') return 60;
  if (cmd === 'G4_90') return 90;
  if (cmd === 'G4_180') return 180;
  return 0;
}

export function formatDurationArabic(totalSec: number): string {
  const s = Math.max(0, Math.round(totalSec));
  if (s < 60) return `${s}ث`;
  const totalMin = Math.round(s / 60);
  if (totalMin < 60) return `${totalMin}د`;
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins === 0 ? `${hrs}س` : `${hrs}س ${mins}د`;
}

/**
 * Estimates approximate elapsed time of each auto-pause and total plot time
 * based on actual stroke draw speeds, pen-up travels, Z-hops, start wait, and
 * cumulative timed waits.
 */
export function estimatePauseSchedule(
  lines: LinePath[],
  ox: number,
  oy: number,
  settings: PlotSettings
): PauseScheduleSummary {
  const vd = Math.max(1, parseNum(settings.vd) || 50);
  const vt = Math.max(1, parseNum(settings.vt) || 200);
  const pauseMm = Math.max(0, parseNum(settings.pauseMm || '0') || 0);
  const pauseWaitSec = getPauseWaitSeconds(settings.pauseCmd);
  const startWaitSec = Math.max(0, parseNum(settings.wait) || 25);
  const temp = parseNum(settings.temp) || 0;
  // Approximate homing + optional heat-up overhead + user pen-install wait
  let elapsedSec = 20 + (temp > 0 ? 15 : 0) + startWaitSec;

  const [parkX, parkY] = getSafeParkPosition(ox, oy, ...getBedSize(settings));
  let curX = 128;
  let curY = 128;
  let distSincePause = 0;
  let drawLenMm = 0;
  let travelLenMm = 0;
  const pauses: PauseScheduleEntry[] = [];

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l || l.length === 0) continue;

    const startX = l[0][0] - ox;
    const startY = l[0][1] - oy;
    const travel = Math.hypot(startX - curX, startY - curY);
    travelLenMm += travel;
    // Multiply by 1.25 to account for acceleration/deceleration ramps
    elapsedSec += (travel / vt) * 1.25;
    curX = startX;
    curY = startY;

    const strokeSpeed = l.v && l.v > 0 ? l.v : vd;
    // Pen drop + lift overhead per stroke
    elapsedSec += 0.55;
    for (let j = 1; j < l.length; j++) {
      const segLen = Math.hypot(l[j][0] - l[j - 1][0], l[j][1] - l[j - 1][1]);
      drawLenMm += segLen;
      distSincePause += segLen;
      elapsedSec += (segLen / strokeSpeed) * 1.25;
    }
    curX = l[l.length - 1][0] - ox;
    curY = l[l.length - 1][1] - oy;

    if (pauseMm > 0 && distSincePause >= pauseMm && i < lines.length - 1) {
      const toPark = Math.hypot(parkX - curX, parkY - curY);
      elapsedSec += (toPark / vt) * 1.25 + 3;
      pauses.push({
        index: pauses.length + 1,
        atSec: Math.round(elapsedSec),
        drawnMm: Math.round(drawLenMm),
        waitSec: pauseWaitSec,
      });
      elapsedSec += pauseWaitSec;
      curX = parkX;
      curY = parkY;
      distSincePause = 0;
    }
  }

  return {
    totalSec: Math.round(elapsedSec),
    drawLenMm: Math.round(drawLenMm),
    travelLenMm: Math.round(travelLenMm),
    pauses,
  };
}

export function resolvePauseGCode(rawPauseCmd?: string): string {
  const cmd = String(rawPauseCmd || 'G4_60').toUpperCase();
  if (cmd === 'G4_30') return 'G4 P30000';
  if (cmd === 'G4_60') return 'G4 P60000';
  if (cmd === 'G4_90') return 'G4 P90000';
  if (cmd === 'G4_180') return 'G4 P180000';
  if (cmd === 'M600') return 'M600';
  if (cmd === 'PAUSE') return 'PAUSE';
  if (cmd === 'M0') return 'M0';
  if (cmd === 'M25') return 'M25';
  return 'G4 P60000';
}

export function generateGCode(
  lines: LinePath[],
  ox: number,
  oy: number,
  settings: PlotSettings
): { gcode: string | null; error?: string; pauseCount?: number; schedule?: PauseScheduleSummary } {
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

  const pauseMm = Math.max(0, parseNum(settings.pauseMm || '0') || 0);
  const rawPauseZ = parseNum(settings.pauseZ || '25') || 25;
  const pauseZ = Math.max(upNum + 5, Math.min(200, rawPauseZ)).toFixed(2);
  const pauseCmd = resolvePauseGCode(settings.pauseCmd);
  const [parkX, parkY] = getSafeParkPosition(ox, oy, bw, bh);
  const schedule = estimatePauseSchedule(lines, ox, oy, settings);

  const xy = ([x, y]: Point) => `X${(x - ox).toFixed(2)} Y${(y - oy).toFixed(2)}`;

  const scheduleComments: string[] = [
    `;EST_TOTAL_TIME: ~${formatDurationArabic(schedule.totalSec)} (${(schedule.drawLenMm / 1000).toFixed(1)}m draw)`,
  ];
  if (schedule.pauses.length > 0) {
    const items = schedule.pauses.map(
      (p) => `#${p.index} ~${formatDurationArabic(p.atSec)} (${(p.drawnMm / 1000).toFixed(1)}m)`
    );
    scheduleComments.push(`;AUTO_PAUSE_SCHEDULE: ${items.join(' | ')}`);
  }

  const out: string[] = [
    ...scheduleComments,
    'M400',
    'M220 S100',
    'M221 S100',
    'M140 S0',
    'M106 S0',
    'G90',
    'G28',
    'G1 Z30 F600',
    'G1 X128 Y128 F6000',
    T ? `M104 S${T}` : 'M104 S0',
    'M400',
    `G4 P${waitMs}`,
    ...(T ? [`M109 S${T}`] : []),
    'M83',
    'G92 E0',
    ';LAYER_COUNT:1',
    ';LAYER:0',
  ];

  let distSincePause = 0;
  let totalDrawnMm = 0;
  let pauseCount = 0;

  lines.forEach((l, i) => {
    out.push(`M204 S${acct}`, `G1 ${xy(l[0])} F${vt}`);
    if (i === 0) out.push(`G1 Z${up} F600`);
    const targetZ = l.pr == null ? down : (base - l.pr).toFixed(2);
    out.push(`G1 Z${targetZ} F600`, `M204 S${acc}`);
    const feed = l.v ? (l.v * 60) | 0 : vd;
    for (let j = 1; j < l.length; j++) {
      out.push(`G1 ${xy(l[j])} F${feed}`);
      const segLen = Math.hypot(l[j][0] - l[j - 1][0], l[j][1] - l[j - 1][1]);
      distSincePause += segLen;
      totalDrawnMm += segLen;
    }
    out.push(`G1 Z${up} F600`);

    // Auto-pause between strokes so the user can inspect/sharpen pencil or pen tip
    if (pauseMm > 0 && distSincePause >= pauseMm && i < lines.length - 1) {
      pauseCount++;
      const planned = schedule.pauses[pauseCount - 1];
      const atText = planned ? ` at ~${formatDurationArabic(planned.atSec)}` : '';
      out.push(
        `;AUTO_PAUSE_${pauseCount}: drawn ${Math.round(totalDrawnMm)}mm${atText} - check pen/pencil tip`,
        ';SAFE_PARK_CENTER: clear of front frame and purge chute',
        'M400',
        `G1 Z${pauseZ} F600`,
        `G1 X${parkX} Y${parkY} F6000`,
        'M400',
        pauseCmd,
        'G90',
        `G1 Z${pauseZ} F600`,
        `G1 ${xy(lines[i + 1][0])} F${vt}`,
        `G1 Z${up} F600`
      );
      distSincePause = 0;
    }
  });

  out.push(
    'M400',
    'G90',
    'G1 Z60 F600',
    'G1 X128 Y250 F6000',
    'M104 S0',
    'M140 S0',
    'M106 S0',
    'M106 P2 S0',
    'M106 P3 S0',
    'M84'
  );

  return { gcode: out.join('\n') + '\n', pauseCount, schedule };
}
