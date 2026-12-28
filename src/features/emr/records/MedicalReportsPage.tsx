"use client";

/**
 * Medical Reports — every document the server let this doctor open
 * (GET …/documents: their own, patient-approved categories, or one-by-one
 * shares), by TEST date, grouped by category, with an authenticated preview.
 *
 * A locked document is simply absent from the response, so nothing here hides
 * or unhides anything. The record has no ordering consultation for an uploaded
 * document, so none is shown — the tests each doctor ADVISED are listed beside
 * the reports instead, joined on the consultation they were advised in.
 */
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import MenuItem from "@mui/material/MenuItem";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { ErrorState } from "@/components/feedback";
import { documentKindLabel, fileTypeLabel } from "@/features/records/documentKinds";
import { getErrorMessage } from "@/utils/error";
import { useMedicalHistory, usePatientDocuments } from "../hooks";
import { shortDay, shortDay as dayLabel } from "../format";
import { DocumentViewer, accessChip, downloadDocument, sourceLabel } from "../components/PatientDocuments";
import { OthersHiddenLine } from "../components/RecordAccess";
import { RecordsFrame, Section, StatTile, StatTileRow, DataTable, Muted, type DataColumn } from "./RecordsKit";
import { TimelinePanel } from "./TimelinePanel";
import { specialtyOf, visitOf } from "./derive";
import type { PatientDocument } from "@/types/emr";

export function MedicalReportsPage({ patientId }: { patientId: string }) {
  return (
    <RecordsFrame patientId={patientId} page="medical-reports">
      {() => <Body patientId={patientId} />}
    </RecordsFrame>
  );
}

const testDay = (d: PatientDocument) => d.recordDate ?? null;

function Body({ patientId }: { patientId: string }) {
  const docsQ = usePatientDocuments(patientId);
  const histQ = useMedicalHistory(patientId);
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [viewing, setViewing] = useState<PatientDocument | null>(null);

  const docs = useMemo(() => docsQ.data ?? [], [docsQ.data]);
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of docs) m.set(documentKindLabel(d), (m.get(documentKindLabel(d)) ?? 0) + 1);
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [docs]);

  const rows = useMemo(() => {
    const t = text.trim().toLowerCase();
    return docs
      .filter((d) => !kind || documentKindLabel(d) === kind)
      .filter((d) => !(from || to) || (testDay(d) && (!from || testDay(d)! >= from) && (!to || testDay(d)! <= to)))
      .filter((d) => !t || [d.tag, d.originalName, d.description, d.doctorName, d.location].some((x) => x?.toLowerCase().includes(t)))
      // Test date, newest first; documents with no test date go last (never sorted by upload date).
      .sort((a, b) => (testDay(b) ?? "").localeCompare(testDay(a) ?? "") || String(b.uploadedAt).localeCompare(String(a.uploadedAt)));
  }, [docs, kind, from, to, text]);

  if (docsQ.isError) return <ErrorState title="Couldn't load the reports" description={getErrorMessage(docsQ.error)} onRetry={() => docsQ.refetch()} />;
  if (!docsQ.data) return <Stack spacing={1.5}>{[0, 1, 2].map((i) => <Skeleton key={i} variant="rounded" height={84} />)}</Stack>;

  const latest = docs.map(testDay).filter(Boolean).sort().at(-1) ?? null;
  const h = histQ.data;
  const advised = h
    ? h.investigations.map((i) => {
        const v = visitOf(h, i.bookingId);
        return { id: i.id, title: i.title ?? "Investigation", type: i.category, date: i.visitDate ?? i.recordedOn, doctor: i.author?.name ?? v?.doctor?.name ?? "Unknown doctor", specialties: specialtyOf(v), bookingId: i.bookingId };
      })
    : [];

  const reportColumns: DataColumn<PatientDocument>[] = [
    { key: "date", header: "Test date", width: "92px", render: (d) => <Typography sx={{ fontWeight: 800, fontSize: 11.5 }}>{d.recordDate ? dayLabel(d.recordDate) : "Not recorded"}</Typography> },
    {
      key: "report",
      header: "Report",
      width: "30%",
      render: (d) => (
        <>
          <Typography sx={{ fontWeight: 700, fontSize: 13, lineHeight: 1.3 }}>{d.tag?.trim() || d.originalName || documentKindLabel(d)}</Typography>
          {d.description && <Typography sx={{ fontSize: 11, color: "text.secondary", lineHeight: 1.35 }}>{d.description}</Typography>}
        </>
      ),
    },
    { key: "cat", header: "Category", width: "16%", render: (d) => <><Typography sx={{ fontSize: 12 }}>{documentKindLabel(d)}</Typography><Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{fileTypeLabel(d)}</Typography></> },
    { key: "doc", header: "Doctor / place", width: "20%", render: (d) => <><Typography sx={{ fontSize: 12 }}>{d.doctorName ? (/^dr/i.test(d.doctorName) ? d.doctorName : `Dr. ${d.doctorName}`) : "—"}</Typography>{d.location && <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{d.location}</Typography>}</> },
    { key: "uploaded", header: "Uploaded", width: "84px", render: (d) => <Typography sx={{ fontSize: 11.5 }}>{d.uploadedAt ? shortDay(d.uploadedAt.slice(0, 10)) : "—"}</Typography> },
    { key: "access", header: "Access", width: "130px", render: (d) => { const c = accessChip(d); return <Stack spacing={0.4} sx={{ alignItems: "flex-start" }}><Chip size="small" variant="outlined" color={c.color} label={c.label} sx={{ height: 20, fontSize: 10.5 }} /><Chip size="small" variant="outlined" label={sourceLabel(d)} sx={{ height: 20, fontSize: 10.5 }} /></Stack>; } },
    {
      key: "act",
      header: "",
      width: "78px",
      render: (d) => {
        const title = d.tag?.trim() || d.originalName || documentKindLabel(d);
        return (
          <Stack direction="row" spacing={0.25}>
            <Tooltip title="Preview"><IconButton size="small" onClick={() => setViewing(d)} aria-label={`Preview ${title}`}><Icon name="FiEye" /></IconButton></Tooltip>
            <Tooltip title="Download"><IconButton size="small" onClick={() => void downloadDocument(d, title)} aria-label={`Download ${title}`}><Icon name="FiDownload" /></IconButton></Tooltip>
          </Stack>
        );
      },
    },
  ];
  const advisedColumns: DataColumn<(typeof advised)[number]>[] = [
    { key: "date", header: "Date", width: "78px", render: (a) => <Typography sx={{ fontWeight: 800, fontSize: 11.5 }}>{dayLabel(a.date)}</Typography> },
    { key: "test", header: "Test", render: (a) => <Typography sx={{ fontWeight: 700, fontSize: 12.5, lineHeight: 1.3 }}>{a.title}</Typography> },
    { key: "by", header: "Advised by", render: (a) => <><Typography sx={{ fontSize: 12 }}>{a.doctor}</Typography><Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>{[a.specialties.join(", "), a.bookingId ? `Consultation #${a.bookingId}` : ""].filter(Boolean).join(" · ")}</Typography></> },
  ];

  return (
    <Stack spacing={1}>
      <StatTileRow>
        <StatTile tone="teal" icon="FiFileText" label="Reports & documents" value={String(docs.length)} />
        <StatTile tone="blue" icon="FiCalendar" label="Latest test date" value={dayLabel(latest)} />
        <StatTile tone="purple" icon="FiFolder" label="Categories" value={String(kinds.length)} />
        <StatTile tone="orange" icon="FiActivity" label="Tests advised" value={String(advised.length)} />
      </StatTileRow>
      <OthersHiddenLine category="investigations" />

      <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "minmax(0,1fr) 380px" }, alignItems: "start" }}>
        <Section title="Reports and documents" dense hint="By test date, newest first. Only documents you are permitted to open are listed.">
          <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: "wrap", mb: 1 }}>
            <TextField fullWidth={false} select size="small" label="Category" value={kind} onChange={(e) => setKind(e.target.value)} sx={{ minWidth: 170 }}>
              <MenuItem value="">All categories ({docs.length})</MenuItem>
              {kinds.map(([k, n]) => <MenuItem key={k} value={k}>{k} ({n})</MenuItem>)}
            </TextField>
            <TextField fullWidth={false} size="small" type="date" label="Test date from" value={from} onChange={(e) => setFrom(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField fullWidth={false} size="small" type="date" label="to" value={to} onChange={(e) => setTo(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField fullWidth={false} size="small" label="Search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Name, doctor, place" />
          </Stack>
          <DataTable
            columns={reportColumns}
            rows={rows}
            rowKey={(d) => d.id}
            minWidth={820}
            maxHeight="calc(100dvh - 400px)"
            empty={<Muted>{docs.length ? "No documents match these filters." : "No medical reports available that you can open."}</Muted>}
          />
        </Section>

        <Section title="Tests advised" dense hint="Requested by each doctor, with the consultation.">
          <DataTable
            columns={advisedColumns}
            rows={advised}
            rowKey={(a) => a.id}
            minWidth={340}
            maxHeight="calc(100dvh - 400px)"
            empty={<Muted>No investigations have been advised.</Muted>}
          />
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.75 }}>
            An uploaded report is not tied to the consultation that ordered it, so no link is shown or guessed.
          </Typography>
        </Section>
      </Box>

      <Section title="Investigation & report timeline" dense>
        <TimelinePanel patientId={patientId} defaultGroup="investigations" groups={["investigations"]} />
      </Section>

      {viewing && <DocumentViewer d={viewing} onClose={() => setViewing(null)} />}
    </Stack>
  );
}

