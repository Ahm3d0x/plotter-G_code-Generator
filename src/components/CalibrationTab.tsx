import React, { useState } from 'react';
import { Download } from 'lucide-react';
import type {
  CalibrationKind,
  CalibrationSubTab,
  PlotSettingKey,
  PlotSettings,
  StripParams,
} from '../types/plotter';
import { parseNum } from '../core/geometry';
import { getProfileTipClearance } from '../core/profiles';

interface CalibrationTabProps {
  subTab: CalibrationSubTab;
  onSubTabChange: (t: CalibrationSubTab) => void;
  settings: PlotSettings;
  profileName?: string;
  onRunCalibration: (kind: CalibrationKind) => void;
  onSaveCalculated: (key: PlotSettingKey, value: number) => void;
  onError: (msg: string) => void;
  onAddShadeStrip: (params: StripParams) => void;
}

export const CalibrationTab: React.FC<CalibrationTabProps> = ({
  subTab,
  onSubTabChange,
  settings,
  profileName,
  onRunCalibration,
  onSaveCalculated,
  onError,
  onAddShadeStrip,
}) => {
  const tipInfo = getProfileTipClearance(settings);
  const [cz, setCz] = useState('');
  const [c1x, setC1x] = useState('');
  const [c1y, setC1y] = useState('');
  const [c2x, setC2x] = useState('');
  const [c2y, setC2y] = useState('');
  const [c3, setC3] = useState('');
  const [c4, setC4] = useState('');

  const buildStripFromSettings = (s: PlotSettings): StripParams => {
    const pl = parseNum(s.pl);
    const phv = parseNum(s.phv);
    const pen = parseNum(s.pen);
    return {
      n: 6,
      sz: 15,
      ly: 5,
      sp: 0.9,
      pn: Number.isFinite(pen) && pen > 0 ? pen : 0.6,
      pr: Number.isFinite(pl) && pl >= 0 ? pl : 0.2,
      pr2: Number.isFinite(phv) && phv >= 0 ? phv : 1.8,
      rp: 2,
      an: 45,
      sameAngle: false,
    };
  };

  const [strip, setStrip] = useState<StripParams>(() => buildStripFromSettings(settings));

  const calcTip = () => {
    const t = parseFloat(cz);
    if (Number.isFinite(t) && t >= 1 && t <= 20) {
      onSaveCalculated('tip', t);
    } else {
      onError('القيمة مش منطقية. اكتب عدد الملليمترات اللي نزلتها بالبيد من 1 لـ 20 مم.');
    }
  };

  const calcOffset = () => {
    const x = parseFloat(c1x);
    const y = parseFloat(c1y);
    if (Number.isNaN(x + y)) return onError('اكتب القياسين.');
    if (x < 30 && y < 30) {
      return onError(
        `القياسين شكلهم بالسنتيمتر. اكتبهم بالمللي: ${+(x * 10).toFixed(1)} و ${+(y * 10).toFixed(1)}`
      );
    }
    if (Math.abs(x - 128) > 80 || Math.abs(y - 128) > 80) {
      return onError('القياس بعيد جدًا عن 128. اتأكد إنه بالمللي ومن حرف البيد.');
    }
    onSaveCalculated('ox', x - 128);
    onSaveCalculated('oy', y - 128);
  };

  const calcSquareFix = () => {
    const x = parseFloat(c2x);
    const y = parseFloat(c2y);
    const ox = parseNum(settings.ox);
    const oy = parseNum(settings.oy);
    if (Number.isNaN(x + y + ox + oy)) {
      return onError('اعمل خطوة 2 الأول واكتب القياسين.');
    }
    onSaveCalculated('ox', ox + x - 108);
    onSaveCalculated('oy', oy + y - 80);
    setC2x('');
    setC2y('');
  };

  const applyPress = () => {
    const n = parseFloat(c3);
    if (n >= 1 && n <= 5) {
      onSaveCalculated('press', 0.3 * Math.round(n));
    } else {
      onError('اكتب رقم من 1 لـ 5.');
    }
  };

  const applySpeed = () => {
    const v = [20, 35, 50, 70, 90][parseFloat(c4) - 1];
    if (v) {
      onSaveCalculated('vd', v);
    } else {
      onError('اكتب رقم من 1 لـ 5.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            ['steps', 'المعايرة'],
            ['strip', 'شريط الدرجات'],
            ['guide', 'التشغيل'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => onSubTabChange(k)}
            className={`rounded-lg px-2 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-[36px] ${
              subTab === k
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'steps' && (
        <div className="space-y-2">
          <p className="text-xs leading-relaxed text-slate-600">
            اعملهم بالترتيب. أعد خطوة 1 لما تغيّر القلم، وخطوة 2 لما تغيّر الماسك أو القلم. القيم بتتحفظ جوه البروفايل النشط.
          </p>

          <details className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              الاختبارات 3 و4 و5 في ملف واحد
            </summary>
            <div className="mt-2 space-y-2 text-xs leading-relaxed text-slate-700">
              <p>
                اعمل خطوة 1 و2 الأول. على الورقة هتلاقي: <strong>المربع</strong> في النص، و
                <strong>خطوط الضغط</strong> الخمسة على الشمال، و<strong>خطوط السرعة</strong> الخمسة لورا المربع. الترقيم دايمًا من قدّام لورا.
              </p>
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50">
                    <th className="border border-slate-200 px-2 py-1.5 text-right font-semibold">على الورقة</th>
                    <th className="border border-slate-200 px-2 py-1.5 text-right font-semibold">معناه</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-slate-200 px-2 py-1 font-mono">40x40</td>
                    <td className="border border-slate-200 px-2 py-1">المربع: كل ضلع 40 مم</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-200 px-2 py-1 font-mono">1-0.3 … 5-1.5</td>
                    <td className="border border-slate-200 px-2 py-1">رقم الخط ثم الضغط (مم): 0.3، 0.6، 0.9، 1.2، 1.5</td>
                  </tr>
                  <tr>
                    <td className="border border-slate-200 px-2 py-1 font-mono">1-20 … 5-90</td>
                    <td className="border border-slate-200 px-2 py-1">رقم الخط ثم السرعة (مم/ث): 20، 35، 50، 70، 90</td>
                  </tr>
                </tbody>
              </table>
              <p>المربع قيس ضلعه الشمال من حرف البيد (المفروض 108 مم) وضلعه القدّام (80 مم).</p>
              <button
                type="button"
                onClick={() => onRunCalibration('all')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>نزّل ملف الاختبارات التلاتة</span>
              </button>
            </div>
          </details>

          <details open className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              1. بروز القلم تحت النوزل
            </summary>
            <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>اللوح والورقة على البيد، والقلم برّه الماسك.</li>
                <li>اعمل Home من الشاشة.</li>
                <li>حرّك الهيد تقريبًا في نص البيد.</li>
                <li>ارفع البيد لحد ما الورقة تقرّب تلامس النوزل — دي نقطة الصفر (0).</li>
                <li>انزل بالبيد عدد الملليمترات اللي عايز القلم يبرز بيها تحت النوزل.</li>
                <li>ركّب القلم في الماسك لحد ما سنّه يلمس الورقة تقريبًا، واربط المسمار.</li>
                <li>لف لزقة على القلم فوق الماسك بالظبط عشان يرجع كل مرة لنفس المكان، واكتب نفس عدد الملليمترات اللي نزلتها تحت.</li>
              </ol>
              <p
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                  tipInfo.status === 'ok'
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-amber-200 bg-amber-50/80 text-amber-900'
                }`}
              >
                {profileName ? (
                  <>
                    البروفايل النشط: <strong>{profileName}</strong> ·{' '}
                  </>
                ) : null}
                أقل بروز آمن تحت النوزل:{' '}
                <strong className="font-mono tabular-nums">{tipInfo.minTip} مم</strong> (أقصى ضغط{' '}
                <bdi className="font-mono tabular-nums">{tipInfo.maxPress}</bdi> + 0.5) · المُفضّل:{' '}
                <strong className="font-mono tabular-nums">{tipInfo.recommendedTip} مم</strong>.
                {tipInfo.status === 'unsafe' && (
                  <>
                    {' '}
                    القيمة الحالية (<bdi className="font-mono tabular-nums">{tipInfo.tip}</bdi> مم) قليلة — زوّد المسافة اللي بتنزلها بالبيد ثم احفظها.
                  </>
                )}
              </p>
              <CalcInput
                label="المسافة اللي نزلتها (بروز القلم مم)"
                value={cz}
                placeholder={String(tipInfo.recommendedTip)}
                onChange={setCz}
              />
              <button
                type="button"
                onClick={calcTip}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
              >
                احفظ بروز القلم
              </button>
              {parseNum(settings.th) > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-900">
                  <span>
                    تنبيه: ارتفاع لوح إضافي = <strong className="font-mono">{settings.th} مم</strong> قد يرفع القلم فوق الورقة.
                  </span>
                  <button
                    type="button"
                    onClick={() => onSaveCalculated('th', 0)}
                    className="shrink-0 rounded border border-amber-300 bg-white px-2 py-1 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                  >
                    صفّره لـ 0
                  </button>
                </div>
              )}
            </div>
          </details>

          <details className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              2. الـ offset
            </summary>
            <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>القلم برّه الماسك، وورقة كبيرة على النص والقدّام.</li>
                <li>نزّل الملف وشغّله.</li>
                <li>لما الهيد يقف، حط القلم لحد اللزقة خلال المهلة.</li>
                <li>بعد ما يرسم +، قيس من مركزها لحرف البيد الشمال والقدّام.</li>
              </ol>
              <button
                type="button"
                onClick={() => onRunCalibration('cross')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>نزّل ملف العلامة</span>
              </button>
              <CalcInput label="من الشمال (مم)" value={c1x} onChange={setC1x} />
              <CalcInput label="من قدّام (مم)" value={c1y} onChange={setC1y} />
              <button
                type="button"
                onClick={calcOffset}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
              >
                احسب الـ offset
              </button>
            </div>
          </details>

          <details className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              3. تأكيد المكان والمقاس (مربع)
            </summary>
            <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>شغّل الملف على ورقة جديدة. المربع 40 مم.</li>
                <li>قيس ضلعه الشمال من حرف البيد الشمال (المفروض 108) وضلعه القدّام (المفروض 80).</li>
                <li>لو فيه فرق، اكتب القياسين ودوس صحّح.</li>
                <li>لو الأضلاع مش 40 أو الزوايا مشوّهة، شوف تثبيت الماسك والسيخين.</li>
              </ol>
              <button
                type="button"
                onClick={() => onRunCalibration('square')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>نزّل ملف المربع</span>
              </button>
              <CalcInput label="الضلع الشمال" value={c2x} onChange={setC2x} />
              <CalcInput label="الضلع القدّام" value={c2y} onChange={setC2y} />
              <button
                type="button"
                onClick={calcSquareFix}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
              >
                صحّح الـ offset
              </button>
            </div>
          </details>

          <details className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              4. ضغط القلم
            </summary>
            <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>الملف بيرسم 5 خطوط بضغط 0.3 و0.6 و0.9 و1.2 و1.5، من قدّام لورا.</li>
                <li>اختار أخف خط كامل من غير تقطيع.</li>
                <li>اكتب رقمه (1 لـ 5) ودوس طبّق. لازم سن القلم يكون 2 مم أو أكتر تحت النوزل.</li>
              </ol>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onRunCalibration('three')}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-xs font-medium text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
                >
                  ملف 3 خطوط
                </button>
                <button
                  type="button"
                  onClick={() => onRunCalibration('press')}
                  className="rounded-lg bg-blue-700 px-2 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
                >
                  ملف 5 خطوط
                </button>
              </div>
              <CalcInput label="رقم أحسن خط (1–5)" value={c3} onChange={setC3} step={1} />
              <button
                type="button"
                onClick={applyPress}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
              >
                طبّق الضغط
              </button>
            </div>
          </details>

          <details className="border-t border-slate-200 pt-2">
            <summary className="cursor-pointer py-1.5 text-sm font-semibold text-slate-900">
              5. السرعة
            </summary>
            <div className="mt-2 space-y-2.5 text-xs leading-relaxed text-slate-700">
              <ol className="list-decimal space-y-1 pr-5">
                <li>الملف بيرسم 5 خطوط متعرجة بسرعات 20 و35 و50 و70 و90، من قدّام لورا.</li>
                <li>اختار أسرع خط حدوده نضيفة ومش مقطّع.</li>
              </ol>
              <button
                type="button"
                onClick={() => onRunCalibration('speed')}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 cursor-pointer min-h-[38px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>نزّل ملف السرعة</span>
              </button>
              <CalcInput label="رقم أحسن خط (1–5)" value={c4} onChange={setC4} step={1} />
              <button
                type="button"
                onClick={applySpeed}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[38px]"
              >
                طبّق السرعة
              </button>
            </div>
          </details>
        </div>
      )}

      {subTab === 'strip' && (
        <div className="space-y-2.5">
          <p className="text-xs leading-relaxed text-slate-600">
            يضيف شريط مربعات بتدرج عدد الطبقات على البيد لاختبار تظليل القلم ودرجات الرمادي.
          </p>
          <p
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] leading-relaxed ${
              strip.pr === strip.pr2
                ? 'border-amber-200 bg-amber-50/80 text-amber-900'
                : 'border-blue-100 bg-blue-50/70 text-blue-900'
            }`}
          >
            {profileName ? (
              <>
                البروفايل النشط: <strong>{profileName}</strong> ·{' '}
              </>
            ) : null}
            سيختبر {strip.n} مربعات بتكرار تصاعدي للطبقات (<strong className="font-mono tabular-nums">1، {1 + strip.rp}، {1 + 2 * strip.rp}… مرة</strong>): من ضغط ناعم{' '}
            <strong className="font-mono tabular-nums">{strip.pr}</strong> مم للباهت حتى{' '}
            <strong className="font-mono tabular-nums">{strip.pr2} مم</strong> في الدرجات الأعلى للأسود.
            {strip.pr === strip.pr2 && (
              <> أول وآخر ضغط متساويين — اختار بروفايل رصاص أو زوّد «ضغط آخر طبقة» عشان تشوف فرق الـ {strip.n} درجات.</>
            )}
          </p>
          {parseNum(settings.th) > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-900">
              <span>
                تنبيه: خانة ارتفاع اللوح الإضافي (<strong className="font-mono">{settings.th} مم</strong>) هترفع أول مربعات في الهوا لو الورقة على البيد مباشرة.
              </span>
              <button
                type="button"
                onClick={() => onSaveCalculated('th', 0)}
                className="shrink-0 rounded border border-amber-300 bg-white px-2 py-1 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                صفّره لـ 0
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setStrip(buildStripFromSettings(settings))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-blue-600 cursor-pointer min-h-[36px]"
          >
            اسحب إعدادات البروفايل النشط
          </button>
          {(
            [
              ['n', 'عدد المربعات', 1],
              ['sz', 'ضلع المربع (مم)', 1],
              ['ly', 'أقصى عدد طبقات', 1],
              ['sp', 'المسافة بين الخطوط (مم)', 0.1],
              ['pn', 'عرض سن القلم (مم)', 0.1],
              ['pr', 'ضغط أول طبقة (مم)', 0.1],
              ['pr2', 'ضغط آخر طبقة (مم)', 0.1],
              ['rp', 'زيادة الإعادة لكل درجة (+مرة)', 1],
              ['an', 'زاوية الخطوط (°)', 1],
            ] as const
          ).map(([key, label, step]) => (
            <label key={key} className="flex items-center justify-between gap-3 text-sm text-slate-700">
              <span>{label}</span>
              <input
                type="number"
                step={step}
                value={strip[key]}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (!Number.isNaN(v)) setStrip((s) => ({ ...s, [key]: v }));
                }}
                className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 min-h-[38px]"
              />
            </label>
          ))}
          <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
            <span>اتجاه الطبقات</span>
            <select
              value={strip.sameAngle ? '1' : '0'}
              onChange={(e) => setStrip((s) => ({ ...s, sameAngle: e.target.value === '1' }))}
              className="w-36 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 min-h-[38px]"
            >
              <option value="0">كل طبقة بزاوية</option>
              <option value="1">كلها نفس الزاوية</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => onAddShadeStrip(strip)}
            className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 cursor-pointer min-h-[42px]"
          >
            ضيف الشريط على البيد
          </button>
        </div>
      )}

      {subTab === 'guide' && (
        <div className="space-y-3 text-sm leading-relaxed text-slate-700">
          <p className="text-xs text-slate-500">
            قائمة أمان وتشغيل سريعة لطابعة Elegoo Centauri Carbon قبل كل رسمة:
          </p>
          <ol className="list-decimal space-y-2.5 pr-5">
            <li>اللوح والورقة متلزقين كويس، ومفيش أي حاجة أعلى من 2.5 مم على البيد.</li>
            <li>القلم برّه الماسك قبل ما تبدأ تشغيل الملف.</li>
            <li>بعد الـ homing الهيد بيقف في النص على Z 30. حط القلم لحد اللزقة واربطه خلال المهلة. خد بالك: النوزل بيكون سخن.</li>
            <li>أول مرة تجرّب فيها إعداد جديد شغّل من غير قلم وإيدك قريبة من زر الإيقاف.</li>
            <li>متستخدمش M600. استخدم Pause ثم Resume، مش Stop.</li>
          </ol>
        </div>
      )}
    </div>
  );
};

const CalcInput: React.FC<{
  label: string;
  value: string;
  step?: number;
  placeholder?: string;
  onChange: (val: string) => void;
}> = ({ label, value, step = 0.1, placeholder, onChange }) => (
  <label className="flex items-center justify-between gap-3 text-sm text-slate-700">
    <span>{label}</span>
    <input
      type="number"
      step={step}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 min-h-[38px]"
    />
  </label>
);
