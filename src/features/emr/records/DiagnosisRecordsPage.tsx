"use client";

/**
 * Diagnosis Records — every diagnosis as the doctor who made it recorded it.
 *
 * Nothing is merged or overwritten: two doctors' diagnoses are two rows, each
 * with its own author, specialty, date and consultation. "Evolution" groups
 * entries that share an ICD code (else the same name) in date order — it shows
 * what was recorded, not a conclusion about which entry replaced which. The
 * comparison lists differences between two entries and never picks a winner.
 *
 * The record stores a diagnosis type (provisional / final / differential) but
 * no resolved / under-review lifecycle, so none is shown.
 */
import { Fragment, useMemo, useState } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { ErrorState } from "@/components/feedback";
import { CARD_TONES, type CardTone } from "@/theme/palette";
import { getErrorMessage } from "@/utils/error";
import { useMedicalHistory, useSetDiagnosisStatus } from "../hooks";
import { useAuth } from "@/hooks/useAuth";
import { shortDay as dayLabel, istToday } from "../format";
import { OthersHiddenLine } from "../components/RecordAccess";
import { RecordsFrame, Muted, Facts, PAGES } from "./RecordsKit";
import { TimelinePanel } from "./TimelinePanel";
import { DiagnosisDetail } from "./DiagnosisDetail";
import { conditionKey, conflictingConditions, lifecycleOf, diagnosisRows, diagnosisTypeLabel, evidenceOf, visitOf, type DiagnosisRow } from "./derive";
import type { MedicalHistory } from "@/types/emr";

const PAGE_BG = "#FFFFFF";
const CARD_BORDER = "#E9E7F4";
const CARD_SHADOW = "0 10px 28px rgba(84, 76, 184, 0.07)";
const SOFT = "0 2px 8px rgba(16, 24, 40, 0.05)";
const subtle = { fontSize: 11.5, color: "text.secondary", lineHeight: 1.35, overflowWrap: "anywhere" } as const;

const TYPE_TONE: Record<string, CardTone> = {
  provisional: "orange",
  final: "green",
  differential: "purple",
  "from prescription": "blue",
};
const toneOfType = (t: string): CardTone => TYPE_TONE[t] ?? "gray";

export function DiagnosisRecordsPage({ patientId }: { patientId: string }) {
  return (
    <RecordsFrame patientId={patientId} page="diagnosis-records">
      {(_ws, currentBookingId) => <Body patientId={patientId} currentBookingId={currentBookingId} />}
    </RecordsFrame>
  );
}

function Body({ patientId, currentBookingId }: { patientId: string; currentBookingId: string | null }) {
  const q = useMedicalHistory(patientId);
  if (q.isError) return <ErrorState title="Couldn't load the diagnoses" description={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <Stack spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={96} />)}</Stack>;
  return <Loaded h={q.data} patientId={patientId} currentBookingId={currentBookingId} />;
}

function Loaded({ h, patientId, currentBookingId }: { h: MedicalHistory; patientId: string; currentBookingId: string | null }) {
  const rows = useMemo(() => diagnosisRows(h), [h]);
  const [type, setType] = useState("");
  const [doctor, setDoctor] = useState("");
  const shown = rows.filter((r) => (!type || r.type === type) && (!doctor || r.doctor.name === doctor));
  const doctors = [...new Set(rows.map((r) => r.doctor.name))].sort();
  const types = [...new Set(rows.map((r) => r.type))];
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [groupBy, setGroupBy] = useState<"date" | "doctor">("date");
  const opened = openKey ? rows.find((r) => r.key === openKey) ?? null : null;
  if (opened) return <DiagnosisDetail r={opened} h={h} patientId={patientId} onBack={() => setOpenKey(null)} />;

  return (
    <Box sx={{ p: { xs: 0.75, sm: 1, md: 1 }, borderRadius: { xs: 1.5, md: 2 }, border: 1, borderColor: "#E7E7EA", background: PAGE_BG, minWidth: 0 }}>
      <Stack spacing={1} sx={{ minWidth: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: { xs: "wrap", md: "nowrap" }, px: 0.5, py: 0, bgcolor: "#FFFFFF", borderRadius: 2 }}>
          <Box sx={{ width: 34, height: 34, borderRadius: "50%", bgcolor: CARD_TONES.orange.bg, color: CARD_TONES.orange.fg, display: "grid", placeItems: "center", flexShrink: 0 }}>
            <Icon name={PAGES["diagnosis-records"].icon} size={19} />
          </Box>
          <Box sx={{ minWidth: 0, flex: "1 1 220px" }}>
            <Typography component="h2" sx={{ fontWeight: 800, fontSize: 16, lineHeight: 1.25 }}>{PAGES["diagnosis-records"].title}</Typography>
            <Typography sx={{ fontSize: 12, color: "text.secondary", lineHeight: 1.3 }}>{PAGES["diagnosis-records"].description}</Typography>
          </Box>
                <Stack direction="row" useFlexGap sx={{ alignItems: "center", justifyContent: "flex-end", flexWrap: { xs: "wrap", md: "nowrap" }, gap: 1.25, rowGap: 1, flex: "0 1 auto", minWidth: 0 }}>
                  <TextField select size="small" label="Type" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 120, width: { md: 150 }, flex: "0 1 auto" }}>
                    <MenuItem value="">All types</MenuItem>
                    {types.map((t) => <MenuItem key={t} value={t}>{diagnosisTypeLabel(t)}</MenuItem>)}
                  </TextField>
                  <TextField select size="small" label="Doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)} sx={{ minWidth: 140, width: { md: 190 }, flex: "0 1 auto" }}>
                    <MenuItem value="">All doctors</MenuItem>
                    {doctors.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
                  </TextField>
                  <Button
                    size="small"
                    onClick={() => setGroupBy((g) => (g === "date" ? "doctor" : "date"))}
                    startIcon={<Icon name={groupBy === "date" ? "FiUsers" : "FiCalendar"} />}
                    sx={{ borderRadius: 1.5, fontWeight: 700, whiteSpace: "nowrap", flexShrink: 0, alignSelf: "center", border: 1, borderColor: "divider", px: 1.5 }}
                  >
                    {groupBy === "date" ? "Group by doctor" : "Sort by date"}
                  </Button>
                </Stack>
        </Box>
        <Box sx={{ display: "grid", gap: 0.75, gridTemplateColumns: { xs: "repeat(2, minmax(0,1fr))", sm: "repeat(2, minmax(0,1fr))", lg: "repeat(4, minmax(0,1fr))" } }}>
          <DxStat tone="blue" icon="FiSearch" label="Total diagnoses" value={String(rows.length)} />
          <DxStat tone="green" icon="FiActivity" label="Active diagnoses" value={String(rows.filter((r) => lifecycleOf(r) === "active").length)} />
          <DxStat tone="teal" icon="FiCheckCircle" label="Resolved" value={String(rows.filter((r) => lifecycleOf(r) === "resolved").length)} />
          <DxStat tone="red" icon="FiAlertTriangle" label="Conflict" value={String(conflictingConditions(rows).length)} />
        </Box>

        <OthersHiddenLine category="diagnoses" />

        {/* Diagnosis history on the left; the diagnosis analysis panel on the right. */}
        <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1fr) 340px", xl: "minmax(0,1fr) 380px" }, alignItems: "start" }}>
          <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Paper elevation={0} component="section" sx={{ borderRadius: 1.5, border: 1, borderColor: CARD_BORDER, bgcolor: "#FFFFFF", boxShadow: CARD_SHADOW, p: { xs: 1, sm: 1.25 }, minWidth: 0 }}>
              {shown.length === 0 ? (
                <EmptyBlock icon="FiSearch" title="No matching diagnoses" text={rows.length ? "No diagnoses match these filters." : "No diagnosis history available."} />
              ) : (
                <Box sx={{ maxHeight: { lg: "calc(100dvh - 330px)" }, minHeight: { lg: 220 }, overflowY: { lg: "auto" }, pr: { lg: 0.5 } }}>
                  <DiagnosisTable rows={shown} h={h} groupBy={groupBy} patientId={patientId} onOpen={(r) => setOpenKey(r.key)} />
                </Box>
              )}
              {h.capped.consultations && <Typography sx={{ ...subtle, mt: 1 }}>Showing the most recent consultations; older diagnoses are not loaded.</Typography>}
            </Paper>

            <Panel title="Diagnosis evolution" icon="FiTrendingUp" tone="blue" hint="Entries for the same condition (same ICD code, else same name), oldest to newest">
              <Evolution rows={rows} />
            </Panel>

            <Panel title="Compare two diagnoses" icon="FiColumns" tone="teal" hint="Shows differences only — it does not decide which doctor is right">
              <Compare rows={rows} h={h} />
            </Panel>
          </Stack>

          <Stack spacing={1} sx={{ minWidth: 0 }}>
            <Panel title="Latest diagnosis" icon="FiFileText" tone="orange">
              <LatestDiagnosis r={rows[0] ?? null} h={h} onOpen={(r) => setOpenKey(r.key)} />
            </Panel>
            <Panel title="Diagnosis summary" icon="FiPieChart" tone="blue">
              <DiagnosisSummary rows={rows} currentBookingId={currentBookingId} />
            </Panel>
            <Panel title="Diagnosis analysis" icon="FiPieChart" tone="teal" hint="Calculated from the records above">
              <DiagnosisAnalysis rows={rows} currentBookingId={currentBookingId} compact />
            </Panel>
          </Stack>
        </Box>

        {/* Timeline below, with its analysis box on the right (Doctor Overview layout). */}
        <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1fr) 340px", xl: "minmax(0,1fr) 380px" }, alignItems: "start" }}>
          <Panel title="Diagnosis timeline" icon="FiActivity" tone="purple" hint="The patient's chronological timeline, filtered by the server">
            <TimelinePanel patientId={patientId} defaultGroup="diagnoses_allergies" groups={["diagnoses_allergies", "diagnoses", "allergies"]} />
          </Panel>
          <Panel title="Timeline analysis" icon="FiTrendingUp" tone="purple" hint="Calculated from the diagnosis records — nothing is inferred">
            <TimelineAnalysis rows={rows} />
          </Panel>
        </Box>
      </Stack>
    </Box>
  );
}

function DxStat({ tone, icon, label, value }: { tone: CardTone; icon: string; label: string; value: string }) {
  const t = CARD_TONES[tone];
  return (
    <Paper elevation={0} sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.25, py: 0.9, borderRadius: 2, border: 1, borderColor: t.border, bgcolor: "#FFFFFF", boxShadow: SOFT, minWidth: 0 }}>
      <Box sx={{ width: 32, height: 32, borderRadius: "50%", bgcolor: t.bg, color: t.fg, display: "grid", placeItems: "center", flexShrink: 0 }}>
        <Icon name={icon} size={15} />
      </Box>
      <Typography noWrap title={label} sx={{ flex: 1, minWidth: 0, color: "text.secondary", fontWeight: 600, fontSize: 12.5 }}>{label}</Typography>
      <Typography sx={{ color: t.heading, fontWeight: 800, fontSize: 17, lineHeight: 1.1, flexShrink: 0, textAlign: "right" }}>{value}</Typography>
    </Paper>
  );
}

/** Four score-style boxes under the history: each count sits inside a ring. */
function DiagnosisSummary({ rows, currentBookingId }: { rows: DiagnosisRow[]; currentBookingId: string | null }) {
  const total = rows.length;
  const current = rows.filter((r) => currentBookingId && r.bookingId === currentBookingId).length;
  const distinct = new Set(rows.map(conditionKey)).size;
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(conditionKey(r), (counts.get(conditionKey(r)) ?? 0) + 1);
  const repeated = [...counts.values()].filter((n) => n > 1).length;
  const doctors = new Set(rows.map((r) => r.doctor.id ?? r.doctor.name)).size;
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

  const boxes: { label: string; value: number; score: number; caption: string; tone: CardTone }[] = [
    { label: "Total diagnoses", value: total, score: 100, caption: `${doctors} doctor${doctors === 1 ? "" : "s"}`, tone: "blue" },
    { label: "This consultation", value: current, score: pct(current, total), caption: `${pct(current, total)}% of records`, tone: "teal" },
    { label: "Distinct conditions", value: distinct, score: pct(distinct, total), caption: `${distinct} of ${total} records`, tone: "purple" },
    { label: "Repeated", value: repeated, score: pct(repeated, distinct), caption: `${repeated} of ${distinct} conditions`, tone: "orange" },
  ];

  return (
    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(4, minmax(0,1fr))" }}>
      {boxes.map((b) => {
        const t = CARD_TONES[b.tone];
        return (
          <Box key={b.label} sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.75, minWidth: 0, py: 0.5 }}>
            <Box sx={{ position: "relative", display: "inline-flex" }}>
              <CircularProgress variant="determinate" value={100} size={50} thickness={5} sx={{ color: t.bg, position: "absolute", inset: 0 }} />
              <CircularProgress variant="determinate" value={b.score} size={50} thickness={5} aria-label={`${b.label} ${b.score}%`} sx={{ color: t.heading, "& .MuiCircularProgress-circle": { strokeLinecap: "round" } }} />
              <Box sx={{ position: "absolute", inset: 0, display: "grid", placeItems: "center" }}>
                <Typography sx={{ fontWeight: 800, fontSize: 12, lineHeight: 1, color: t.heading }}>{b.score}%</Typography>
              </Box>
            </Box>
            <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: "text.secondary", textAlign: "center", lineHeight: 1.2 }}>{b.label}</Typography>
          </Box>
        );
      })}
    </Box>
  );
}

/** Right-side diagnosis analysis for the page (Doctor Overview summary + insights pattern). */
function DiagnosisAnalysis({ rows, currentBookingId, compact = false }: { rows: DiagnosisRow[]; currentBookingId: string | null; compact?: boolean }) {
  const total = rows.length;
  const distinct = new Set(rows.map(conditionKey)).size;
  const doctors = new Set(rows.map((r) => r.doctor.id ?? r.doctor.name)).size;
  const current = rows.filter((r) => currentBookingId && r.bookingId === currentBookingId).length;
  const typeCount = (t: string) => rows.filter((r) => r.type === t).length;

  const groups = useMemo(() => {
    const m = new Map<string, DiagnosisRow[]>();
    for (const r of rows) {
      const k = conditionKey(r);
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return [...m.entries()].map(([key, list]) => ({ key, name: list[0].name, count: list.length }));
  }, [rows]);
  const repeated = groups.filter((g) => g.count > 1);
  const top = [...groups].sort((a, b) => b.count - a.count).slice(0, 5);
  const maxCount = top[0]?.count ?? 0;

  const insights: string[] = [];
  if (total === 0) {
    insights.push("No diagnoses have been recorded for this patient.");
  } else {
    insights.push(`${total} diagnoses from ${doctors} doctor${doctors === 1 ? "" : "s"} across ${distinct} distinct condition${distinct === 1 ? "" : "s"}.`);
    if (repeated.length) insights.push(`${repeated.length} condition${repeated.length === 1 ? "" : "s"} recorded more than once — see Diagnosis evolution.`);
    if (typeCount("final") === 0) insights.push("No final diagnosis is recorded yet.");
    if (current) insights.push(`${current} recorded in the current consultation.`);
  }

  const t = CARD_TONES.teal;
  const summary: { label: string; value: string; icon: string }[] = [
    { label: "Total diagnoses", value: String(total), icon: "FiSearch" },
    { label: "Distinct conditions", value: String(distinct), icon: "FiLayers" },
    { label: "Doctors", value: String(doctors), icon: "FiUsers" },
    { label: "This consultation", value: String(current), icon: "FiActivity" },
    { label: "Provisional", value: String(typeCount("provisional")), icon: "FiClock" },
    { label: "Final", value: String(typeCount("final")), icon: "FiCheckCircle" },
    { label: "Differential", value: String(typeCount("differential")), icon: "FiGitBranch" },
    { label: "From prescription", value: String(typeCount("from prescription")), icon: "FiFileText" },
  ];

  return (
    <Stack spacing={compact ? 0.9 : 1.25}>
      <Stack spacing={compact ? 0.5 : 0.75}>
        {summary.map((r) => (
          <Stack key={r.label} direction="row" spacing={compact ? 0.75 : 1} sx={{ alignItems: "center", px: compact ? 0.75 : 1, minHeight: compact ? 30 : 36, borderRadius: compact ? 1.25 : 1.5, border: 1, borderColor: t.border, bgcolor: "#FFFFFF" }}>
            <Box sx={{ width: compact ? 22 : 24, height: compact ? 22 : 24, borderRadius: 1.25, display: "grid", placeItems: "center", bgcolor: t.bg, color: t.fg, flexShrink: 0 }}>
              <Icon name={r.icon} size={compact ? 12 : 13} />
            </Box>
            <Typography sx={{ flex: 1, minWidth: 0, fontSize: compact ? 11.5 : 12.5, fontWeight: 600, color: "#344054" }} noWrap>{r.label}</Typography>
            <Typography sx={{ fontSize: compact ? 12 : 13, fontWeight: 800, color: t.heading }}>{r.value}</Typography>
          </Stack>
        ))}
      </Stack>

      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: compact ? 11.5 : 12, color: t.heading, mb: 0.75 }}>Most recorded conditions</Typography>
        {top.length === 0 ? <Muted>No conditions recorded yet.</Muted> : (
          <Stack spacing={compact ? 0.6 : 0.75}>
            {top.map((g) => {
              const pct = maxCount ? Math.round((g.count / maxCount) * 100) : 0;
              return (
                <Box key={g.key} sx={{ minWidth: 0 }}>
                  <Stack direction="row" spacing={0.5} sx={{ justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="body2" sx={{ minWidth: 0, fontWeight: 700, fontSize: compact ? 11.5 : 12, overflowWrap: "anywhere" }}>{g.name}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{g.count}×</Typography>
                  </Stack>
                  <Box sx={{ mt: 0.25, height: compact ? 5 : 6, borderRadius: 3, bgcolor: t.bg, overflow: "hidden" }}>
                    <Box sx={{ width: `${pct}%`, height: "100%", bgcolor: t.fg, borderRadius: 3 }} />
                  </Box>
                </Box>
              );
            })}
          </Stack>
        )}
      </Box>

      <Box sx={{ p: compact ? 1 : 1.25, borderRadius: compact ? 1.25 : 1.5, bgcolor: "#FFFFFF", border: 1, borderColor: t.border }}>
        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 0.5 }}>
          <Icon name="FiInfo" size={14} color={t.fg} />
          <Typography sx={{ fontWeight: 800, fontSize: compact ? 11.5 : 12.5, color: t.heading }}>Key insights</Typography>
        </Stack>
        <Box component="ul" sx={{ m: 0, pl: 2.25 }}>
          {insights.map((i) => <li key={i}><Typography variant="body2" sx={{ fontSize: compact ? 11.5 : 12.5, lineHeight: 1.45 }}>{i}</Typography></li>)}
        </Box>
      </Box>
    </Stack>
  );
}

/** The most recent diagnosis, shown under the compact analysis on the right. */
function LatestDiagnosis({ r, h, onOpen }: { r: DiagnosisRow | null; h: MedicalHistory; onOpen: (r: DiagnosisRow) => void }) {
  if (!r) return <Muted>No diagnosis recorded yet.</Muted>;
  const tone = CARD_TONES[toneOfType(r.type)];
  const v = visitOf(h, r.bookingId);
  const ev = evidenceOf(h, r.bookingId);
  const clinic = v?.clinic?.name ?? null;
  return (
    <Stack spacing={1}>
      <Box sx={{ p: 1, borderRadius: 1.5, border: 1, borderColor: tone.border, bgcolor: "#FFFFFF" }}>
        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <Typography sx={{ fontWeight: 800, fontSize: 14, lineHeight: 1.3, color: tone.heading, overflowWrap: "anywhere" }}>{r.name}</Typography>
          <TypeChip type={r.type} />
        </Stack>
        {r.code && (
          <Chip size="small" label={[r.codeSystem, r.code].filter(Boolean).join(" ")} sx={{ mt: 0.5, height: 19, fontFamily: "monospace", fontWeight: 700, fontSize: 10, bgcolor: "#fff", color: tone.heading, border: 1, borderColor: tone.border }} />
        )}
        <Typography sx={{ fontSize: 11.5, color: "text.secondary", mt: 0.5 }}>{dayLabel(r.date)}</Typography>
      </Box>
      <Box sx={{ "& dl": { gridTemplateColumns: "repeat(2, minmax(0,1fr)) !important", gap: 0.75 } }}>
      <Facts
        items={[
          { k: "Doctor", v: r.doctor.name },
          { k: "Consultation", v: r.bookingId ? `#${r.bookingId}` : "—" },
          { k: "Clinic", v: clinic },
          { k: "Supporting findings", v: ev.findings.join(", ") || "None recorded" },
          { k: "Remarks", v: r.entry?.remarks },
        ]}
      />
      </Box>
      <Button size="small" variant="outlined" onClick={() => onOpen(r)} startIcon={<Icon name="FiActivity" />} sx={{ borderRadius: 2, alignSelf: "flex-start" }}>
        Open diagnosis
      </Button>
    </Stack>
  );
}

/** Right-side analysis box beside the diagnosis timeline. */
function TimelineAnalysis({ rows }: { rows: DiagnosisRow[] }) {
  const dated = rows.filter((r) => r.date);
  const latest = dated[0] ?? null;
  const earliest = dated[dated.length - 1] ?? null;
  const year = istToday().slice(0, 4);
  const thisYear = dated.filter((r) => (r.date ?? "").slice(0, 4) === year).length;

  const byYear = (() => {
    const m = new Map<string, number>();
    for (const r of dated) {
      const y = (r.date ?? "").slice(0, 4);
      if (y) m.set(y, (m.get(y) ?? 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 6);
  })();
  const maxYear = Math.max(...byYear.map(([, n]) => n), 0);

  const repeated = (() => {
    const m = new Map<string, number>();
    for (const r of rows) m.set(conditionKey(r), (m.get(conditionKey(r)) ?? 0) + 1);
    return [...m.values()].filter((n) => n > 1).length;
  })();

  const t = CARD_TONES.purple;
  const summary: { label: string; value: string; icon: string }[] = [
    { label: "First recorded", value: earliest?.date ? dayLabel(earliest.date) : "—", icon: "FiCalendar" },
    { label: "Latest recorded", value: latest?.date ? dayLabel(latest.date) : "—", icon: "FiClock" },
    { label: `Recorded in ${year}`, value: String(thisYear), icon: "FiActivity" },
    { label: "Repeated conditions", value: String(repeated), icon: "FiRefreshCw" },
  ];

  return (
    <Stack spacing={1.25}>
      <Stack spacing={0.75}>
        {summary.map((r) => (
          <Stack key={r.label} direction="row" spacing={1} sx={{ alignItems: "center", px: 1, minHeight: 36, borderRadius: 2, border: 1, borderColor: t.border, bgcolor: "#FFFFFF" }}>
            <Box sx={{ width: 24, height: 24, borderRadius: 1.25, display: "grid", placeItems: "center", bgcolor: t.bg, color: t.fg, flexShrink: 0 }}>
              <Icon name={r.icon} size={13} />
            </Box>
            <Typography sx={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 600, color: "#344054" }} noWrap>{r.label}</Typography>
            <Typography sx={{ fontSize: 13, fontWeight: 800, color: t.heading, textAlign: "right" }}>{r.value}</Typography>
          </Stack>
        ))}
      </Stack>

      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: 12, color: t.heading, mb: 0.75 }}>Diagnoses per year</Typography>
        {byYear.length === 0 ? <Muted>No dated diagnoses yet.</Muted> : (
          <Stack spacing={0.6}>
            {byYear.map(([y, n]) => (
              <Stack key={y} direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Typography sx={{ width: 38, flexShrink: 0, fontSize: 12, fontWeight: 700, color: t.heading }}>{y}</Typography>
                <Box sx={{ flex: 1, height: 7, borderRadius: 4, bgcolor: t.bg, overflow: "hidden" }}>
                  <Box sx={{ width: `${maxYear ? Math.round((n / maxYear) * 100) : 0}%`, height: "100%", bgcolor: t.fg, borderRadius: 4 }} />
                </Box>
                <Typography sx={{ width: 20, flexShrink: 0, textAlign: "right", fontSize: 12, fontWeight: 700, color: t.heading }}>{n}</Typography>
              </Stack>
            ))}
          </Stack>
        )}
      </Box>

      <Box>
        <Typography sx={{ fontWeight: 800, fontSize: 12, color: t.heading, mb: 0.75 }}>Latest entries</Typography>
        {dated.length === 0 ? <Muted>No dated diagnoses yet.</Muted> : (
          <Stack spacing={0.75}>
            {dated.slice(0, 3).map((r) => (
              <Box key={r.key} sx={{ p: 1, borderRadius: 1.5, border: 1, borderColor: CARD_BORDER, bgcolor: "#FFFFFF", minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.3, overflowWrap: "anywhere" }}>{r.name}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>
                  {[dayLabel(r.date), r.doctor.name, diagnosisTypeLabel(r.type)].filter(Boolean).join(" · ")}
                </Typography>
              </Box>
            ))}
          </Stack>
        )}
      </Box>
    </Stack>
  );
}

function Panel({ title, hint, icon, tone, children, actions }: { title: string; hint?: string; icon: string; tone: CardTone; children: React.ReactNode; actions?: React.ReactNode }) {
  const t = CARD_TONES[tone];
  return (
    <Paper elevation={0} component="section" sx={{ borderRadius: 1.5, border: 1, borderColor: CARD_BORDER, bgcolor: "#FFFFFF", boxShadow: CARD_SHADOW, minWidth: 0, overflow: "hidden" }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", rowGap: 0.75, px: { xs: 1.25, sm: 1.75 }, py: 1.25, borderBottom: 1, borderColor: "#ECECEF", background: "#FFFFFF" }}>
        <Box sx={{ width: 32, height: 32, borderRadius: "50%", bgcolor: t.fg, color: "#fff", display: "grid", placeItems: "center", flexShrink: 0, boxShadow: `0 4px 10px ${t.border}` }}>
          <Icon name={icon} size={15} />
        </Box>
        <Typography component="h2" sx={{ fontWeight: 800, fontSize: 15, color: t.heading, letterSpacing: "-0.01em" }}>{title}</Typography>
        {hint && <Typography sx={{ ...subtle, flex: "1 1 160px", minWidth: 0 }}>{hint}</Typography>}
        {!hint && <Box sx={{ flex: 1 }} />}
        {actions}
      </Stack>
      <Box sx={{ p: { xs: 1.25, sm: 1.75 }, minWidth: 0 }}>{children}</Box>
    </Paper>
  );
}

function DoctorAvatar({ name, photoUrl, size = 28 }: { name: string; photoUrl: string | null; size?: number }) {
  return (
    <Avatar
      src={photoUrl ?? undefined}
      alt={name}
      sx={{ width: size, height: size, bgcolor: CARD_TONES.blue.bg, color: CARD_TONES.blue.fg, fontWeight: 800, fontSize: size / 2.5, border: "2px solid #fff", boxShadow: SOFT }}
    >
      {name.replace(/^dr\.?\s*/i, "").slice(0, 1)}
    </Avatar>
  );
}

function TypeChip({ type }: { type: string }) {
  const t = CARD_TONES[toneOfType(type)];
  return <Chip size="small" label={diagnosisTypeLabel(type)} sx={{ height: 21, bgcolor: t.bg, color: t.heading, border: 1, borderColor: t.border, fontWeight: 700, fontSize: 10.5 }} />;
}

function DiagnosisTable({ rows, h, groupBy, patientId, onOpen }: { rows: DiagnosisRow[]; h: MedicalHistory; groupBy: "date" | "doctor"; patientId: string; onOpen: (r: DiagnosisRow) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { user } = useAuth();
  const setStatus = useSetDiagnosisStatus(patientId);
  const t = CARD_TONES.orange;
  const th = {
    textAlign: "left",
    color: "text.secondary",
    bgcolor: "#F7F8FA",
    fontWeight: 800,
    fontSize: 10.5,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
    py: 1.1,
    px: 1.35,
    whiteSpace: "nowrap",
    borderBottom: `1px solid ${t.border}`,
  } as const;

  const groups = useMemo(() => {
    if (groupBy === "date") return [{ key: "__all", label: null as string | null, rows }];
    const m = new Map<string, DiagnosisRow[]>();
    rows.forEach((r) => {
      const k = r.doctor.id ?? r.doctor.name;
      (m.get(k) ?? m.set(k, []).get(k)!).push(r);
    });
    return [...m.entries()].map(([k, list]) => ({ key: k, label: list[0].doctor.name, rows: list }));
  }, [rows, groupBy]);

  const photoFor = (r: DiagnosisRow) => {
    const v = visitOf(h, r.bookingId);
    return v?.doctor && r.doctor.id && v.doctor.id === r.doctor.id ? v.doctor.photoUrl ?? null : null;
  };

  return (
    <Box sx={{ overflowX: "auto", border: 1, borderColor: CARD_BORDER, borderRadius: 1.5, boxShadow: SOFT }}>
      <Box
        component="table"
        sx={{
          width: "100%",
          borderCollapse: "collapse",
          tableLayout: "fixed",
          fontSize: 12.5,
          minWidth: 860,
          "& td": { py: 1.05, px: 1.35, borderTop: 1, borderLeft: 1, borderColor: "#EEF0F7", verticalAlign: "middle" },
          "& th": { borderLeft: `1px solid ${t.border}` },
          "& th:first-of-type, & td:first-of-type": { borderLeft: "none" },
          "& tbody tr[data-row]": { cursor: "pointer", transition: "background 120ms ease" },
          "& tbody tr[data-row]:hover": { bgcolor: "#F8F9FA" },
          "& tbody tr[data-row][data-open='true']": { bgcolor: "#F2F4F7" },
        }}
      >
        <colgroup>
          <col style={{ width: "104px" }} />
          <col style={{ width: "26%" }} />
          <col style={{ width: "24%" }} />
          <col style={{ width: "128px" }} />
          <col />
          <col style={{ width: "44px" }} />
        </colgroup>
        <Box component="thead">
          <tr>{["Date", "Diagnosis", "Doctor", "Type", "Supporting findings", ""].map((c, i) => <Box component="th" key={i} sx={th}>{c}</Box>)}</tr>
        </Box>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.key}>
              {g.label && (
                <tr>
                  <Box component="td" colSpan={6} sx={{ bgcolor: "#F7F8FA", py: 0.75 }}>
                    <Stack direction="row" useFlexGap sx={{ gap: 0.9, alignItems: "center", flexWrap: "wrap" }}>
                      <DoctorAvatar name={g.label} photoUrl={photoFor(g.rows[0])} size={24} />
                      <Typography sx={{ fontWeight: 800, fontSize: 12.5, color: t.heading }}>{g.label}</Typography>
                      <Chip size="small" label={`${g.rows.length} record${g.rows.length === 1 ? "" : "s"}`} sx={{ height: 19, bgcolor: "#fff", color: t.heading, border: 1, borderColor: t.border, fontWeight: 700, fontSize: 10, "& .MuiChip-label": { px: 0.9 } }} />
                    </Stack>
                  </Box>
                </tr>
              )}
              {g.rows.map((r) => {
                const v = visitOf(h, r.bookingId);
                const clinic = v?.clinic?.name ?? null;
                const ev = evidenceOf(h, r.bookingId);
                const tone = CARD_TONES[toneOfType(r.type)];
                const isOpen = expanded === r.key;
                const findings = ev.findings.length ? `${ev.findings.slice(0, 2).join(", ")}${ev.findings.length > 2 ? ` +${ev.findings.length - 2}` : ""}` : "None recorded";
                return (
                  <Fragment key={r.key}>
                    <tr data-row data-open={isOpen} onClick={() => setExpanded(isOpen ? null : r.key)}>
                      <td>
                        <Typography sx={{ fontWeight: 800, fontSize: 11.5, color: tone.fg, lineHeight: 1.3 }}>{dayLabel(r.date)}</Typography>
                      </td>
                      <td>
                        <Typography sx={{ fontWeight: 800, fontSize: 13, color: "#1D2433", lineHeight: 1.3, overflowWrap: "anywhere" }}>{r.name}</Typography>
                        {r.code && <Chip size="small" label={[r.codeSystem, r.code].filter(Boolean).join(" ")} sx={{ mt: 0.4, height: 19, fontFamily: "monospace", fontWeight: 700, fontSize: 10, bgcolor: tone.bg, color: tone.heading, border: 1, borderColor: tone.border }} />}
                      </td>
                      <td>
                        <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", minWidth: 0 }}>
                          <DoctorAvatar name={r.doctor.name} photoUrl={photoFor(r)} size={24} />
                          <Box sx={{ minWidth: 0 }}>
                            <Typography sx={{ fontWeight: 700, fontSize: 12, lineHeight: 1.3 }}>{r.doctor.name}</Typography>
                            {r.specialties.length > 0 && <Typography sx={{ ...subtle, fontSize: 10 }}>{r.specialties.join(", ")}</Typography>}
                            <Typography sx={{ ...subtle, fontSize: 10 }}>{[r.bookingId ? `Consultation #${r.bookingId}` : "No consultation link", clinic].filter(Boolean).join(" · ")}</Typography>
                          </Box>
                        </Stack>
                      </td>
                      <td>
                        <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                          <TypeChip type={r.type} />
                          {lifecycleOf(r) === "resolved" && <Chip size="small" label="Resolved" sx={{ height: 19, fontWeight: 700, fontSize: 10, bgcolor: CARD_TONES.teal.bg, color: CARD_TONES.teal.heading, border: 1, borderColor: CARD_TONES.teal.border }} />}
                        </Stack>
                      </td>
                      <td>
                        <Typography sx={{ fontSize: 11.5, lineHeight: 1.35, color: ev.findings.length ? "#475467" : "text.secondary", overflowWrap: "anywhere" }}>{findings}</Typography>
                        {ev.investigations.length > 0 && <Typography sx={{ ...subtle, fontSize: 10 }}>{ev.investigations.length} investigation{ev.investigations.length === 1 ? "" : "s"} advised</Typography>}
                      </td>
                      <td>
                        <IconButton size="small" aria-label={isOpen ? "Collapse details" : "Expand details"} sx={{ color: tone.fg }}>
                          <Box sx={{ display: "grid", placeItems: "center", transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }}>
                            <Icon name="FiChevronDown" size={16} />
                          </Box>
                        </IconButton>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <Box component="td" colSpan={6} sx={{ p: 0, bgcolor: "#FAFAFB" }}>
                          <Box sx={{ p: { xs: 1.25, sm: 1.5 } }}>
                            <Box sx={{ p: 1.2, borderRadius: 1.5, bgcolor: "#FFFFFF", border: 1, borderColor: "#EAEAEE", mb: 1 }}>
                              <Facts
                                items={[
                                  { k: "ICD description", v: r.codeDescription },
                                  { k: "Remarks", v: r.entry?.remarks },
                                  { k: "Recorded from", v: r.source === "prescription" ? "Written on a prescription (no structured entry)" : "Structured diagnosis entry" },
                                  { k: "Supporting findings (same consultation)", v: ev.findings.join(", ") || "None recorded" },
                                  { k: "Investigations advised (same consultation)", v: ev.investigations.join(", ") || "None recorded" },
                                ]}
                              />
                            </Box>
                            {r.entry && user && String(r.doctor.id) === String(user.id) && (
                              <Button
                                size="small"
                                variant="outlined"
                                color={lifecycleOf(r) === "resolved" ? "primary" : "success"}
                                disabled={setStatus.isPending}
                                onClick={(e) => { e.stopPropagation(); setStatus.mutate({ id: r.entry!.id, status: lifecycleOf(r) === "resolved" ? "active" : "resolved" }); }}
                                startIcon={<Icon name={lifecycleOf(r) === "resolved" ? "FiRotateCcw" : "FiCheckCircle"} />}
                                sx={{ borderRadius: 2, mr: 1 }}
                              >
                                {lifecycleOf(r) === "resolved" ? "Reopen (mark active)" : "Mark resolved"}
                              </Button>
                            )}
                            <Button size="small" variant="outlined" onClick={(e) => { e.stopPropagation(); onOpen(r); }} startIcon={<Icon name="FiActivity" />} sx={{ borderRadius: 2 }}>
                              Open diagnosis dashboard
                            </Button>
                          </Box>
                        </Box>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}

function Evolution({ rows }: { rows: DiagnosisRow[] }) {
  const groups = useMemo(() => {
    const m = new Map<string, DiagnosisRow[]>();
    for (const r of rows) m.set(conditionKey(r), [...(m.get(conditionKey(r)) ?? []), r]);
    return [...m.values()].filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => String(a.date ?? "").localeCompare(String(b.date ?? ""))));
  }, [rows]);
  if (groups.length === 0) return <EmptyBlock icon="FiTrendingUp" title="No progression to show" text="No condition has been recorded more than once." />;
  return (
    <Stack spacing={1.5}>
      {groups.map((g) => {
        const t = CARD_TONES.blue;
        return (
          <Box key={conditionKey(g[0])} sx={{ p: 1.35, borderRadius: 1.5, border: 1, borderColor: CARD_BORDER, bgcolor: "#FFFFFF", minWidth: 0 }}>
            <Stack direction="row" useFlexGap sx={{ gap: 0.75, alignItems: "center", flexWrap: "wrap", mb: 1 }}>
              <Box sx={{ width: 26, height: 26, borderRadius: "50%", bgcolor: t.bg, color: t.fg, display: "grid", placeItems: "center" }}>
                <Icon name="FiTrendingUp" size={12} />
              </Box>
              <Typography sx={{ fontWeight: 800, fontSize: 13.5 }}>{g[0].name}{g[0].code ? ` (${g[0].code})` : ""}</Typography>
              <Chip size="small" label={`${g.length} entries`} sx={{ height: 20, bgcolor: t.bg, color: t.heading, fontWeight: 700, fontSize: 10 }} />
            </Stack>
            <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {g.map((r, i) => {
                const tone = CARD_TONES[toneOfType(r.type)];
                return (
                  <Box key={r.key} component="li" sx={{ display: "grid", gridTemplateColumns: "24px minmax(0,1fr)", columnGap: 1 }}>
                    <Box sx={{ position: "relative", display: "flex", justifyContent: "center" }}>
                      {i < g.length - 1 && <Box aria-hidden sx={{ position: "absolute", top: 20, bottom: -4, width: 2, bgcolor: tone.border, borderRadius: 1 }} />}
                      <Box sx={{ mt: 0.4, width: 18, height: 18, borderRadius: "50%", bgcolor: tone.fg, boxShadow: `0 0 0 3px ${tone.bg}`, zIndex: 1 }} />
                    </Box>
                    <Box sx={{ pb: 1, minWidth: 0 }}>
                      <Typography sx={{ fontSize: 12.5, lineHeight: 1.45 }}>
                        <b>{dayLabel(r.date)}</b> — {diagnosisTypeLabel(r.type)} · {r.doctor.name}
                        {r.specialties.length ? ` (${r.specialties.join(", ")})` : ""}
                        {r.bookingId ? ` · consultation #${r.bookingId}` : ""}
                      </Typography>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          </Box>
        );
      })}
    </Stack>
  );
}

function Compare({ rows, h }: { rows: DiagnosisRow[]; h: MedicalHistory }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const A = rows.find((r) => r.key === a);
  const B = rows.find((r) => r.key === b);
  if (rows.length < 2) return <EmptyBlock icon="FiColumns" title="Nothing to compare" text="At least two diagnoses are needed to compare." />;
  const label = (r: DiagnosisRow) => `${dayLabel(r.date)} · ${r.name} · ${r.doctor.name}`;
  const diffs: string[] = [];
  if (A && B) {
    if (A.name.trim().toLowerCase() !== B.name.trim().toLowerCase()) diffs.push("Different diagnosis names");
    if ((A.code ?? "") !== (B.code ?? "")) diffs.push(`Different ICD codes (${A.code ?? "none"} vs ${B.code ?? "none"})`);
    if (A.type !== B.type) diffs.push(`Different types (${diagnosisTypeLabel(A.type)} vs ${diagnosisTypeLabel(B.type)})`);
    if (A.doctor.name !== B.doctor.name) diffs.push("Recorded by different doctors");
    if (A.specialties.join() !== B.specialties.join()) diffs.push("Different specialties");
    if (A.bookingId !== B.bookingId) diffs.push("Recorded in different consultations");
    if (!diffs.length) diffs.push("No differences in the recorded fields");
  }
  const tone = CARD_TONES.teal;
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: "wrap" }}>
        {([["First", a, setA], ["Second", b, setB]] as const).map(([name, val, set]) => (
          <TextField fullWidth={false} key={name} select size="small" label={name} value={val} onChange={(e) => set(e.target.value)} sx={{ minWidth: 260, flex: 1 }}>
            {rows.map((r) => <MenuItem key={r.key} value={r.key} disabled={r.key === (name === "First" ? b : a)}>{label(r)}</MenuItem>)}
          </TextField>
        ))}
      </Stack>
      {A && B && (
        <>
          <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0,1fr)", md: "repeat(2, minmax(0,1fr))" } }}>
            {[A, B].map((r) => {
              const ev = evidenceOf(h, r.bookingId);
              const rt = CARD_TONES[toneOfType(r.type)];
              return (
                <Box key={r.key} sx={{ border: 1, borderColor: rt.border, borderRadius: 1.5, overflow: "hidden", minWidth: 0 }}>
                  <Box sx={{ px: 1.25, py: 0.8, bgcolor: "#FFFFFF", borderBottom: 1, borderColor: rt.border }}>
                    <Stack direction="row" useFlexGap sx={{ gap: 0.6, alignItems: "center", flexWrap: "wrap" }}>
                      <Typography sx={{ fontWeight: 800, fontSize: 12, color: rt.heading }}>{r.name}</Typography>
                      <TypeChip type={r.type} />
                    </Stack>
                  </Box>
                  <Box sx={{ p: 1.25 }}>
                    <Facts
                      items={[
                        { k: "Doctor", v: r.doctor.name },
                        { k: "Specialty", v: r.specialties.join(", ") },
                        { k: "Date", v: r.date ? dayLabel(r.date) : null },
                        { k: "Diagnosis", v: r.name },
                        { k: "ICD code", v: r.code },
                        { k: "Type", v: diagnosisTypeLabel(r.type) },
                        { k: "Findings", v: ev.findings.join(", ") || "None recorded" },
                        { k: "Investigations advised", v: ev.investigations.join(", ") || "None recorded" },
                        { k: "Consultation", v: r.bookingId ? `#${r.bookingId}${visitOf(h, r.bookingId) ? ` · ${dayLabel(visitOf(h, r.bookingId)!.date)}` : ""}` : null },
                      ]}
                    />
                  </Box>
                </Box>
              );
            })}
          </Box>
          <Box sx={{ bgcolor: "#FFFFFF", border: 1, borderColor: tone.border, borderRadius: 1.5, p: 1.35 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 0.5 }}>
              <Icon name="FiAlertCircle" size={14} color={tone.fg} />
              <Typography sx={{ fontWeight: 800, fontSize: 12.5, color: tone.heading }}>Differences</Typography>
            </Stack>
            <Box component="ul" sx={{ m: 0, pl: 2.5 }}>{diffs.map((d) => <li key={d}><Typography variant="body2">{d}</Typography></li>)}</Box>
            <Typography sx={{ ...subtle, mt: 0.4 }}>Both entries stay as recorded. This view does not judge which is correct.</Typography>
          </Box>
        </>
      )}
    </Stack>
  );
}

function EmptyBlock({ icon, title, text }: { icon: string; title: string; text: string }) {
  return (
    <Stack spacing={1} sx={{ alignItems: "center", textAlign: "center", py: 2.5, px: 1 }}>
      <Box sx={{ width: 44, height: 44, borderRadius: "50%", bgcolor: "#F3F1FB", color: "#6D5BD0", display: "grid", placeItems: "center" }}>
        <Icon name={icon} size={18} />
      </Box>
      <Typography sx={{ fontWeight: 800, fontSize: 13 }}>{title}</Typography>
      <Muted>{text}</Muted>
    </Stack>
  );
}
