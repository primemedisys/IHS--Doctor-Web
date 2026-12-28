import { titleCase } from "./format";

/**
 * Presentation vocabulary for the professional diagnosis form.
 *
 * Diagnosis TYPES come from the backend catalogue (`catalog.diagnosisTypes`) —
 * the server owns that enum. The lists below are the additional structured
 * fields kept in `clinical_entries.details` (a free JSON map on the server), so
 * they live in ONE place here instead of being hardcoded across components.
 */

export const DIAGNOSIS_STAGE_OPTIONS = [
  "Stage I",
  "Stage II",
  "Stage III",
  "Stage IV",
  "Mild",
  "Moderate",
  "Severe",
];

export const DIAGNOSIS_BODY_SITE_OPTIONS = [
  "Head",
  "Neck",
  "Chest",
  "Abdomen",
  "Back",
  "Pelvis",
  "Upper limb",
  "Lower limb",
  "Left eye",
  "Right eye",
  "Skin",
];

/** A label/value pair for a select field. */
export interface Option {
  value: string;
  label: string;
}

export const DIAGNOSIS_LATERALITY: Option[] = [
  { value: "not_applicable", label: "Not applicable" },
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
  { value: "bilateral", label: "Bilateral" },
];

export const DIAGNOSIS_CLINICAL_STATUS: Option[] = [
  { value: "active", label: "Active" },
  { value: "resolved", label: "Resolved" },
  { value: "chronic", label: "Chronic" },
  { value: "inactive", label: "Inactive" },
  { value: "under_observation", label: "Under observation" },
];

export const DIAGNOSIS_PRIORITY: Option[] = [
  { value: "routine", label: "Routine" },
  { value: "moderate", label: "Moderate" },
  { value: "urgent", label: "Urgent" },
  { value: "critical", label: "Critical" },
];

const labelOf = (options: Option[], value: string | null | undefined) =>
  options.find((o) => o.value === value)?.label ?? titleCase(value);

export const lateralityLabel = (v: string | null | undefined) => labelOf(DIAGNOSIS_LATERALITY, v);
export const clinicalStatusLabel = (v: string | null | undefined) => labelOf(DIAGNOSIS_CLINICAL_STATUS, v);
export const priorityLabel = (v: string | null | undefined) => labelOf(DIAGNOSIS_PRIORITY, v);

/** Friendly labels for the structured details shown in the past-diagnoses table. */
export const DIAGNOSIS_DETAIL_LABELS: Record<string, string> = {
  stage: "Stage",
  bodySite: "Body site",
  laterality: "Laterality",
  onsetDate: "Onset",
  duration: "Duration",
  clinicalStatus: "Clinical status",
  priority: "Priority",
  symptoms: "Symptoms / findings",
  evidence: "Supporting evidence",
  followUp: "Follow-up",
};
