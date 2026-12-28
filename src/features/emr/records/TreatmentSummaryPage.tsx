"use client";

/**
 * Treatment Summary — signed prescriptions only, each attributed to the doctor
 * who wrote it (never to the viewing doctor).
 *
 * "Current" means ONE thing here: the medicine is still inside the duration the
 * prescriber wrote (see derive.courseOf). A medicine with no written duration
 * is "duration not specified", never "active". The record keeps no
 * discontinuation reason, so none is shown.
 *
 * The PDF button asks the existing endpoint; the server allows it for the
 * prescriber, or for another doctor only with the patient's medications grant.
 * A refusal is shown as a message — the button is a convenience, not the gate.
 */
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { ErrorState } from "@/components/feedback";
import { prescriptionService } from "@/features/prescriptions/services/prescription.service";
import { getErrorMessage } from "@/utils/error";
import { useMedicalHistory } from "../hooks";
import { shortDay as dayLabel, istToday } from "../format";
import { MedicinesTable } from "../components/HistoryViews";
import { OthersHiddenLine } from "../components/RecordAccess";
import { RecordsFrame, Section, StatTile, StatTileRow, DataTable, type DataColumn, Muted, Facts } from "./RecordsKit";
import { TimelinePanel } from "./TimelinePanel";
import { consultationOf, courseOf, type Course, medicineKey, rxDay, signedRx, specialtyOf, visitOf } from "./derive";
import type { EmrIdentity, HistoryRx, MedicalHistory } from "@/types/emr";

export function TreatmentSummaryPage({ patientId }: { patientId: string }) {
  return (
    <RecordsFrame patientId={patientId} page="treatment-summary">
      {(ws) => <Body patientId={patientId} patient={ws.patient} />}
    </RecordsFrame>
  );
}

function Body({ patientId, patient }: { patientId: string; patient: EmrIdentity }) {
  const q = useMedicalHistory(patientId);
  if (q.isError) return <ErrorState title="Couldn't load the treatment history" description={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <Stack spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={120} />)}</Stack>;
  return <Loaded h={q.data} patientId={patientId} patient={patient} />;
}

type RxCourses = { item: HistoryRx["items"][number]; course: Course }[];
type RxEntry = { rx: HistoryRx; courses: RxCourses };

async function openPdf(rx: HistoryRx) {
  try {
    const blob = await prescriptionService.pdf(rx.id);
    const href = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = href;
    a.download = `${rx.rxNumber ?? `prescription-${rx.id}`}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  } catch (e) {
    toast.error(getErrorMessage(e));
  }
}

function Loaded({ h, patientId, patient }: { h: MedicalHistory; patientId: string; patient: EmrIdentity }) {
  const today = istToday();
  const all = useMemo(() => signedRx(h).slice().sort((a, b) => String(rxDay(b)).localeCompare(String(rxDay(a)))), [h]);
  const [doctor, setDoctor] = useState("");
  const doctors = [...new Set(all.map((r) => r.doctor?.name).filter((n): n is string => Boolean(n)))].sort();
  const list = all.filter((r) => !doctor || r.doctor?.name === doctor);

  const withCourse = list.map((rx) => ({ rx, courses: rx.items.map((item) => ({ item, course: courseOf(rx, item, today) })) }));
  const current = withCourse.filter((x) => x.courses.some((c) => c.course.status === "active"));
  const previous = withCourse.filter((x) => !current.includes(x));
  const activeMeds = new Set(all.flatMap((rx) => rx.items.filter((i) => courseOf(rx, i, today).status === "active").map(medicineKey)));
  const distinct = new Set(all.flatMap((rx) => rx.items.map(medicineKey)));
  const rxCapped = h.capped.prescriptions ? "+" : "";

  // Current prescriptions first, then older ones, newest first inside each group.
  const ordered: (RxEntry & { isCurrent: boolean })[] = [
    ...current.map((x) => ({ ...x, isCurrent: true })),
    ...previous.map((x) => ({ ...x, isCurrent: false })),
  ];
  return <TreatmentBody h={h} patientId={patientId} patient={patient} doctor={doctor} setDoctor={setDoctor} doctors={doctors} ordered={ordered} stats={{ total: `${all.length}${rxCapped}`, distinct: distinct.size, active: activeMeds.size, last: dayLabel(rxDay(all[0] ?? ({} as HistoryRx))) }} />;
}

function TreatmentBody({ h, patientId, patient, doctor, setDoctor, doctors, ordered, stats }: {
  h: MedicalHistory;
  patientId: string;
  patient: EmrIdentity;
  doctor: string;
  setDoctor: (v: string) => void;
  doctors: string[];
  ordered: (RxEntry & { isCurrent: boolean })[];
  stats: { total: string; distinct: number; active: number; last: string };
}) {
  const [shown, setShown] = useState(12);
  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? ordered.find((x) => String(x.rx.id) === openId) ?? null : null;

  const columns: DataColumn<RxEntry & { isCurrent: boolean }>[] = [
    {
      key: "date",
      header: "Date",
      width: "100px",
      render: ({ rx }) => <Typography sx={{ fontWeight: 800, fontSize: 12.5 }}>{dayLabel(rxDay(rx))}</Typography>,
    },
    {
      key: "rx",
      header: "Prescription",
      width: "136px",
      render: ({ rx }) => <Typography sx={{ fontWeight: 700, fontSize: 12 }}>{rx.rxNumber ?? `#${rx.id}`}</Typography>,
    },
    {
      key: "doctor",
      header: "Prescribed by",
      width: "20%",
      render: ({ rx }) => {
        const v = visitOf(h, rx.bookingId);
        const sp = specialtyOf(v).join(", ");
        return (
          <>
            <Typography sx={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.3 }}>{rx.doctor?.name ?? v?.doctor?.name ?? "Unknown doctor"}</Typography>
            {sp && <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{sp}</Typography>}
          </>
        );
      },
    },
    {
      key: "diagnosis",
      header: "Related diagnosis",
      width: "20%",
      render: ({ rx }) => {
        const c = consultationOf(h, rx.bookingId);
        const structured = (c?.diagnoses ?? []).map((d) => d.title).filter((t): t is string => Boolean(t));
        const dx = structured.length ? structured.join(", ") : rx.diagnosis ?? c?.rxDiagnosis ?? null;
        return <Typography sx={{ fontSize: 12, color: dx ? "text.primary" : "text.secondary" }}>{dx ?? "—"}</Typography>;
      },
    },
    {
      key: "medicines",
      header: "Medicines",
      render: ({ rx }) =>
        rx.noMedication && !rx.items.length ? (
          <Typography sx={{ fontSize: 12, color: "text.secondary" }}>Medication not needed</Typography>
        ) : (
          <Typography sx={{ fontSize: 12 }}>{rx.items.map((i) => i.medicineName).join(", ") || "—"}</Typography>
        ),
    },
    {
      key: "status",
      header: "Status",
      width: "118px",
      render: ({ isCurrent }) => (
        <Chip size="small" color={isCurrent ? "success" : "default"} variant="outlined" label={isCurrent ? "Current" : "Previous"} sx={{ height: 20, fontSize: 10.5 }} />
      ),
    },
    {
      key: "pdf",
      header: "",
      width: "72px",
      render: ({ rx }) => (
        <Button size="small" startIcon={<Icon name="FiDownload" size={13} />} onClick={(e) => { e.stopPropagation(); void openPdf(rx); }} sx={{ minWidth: 0, px: 0.75 }}>PDF</Button>
      ),
    },
  ];

  return (
    <Stack spacing={1}>
      <StatTileRow cols={5}>
        <StatTile tone="green" icon="FiFileText" label="Prescriptions" value={stats.total} />
        <StatTile tone="blue" icon="FiPackage" label="Distinct medicines" value={String(stats.distinct)} />
        <StatTile tone="teal" icon="FiCheckCircle" label="Within prescribed duration" value={String(stats.active)} />
        <StatTile tone="purple" icon="FiUsers" label="Prescribers" value={String(doctors.length)} />
        <StatTile tone="orange" icon="FiCalendar" label="Last prescribed" value={stats.last} />
      </StatTileRow>
      <OthersHiddenLine category="medications" />

      <Section
        dense
        title="Prescriptions"
        hint="Current first (a medicine still inside its written duration), then previous, newest first. Select a row for full details."
        actions={
          doctors.length > 1 ? (
            <TextField fullWidth={false} select size="small" label="Prescribing doctor" value={doctor} onChange={(e) => { setDoctor(e.target.value); setOpenId(null); }} sx={{ minWidth: 190 }}>
              <MenuItem value="">All doctors</MenuItem>
              {doctors.map((d) => <MenuItem key={d} value={d}>{d}</MenuItem>)}
            </TextField>
          ) : undefined
        }
      >
        <DataTable
          columns={columns}
          rows={ordered.slice(0, shown)}
          rowKey={(x) => String(x.rx.id)}
          maxHeight="calc(100dvh - 330px)"
          onRowClick={(x) => setOpenId((cur) => (cur === String(x.rx.id) ? null : String(x.rx.id)))}
          empty={<Muted>No prescription is available.</Muted>}
        />
        {shown < ordered.length && (
          <Button onClick={() => setShown((n) => n + 12)} sx={{ display: "flex", mx: "auto", mt: 0.5 }}>Show older prescriptions ({ordered.length - shown} more)</Button>
        )}
        {h.capped.prescriptions && shown >= ordered.length && <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", mt: 0.5 }}>Showing the most recent prescriptions.</Typography>}
        {opened && <Box sx={{ mt: 1 }}><RxCard h={h} rx={opened.rx} courses={opened.courses} /></Box>}
      </Section>

      <Section dense title="Medicines the patient reports" hint="Patient-added, not a prescription.">
        {patient.currentMedications.length ? (
          <Stack spacing={0.25}>
            {patient.currentMedications.map((m) => (
              <Typography key={m.medicineName} variant="body2">
                {m.medicineName}{[m.dosage, m.frequency].filter(Boolean).length ? ` — ${[m.dosage, m.frequency].filter(Boolean).join(", ")}` : ""}
              </Typography>
            ))}
          </Stack>
        ) : (
          <Muted>{patient.noCurrentMedications ? "None" : "Not provided"}</Muted>
        )}
      </Section>

      <Section dense title="Treatment timeline">
        <TimelinePanel patientId={patientId} defaultGroup="prescriptions" groups={["prescriptions", "followups"]} />
      </Section>
    </Stack>
  );
}

function RxCard({ h, rx, courses }: { h: MedicalHistory; rx: HistoryRx; courses: RxCourses }) {
  const c = consultationOf(h, rx.bookingId);
  const v = visitOf(h, rx.bookingId);
  const structured = (c?.diagnoses ?? []).map((d) => d.title).filter((t): t is string => Boolean(t));
  const diagnosis = structured.length ? structured.join(", ") : rx.diagnosis ?? c?.rxDiagnosis ?? null;
  const prescriber = rx.doctor?.name ?? v?.doctor?.name ?? "Unknown doctor";
  const follow = c?.followUp;
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden", transition: "box-shadow 150ms", "&:hover": { boxShadow: 1 } }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", flexWrap: "wrap", gap: 0.75, px: 1.5, py: 1, bgcolor: "#E5F5E9", borderBottom: 1, borderColor: "#B8E3C5" }}>
        <Icon name="FiCheckCircle" size={16} />
        <Typography sx={{ fontWeight: 700, color: "#12643B" }}>{rx.rxNumber ?? `Prescription #${rx.id}`}</Typography>
        <Chip size="small" label={dayLabel(rxDay(rx))} sx={{ height: 20 }} />
        {c?.isMine && <Chip size="small" color="primary" variant="outlined" label="Your prescription" sx={{ height: 20 }} />}
        <Box sx={{ flex: 1 }} />
        <Button size="small" startIcon={<Icon name="FiDownload" />} onClick={() => void openPdf(rx)}>PDF</Button>
      </Stack>
      <Box sx={{ p: 1.5 }}>
        <Facts
          items={[
            { k: "Prescribed by", v: prescriber },
            { k: "Specialty", v: specialtyOf(v).join(", ") },
            { k: "Signed", v: rx.finalizedAt ? new Date(rx.finalizedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : null },
            { k: "Consultation", v: rx.bookingId ? `#${rx.bookingId}` : "Walk-in (no booked consultation)" },
            { k: "Related diagnosis", v: diagnosis },
            { k: "Follow-up", v: follow?.followUpOn ? `${dayLabel(follow.followUpOn)}${follow.note ? ` · ${follow.note}` : ""}` : null },
          ]}
        />
        <Typography variant="overline" color="text.secondary" sx={{ display: "block", mt: 1, lineHeight: 1.8 }}>Medicines</Typography>
        {rx.noMedication && !rx.items.length ? <Muted>Medication not needed.</Muted> : <MedicinesTable items={rx.items} prescribedBy={prescriber} />}
        <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: "wrap", mt: 0.75 }}>
          {courses.map(({ item, course }) => (
            <Chip
              key={item.medicineName + (item.strength ?? "")}
              size="small"
              variant="outlined"
              color={course.status === "active" ? "success" : "default"}
              label={`${item.medicineName}: ${course.status === "active" ? `within prescribed duration (${dayLabel(course.start)} – ${dayLabel(course.end)})` : course.status === "completed" ? `prescribed course ended ${dayLabel(course.end)}` : "duration not specified"}`}
            />
          ))}
        </Stack>
        {rx.advice && <Typography variant="body2" sx={{ mt: 1, whiteSpace: "pre-wrap" }}><b>Advice:</b> {rx.advice}</Typography>}
      </Box>
    </Paper>
  );
}
