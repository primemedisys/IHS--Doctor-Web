"use client";

/**
 * Clinical Records — the patient's whole consultation history across every
 * doctor, newest first. Each consultation is its own expandable record (the
 * same ConsultationRecord the workbench uses, joined on the visit's booking
 * id), followed by the server-filtered chronological timeline.
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { ErrorState } from "@/components/feedback";
import { VISIT_STATUS, shortDay as dayLabel, istToday, timeLabel } from "../format";
import { getErrorMessage } from "@/utils/error";
import { useMedicalHistory } from "../hooks";
import { ConsultationRecord } from "../components/HistoryViews";
import { LockedNotice } from "../components/RecordAccess";
import { MedicinesTable } from "../components/HistoryViews";
import { RecordsFrame, Section, StatTile, StatTileRow, DataTable, type DataColumn, Muted, Facts } from "./RecordsKit";
import { TimelinePanel } from "./TimelinePanel";
import { courseOf, currentMedicines, diagnosisRows, diagnosisTypeLabel, rxDay, signedRx, visitOf } from "./derive";
import type { HistoryConsultation, MedicalHistory } from "@/types/emr";

export function ClinicalRecordsPage({ patientId }: { patientId: string }) {
  return (
    <RecordsFrame patientId={patientId} page="clinical-records">
      {() => <Body patientId={patientId} />}
    </RecordsFrame>
  );
}

function Body({ patientId }: { patientId: string }) {
  const q = useMedicalHistory(patientId);
  if (q.isError) return <ErrorState title="Couldn't load the clinical records" description={getErrorMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <Stack spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={110} />)}</Stack>;
  return <Loaded h={q.data} patientId={patientId} />;
}

function Loaded({ h, patientId }: { h: MedicalHistory; patientId: string }) {
  const today = istToday();
  // Consultations that already took place (an upcoming booking has no record yet).
  const visits = h.consultations.filter((c) => c.visit.status !== "no_show" && (c.visit.status === "completed" || c.visit.date <= today));
  const doctors = new Map(visits.filter((c) => c.visit.doctor).map((c) => [c.visit.doctor!.id, c.visit.doctor!.name ?? "Doctor"]));
  const latest = visits[0];
  const recordCount = (c: (typeof visits)[number]) =>
    c.complaints.length + c.examinations.length + (c.diagnoses?.length ?? 0) + (c.investigations?.length ?? 0) + (c.notes?.length ?? 0) + (c.consultationNotes?.length ?? 0) + c.vitals.length;

  const dx = diagnosisRows(h)[0] ?? null;
  const dxVisit = dx ? visitOf(h, dx.bookingId) : null;
  const meds = currentMedicines(h, today);

  const [doctorId, setDoctorId] = useState("");
  const shown = visits.filter((c) => !doctorId || c.visit.doctor?.id === doctorId);
  const capped = h.capped.consultations ? "+" : "";

  const [openId, setOpenId] = useState<string | null>(null);
  const opened = openId ? shown.find((c) => c.visit.bookingId === openId) ?? null : null;

  const columns: DataColumn<HistoryConsultation>[] = [
    {
      key: "date",
      header: "Date",
      width: "108px",
      render: (c) => (
        <>
          <Typography sx={{ fontWeight: 800, fontSize: 12.5, lineHeight: 1.3 }}>{dayLabel(c.visit.date)}</Typography>
          {c.visit.startTime && <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{timeLabel(c.visit.startTime)}</Typography>}
        </>
      ),
    },
    {
      key: "doctor",
      header: "Doctor",
      width: "22%",
      render: (c) => (
        <>
          <Typography sx={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.3 }}>{c.visit.doctor?.name ?? "Doctor"}</Typography>
          {c.visit.doctor?.specializations.length ? <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{c.visit.doctor.specializations.join(", ")}</Typography> : null}
          {c.isMine && <Chip size="small" color="primary" variant="outlined" label="Your consultation" sx={{ height: 18, mt: 0.25, fontSize: 10 }} />}
        </>
      ),
    },
    {
      key: "diagnosis",
      header: "Diagnosis",
      width: "22%",
      render: (c) => {
        const names = (c.diagnoses ?? []).map((d) => d.title).filter(Boolean);
        return <Typography sx={{ fontSize: 12, color: names.length ? "text.primary" : "text.secondary" }}>{names.length ? names.join(", ") : "None recorded"}</Typography>;
      },
    },
    {
      key: "clinic",
      header: "Clinic",
      render: (c) => (
        <>
          <Typography sx={{ fontSize: 12 }}>{c.visit.clinic ? `${c.visit.clinic.name}${c.visit.clinic.city ? `, ${c.visit.clinic.city}` : ""}` : "—"}</Typography>
          <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{c.visit.appointmentType === "video" ? "Video" : "In clinic"}</Typography>
        </>
      ),
    },
    {
      key: "status",
      header: "Consultation",
      width: "128px",
      render: (c) => (
        <Stack spacing={0.4} sx={{ alignItems: "flex-start" }}>
          <Typography sx={{ fontWeight: 700, fontSize: 11.5, color: "text.secondary" }}>#{c.visit.bookingId}</Typography>
          <Chip size="small" color={VISIT_STATUS[c.visit.status].color} variant="outlined" label={VISIT_STATUS[c.visit.status].label} sx={{ height: 19, fontSize: 10.5 }} />
        </Stack>
      ),
    },
    {
      key: "records",
      header: "Records",
      width: "72px",
      render: (c) => <Typography sx={{ fontWeight: 800, fontSize: 13, textAlign: "center" }}>{recordCount(c)}</Typography>,
    },
    {
      key: "open",
      header: "",
      width: "44px",
      render: (c) => (
        <Box sx={{ display: "grid", placeItems: "center", color: "primary.main", transform: openId === c.visit.bookingId ? "rotate(180deg)" : "none", transition: "transform 150ms ease" }}>
          <Icon name="FiChevronDown" size={16} />
        </Box>
      ),
    },
  ];

  return (
    <Stack spacing={1}>
      <StatTileRow cols={5}>
        <StatTile tone="purple" icon="FiClipboard" label="Consultations" value={`${visits.length}${capped}`} />
        <StatTile tone="blue" icon="FiFileText" label="Clinical records" value={String(visits.reduce((n, c) => n + recordCount(c), 0))} />
        <StatTile tone="teal" icon="FiUsers" label="Doctors involved" value={String(doctors.size)} />
        <StatTile tone="green" icon="FiCalendar" label="Latest consultation" value={latest ? dayLabel(latest.visit.date) : "—"} />
        <StatTile tone="orange" icon="FiUser" label="Last attending doctor" value={latest?.visit.doctor?.name ?? "—"} />
      </StatTileRow>

      <Section
        dense
        title="Consultation history"
        hint="Newest first. Select a row to open exactly what that doctor documented."
        actions={
          doctors.size > 1 ? (
            <TextField fullWidth={false} select size="small" label="Doctor" value={doctorId} onChange={(e) => { setDoctorId(e.target.value); setOpenId(null); }} sx={{ minWidth: 170 }}>
              <MenuItem value="">All doctors</MenuItem>
              {[...doctors].map(([id, name]) => <MenuItem key={id} value={id}>{name}</MenuItem>)}
            </TextField>
          ) : undefined
        }
      >
        <DataTable
          columns={columns}
          rows={shown}
          rowKey={(c) => c.visit.bookingId}
          maxHeight="calc(100dvh - 330px)"
          onRowClick={(c) => setOpenId((cur) => (cur === c.visit.bookingId ? null : c.visit.bookingId))}
          empty={<Muted>No clinical records available.</Muted>}
        />
        {opened && (
          <Box sx={{ mt: 1, p: 1.25, border: 1, borderColor: "divider", borderRadius: 1.5, bgcolor: "#FAFAFB" }}>
            <ConsultationRecord c={opened} hideHeader renderLocked={(cat) => <LockedNotice category={cat} compact scope="others" />} />
          </Box>
        )}
      </Section>

      <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "repeat(2, minmax(0,1fr))" }, alignItems: "start" }}>
        <Section dense title="Latest documented diagnosis" hint="Shown as the doctor recorded it — a later entry never counts as confirmed on its own.">
          {dx ? (
            <Facts
              items={[
                { k: "Diagnosis", v: dx.name },
                { k: "ICD code", v: dx.code ? `${[dx.codeSystem, dx.code].filter(Boolean).join(" ")}` : null },
                { k: "Type as recorded", v: diagnosisTypeLabel(dx.type) },
                { k: "Documented by", v: dx.doctor.name },
                { k: "Specialty", v: dx.specialties.join(", ") },
                { k: "Date", v: dx.date ? dayLabel(dx.date) : null },
                { k: "Consultation", v: dx.bookingId ? `#${dx.bookingId}${dxVisit ? ` · ${dayLabel(dxVisit.date)}` : ""}` : "Not linked to a consultation" },
              ]}
            />
          ) : (
            <Muted>No diagnosis has been documented.</Muted>
          )}
        </Section>

        <Section dense title="Current and recent medicines" hint="Judged only by the prescribed duration — not by whether the patient is taking them.">
          <RecentMedicines h={h} activeCount={meds.length} />
        </Section>
      </Box>

      <Section dense title="Chronological timeline" hint="Every event from every doctor, with the doctor who created it.">
        <TimelinePanel patientId={patientId} />
      </Section>
    </Stack>
  );
}

/** Medicines of the newest signed prescription, with each one's course status. */
function RecentMedicines({ h, activeCount }: { h: MedicalHistory; activeCount: number }) {
  const today = istToday();
  const latest = signedRx(h).slice().sort((a, b) => String(rxDay(b)).localeCompare(String(rxDay(a))))[0];
  if (!latest) return <Muted>No prescriptions available.</Muted>;
  const rows = latest.items.map((item) => ({ item, course: courseOf(latest, item, today) }));
  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary">
        {latest.rxNumber ?? "Prescription"} · {dayLabel(rxDay(latest))} · {latest.doctor?.name ?? "Doctor"}
        {` · ${activeCount} medicine${activeCount === 1 ? "" : "s"} within the prescribed duration across all prescriptions`}
      </Typography>
      {rows.length === 0 ? <Muted>Medication not needed.</Muted> : <MedicinesTable items={latest.items} prescribedBy={latest.doctor?.name ?? null} />}
      <Stack direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: "wrap" }}>
        {rows.map(({ item, course }) => (
          <Chip
            key={item.medicineName + (item.strength ?? "")}
            size="small"
            variant="outlined"
            color={course.status === "active" ? "success" : "default"}
            label={`${item.medicineName}: ${course.status === "active" ? `within prescribed duration, to ${dayLabel(course.end)}` : course.status === "completed" ? `prescribed course ended ${dayLabel(course.end)}` : "duration not specified"}`}
          />
        ))}
      </Stack>
    </Stack>
  );
}
