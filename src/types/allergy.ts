/**
 * Allergy records (backend migration 061). One shape for every doctor screen.
 * `severity` (how bad the reaction was) and `criticality` (clinical risk) are
 * separate assessments; null means not assessed.
 */
export type AllergySeverity = "mild" | "moderate" | "severe";
export type AllergyCriticality = "low" | "high" | "unable_to_assess";
export type AllergyVerification = "unverified" | "reviewed" | "confirmed" | "refuted" | "entered_in_error";
export type AllergyRecordStatus = "active" | "inactive";
export type AllergySource = "patient" | "doctor" | "clinic" | "admin";

export interface AllergyRecord {
  id: string;
  allergyId: string;
  name: string;
  genericName: string | null;
  category: string | null;
  reaction: string | null;
  severity: AllergySeverity | null;
  criticality: AllergyCriticality | null;
  onsetDate: string | null;
  notes: string | null;
  verificationStatus: AllergyVerification;
  recordStatus: AllergyRecordStatus;
  statusReason: string | null;
  source: AllergySource;
  recordedBy: { id: string; name: string } | null;
  reviewedBy: { id: string; name: string } | null;
  reviewedAt: string | null;
  reviewRequest: { type: "removal" | "correction"; note: string | null; requestedAt: string | null } | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AllergyHistoryEvent {
  id: string;
  recordId: string | null;
  allergen: string | null;
  event: string;
  changes: { before: Record<string, string | null> | null; after: Record<string, string | null> } | null;
  reason: string | null;
  actor: { id: string; name: string; role: string } | null;
  actorRole: string | null;
  createdAt: string;
}

export interface PatientAllergyOverview {
  patient: { id: string; name: string };
  /** False for a doctor who is not yet verified: read only. */
  canReview: boolean;
  noKnownAllergies: boolean;
  records: AllergyRecord[];
  history: AllergyHistoryEvent[];
}

export interface AllergyCatalogItem {
  id: string;
  name: string;
  genericName: string | null;
  category: string | null;
  synonyms: string[];
}

export interface AllergyDetailsInput {
  severity?: AllergySeverity | null;
  criticality?: AllergyCriticality | null;
  reaction?: string | null;
  onsetDate?: string | null;
  notes?: string | null;
}

export interface DoctorAllergyAdd extends AllergyDetailsInput {
  allergyId: number;
  verificationStatus: "confirmed" | "reviewed";
}

export interface DoctorAllergyReview extends AllergyDetailsInput {
  verificationStatus: Exclude<AllergyVerification, "unverified">;
  recordStatus?: AllergyRecordStatus;
  reason?: string | null;
}

// ── Prescription safety check ───────────────────────────────────────────────
export type AllergyWarningLevel = "severe" | "moderate" | "mild" | "review";
export type AllergyRisk = "severe" | "moderate" | "mild" | "unknown";
export type AllergyMatchBasis = "ingredient" | "verified_substance" | "unverified_substance" | "name_only";

export interface AllergyCheckLine {
  medicineName: string;
  medicineId?: string | null;
  medicineMasterId?: string | null;
}

export interface AllergySummaryForCheck {
  recordId: string;
  allergyId: string;
  allergen: string;
  category: string | null;
  reaction: string | null;
  severity: AllergySeverity | null;
  criticality: AllergyCriticality | null;
  verificationStatus: AllergyVerification;
  source: AllergySource;
}

export interface AllergyWarning extends AllergySummaryForCheck {
  /** Identifies this exact warning; sent back with the acknowledgement. */
  key: string;
  itemIndex: number;
  medicineName: string;
  medicineId: string | null;
  medicineMasterId: string | null;
  composition: string | null;
  matchBasis: AllergyMatchBasis;
  matchedTerm: string;
  riskLevel: AllergyRisk;
  certainty: "potential" | "uncertain";
  level: AllergyWarningLevel;
  requiresAcknowledgement: boolean;
  requiresReason: boolean;
}

export interface AllergyCheckResult {
  allergies: AllergySummaryForCheck[];
  noKnownAllergies: boolean;
  warnings: AllergyWarning[];
  /** Lines with no recorded composition — only their name could be compared. */
  unchecked: { itemIndex: number; medicineName: string }[];
  disclaimer: string;
}

export interface AllergyAcknowledgement {
  key: string;
  reason?: string;
}
