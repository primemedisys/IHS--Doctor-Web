"use client";

/** Medication allergy warnings on a prescription — at selection and at signing. */
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import type { AllergyAcknowledgement, AllergyCheckResult, AllergyWarning } from "@/types/allergy";
import { MATCH_TEXT, RISK_STYLE, severityLabel, toneOf, VERIFICATION_LABEL, WARNING_STYLE } from "../format";

/** The server's minimum for the reason a severe warning needs. */
export const REASON_MIN = 5;

export type Decisions = Record<string, { checked: boolean; reason: string }>;

/** True once every warning that needs a decision has one. */
export const allDecided = (warnings: AllergyWarning[], decisions: Decisions) =>
  warnings.every((w) => {
    if (!w.requiresAcknowledgement) return true;
    const d = decisions[w.key];
    return Boolean(d?.checked) && (!w.requiresReason || d!.reason.trim().length >= REASON_MIN);
  });

export const toAcknowledgements = (warnings: AllergyWarning[], decisions: Decisions): AllergyAcknowledgement[] =>
  warnings
    .filter((w) => decisions[w.key]?.checked)
    .map((w) => ({ key: w.key, reason: decisions[w.key]!.reason.trim() }));

export function WarningCard({
  warning: w,
  decision,
  onDecide,
}: {
  warning: AllergyWarning;
  /** Provide with `onDecide` to collect the doctor's decision (signing). */
  decision?: { checked: boolean; reason: string };
  onDecide?: (d: { checked: boolean; reason: string }) => void;
}) {
  const style = WARNING_STYLE[w.level];
  const t = toneOf(style.tone);
  const value = decision ?? { checked: false, reason: "" };
  return (
    <Box
      role={w.level === "severe" ? "alert" : "group"}
      aria-label={`Medication allergy warning: ${w.medicineName} and ${w.allergen}`}
      sx={{ border: w.level === "severe" ? 2 : 1, borderColor: t.fg, borderRadius: 2, bgcolor: t.bg, px: 1.5, py: 1, minWidth: 0 }}
    >
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", gap: 0.75, flexWrap: "wrap", color: t.heading }}>
        <Icon name={style.icon} size={18} />
        <Typography sx={{ fontWeight: 800, fontSize: 13.5, letterSpacing: "0.02em" }}>MEDICATION ALLERGY WARNING</Typography>
        <Chip size="small" label={style.label} sx={{ height: 20, fontWeight: 700, bgcolor: "#fff", color: t.heading, border: 1, borderColor: t.fg }} />
        {w.certainty === "uncertain" && <Chip size="small" variant="outlined" label="Uncertain match" sx={{ height: 20 }} />}
      </Stack>
      <Typography variant="body2" sx={{ mt: 0.5 }}>
        This medicine may be associated with a recorded allergy for this patient.
      </Typography>
      <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
        Patient allergy: <b>{w.allergen}</b> · Selected medicine: <b>{w.medicineName}</b>
      </Typography>
      <Typography variant="body2">
        Recorded reaction: <b>{w.reaction || "Not recorded"}</b> · Severity: <b>{severityLabel(w.severity)}</b>
        {w.riskLevel !== "unknown" ? ` · ${RISK_STYLE[w.riskLevel].label}` : ""} · {VERIFICATION_LABEL[w.verificationStatus]}
      </Typography>
      <Typography variant="caption" component="div" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
        {MATCH_TEXT[w.matchBasis]?.(w.matchedTerm)}
        {w.composition ? ` (composition: ${w.composition})` : ""}
      </Typography>

      {onDecide && w.requiresAcknowledgement && (
        <Box sx={{ mt: 0.5 }}>
          <FormControlLabel
            control={<Checkbox size="small" checked={value.checked} onChange={(e) => onDecide({ ...value, checked: e.target.checked })} />}
            label={<Typography variant="body2" sx={{ fontWeight: 600 }}>I have reviewed this warning and decide to prescribe {w.medicineName}</Typography>}
          />
          {w.requiresReason && (
            <TextField
              size="small"
              fullWidth
              required
              label="Override reason (recorded)"
              value={value.reason}
              onChange={(e) => onDecide({ ...value, reason: e.target.value })}
              error={value.checked && value.reason.trim().length < REASON_MIN}
              helperText={`At least ${REASON_MIN} characters`}
              slotProps={{ htmlInput: { maxLength: 500 } }}
              sx={{ bgcolor: "#fff", borderRadius: 1 }}
            />
          )}
        </Box>
      )}
    </Box>
  );
}

/**
 * What could not be compared, and the limits of the check — shown whenever the
 * patient has an allergy that medicines are compared with, so a quiet result is
 * never read as "safe".
 */
export function CheckNotes({ check }: { check: AllergyCheckResult }) {
  if (!check.allergies.length) return null;
  return (
    <Stack spacing={0.75}>
      {check.unchecked.length > 0 && (
        <Alert severity="info" icon={<Icon name="FiHelpCircle" size={18} />} sx={{ py: 0 }}>
          Clinical review needed — no recorded composition, so ingredients could not be checked:{" "}
          <b>{check.unchecked.map((u) => u.medicineName).join(", ")}</b>
        </Alert>
      )}
      <Typography variant="caption" color="text.secondary">
        Checked against: {check.allergies.map((a) => a.allergen).join(", ")}. {check.disclaimer}
      </Typography>
    </Stack>
  );
}
