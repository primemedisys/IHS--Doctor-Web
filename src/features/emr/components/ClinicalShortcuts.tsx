"use client";

/**
 * Clinical shortcut cards under the patient header: Medical Records,
 * Diagnosis Records, Treatment Summary, then Allergies and Chronic Conditions.
 *
 * A lens over data the Workbench already loads, never a second store:
 *   - the structured history (GET /doctor/emr/patients/:id/history), the same
 *     cached query Previous Consultations reads, so no extra request;
 *   - the patient's documents (GET /doctor/emr/patients/:id/documents), which
 *     only ever contain what this doctor may open.
 * Both are filtered by the server for consent, so a count can never include a
 * record the doctor cannot see. Every number is counted from those rows.
 *
 * Each card opens its own full page under /dashboard/workbench/patients/:id/
 * (clinical-records | medical-reports | diagnosis-records | treatment-summary).
 */
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import ButtonBase from "@mui/material/ButtonBase";
import Divider from "@mui/material/Divider";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { AccentTile, type AccentKey } from "@/components/common/AccentTile";
import { CARD_TONES, type CardTone } from "@/theme/palette";
import { AllergyAlertPanel } from "@/features/allergies";
import { useMedicalHistory } from "../hooks";
import { dayLabel, istToday } from "../format";
import { ROUTES } from "@/constants/routes";
import { currentMedicines } from "../records/derive";
import { pastConsultations } from "./PreviousVisits";
import { useRecordAccess } from "./RecordAccess";
import type { EmrIdentity, HistoryConsultation, HistoryRx, MedicalHistory } from "@/types/emr";

// ── Counting (pure; every figure comes from the rows the server sent) ───────

const latest = (dates: (string | null | undefined)[]) =>
  dates.filter((d): d is string => Boolean(d)).map((d) => d.slice(0, 10)).sort().at(-1) ?? null;

/** Finalized prescriptions from earlier visits — never today's, never a draft. */
export function previousPrescriptions(h: MedicalHistory, currentBookingId: string | null): HistoryRx[] {
  return h.prescriptions.filter((rx) => rx.status === "finalized" && (rx.bookingId == null || rx.bookingId !== currentBookingId));
}

const rxDate = (rx: HistoryRx) => rx.visitDate ?? rx.finalizedAt?.slice(0, 10) ?? rx.createdAt?.slice(0, 10) ?? null;

/** Entries recorded in a past consultation: complaints, examinations, diagnoses, tests, notes, vitals readings. */
const recordCount = (c: HistoryConsultation) =>
  c.complaints.length +
  c.examinations.length +
  (c.diagnoses?.length ?? 0) +
  (c.investigations?.length ?? 0) +
  (c.notes?.length ?? 0) +
  (c.consultationNotes?.length ?? 0) +
  c.vitals.length;

// ── Card ────────────────────────────────────────────────────────────────────

interface Stat { label: string; value: string }

/** The four shortcut accents map straight onto full-card pastel tones. */
const SHORTCUT_TONE: Partial<Record<AccentKey, CardTone>> = {
  purple: "purple",
  teal: "teal",
  orange: "orange",
  green: "green",
  red: "red",
  navy: "blue",
  grey: "gray",
  amber: "orange",
};

function ShortcutCard({
  title,
  icon,
  accent,
  description,
  stats,
  empty,
  footer,
  loading,
  error,
  onOpen,
  action,
}: {
  title: string;
  icon: string;
  accent: AccentKey;
  description: string;
  stats: Stat[];
  /** Shown instead of the figures when there is nothing to count. */
  empty: string | null;
  footer?: ReactNode;
  loading: boolean;
  error: boolean;
  onOpen: () => void;
  action: string;
}) {
  const card = CARD_TONES[SHORTCUT_TONE[accent] ?? "gray"];
  return (
    <Paper
      variant="outlined"
      sx={(t) => ({
        borderRadius: `${t.tokens.radius.xl}px`,
        overflow: "hidden",
        minWidth: 0,
        display: "flex",
        bgcolor: card.bg,
        borderColor: card.border,
        boxShadow: `0 1px 2px ${alpha(card.fg, 0.08)}`,
        transition: t.transitions.create(["box-shadow", "transform", "border-color"], { duration: 150 }),
        "&:hover": { transform: "translateY(-2px)", borderColor: card.fg, boxShadow: `0 6px 16px ${alpha(card.fg, 0.22)}` },
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
      })}
    >
      <ButtonBase
        onClick={onOpen}
        aria-label={`${title} — ${action}`}
        sx={(t) => ({
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "stretch",
          textAlign: "left",
          px: 1.5,
          pt: 1.25,
          pb: 1,
          minHeight: 132,
          transition: t.transitions.create(["background-color", "box-shadow"], { duration: 150 }),
          "&:hover": { bgcolor: "rgba(255,255,255,0.35)" },
          "&:hover .shortcut-arrow": { transform: "translateX(2px)" },
          "&.Mui-focusVisible": { boxShadow: `inset 0 0 0 2px ${card.fg}` },
        })}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
          <AccentTile icon={icon} accent={accent} size={30} iconSize={15} sx={{ bgcolor: "rgba(255,255,255,0.7)", color: card.fg }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle2" component="h3" sx={{ fontWeight: 700, fontSize: 14, color: card.heading, lineHeight: 1.3 }} title={description}>
              {title}
            </Typography>
          </Box>
        </Stack>

        <Box sx={{ flex: 1, mt: 1 }}>
          {loading ? (
            <Typography variant="body2" sx={{ color: card.fg }}>Loading…</Typography>
          ) : error ? (
            <Typography variant="body2" color="error">Couldn&apos;t load these records.</Typography>
          ) : empty ? (
            <Typography variant="body2" sx={{ color: card.fg }}>{empty}</Typography>
          ) : (
            <Box
              component="dl"
              sx={{
                m: 0,
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                columnGap: 1.25,
                rowGap: 0.6,
                "& dt": { fontSize: 11, fontWeight: 600, color: card.fg, lineHeight: 1.35 },
                "& dd": { m: 0, mt: 0.25, fontSize: 14.5, fontWeight: 700, lineHeight: 1.25, color: card.heading, fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" },
              }}
            >
              {stats.map((s) => (
                <Box key={s.label} sx={{ minWidth: 0 }}>
                  <dt>{s.label}</dt>
                  <dd>{s.value}</dd>
                </Box>
              ))}
            </Box>
          )}
          {!loading && !error && footer ? <Box sx={{ mt: 1 }}>{footer}</Box> : null}
        </Box>

        <Divider sx={{ mt: 1, mb: 0.75, borderColor: card.border }} />
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color: card.fg }}>
          <Typography variant="caption" sx={{ fontWeight: 700, fontSize: 12 }}>{action}</Typography>
          <Box className="shortcut-arrow" sx={{ display: "flex", transition: "transform 150ms" }}>
            <Icon name="FiArrowRight" size={14} />
          </Box>
        </Stack>
      </ButtonBase>
    </Paper>
  );
}

/** A small lock line on a card when some of that kind of record needs the patient's approval. */
function CardLock({ text }: { text: string }) {
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color: "text.secondary" }}>
      <Icon name="FiLock" size={12} />
      <Typography variant="caption" color="text.secondary">{text}</Typography>
    </Stack>
  );
}

// ── The section ─────────────────────────────────────────────────────────────

export function ClinicalShortcuts({
  patientId,
  currentBookingId,
}: {
  patientId: string;
  currentBookingId: string | null;
  patient?: EmrIdentity;
}) {
  const router = useRouter();
  const history = useMedicalHistory(patientId);
  const access = useRecordAccess();
  const go = (page: "clinical-dashboard" | "clinical-records" | "medical-reports" | "diagnosis-records" | "chronic-conditions" | "treatment-summary") => () =>
    router.push(ROUTES.dashboard.emrRecords(patientId, page, currentBookingId));

  const h = history.data;
  const hLoading = history.isLoading;
  const hError = history.isError;

  // 1. Clinical records — earlier visits only (never today's, upcoming or no-show).
  const past = h ? pastConsultations(h, currentBookingId) : [];
  const capped = h?.capped.consultations ? "+" : "";
  const rxs = h ? previousPrescriptions(h, currentBookingId) : [];
  const rxCapped = h?.capped.prescriptions ? "+" : "";
  const doctorCount = new Set(past.map((c) => c.visit.doctor?.id).filter(Boolean)).size;

  // 3. Diagnoses — structured entries plus diagnoses written on older prescriptions.
  const dxRows = h ? [...h.diagnoses.map((d) => ({ visit: d.bookingId, date: d.visitDate ?? d.recordedOn ?? d.createdAt })), ...h.prescriptionDiagnoses.map((d) => ({ visit: d.bookingId, date: d.visitDate ?? d.date }))] : [];
  const dxCurrent = dxRows.filter((r) => currentBookingId != null && r.visit === currentBookingId).length;
  const dxLocked = Boolean(access?.access && !access.granted("diagnoses"));

  // 4. Treatment — signed prescriptions; "current" = inside the duration the prescriber wrote.
  const medicines = new Set(rxs.flatMap((rx) => rx.items.map((i) => `${i.medicineName.trim().toLowerCase()}|${(i.strength ?? "").replace(/\s+/g, "").toLowerCase()}`)));
  const currentMeds = h ? new Set(currentMedicines(h, istToday()).map((m) => m.item.medicineName.trim().toLowerCase())).size : 0;
  const medsLocked = Boolean(access?.access && !access.granted("medications"));

  // 5. Chronic conditions — recorded separately from diagnoses; retired entries are not active.
  const chronic = h ? h.longTermConditions.filter((c) => c.status !== "entered_in_error") : [];
  const chronicDoctors = new Set(chronic.map((c) => c.author?.id ?? c.author?.name).filter(Boolean)).size;
  const chronicCategories = new Set(chronic.map((c) => c.category).filter(Boolean)).size;

  return (
    <Box component="section" aria-label="Clinical summary">
      <Box
        sx={{
          display: "grid",
          gap: 1.25,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" },
        }}
      >
        <ShortcutCard
          title="Medical Records"
          icon="FiClipboard"
          accent="purple"
          description="Previous consultations and what was recorded"
          loading={hLoading}
          error={hError}
          empty={past.length ? null : "No Medical records available."}
          stats={[
            { label: "Previous consultations", value: `${past.length}${capped}` },
            { label: "Medical records", value: String(past.reduce((n, c) => n + recordCount(c), 0)) },
            { label: "Doctors involved", value: String(doctorCount) },
            { label: "Last consultation", value: past[0] ? dayLabel(past[0].visit.date) : "—" },
          ]}
          footer={past[0]?.visit.doctor?.name ? <Typography variant="caption" color="text.secondary">Last doctor: {past[0].visit.doctor.name}</Typography> : undefined}
          action="View clinical records"
          onOpen={go("clinical-dashboard")}
        />
        <ShortcutCard
          title="Diagnosis Records"
          icon="FiSearch"
          accent="orange"
          description="Current and previous diagnoses with ICD codes"
          loading={hLoading}
          error={hError}
          empty={dxRows.length ? null : "No diagnosis history available."}
          stats={[
            { label: "Total diagnoses", value: String(dxRows.length) },
            { label: "This consultation", value: String(dxCurrent) },
            { label: "Previous", value: String(dxRows.length - dxCurrent) },
            { label: "Latest diagnosis", value: dayLabel(latest(dxRows.map((r) => r.date))) },
          ]}
          footer={dxLocked ? <CardLock text="Other doctors' diagnoses need the patient's approval" /> : undefined}
          action="View diagnosis records"
          onOpen={go("diagnosis-records")}
        />
        <ShortcutCard
          title="Treatment Summary"
          icon="FiCheckCircle"
          accent="green"
          description="Previous prescriptions and medicines"
          loading={hLoading}
          error={hError}
          empty={rxs.length ? null : "No previous prescriptions available."}
          stats={[
            { label: "Previous prescriptions", value: `${rxs.length}${rxCapped}` },
            { label: "Distinct medicines", value: String(medicines.size) },
            { label: "Within prescribed duration", value: String(currentMeds) },
            { label: "Last prescribed", value: dayLabel(latest(rxs.map(rxDate))) },
          ]}
          footer={medsLocked ? <CardLock text="Other doctors' prescriptions need the patient's approval" /> : undefined}
          action="View treatment summary"
          onOpen={go("treatment-summary")}
        />
        <AllergyAlertPanel patientId={patientId} variant="card" />
        <ShortcutCard
          title="Chronic Conditions"
          icon="FiHeart"
          accent="purple"
          description="Long-term conditions recorded separately from diagnoses"
          loading={hLoading}
          error={hError}
          empty={chronic.length ? null : "No chronic conditions recorded."}
          stats={[
            { label: "Active conditions", value: String(chronic.length) },
            { label: "Doctors", value: String(chronicDoctors) },
            { label: "Categories", value: String(chronicCategories) },
            { label: "Latest recorded", value: dayLabel(latest(chronic.map((c) => c.recordedOn ?? c.visitDate ?? c.createdAt))) },
          ]}
          action="View chronic conditions"
          onOpen={go("chronic-conditions")}
        />
      </Box>
    </Box>
  );
}
