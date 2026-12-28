/**
 * How an allergy is worded and coloured. The colour always comes with a text
 * label and an icon, and always from what was ASSESSED (severity / clinical
 * criticality) — never from the allergen's name or category.
 */
import { CARD_TONES, type CardTone } from "@/theme/palette";
import type { AllergyRisk, AllergyWarningLevel } from "@/types/allergy";

export const CATEGORY_LABEL: Record<string, string> = {
  medication: "Medication / Drug",
  food: "Food",
  environmental: "Environmental",
  pollen: "Pollen",
  dust_mite: "Dust / Dust mite",
  animal: "Animal / Pet",
  insect: "Insect sting",
  latex: "Latex",
  contrast_media: "Contrast media",
  chemical: "Chemical",
  other: "Other",
};
export const categoryLabel = (c: string | null | undefined) => (c ? (CATEGORY_LABEL[c] ?? c) : "Uncategorised");

export const SEVERITY_LABEL: Record<string, string> = { mild: "Mild", moderate: "Moderate", severe: "Severe" };
export const CRITICALITY_LABEL: Record<string, string> = {
  low: "Low risk",
  high: "High risk",
  unable_to_assess: "Unable to assess",
};
export const VERIFICATION_LABEL: Record<string, string> = {
  unverified: "Unverified",
  reviewed: "Reviewed",
  confirmed: "Confirmed",
  refuted: "Refuted",
  entered_in_error: "Entered in error",
};
export const SOURCE_LABEL: Record<string, string> = {
  patient: "Patient reported",
  doctor: "Recorded by a doctor",
  clinic: "Recorded by a clinic",
  admin: "Recorded by an administrator",
};

export const severityLabel = (s: string | null | undefined) => (s ? (SEVERITY_LABEL[s] ?? s) : "Severity not yet assessed");

/** Same rule as the server (utils/allergyMatching.riskLevel): the higher concern wins. */
export function riskOf(a: { severity?: string | null; criticality?: string | null }): AllergyRisk {
  if (a.criticality === "high" || a.severity === "severe") return "severe";
  if (a.severity === "moderate") return "moderate";
  if (a.severity === "mild" || a.criticality === "low") return "mild";
  return "unknown";
}

export const RISK_ORDER: Record<AllergyRisk, number> = { severe: 0, moderate: 1, unknown: 2, mild: 3 };

/** The most concerning risk in a list, or null for an empty list. */
export const highestRisk = (list: { severity?: string | null; criticality?: string | null }[]): AllergyRisk | null =>
  list.map(riskOf).sort((a, b) => RISK_ORDER[a] - RISK_ORDER[b])[0] ?? null;

export interface RiskStyle {
  tone: CardTone;
  icon: string;
  /** Short badge text. */
  label: string;
  /** Panel heading when this is the highest risk on record. */
  heading: string;
}

export const RISK_STYLE: Record<AllergyRisk, RiskStyle> = {
  severe: { tone: "red", icon: "FiAlertOctagon", label: "Severe / high risk", heading: "SEVERE ALLERGY ALERT" },
  moderate: { tone: "orange", icon: "FiAlertTriangle", label: "Moderate risk", heading: "ALLERGY ALERT — MODERATE RISK" },
  mild: { tone: "green", icon: "FiInfo", label: "Mild / low risk", heading: "RECORDED ALLERGY — MILD / LOW RISK" },
  unknown: {
    tone: "blue",
    icon: "FiHelpCircle",
    label: "Severity not yet assessed",
    heading: "ALLERGY ALERT — SEVERITY NOT YET ASSESSED",
  },
};

export const WARNING_STYLE: Record<AllergyWarningLevel, { tone: CardTone; icon: string; label: string }> = {
  severe: { tone: "red", icon: "FiAlertOctagon", label: "Severe / high risk" },
  moderate: { tone: "orange", icon: "FiAlertTriangle", label: "Moderate risk" },
  mild: { tone: "green", icon: "FiInfo", label: "Mild / low risk" },
  review: { tone: "blue", icon: "FiHelpCircle", label: "Clinical review needed" },
};

export const toneOf = (tone: CardTone) => CARD_TONES[tone];

export const MATCH_TEXT: Record<string, (term: string) => string> = {
  ingredient: (t) => `Recorded composition contains “${t}”`,
  verified_substance: (t) => `Recorded composition contains “${t}”, a verified related substance`,
  unverified_substance: (t) => `Possible match on “${t}” — this catalogue mapping is not verified`,
  name_only: (t) => `“${t}” appears in the medicine name only — ingredients not confirmed`,
};

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
/** An instant as a calendar day in India; "Not recorded" for records older than the module. */
export const recordedDay = (iso: string | null | undefined) => (iso ? DATE.format(new Date(iso)) : "Not recorded");

export const words = (v: string | null | undefined) => (v ? v.replace(/_/g, " ") : "unknown");
