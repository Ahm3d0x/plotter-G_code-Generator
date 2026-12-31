export type Point = [number, number];

export interface LinePath extends Array<Point> {
  wt?: number;
  k?: 'b' | 'f';
  bi?: number;
  inner?: boolean;
  pr?: number;
  prT?: number; // Normalized 0..1 continuous tone pressure factor
  v?: number;
  pen?: number;
  meta?: {
    pr?: number;
    prT?: number;
    v?: number;
    wt?: number;
    pen?: number;
  };
}

export type ImageConvertMode =
  | 'outline'
  | 'edges'
  | 'levels'
  | 'hatch'
  | 'waves'
  | 'spiral'
  | 'rings'
  | 'dots'
  | 'tones'
  | 'gray';

export interface ConvParams {
  mode: ImageConvertMode;
  inv: boolean;
  br: number; // Brightness -100..100
  ct: number; // Contrast -80..150
  bl: number; // Blur 0..6
  th: number; // Dark threshold 20..240
  sp: number; // Spacing mm 0.5..6
  an: number; // Angle 0..180
  lv: number; // Levels 1..8
  lay: number; // Layers: 0 varied angles, 1 same angle
  pg: number; // Pressure grading: 0 constant, 1 increases with darkness
  rp?: number; // Extra retrace passes added per darker level (0=none, 1=+1/level, 2=+2/level)
  blk?: boolean; // Solid black boost: denser spacing & cross-burnish pass on darkest layer
  mn: number; // Min line length mm 0..8
}

export type DrawSequence = 'near' | 'bf' | 'fb';
export type BorderSelect = 'all' | 'outer' | 'inner' | 'heavy' | 'custom';
export type RepeatWhen = 'now' | 'end';
export type FillPattern = 'lines' | 'cross' | 'zig' | 'wave';

export interface PlotElement {
  id: string;
  name: string;
  base: Point[][];
  x: number;
  y: number;
  w: number;
  rot: number;
  m: number; // Mirror: 1 or -1
  fill: boolean;
  wt: number; // 1 light, 2 medium, 3 heavy
  wts?: number[];
  tone?: number[];
  prT?: number[]; // Continuous 0..1 tone ramp per base path
  pls?: [number, number, number];
  passes: number;
  hide?: boolean;
  lock?: boolean;
  shape?: boolean;
  strip?: boolean;
  // Image source & conversion
  img?: string;
  full?: string;
  part?: number;
  cv?: ConvParams;
  // Editable text style
  txt?: PlotTextStyle;
  // Style / ordering overrides
  gap?: number;
  v?: number;
  ob?: boolean; // draw borders (default true)
  seq?: DrawSequence;
  bp?: number; // border repeat count
  bsel?: BorderSelect;
  bn?: string; // custom border IDs e.g. "1,3"
  bw?: RepeatWhen;
  bo?: number; // border repeat offset mm
  bv?: number; // border speed mm/s
  bpr?: number; // border press mm
  ov?: number; // overlap after closing mm
  pat?: FillPattern;
  an?: number; // fill angle
  ins?: number; // fill inset mm
  fpr?: number; // fill press mm
  pen?: number; // element pen width mm
  // Computed cache (excluded from persistence)
  hw?: number;
  hh?: number;
  c?: LinePath[] | null;
}

export type PlotSettingKey =
  | 'bw'
  | 'bh'
  | 'pw'
  | 'ph'
  | 'px'
  | 'py'
  | 'mg'
  | 'strict'
  | 'snap'
  | 'tip'
  | 'pl'
  | 'press'
  | 'phv'
  | 'pen'
  | 'lap'
  | 'dbl'
  | 'hop'
  | 'th'
  | 'ox'
  | 'oy'
  | 'temp'
  | 'vd'
  | 'vt'
  | 'acc'
  | 'acct'
  | 'wait';

export type TextAlignMode = 'right' | 'center' | 'left';
export type TextStrokeMode = 'single' | 'outline';

export interface PlotTextStyle {
  text: string;
  fontId: string;
  weight: 300 | 400 | 700;
  italic: boolean;
  strokePx: number; // Extra outline thickness boost 0..12
  letterGap: number; // px -2..20
  lineHeight: number; // multiplier 0.9..2.2
  align: TextAlignMode;
  strokeMode?: TextStrokeMode;
  wrapCols?: number;
}

/** Stored as string so empty fields stay visibly empty (NaN when parsed) just like the original tool. */
export type PlotSettings = Record<PlotSettingKey, string>;

export interface PenProfile {
  id: string;
  name: string;
  description?: string;
  color: string; // Subtle swatch hex (e.g. #1D5BC6, #111827, #B91C1C, #0F766E)
  settings: PlotSettings;
  createdAt: number;
  updatedAt: number;
}

export interface SettingFieldDef {
  key: PlotSettingKey;
  label: string;
  defaultValue: string;
  step?: string;
  hint?: string;
}

export type ShapeType = 'frame' | 'oval' | 'poly' | 'star' | 'rows' | 'grid';

export interface StripParams {
  n: number;
  sz: number;
  ly: number;
  sp: number;
  pn: number;
  pr: number;
  pr2: number;
  rp: number;
  an: number;
  sameAngle: boolean;
}

export interface CustomPressTestConfig {
  startPress: number;
  stepPress: number;
  count: number;
  repeatsStart: number;
  repeatsStep: number;
  lineLength: number;
}

export type MainTab = 'elements' | 'add' | 'printer' | 'paper' | 'settings' | 'calibration';
export type SettingsSubTab = 'pen' | 'motion' | 'profiles';
export type CalibrationSubTab = 'steps' | 'strip' | 'guide';

export type CalibrationKind = 'cross' | 'square' | 'press' | 'speed' | 'all' | 'three' | 'customPress';

export interface NoticeState {
  type: 'error' | 'warning' | 'success' | 'info';
  text: string;
}
