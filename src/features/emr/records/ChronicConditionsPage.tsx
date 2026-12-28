"use client";

/**
 * Chronic Conditions — the patient's long-term conditions (kind: comorbidity)
 * recorded separately from diagnoses. Each condition keeps its own author,
 * date and consultation; nothing is merged, rewritten or inferred.
 *
 * Data is the structured history the other record pages already load, so this
 * page adds no request of its own and gains nothing the server did not already
 * authorise.
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { ErrorState } from "@/components/feedback";
import { CARD_TONES } from "@/theme/palette";
import { getErrorMessage } from "@/utils/error";
import { useMedicalHistory } from "../hooks";
import { dayLabel } from "../format";
import { HistoryDetails } from "../components/HistoryViews";
import { RecordsFrame, StatRow, Section, Muted } from "./RecordsKit";
import type { ClinicalEntry, MedicalHistory } from "@/types/emr";

export function ChronicConditionsPage({ patientId }: { patientId: string }) {
  return (
    <RecordsFrame patientId={patientId} page="chronic-conditions">
      {() => <Body patientId={patientId} />}
    </RecordsFrame>
  );
}

function Body({ patientId }: { patientId: string }) {
  const q = useMedicalHistory(patientId);
  if (q.isError) return <ErrorState title="Couldn't load the chronic conditions" description={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <Stack spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={110} />)}</Stack>;
  return <Loaded h={q.data} />;
}

const when = (c: ClinicalEntry) => c.recordedOn ?? c.visitDate ?? c.createdAt?.slice(0, 10) ?? null;
const byName = (c: ClinicalEntry) => c.author?.name ?? "Unknown doctor";
const isActive = (c: ClinicalEntry) => c.status !== "entered_in_error";

function Loaded({ h }: { h: MedicalHistory }) {
  const all = h.longTermConditions;
  const [category, setCategory] = useState("");
  const [doctor, setDoctor] = useState("");
  const categories = [...new Set(all.map((c) => c.category).filter((v): v is string => Boolean(v)))].sort();
  const doctors = [...new Set(all.map(byName))].sort();
  const shown = all.filter((c) => (!category || c.category === category) && (!doctor || byName(c) === doctor));
  const active = all.filter(isActive);
  const latestDate = all.map(when).filter((d): d is string => Boolean(d)).sort().at(-1) ?? null;
  const distinct = new Set(active.map((c) => (c.title ?? "").trim().toLowerCase()).filter(Boolean)).size;

  return (
    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <StatRow
        tone="purple"
        stats={[
          { label: "Active conditions", value: String(active.length) },
          { label: "Distinct conditions", value: String(distinct) },
          { label: "Doctors involved", value: String(doctors.length) },
          { label: "Latest recorded", value: latestDate ? dayLabel(latestDate) : "—" },
        ]}
      />

      {all.length > 0 && (
        <Stack direction="row" useFlexGap sx={{ gap: 0.75, flexWrap: "wrap", alignItems: "center" }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>Categories:</Typography>
          {categories.length === 0 ? <Muted>Not categorised</Muted> : categories.map((c) => (
            <Chip
              key={c}
              size="small"
              label={c}
              sx={{ bgcolor: CARD_TONES.purple.bg, color: CARD_TONES.purple.heading, border: 1, borderColor: CARD_TONES.purple.border, fontWeight: 700 }}
            />
          ))}
        </Stack>
      )}

      <Section
        title="Recorded conditions"
        hint={`${shown.length} of ${all.length} condition${all.length === 1 ? "" : "s"} · entered separately from diagnoses`}
        actions={
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ width: { xs: "100%", sm: "auto" } }}>
            <TextField fullWidth={false} select size="small" label="Category" value={category} onChange={(e) => setCategory(e.target.value)} sx={{ minWidth: 160 }}>
              <MenuItem value="">All categories</MenuItem>
              {categories.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
            </TextField>
            <TextField fullWidth={false} select size="small" label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} sx={{ minWidth: 160 }}>
              <MenuItem value="">All doctors</MenuItem>
              {doctors.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          </Stack>
        }
      >
        {shown.length === 0 ? (
          <Muted>{all.length ? "No conditions match these filters." : "No chronic or long-term conditions recorded for this patient."}</Muted>
        ) : (
          <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2, minmax(0,1fr))" } }}>
            {shown.map((c) => <ConditionCard key={c.id} c={c} />)}
          </Box>
        )}
      </Section>

      {h.capped.consultations && (
        <Typography variant="caption" color="text.secondary">Showing the most recent consultations; older conditions may not be loaded.</Typography>
      )}
    </Stack>
  );
}

function ConditionCard({ c }: { c: ClinicalEntry }) {
  const active = isActive(c);
  const tone = active ? CARD_TONES.purple : CARD_TONES.gray;
  const date = when(c);
  return (
    <Paper
      elevation={0}
      sx={{ p: 1.5, borderRadius: 3, border: 1, borderColor: tone.border, borderLeft: `4px solid ${tone.fg}`, bgcolor: "#FFFFFF", minWidth: 0 }}
    >
      <Stack direction="row" useFlexGap sx={{ gap: 0.75, alignItems: "center", flexWrap: "wrap" }}>
        <Box sx={{ width: 30, height: 30, borderRadius: "50%", bgcolor: tone.bg, color: tone.fg, display: "grid", placeItems: "center", flexShrink: 0 }}>
          <Icon name="FiHeart" size={14} />
        </Box>
        <Typography sx={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 15, lineHeight: 1.3, overflowWrap: "anywhere" }}>{c.title ?? "Condition"}</Typography>
        <Chip
          size="small"
          label={active ? "Active" : "Entered in error"}
          sx={{ height: 22, bgcolor: tone.bg, color: tone.heading, border: 1, borderColor: tone.border, fontWeight: 700, fontSize: 11 }}
        />
      </Stack>

      {(c.category || c.code) && (
        <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: "wrap", mt: 0.75 }}>
          {c.category && <Chip size="small" variant="outlined" label={c.category} sx={{ height: 21, fontSize: 10.5, fontWeight: 700 }} />}
          {c.code && (
            <Chip
              size="small"
              label={[c.codeSystem, c.code].filter(Boolean).join(" ")}
              sx={{ height: 21, fontFamily: "monospace", fontSize: 10, fontWeight: 700, bgcolor: tone.bg, color: tone.heading, border: 1, borderColor: tone.border }}
            />
          )}
        </Stack>
      )}

      <Box sx={{ mt: 1 }}>
        <HistoryDetails details={c.details} />
      </Box>

      {c.remarks && <Typography variant="body2" sx={{ mt: 0.75, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{c.remarks}</Typography>}

      {c.retiredReason && (
        <Typography variant="body2" color="error" sx={{ mt: 0.5 }}>Retired: {c.retiredReason}</Typography>
      )}

      <Divider sx={{ my: 1 }} />
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>
        {[`Recorded by ${byName(c)}`, date ? `Since ${dayLabel(date)}` : "Onset date not recorded", c.bookingId ? `Consultation #${c.bookingId}` : "Not linked to a consultation"].join(" · ")}
      </Typography>
    </Paper>
  );
}
