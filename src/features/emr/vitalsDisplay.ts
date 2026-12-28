import type { VitalEntry, VitalField, VitalKey } from "@/types/emr";

/**
 * Display helpers for the "Past vitals" popup — presentation only. Nothing
 * here changes what is stored or fetched.
 */

// ── Dates: DD-MM-YYYY ────────────────────────────────────────────────────────
/** "2026-11-07" (or an ISO string) → "07-11-2026". No timezone shift. */
export function dmyLabel(day: string | null | undefined): string {
  if (!day) return "—";
  const [y, m, d] = day.slice(0, 10).split("-");
  return y && m && d ? `${d}-${m}-${y}` : "—";
}

const IST_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

/** An ISO instant → "07-11-2026, 03:22 PM", shown in IST (the app's clinical day). */
export function dmyTimeLabel(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const p = Object.fromEntries(IST_PARTS.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year}, ${p.hour}:${p.minute} ${String(p.dayPeriod ?? "").toUpperCase()}`.trim();
}

/** An epoch (ms) → "07-11-2026" in IST — chart ticks and tooltips. */
export function dmyFromEpoch(t: number): string {
  return dmyTimeLabel(new Date(t).toISOString()).split(",")[0];
}

/** "2026-11-07" ⇄ "07-11-2026" for the filter inputs. Returns "" / null when not a real date. */
export const isoToDmy = (iso: string) => (iso ? dmyLabel(iso) : "");
export function dmyToIso(text: string): string | null {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  const real = probe.getUTCFullYear() === y && probe.getUTCMonth() === mo - 1 && probe.getUTCDate() === d;
  return real && y >= 1900 ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

// ── Column order & headers ───────────────────────────────────────────────────
/**
 * Clinical importance (after Date & time): blood pressure first, then the other
 * vital signs, then body measurements, with Height · Weight · BMI together at
 * the end. Every existing vital stays; none is combined or duplicated.
 */
export const PAST_VITALS_COLUMNS: VitalKey[] = [
  "bpSystolic",
  "bpDiastolic",
  "spo2Percent",
  "pulseRateBpm",
  "heartRateBpm",
  "respiratoryRate",
  "temperatureF",
  "waistCm",
  "hipCm",
  "waistHipRatio",
  "headCircumferenceCm",
  "heightCm",
  "weightKg",
  "bmi",
];

/** Title Case column labels (the server sends sentence case, e.g. "BP systolic"). */
export const VITAL_HEADER: Record<string, string> = {
  bpSystolic: "BP Systolic",
  bpDiastolic: "BP Diastolic",
  spo2Percent: "SpO₂",
  pulseRateBpm: "Pulse Rate",
  heartRateBpm: "Heart Rate",
  respiratoryRate: "Respiratory Rate",
  temperatureF: "Temperature",
  waistCm: "Waist",
  hipCm: "Hip",
  waistHipRatio: "Waist-Hip Ratio",
  headCircumferenceCm: "Head Circumference",
  heightCm: "Height",
  weightKg: "Weight",
  bmi: "BMI",
};
export const headerLabel = (f: { key: string; label: string }) =>
  VITAL_HEADER[f.key] ?? f.label.replace(/\b\w/g, (c) => c.toUpperCase());

// ── Reference ranges ─────────────────────────────────────────────────────────
export type VitalFlag = "high" | "low" | null;
/** One side may be open (null): weight only has an upper limit. */
export interface ReferenceRange {
  min: number | null;
  max: number | null;
}

/**
 * The ONE place the popup decides "outside the adult reference range".
 *
 * Every range comes from the server (`field.normal`, backend
 * config/vitalsRanges.js) EXCEPT blood pressure: the server only evaluates BP as
 * one combined verdict and advertises no per-side range, so systolic and
 * diastolic carry the baseline below and are each compared on their own.
 * Weight and height have no range independent of each other, so they are
 * never flagged (BMI is the signal for those).
 */
export const BP_BASELINE: Partial<Record<VitalKey, ReferenceRange>> = {
  bpSystolic: { min: 100, max: 140 },
  bpDiastolic: { min: 60, max: 90 },
};

/**
 * Other limits chosen by the product owner (not from the server's ranges).
 * Weight: anything above 100 kg is flagged — a screening cue (and a catch for
 * typos such as 450), not a diagnosis; there is no lower limit.
 */
export const EXTRA_BASELINE: Partial<Record<VitalKey, ReferenceRange>> = {
  weightKg: { min: null, max: 100 },
};

/**
 * Fixed ranges used by the popup so every reading is checked even when the
 * server has not sent `field.normal` (or has marked it `unknown` because the
 * patient's age is not known). These are display cues only — the stored value
 * and the server's clinical status are never changed.
 */
export const LOCAL_BASELINE: Partial<Record<VitalKey, ReferenceRange>> = {
  ...BP_BASELINE,
  ...EXTRA_BASELINE,
  pulseRateBpm: { min: 60, max: 100 },
  heartRateBpm: { min: 60, max: 100 },
  temperatureF: { min: 96.8, max: 99.0 },
  spo2Percent: { min: 95, max: 100 },
  respiratoryRate: { min: 12, max: 20 },
  bmi: { min: 18.5, max: 22.9 },
};

export function referenceRange(key: VitalKey, field?: VitalField): ReferenceRange | null {
  const local = LOCAL_BASELINE[key];
  if (local) return local;
  const n = field?.normal;
  return n && (n.min != null || n.max != null) ? { min: n.min ?? null, max: n.max ?? null } : null;
}

/**
 * The server marks every value of a child's / no-date-of-birth reading
 * `adult_ranges_only`; low values are only called out when the range is known
 * to apply. High values are always shown in red — a high reading is abnormal
 * at any age, and a missing date of birth must not hide it.
 */
const isAdultContext = (e: VitalEntry) => !Object.values(e.statuses).some((s) => s?.reason === "adult_ranges_only");

/** "high" above the upper limit, "low" below the lower one (limits inclusive), else null. */
export function flagVital(entry: VitalEntry, key: VitalKey, field?: VitalField): VitalFlag {
  const value = entry.values[key];
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const range = referenceRange(key, field);
  if (!range) return null;
  // SpO₂ above 100 is a data error, not a high reading.
  if (key === "spo2Percent" && value > 100) return null;
  const status = entry.statuses[key];
  const adultOnly = status?.reason === "adult_ranges_only";
  // An `unknown` verdict on a server-ranged field means "not evaluated".
  // Local baselines (BP, weight, etc.) are always evaluated by the popup.
  if (status?.status === "unknown" && !adultOnly && !LOCAL_BASELINE[key]) return null;
  if (range.max != null && value > range.max) return "high";
  if (!isAdultContext(entry)) return null;
  return range.min != null && value < range.min ? "low" : null;
}

/** "100–140", "up to 100" or "at least 60". */
export const rangeText = (r: ReferenceRange): string =>
  r.min != null && r.max != null ? `${r.min}–${r.max}` : r.max != null ? `up to ${r.max}` : `at least ${r.min}`;

export const flagText = (flag: VitalFlag, range: ReferenceRange | null, unit: string): string =>
  !flag || !range ? "" : `${flag === "high" ? "Above" : "Below"} reference range (${rangeText(range)}${unit ? ` ${unit}` : ""})`;
