// Vitals tracker: blood pressure, blood sugar, weight, pulse and SpO2.
// Readings are classified against general adult reference ranges so the app can
// flag out-of-range values. This is screening information, never a diagnosis:
// every flag tells the person to talk to their doctor, and "urgent" readings
// point to 112 / the nearest hospital, like the rest of the app.

export const VITAL_KINDS = ['bp', 'sugar', 'weight', 'pulse', 'spo2'];
export const SUGAR_CONTEXTS = ['fasting', 'after_meal', 'random'];

export const VITAL_META = {
  bp: { label: 'Blood pressure', unit: 'mmHg', two: true, min: [50, 30], max: [260, 160] },
  sugar: { label: 'Blood sugar', unit: 'mg/dL', min: [20], max: [600] },
  weight: { label: 'Weight', unit: 'kg', min: [1], max: [300] },
  pulse: { label: 'Pulse', unit: 'bpm', min: [20], max: [250] },
  spo2: { label: 'Oxygen (SpO2)', unit: '%', min: [50], max: [100] },
};

/** Reference ranges shown in the app next to the chart (general adult guidance). */
export const VITAL_RANGES = {
  bp: 'Normal below 130/80. 130–139 / 80–89 is raised. 140/90 or more is high. Below 90/60 is low. 180/120 or more needs care now.',
  sugar: 'Fasting: 70–99 normal, 100–125 raised, 126+ high. 2 h after a meal: below 140 normal, 140–199 raised, 200+ high. Below 70 is low.',
  weight: 'No flag — watch the trend. Sudden gain or loss is worth mentioning to your doctor.',
  pulse: 'Resting pulse 50–100 is typical. Below 50 or above 100 at rest is worth checking.',
  spo2: '95–100% is normal. 92–94% is low. Below 92% needs care now.',
};

const R = (level, note) => ({ level, note });
const NOTE = {
  normal: 'In the usual range.',
  raised: 'A little above the usual range. Keep tracking and mention it at your next visit.',
  high: 'Above the usual range. Please talk to your doctor.',
  low: 'Below the usual range. Please talk to your doctor.',
  urgent: 'Far outside the usual range. Seek medical care now — call 112 if you feel unwell.',
};

/** Classify one reading → { level: normal|raised|high|low|urgent|none, note }. */
export function classify(kind, v1, v2, context) {
  if (kind === 'bp') {
    if (v1 >= 180 || v2 >= 120) return R('urgent', NOTE.urgent);
    if (v1 < 90 || v2 < 60) return R('low', NOTE.low);
    if (v1 >= 140 || v2 >= 90) return R('high', NOTE.high);
    if (v1 >= 130 || v2 >= 80) return R('raised', NOTE.raised);
    return R('normal', NOTE.normal);
  }
  if (kind === 'sugar') {
    if (v1 < 54 || v1 >= 300) return R('urgent', NOTE.urgent);
    if (v1 < 70) return R('low', NOTE.low);
    if (context === 'fasting') return v1 >= 126 ? R('high', NOTE.high) : v1 >= 100 ? R('raised', NOTE.raised) : R('normal', NOTE.normal);
    if (context === 'after_meal') return v1 >= 200 ? R('high', NOTE.high) : v1 >= 140 ? R('raised', NOTE.raised) : R('normal', NOTE.normal);
    return v1 >= 200 ? R('high', NOTE.high) : R('normal', NOTE.normal);
  }
  if (kind === 'pulse') {
    if (v1 < 40 || v1 > 130) return R('urgent', NOTE.urgent);
    if (v1 < 50) return R('low', NOTE.low);
    if (v1 > 100) return R('high', NOTE.high);
    return R('normal', NOTE.normal);
  }
  if (kind === 'spo2') {
    if (v1 < 92) return R('urgent', NOTE.urgent);
    if (v1 < 95) return R('low', NOTE.low);
    return R('normal', NOTE.normal);
  }
  return R('none', '');
}

/** "120/80 mmHg", "98 mg/dL" … */
export function formatValue(kind, v1, v2) {
  const m = VITAL_META[kind];
  return `${kind === 'bp' ? `${v1}/${v2}` : v1} ${m.unit}`;
}

/** Add classification + display text to a DB row. */
export function vitalOut(row) {
  const c = classify(row.kind, row.value1, row.value2, row.context);
  return { ...row, level: c.level, note: c.note, display: formatValue(row.kind, row.value1, row.value2) };
}
