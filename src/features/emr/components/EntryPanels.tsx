"use client";

import { useMemo, useState } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { useDebounce } from "@/hooks/useDebounce";
import { getErrorMessage } from "@/utils/error";
import { useAllergyTypingNotice } from "@/features/allergies";
import { emrService } from "../services/emr.service";
import { useAddEntry, useEntries, useRetireEntry, useUpdateEntry } from "../hooks";
import { OthersHiddenLine } from "./RecordAccess";
import { HistoryButton, HistoryDialog } from "./HistoryPopup";
import { unsavedError, useUnsavedWork } from "./UnsavedWork";
import {
  DIAGNOSIS_BODY_SITE_OPTIONS,
  DIAGNOSIS_CLINICAL_STATUS,
  DIAGNOSIS_LATERALITY,
  DIAGNOSIS_PRIORITY,
  DIAGNOSIS_STAGE_OPTIONS,
  clinicalStatusLabel,
  lateralityLabel,
  priorityLabel,
} from "../diagnosisOptions";
import type { AccessCategory } from "@/types/emr";
import { dayLabel, instantLabel, titleCase } from "../format";
import type { CategoryDef, ClinicalEntry, DiagnosisHit, EmrCatalog, EmrIdentity, EntryKind, IcdHit, NewEntry } from "@/types/emr";

/** What every section needs: who, which visit, and whether writing is allowed. */
export interface SectionProps {
  patientId: string;
  bookingId: string | null;
  canRecord: boolean;
  catalog: EmrCatalog;
}

// ── Shared: add + list ───────────────────────────────────────────────────────
function useAdd(patientId: string, bookingId: string | null) {
  const add = useAddEntry(patientId, bookingId ?? "");
  return {
    pending: add.isPending,
    save: (body: NewEntry, done?: () => void) =>
      add.mutate(body, {
        onSuccess: () => {
          toast.success("Saved");
          done?.();
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      }),
    saveAll: async (bodies: NewEntry[]) => Promise.all(bodies.map((b) => add.mutateAsync(b))),
    /** Same save, awaited — for "Save & Generate Prescription" (UnsavedWork). */
    saveAsync: (body: NewEntry) => add.mutateAsync(body),
  };
}

const sectionDom = (key: string) => `emr-section-${key}`;

function WriteGuard({ canRecord, bookingId }: { canRecord: boolean; bookingId: string | null }) {
  if (canRecord && bookingId) return null;
  return (
    <Alert severity="info" sx={{ py: 0 }}>
      Recording is available on a confirmed or completed visit with you. Open the patient from one of your appointments.
    </Alert>
  );
}

const labelOf = (defs: CategoryDef[] | string[], key: string | null) => {
  if (!key) return "";
  const hit = (defs as (CategoryDef | string)[]).find((d) => (typeof d === "string" ? d : d.key) === key);
  return typeof hit === "string" ? titleCase(hit) : (hit?.label ?? titleCase(key));
};

/** Which consent category protects OTHER doctors' entries of each kind (backend migration 057). */
const KIND_CATEGORY: Record<EntryKind, AccessCategory> = {
  complaint: "consultations",
  examination: "consultations",
  history: "medical_history",
  comorbidity: "medical_history",
  diagnosis: "diagnoses",
  investigation: "investigations",
  doctor_note: "doctor_notes",
};

const PAST_LABEL: Record<EntryKind, string> = {
  complaint: "Complaints",
  examination: "Examinations",
  history: "History",
  comorbidity: "Comorbidities",
  diagnosis: "Diagnoses",
  investigation: "Investigations",
  doctor_note: "Notes",
};
const PAST_TONE: Record<EntryKind, "blue" | "teal" | "purple" | "orange" | "gray"> = {
  complaint: "blue",
  examination: "teal",
  history: "purple",
  comorbidity: "purple",
  diagnosis: "orange",
  investigation: "teal",
  doctor_note: "gray",
};
/** Header of the "name" column of each kind's past-records table. */
const PAST_NAME_LABEL: Record<EntryKind, string> = {
  complaint: "Complaint",
  examination: "Examination",
  history: "Category",
  comorbidity: "Condition",
  diagnosis: "Diagnosis",
  investigation: "Investigation",
  doctor_note: "Type",
};

/**
 * The entries of one kind for this patient, newest first. Rows from the
 * current visit are marked; corrections, publishing and "entered in error"
 * follow the server's rules (the row's `canEdit` is computed by the server).
 */
function EntryList({
  patientId,
  kind,
  bookingId,
  empty,
  body,
  head,
  publishable,
}: {
  patientId: string;
  kind: EntryKind;
  bookingId: string | null;
  empty: string;
  body: (e: ClinicalEntry) => React.ReactNode;
  head: (e: ClinicalEntry) => React.ReactNode;
  publishable?: boolean;
}) {
  const [showRetired, setShowRetired] = useState(false);
  // The records live in a popup; the page keeps just one button.
  const [popup, setPopup] = useState(false);
  const past = PAST_LABEL[kind];
  const q = useEntries(patientId, { kind, includeRetired: showRetired });
  const update = useUpdateEntry(patientId);
  const [editing, setEditing] = useState<ClinicalEntry | null>(null);
  const [retiring, setRetiring] = useState<ClinicalEntry | null>(null);

  const publish = (e: ClinicalEntry) =>
    update.mutate(
      { id: e.id, patch: { patientVisible: true } },
      { onSuccess: () => toast.success("Published to the patient"), onError: (err) => toast.error(getErrorMessage(err)) },
    );

  if (q.isLoading) return <Typography variant="body2" color="text.secondary">Loading…</Typography>;
  if (q.isError) return <Alert severity="error">{getErrorMessage(q.error)}</Alert>;
  const rows = q.data ?? [];

  return (
    <Box>
      <OthersHiddenLine category={KIND_CATEGORY[kind]} />
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 0.75 }}>
        <Typography variant="caption" color="text.secondary">
          {rows.length} record{rows.length === 1 ? "" : "s"} · all visits
        </Typography>
        <HistoryButton label={`View past ${past.toLowerCase()}`} count={rows.length} tone={PAST_TONE[kind]} onClick={() => setPopup(true)} />
      </Stack>
      <HistoryDialog open={popup} onClose={() => setPopup(false)} title={`Past ${past.toLowerCase()}`} subtitle={`${rows.length} record${rows.length === 1 ? "" : "s"} · all visits · newest first`} tone={PAST_TONE[kind]} maxWidth="lg">
      <Stack direction="row" sx={{ justifyContent: "flex-end", mb: 1 }}>
        <FormControlLabel
          control={<Switch size="small" checked={showRetired} onChange={(e) => setShowRetired(e.target.checked)} />}
          label={<Typography variant="caption">Show entered-in-error</Typography>}
          sx={{ mr: 0 }}
        />
      </Stack>
      {!rows.length ? (
        <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
          {empty}
        </Typography>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: "min(62vh, 560px)", maxWidth: "100%", overflowX: "auto" }}>
          <Table
            size="small"
            stickyHeader
            sx={{
              width: "100%",
              "& td, & th": { px: 1, py: 0.75, fontSize: 12.5, verticalAlign: "top", borderRight: 1, borderColor: "divider" },
              "& td:last-of-type, & th:last-of-type": { borderRight: 0 },
              "& th": { bgcolor: "grey.50", borderBottom: 1, fontWeight: 700, color: "text.primary", textTransform: "none", whiteSpace: "nowrap", textAlign: "left" },
              "& td:first-of-type, & th:first-of-type": { position: "sticky", left: 0, zIndex: 1, bgcolor: "background.paper", borderRight: 1, borderColor: "divider" },
              "& th:first-of-type": { zIndex: 3 },
            }}
          >
            <TableHead>
              <TableRow>
                <TableCell sx={{ minWidth: 100 }}>Date</TableCell>
                <TableCell sx={{ minWidth: 160 }}>{PAST_NAME_LABEL[kind]}</TableCell>
                <TableCell sx={{ minWidth: 200 }}>Details</TableCell>
                <TableCell sx={{ minWidth: 150 }}>Recorded By</TableCell>
                <TableCell sx={{ minWidth: 110 }}>Status</TableCell>
                <TableCell align="right" sx={{ minWidth: 88 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((e) => {
                const retired = e.status === "entered_in_error";
                const thisVisit = bookingId && e.bookingId === bookingId;
                const primaryDate = e.recordedOn ?? e.visitDate ?? e.createdAt;
                const struck = retired ? { textDecoration: "line-through", opacity: 0.6 } : undefined;
                return (
                  <TableRow key={e.id} hover>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{dayLabel(primaryDate)}</Typography>
                      {e.recordedOn && e.visitDate && e.visitDate !== e.recordedOn && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>visit {dayLabel(e.visitDate)}</Typography>
                      )}
                    </TableCell>
                    <TableCell sx={struck}>
                      <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                        {head(e)}
                      </Stack>
                    </TableCell>
                    <TableCell sx={struck}>{body(e)}</TableCell>
                    <TableCell>
                      <Typography variant="body2">{e.author?.name ?? "Unknown author"}</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>recorded {instantLabel(e.createdAt)}</Typography>
                      {e.updatedAt !== e.createdAt && !retired && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>corrected</Typography>
                      )}
                      {retired && e.retiredReason && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>entered in error: {e.retiredReason}</Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                        {thisVisit && <Chip size="small" color="primary" variant="outlined" label="This visit" sx={{ height: 20 }} />}
                        {publishable ? (
                          <Chip size="small" color={e.patientVisible ? "success" : "default"} label={e.patientVisible ? "Published" : "Draft · private"} sx={{ height: 20 }} />
                        ) : (
                          !e.patientVisible && <Chip size="small" label="Not shown to patient" sx={{ height: 20 }} />
                        )}
                        {retired && <Chip size="small" color="error" variant="outlined" label="Entered in error" sx={{ height: 20 }} />}
                      </Stack>
                    </TableCell>
                    <TableCell align="right">
                      {!retired && e.isMine && (
                        <Stack direction="row" spacing={0.25} sx={{ justifyContent: "flex-end" }}>
                          {publishable && !e.patientVisible && (
                            <Tooltip title="Publish — the patient will see this note. A published note is final.">
                              <IconButton size="small" onClick={() => publish(e)} aria-label="Publish note">
                                <Icon name="FiSend" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {e.canEdit && (
                            <Tooltip title="Correct this entry">
                              <IconButton size="small" onClick={() => setEditing(e)} aria-label="Edit">
                                <Icon name="FiEdit2" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="Mark as entered in error (kept in the record)">
                            <IconButton size="small" onClick={() => setRetiring(e)} aria-label="Mark as entered in error">
                              <Icon name="FiSlash" />
                            </IconButton>
                          </Tooltip>
                        </Stack>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      </HistoryDialog>
      {editing && <EditEntryDialog patientId={patientId} entry={editing} onClose={() => setEditing(null)} />}
      {retiring && <RetireDialog patientId={patientId} entry={retiring} onClose={() => setRetiring(null)} />}
    </Box>
  );
}

function EditEntryDialog({ patientId, entry, onClose }: { patientId: string; entry: ClinicalEntry; onClose: () => void }) {
  const update = useUpdateEntry(patientId);
  const [title, setTitle] = useState(entry.title ?? "");
  const [remarks, setRemarks] = useState(entry.remarks ?? "");
  const [details, setDetails] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(entry.details ?? {}).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, String(v)])),
  );
  const save = () =>
    update.mutate(
      {
        id: entry.id,
        patch: {
          ...(entry.title != null ? { title } : {}),
          remarks: remarks || null,
          ...(Object.keys(details).length ? { details: { ...(entry.details ?? {}), ...details } } : {}),
        },
      },
      { onSuccess: () => { toast.success("Corrected"); onClose(); }, onError: (e) => toast.error(getErrorMessage(e)) },
    );
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Correct entry</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25}>
          {entry.title != null && <TextField size="small" label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />}
          {Object.keys(details).map((k) => (
            <TextField key={k} size="small" label={titleCase(k)} value={details[k]} multiline onChange={(e) => setDetails((d) => ({ ...d, [k]: e.target.value }))} />
          ))}
          <TextField size="small" label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} multiline minRows={2} />
          <Typography variant="caption" color="text.secondary">The previous wording is kept in the audit log.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={update.isPending}>Save correction</Button>
      </DialogActions>
    </Dialog>
  );
}

function RetireDialog({ patientId, entry, onClose }: { patientId: string; entry: ClinicalEntry; onClose: () => void }) {
  const retire = useRetireEntry(patientId);
  const [reason, setReason] = useState("");
  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Mark as entered in error</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" sx={{ mb: 1.5 }}>
          The entry stays in the record, struck through, with your reason. It is never deleted.
        </Typography>
        <TextField autoFocus fullWidth size="small" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          color="error"
          variant="contained"
          disabled={reason.trim().length < 3 || retire.isPending}
          onClick={() =>
            retire.mutate({ id: entry.id, reason: reason.trim() }, { onSuccess: () => { toast.success("Marked as entered in error"); onClose(); }, onError: (e) => toast.error(getErrorMessage(e)) })
          }
        >
          Confirm
        </Button>
      </DialogActions>
    </Dialog>
  );
}

const FormRow = ({ children }: { children: React.ReactNode }) => (
  <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "action.hover" }}>
    <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(auto-fit, minmax(160px, 1fr))" }, alignItems: "start" }}>{children}</Box>
  </Paper>
);

const Text = ({ children }: { children: React.ReactNode }) => (
  <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{children}</Typography>
);

function DetailLines({ fields, details }: { fields?: { key: string; label: string }[]; details: ClinicalEntry["details"] }) {
  const entries = Object.entries(details ?? {}).filter(([, v]) => v != null && String(v).trim() !== "");
  if (!entries.length) return null;
  const labelFor = (k: string) => fields?.find((f) => f.key === k)?.label ?? titleCase(k);
  return (
    <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "max-content 1fr", columnGap: 1.5, rowGap: 0.25 }}>
      {entries.map(([k, v]) => (
        <Box key={k} sx={{ display: "contents" }}>
          <Typography component="dt" variant="caption" color="text.secondary">{labelFor(k)}</Typography>
          <Typography component="dd" variant="body2" sx={{ m: 0, whiteSpace: "pre-wrap" }}>{String(v)}</Typography>
        </Box>
      ))}
    </Box>
  );
}

// ── Chief complaint ──────────────────────────────────────────────────────────
export function ComplaintsPanel({ patientId, bookingId, canRecord }: SectionProps) {
  const { save, saveAsync, pending } = useAdd(patientId, bookingId);
  // Starting to type a complaint raises the patient's allergy notification.
  const { notify: notifyAllergy, dialog: allergyDialog } = useAllergyTypingNotice(patientId);
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [unit, setUnit] = useState("day");
  const [severity, setSeverity] = useState("");
  const [remarks, setRemarks] = useState("");
  const reset = () => { setTitle(""); setDuration(""); setSeverity(""); setRemarks(""); };
  const ok = canRecord && bookingId;
  const body = (): NewEntry => ({
    kind: "complaint",
    title: title.trim(),
    details: { duration: duration ? Number(duration) : null, durationUnit: duration ? unit : null, severity: severity || null },
    remarks: remarks.trim() || null,
  });
  useUnsavedWork(
    "complaint",
    ok && (title.trim() || duration || severity || remarks.trim())
      ? {
          label: "Chief Complaint",
          sectionId: sectionDom("complaint"),
          flush: async () => {
            if (!title.trim()) throw unsavedError("Chief Complaint", "enter the complaint, or clear the half-filled form");
            await saveAsync(body());
            reset();
          },
        }
      : null,
  );
  return (
    <Stack spacing={1}>
      {allergyDialog}
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {ok && (
        <FormRow>
          <TextField size="small" label="Complaint" placeholder="e.g. Fever" value={title} onChange={(e) => { setTitle(e.target.value); notifyAllergy("complaint", e.target.value); }} required />
          <Stack direction="row" spacing={0.5}>
            <TextField size="small" label="Since" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} sx={{ width: 90 }} slotProps={{ htmlInput: { min: 1, max: 999 } }} />
            <TextField size="small" select label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} sx={{ flex: 1 }}>
              {["hour", "day", "week", "month", "year"].map((u) => <MenuItem key={u} value={u}>{titleCase(u)}s</MenuItem>)}
            </TextField>
          </Stack>
          <TextField size="small" select label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <MenuItem value="">Not stated</MenuItem>
            {["mild", "moderate", "severe"].map((s) => <MenuItem key={s} value={s}>{titleCase(s)}</MenuItem>)}
          </TextField>
          <TextField size="small" label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          <Button
            variant="contained"
            startIcon={<Icon name="FiPlus" />}
            disabled={!title.trim() || pending}
            onClick={() => save(body(), reset)}
          >
            Add
          </Button>
        </FormRow>
      )}
      <EntryList
        patientId={patientId}
        kind="complaint"
        bookingId={bookingId}
        empty="No complaints recorded."
        head={(e) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{e.title}</Typography>}
        body={(e) => (
          <Text>
            {[
              e.details?.duration ? `Since ${e.details.duration} ${e.details.durationUnit}${Number(e.details.duration) > 1 ? "s" : ""}` : null,
              e.details?.severity ? titleCase(String(e.details.severity)) : null,
              e.remarks,
            ].filter(Boolean).join(" · ")}
          </Text>
        )}
      />
    </Stack>
  );
}

// ── Examinations ─────────────────────────────────────────────────────────────
export function ExaminationsPanel({ patientId, bookingId, canRecord, catalog }: SectionProps) {
  const forms = catalog.examinationForms;
  const [formKey, setFormKey] = useState(forms[0]?.key ?? "");
  const form = forms.find((f) => f.key === formKey);
  const [values, setValues] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const { save, saveAsync, pending } = useAdd(patientId, bookingId);
  const written = Object.values(values).some((v) => v.trim()) || remarks.trim();
  const ok = canRecord && bookingId;
  const examBody = (): NewEntry => ({ kind: "examination", category: formKey, details: Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim())), remarks: remarks.trim() || null });
  const examReset = () => { setValues({}); setRemarks(""); };
  useUnsavedWork(
    "examination",
    ok && written
      ? { label: "Examinations", sectionId: sectionDom("examination"), flush: async () => { await saveAsync(examBody()); examReset(); } }
      : null,
  );

  return (
    <Stack spacing={1}>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {ok && (
        <Paper variant="outlined" sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "220px 1fr" }, minHeight: 200 }}>
          <List dense sx={{ borderRight: { md: 1 }, borderColor: "divider", py: 0 }} aria-label="Clinical forms">
            {forms.map((f) => (
              <ListItemButton key={f.key} selected={f.key === formKey} onClick={() => { setFormKey(f.key); setValues({}); }}>
                <ListItemText primary={f.label} slotProps={{ primary: { variant: "body2" } }} />
              </ListItemButton>
            ))}
          </List>
          <Stack spacing={1} sx={{ p: 1.25 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{form?.label}</Typography>
            <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
              {form?.fields?.map((fl) => (
                <TextField
                  key={fl.key}
                  size="small"
                  label={fl.label}
                  value={values[fl.key] ?? ""}
                  multiline={fl.multiline}
                  minRows={fl.multiline ? 2 : undefined}
                  onChange={(e) => setValues((v) => ({ ...v, [fl.key]: e.target.value }))}
                  sx={fl.multiline ? { gridColumn: { sm: "1 / -1" } } : undefined}
                />
              ))}
            </Box>
            <TextField size="small" label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} multiline />
            <Box>
              <Button
                variant="contained"
                disabled={!written || pending}
                onClick={() => save(examBody(), examReset)}
              >
                Save {form?.label.toLowerCase()}
              </Button>
            </Box>
          </Stack>
        </Paper>
      )}
      <EntryList
        patientId={patientId}
        kind="examination"
        bookingId={bookingId}
        empty="No examinations recorded."
        head={(e) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{labelOf(forms, e.category)}</Typography>}
        body={(e) => (
          <>
            <DetailLines fields={forms.find((f) => f.key === e.category)?.fields} details={e.details} />
            {e.remarks && <Text>{e.remarks}</Text>}
          </>
        )}
      />
    </Stack>
  );
}

// ── Patient history ──────────────────────────────────────────────────────────
/** Shown when relevant to the patient — and when demographics are unknown, shown anyway. */
function applies(c: CategoryDef, p: Pick<EmrIdentity, "age" | "gender">) {
  if (!c.appliesTo) return true;
  if (c.appliesTo.gender && p.gender && p.gender !== c.appliesTo.gender) return false;
  if (c.appliesTo.maxAge != null && p.age != null && p.age > c.appliesTo.maxAge) return false;
  return true;
}

export function HistoryPanel({ patientId, bookingId, canRecord, catalog, patient }: SectionProps & { patient: EmrIdentity }) {
  const [showAll, setShowAll] = useState(false);
  const cats = useMemo(() => catalog.historyCategories.filter((c) => showAll || applies(c, patient)), [catalog, patient, showAll]);
  const [cat, setCat] = useState(cats[0]?.key ?? "hpi");
  const def = catalog.historyCategories.find((c) => c.key === cat);
  const [values, setValues] = useState<Record<string, string>>({});
  const [remarks, setRemarks] = useState("");
  const [on, setOn] = useState("");
  const { save, saveAsync, pending } = useAdd(patientId, bookingId);
  const written = Object.values(values).some((v) => v.trim()) || remarks.trim();
  const hidden = catalog.historyCategories.length - cats.length;
  const historyBody = (): NewEntry => ({ kind: "history", category: cat, details: Object.keys(values).length ? values : null, remarks: remarks.trim() || null, recordedOn: on || null });
  const historyReset = () => { setValues({}); setRemarks(""); };
  useUnsavedWork(
    "history",
    canRecord && bookingId && written
      ? { label: "Patient History", sectionId: sectionDom("history"), flush: async () => { await saveAsync(historyBody()); historyReset(); } }
      : null,
  );

  return (
    <Stack spacing={1}>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
        {cats.map((c) => (
          <Chip key={c.key} label={c.label.replace(/ \(.*\)/, "")} color={c.key === cat ? "primary" : "default"} onClick={() => { setCat(c.key); setValues({}); }} size="small" />
        ))}
        {(hidden > 0 || showAll) && (
          <Button size="small" onClick={() => setShowAll((s) => !s)}>
            {showAll ? "Hide categories not relevant to this patient" : `Show ${hidden} more`}
          </Button>
        )}
      </Stack>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {canRecord && bookingId && (
        <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "action.hover" }}>
          <Stack spacing={1}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{def?.label}</Typography>
            {def?.fields?.map((f) => (
              <TextField key={f.key} size="small" label={f.label} value={values[f.key] ?? ""} multiline={f.multiline} minRows={2} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} />
            ))}
            <TextField size="small" label={def?.fields?.length ? "Remarks" : "Details"} value={remarks} onChange={(e) => setRemarks(e.target.value)} multiline minRows={def?.fields?.length ? 1 : 3} />
            <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
              <TextField size="small" type="date" label="Record date" value={on} onChange={(e) => setOn(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
              <Button
                variant="contained"
                disabled={!written || pending}
                onClick={() => save(historyBody(), historyReset)}
              >
                Add history
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
      <EntryList
        patientId={patientId}
        kind="history"
        bookingId={bookingId}
        empty="No history recorded."
        head={(e) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{labelOf(catalog.historyCategories, e.category)}</Typography>}
        body={(e) => (
          <>
            <DetailLines fields={catalog.historyCategories.find((c) => c.key === e.category)?.fields} details={e.details} />
            {e.remarks && <Text>{e.remarks}</Text>}
          </>
        )}
      />
    </Stack>
  );
}

// ── Comorbidities ────────────────────────────────────────────────────────────
export function ComorbiditiesPanel({ patientId, bookingId, canRecord, catalog, patient }: SectionProps & { patient: EmrIdentity }) {
  const cats = catalog.comorbidityCategories;
  const [cat, setCat] = useState(cats[0]?.key ?? "other");
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [on, setOn] = useState("");
  const { save, saveAsync, pending } = useAdd(patientId, bookingId);
  const comorbidityBody = (): NewEntry => ({ kind: "comorbidity", category: cat, title: title.trim(), remarks: notes.trim() || null, recordedOn: on || null });
  const comorbidityReset = () => { setTitle(""); setNotes(""); setOn(""); };
  useUnsavedWork(
    "comorbidity",
    canRecord && bookingId && (title.trim() || notes.trim())
      ? {
          label: "Comorbidities",
          sectionId: sectionDom("comorbidity"),
          flush: async () => {
            if (!title.trim()) throw unsavedError("Comorbidities", "enter the condition, or clear the half-filled form");
            await saveAsync(comorbidityBody());
            comorbidityReset();
          },
        }
      : null,
  );
  return (
    <Stack spacing={1}>
      <Box>
        <Typography variant="caption" color="text.secondary">Conditions the patient reported in their profile: </Typography>
        {patient.conditions.length ? (
          patient.conditions.map((c) => <Chip key={c.name} size="small" variant="outlined" label={`${c.name}${c.diagnosedYear ? ` (${c.diagnosedYear})` : ""}`} sx={{ mr: 0.5 }} />)
        ) : (
          <Typography variant="caption">{patient.noKnownConditions ? "none known" : "not recorded"}</Typography>
        )}
      </Box>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {canRecord && bookingId && (
        <FormRow>
          <TextField size="small" select label="Category" value={cat} onChange={(e) => setCat(e.target.value)}>
            {cats.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
          </TextField>
          <TextField size="small" label="Condition" placeholder="e.g. Type 2 diabetes mellitus" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <TextField size="small" label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <TextField size="small" type="date" label="Since / relevant date" value={on} onChange={(e) => setOn(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
          <Button variant="contained" startIcon={<Icon name="FiPlus" />} disabled={!title.trim() || pending}
            onClick={() => save(comorbidityBody(), comorbidityReset)}>
            Add
          </Button>
        </FormRow>
      )}
      <EntryList
        patientId={patientId}
        kind="comorbidity"
        bookingId={bookingId}
        empty="No comorbidities recorded by a doctor."
        head={(e) => (
          <>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{e.title}</Typography>
            <Chip size="small" variant="outlined" label={labelOf(cats, e.category)} sx={{ height: 20 }} />
          </>
        )}
        body={(e) => (e.remarks ? <Text>{e.remarks}</Text> : null)}
      />
    </Stack>
  );
}

// ── Diagnosis ────────────────────────────────────────────────────────────────
/** A diagnosis suggestion: a row of the admin ICD catalogue, or one of the doctor's own earlier diagnoses. */
type DxOption = { kind: "icd"; hit: IcdHit } | { kind: "mine"; hit: DiagnosisHit };

const dxKey = (o: DxOption) => (o.kind === "icd" ? `icd-${o.hit.id}` : `mine-${o.hit.title}|${o.hit.code ?? ""}|${o.hit.icdCodeId ?? ""}`);
const systemLabel = (h: Pick<IcdHit, "codingSystem" | "systemVersion">) => [h.codingSystem, h.systemVersion].filter(Boolean).join(" ");

/** The catalogue row an earlier diagnosis was coded with (it may since have been deactivated — the server checks). */
function icdFromEarlier(h: DiagnosisHit): IcdHit | null {
  if (!h.icdCodeId || !h.code) return null;
  return { id: String(h.icdCodeId), code: h.code, title: h.title, codingSystem: h.codeSystem ?? "", systemVersion: h.codeVersion ?? "", description: null, category: null, isActive: true };
}

function DxOptionRow({ o }: { o: DxOption }) {
  if (o.kind === "icd") {
    return (
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.hit.title}</Typography>
        <Typography variant="caption" color="text.secondary" component="div" noWrap>
          {systemLabel(o.hit) || "ICD"}
          {": "}
          <Box component="span" sx={{ fontFamily: "monospace", color: "text.primary" }}>{o.hit.code}</Box>
          {o.hit.category ? ` · ${o.hit.category}` : ""}
        </Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.hit.title}</Typography>
      <Typography variant="caption" color="text.secondary">
        {o.hit.code ? `${[o.hit.codeSystem, o.hit.code].filter(Boolean).join(" ")} · ` : "No ICD code · "}used {o.hit.uses}×
      </Typography>
    </Box>
  );
}

export function DiagnosisPanel({ patientId, bookingId, canRecord, catalog }: SectionProps) {
  // ── Diagnosis source: admin master pick vs. manual entry ──────────────────
  const [manual, setManual] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<DxOption | null>(null);
  const [manualTitle, setManualTitle] = useState("");
  const [manualCode, setManualCode] = useState("");
  // The admin ICD catalogue row the doctor PICKED (never auto-chosen). Null for a manual entry.
  const [picked, setPicked] = useState<IcdHit | null>(null);

  // ── Clinical fields ────────────────────────────────────────────────────────
  const [type, setType] = useState(catalog.diagnosisTypes[0] ?? "provisional");
  const [stage, setStage] = useState("");
  const [bodySite, setBodySite] = useState("");
  const [laterality, setLaterality] = useState("not_applicable");
  const [onsetDate, setOnsetDate] = useState("");
  const [duration, setDuration] = useState("");
  const [clinicalStatus, setClinicalStatus] = useState("active");
  const [priority, setPriority] = useState("routine");
  const [symptoms, setSymptoms] = useState("");
  const [evidence, setEvidence] = useState("");
  const [remarks, setRemarks] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [visible, setVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const dq = useDebounce(query.trim(), 300);
  const nameIcd = useQuery({ queryKey: ["doctor", "emr", "icd-search", dq], queryFn: () => emrService.searchIcd(dq), enabled: dq.length >= 2 && !manual });
  const mine = useQuery({ queryKey: ["doctor", "emr", "dx-suggest", dq], queryFn: () => emrService.searchDiagnoses(dq), enabled: dq.length >= 2 && !manual });
  const { saveAsync, pending } = useAdd(patientId, bookingId);
  const update = useUpdateEntry(patientId);

  const icdHits = nameIcd.data ?? [];
  const mineHits = (mine.data ?? []).filter(
    (m) => !icdHits.some((i) => i.title.toLowerCase() === m.title.toLowerCase() && (i.code ?? "") === (m.code ?? "")),
  );
  const nameOptions: DxOption[] = [
    ...icdHits.map((hit) => ({ kind: "icd" as const, hit })),
    ...mineHits.map((hit) => ({ kind: "mine" as const, hit })),
  ];

  const title = manual ? manualTitle : (selected?.hit.title ?? "");
  const code = manual ? manualCode : (selected?.hit.code ?? "");

  const choose = (o: DxOption | null) => {
    if (!o) { setSelected(null); setPicked(null); return; }
    setSelected(o);
    setPicked(o.kind === "icd" ? o.hit : icdFromEarlier(o.hit));
  };
  const toggleManual = (on: boolean) => {
    setManual(on);
    setQuery("");
    setSelected(null);
    setPicked(null);
    if (!on) { setManualTitle(""); setManualCode(""); }
  };

  const reset = () => {
    setManual(false); setQuery(""); setSelected(null); setManualTitle(""); setManualCode(""); setPicked(null);
    setStage(""); setBodySite(""); setLaterality("not_applicable"); setOnsetDate(""); setDuration("");
    setClinicalStatus("active"); setPriority("routine");
    setSymptoms(""); setEvidence(""); setRemarks(""); setFollowUp(""); setVisible(true);
  };

  /** Every structured field the form can persist, as the server's `details` map. */
  const buildDetails = (): Record<string, string> => {
    const d: Record<string, string> = {};
    if (stage.trim()) d.stage = stage.trim();
    if (bodySite.trim()) d.bodySite = bodySite.trim();
    if (laterality && laterality !== "not_applicable") d.laterality = laterality;
    if (onsetDate) d.onsetDate = onsetDate;
    if (duration.trim()) d.duration = duration.trim();
    if (clinicalStatus) d.clinicalStatus = clinicalStatus;
    if (priority) d.priority = priority;
    if (symptoms.trim()) d.symptoms = symptoms.trim();
    if (evidence.trim()) d.evidence = evidence.trim();
    if (followUp.trim()) d.followUp = followUp.trim();
    return d;
  };

  /**
   * Save through the existing diagnosis workflow. The create schema accepts only
   * `stage` inside a diagnosis's details, so the richer clinical fields are then
   * written with the existing correction endpoint (details is a free JSON map
   * there). No new master record is ever created from here.
   *
   * Returns false only when the core diagnosis was saved but attaching the extra
   * clinical details failed — the caller must not offer a retry that would file
   * the same diagnosis twice.
   */
  const persist = async (): Promise<boolean> => {
    const details = buildDetails();
    const body: NewEntry = {
      kind: "diagnosis",
      title: title.trim(),
      code: code.trim() || null,
      icdCodeId: picked?.id ?? null,
      category: type,
      details: details.stage ? { stage: details.stage } : null,
      remarks: remarks.trim() || null,
      patientVisible: visible,
    };
    const created = await saveAsync(body);
    const hasExtras = Object.keys(details).some((k) => k !== "stage");
    if (!hasExtras) return true;
    try {
      await update.mutateAsync({ id: created.id, patch: { details } });
      return true;
    } catch {
      return false;
    }
  };

  const draft = Boolean(
    title.trim() || code.trim() || stage.trim() || bodySite.trim() || onsetDate || duration.trim() ||
    symptoms.trim() || evidence.trim() || remarks.trim() || followUp.trim() || laterality !== "not_applicable",
  );

  useUnsavedWork(
    "diagnosis",
    canRecord && bookingId && draft
      ? {
          label: "Diagnosis",
          sectionId: sectionDom("diagnosis"),
          flush: async () => {
            if (!title.trim()) throw unsavedError("Diagnosis", "enter the diagnosis name, or clear the half-filled form");
            await persist();
            reset();
          },
        }
      : null,
  );

  const submit = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try {
      const complete = await persist();
      if (complete) toast.success("Diagnosis saved");
      else toast.warning("Diagnosis saved, but the extra clinical details could not be attached.");
      reset();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || pending || update.isPending;

  return (
    <Stack spacing={1}>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {canRecord && bookingId && (
        <Paper variant="outlined" sx={{ p: 1.5, bgcolor: "action.hover" }}>
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between" }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>New diagnosis</Typography>
              <FormControlLabel
                control={<Switch size="small" checked={manual} onChange={(e) => toggleManual(e.target.checked)} />}
                label={<Typography variant="body2">Add diagnosis manually</Typography>}
                sx={{ mr: 0 }}
              />
            </Stack>

            {/* Section A — Diagnosis information */}
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>
                Diagnosis information
              </Typography>
              <Box sx={{ display: "grid", gap: 1, mt: 0.75, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
                {manual ? (
                  <>
                    <TextField
                      size="small"
                      label="Diagnosis name"
                      required
                      value={manualTitle}
                      onChange={(e) => setManualTitle(e.target.value)}
                      helperText="Manual entry — not added to the admin master"
                      sx={{ gridColumn: { sm: "span 2" } }}
                    />
                    <TextField
                      size="small"
                      label="ICD code (optional)"
                      value={manualCode}
                      onChange={(e) => setManualCode(e.target.value)}
                      helperText="Typed by hand — not linked to the catalogue"
                      sx={{ gridColumn: { sm: "span 2", md: "span 1" } }}
                    />
                  </>
                ) : (
                  <>
                    <Autocomplete<DxOption, false, false, false>
                      size="small"
                      options={nameOptions}
                      groupBy={(o) => (o.kind === "icd" ? "Admin ICD & diagnosis master" : "Your earlier diagnoses")}
                      getOptionLabel={(o) => o.hit.title}
                      getOptionKey={(o) => dxKey(o)}
                      filterOptions={(x) => x}
                      value={selected}
                      loading={nameIcd.isFetching || mine.isFetching}
                      noOptionsText={dq.length < 2 ? "Type at least 2 letters" : "No match — use “Add diagnosis manually”"}
                      onChange={(_e, v) => choose(v)}
                      onInputChange={(_e, v, reason) => {
                        setQuery(v);
                        // Typing a different name un-picks the master row (and its code).
                        if ((reason === "input" || reason === "clear") && selected && v !== selected.hit.title) {
                          setSelected(null);
                          setPicked(null);
                        }
                      }}
                      renderOption={(props, o) => {
                        const { key, ...rest } = props as typeof props & { key: string };
                        return <li key={key} {...rest}><DxOptionRow o={o} /></li>;
                      }}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Diagnosis name"
                          required
                          placeholder="Search by name or ICD code"
                          helperText={picked ? "Selected from the admin master" : "Search the admin-managed diagnosis & ICD master"}
                        />
                      )}
                      sx={{ gridColumn: { sm: "span 2" } }}
                    />
                    <TextField
                      size="small"
                      label="ICD code"
                      value={code}
                      disabled
                      helperText={picked ? `${systemLabel(picked) || "ICD"}: ${picked.code}` : "Auto-filled from the selected diagnosis"}
                      sx={{ gridColumn: { sm: "span 2", md: "span 1" } }}
                    />
                  </>
                )}

                <TextField size="small" select label="Diagnosis type" required value={type} onChange={(e) => setType(e.target.value)}>
                  {catalog.diagnosisTypes.map((t) => <MenuItem key={t} value={t}>{titleCase(t)}</MenuItem>)}
                </TextField>

                <Autocomplete<string, false, false, true>
                  freeSolo
                  size="small"
                  options={DIAGNOSIS_STAGE_OPTIONS}
                  value={stage}
                  onInputChange={(_e, v) => setStage(v)}
                  onChange={(_e, v) => setStage(v ?? "")}
                  renderInput={(params) => (
                    <TextField {...params} label="Stage / severity" helperText="Optional — leave blank if not applicable" />
                  )}
                />
              </Box>
            </Box>

            <Divider />

            {/* Section B — Clinical details */}
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>
                Clinical details
              </Typography>
              <Box sx={{ display: "grid", gap: 1, mt: 0.75, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(4, minmax(0, 1fr))" } }}>
                <Autocomplete<string, false, false, true>
                  freeSolo
                  size="small"
                  options={DIAGNOSIS_BODY_SITE_OPTIONS}
                  value={bodySite}
                  onInputChange={(_e, v) => setBodySite(v)}
                  onChange={(_e, v) => setBodySite(v ?? "")}
                  renderInput={(params) => <TextField {...params} label="Body site / location" helperText="Optional" />}
                />
                <TextField size="small" select label="Laterality" value={laterality} onChange={(e) => setLaterality(e.target.value)}>
                  {DIAGNOSIS_LATERALITY.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
                <TextField
                  size="small"
                  type="date"
                  label="Onset date"
                  value={onsetDate}
                  onChange={(e) => setOnsetDate(e.target.value)}
                  slotProps={{ inputLabel: { shrink: true } }}
                  helperText="Optional"
                />
                <TextField size="small" label="Duration" placeholder="e.g. 3 weeks" value={duration} onChange={(e) => setDuration(e.target.value)} />
                <TextField size="small" select label="Clinical status" value={clinicalStatus} onChange={(e) => setClinicalStatus(e.target.value)}>
                  {DIAGNOSIS_CLINICAL_STATUS.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
                <TextField size="small" select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
                  {DIAGNOSIS_PRIORITY.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
                <TextField
                  size="small"
                  label="Symptoms / clinical findings"
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  multiline
                  minRows={2}
                  sx={{ gridColumn: { sm: "span 2" } }}
                />
                <TextField
                  size="small"
                  label="Supporting evidence / investigation findings"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  multiline
                  minRows={2}
                  sx={{ gridColumn: { sm: "span 2" } }}
                />
                <TextField
                  size="small"
                  label="Doctor's clinical notes"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  multiline
                  minRows={2}
                  sx={{ gridColumn: { md: "span 2" } }}
                />
                <TextField
                  size="small"
                  label="Follow-up recommendation"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  sx={{ gridColumn: { md: "span 2" } }}
                />
              </Box>
            </Box>

            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
              <FormControlLabel
                control={<Checkbox checked={visible} onChange={(e) => setVisible(e.target.checked)} />}
                label={<Typography variant="body2">Show to patient</Typography>}
                sx={{ mr: 0 }}
              />
              <Button variant="contained" startIcon={<Icon name="FiPlus" />} disabled={!title.trim() || busy} onClick={submit}>
                {busy ? "Saving…" : "Add diagnosis"}
              </Button>
            </Stack>
          </Stack>
        </Paper>
      )}
      <EntryList
        patientId={patientId}
        kind="diagnosis"
        bookingId={bookingId}
        empty="No diagnoses recorded."
        head={(e) => (
          <>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{e.title}</Typography>
            {e.code && (
              <Tooltip title={e.icdCodeId ? `${e.codeDescription ?? ""} (${[e.codeSystem, e.codeVersion].filter(Boolean).join(" ")})` : "Typed by hand — not from the ICD catalogue"}>
                <Chip size="small" label={[e.codeSystem, e.code].filter(Boolean).join(" ")} sx={{ height: 20, fontFamily: "monospace" }} />
              </Tooltip>
            )}
            <Chip size="small" variant="outlined" label={titleCase(e.category)} sx={{ height: 20 }} />
          </>
        )}
        body={(e) => {
          const d = e.details ?? {};
          const str = (v: unknown) => (v == null || String(v).trim() === "" ? null : String(v));
          const parts: string[] = [];
          if (str(d.stage)) parts.push(`Stage: ${str(d.stage)}`);
          if (str(d.bodySite)) parts.push(`Site: ${str(d.bodySite)}`);
          if (str(d.laterality)) parts.push(`Laterality: ${lateralityLabel(str(d.laterality))}`);
          if (str(d.onsetDate)) parts.push(`Onset: ${dayLabel(str(d.onsetDate))}`);
          if (str(d.duration)) parts.push(`Duration: ${str(d.duration)}`);
          if (str(d.clinicalStatus)) parts.push(`Status: ${clinicalStatusLabel(str(d.clinicalStatus))}`);
          if (str(d.priority)) parts.push(`Priority: ${priorityLabel(str(d.priority))}`);
          if (str(d.symptoms)) parts.push(`Findings: ${str(d.symptoms)}`);
          if (str(d.evidence)) parts.push(`Evidence: ${str(d.evidence)}`);
          if (str(d.followUp)) parts.push(`Follow-up: ${str(d.followUp)}`);
          if (e.remarks) parts.push(`Notes: ${e.remarks}`);
          return parts.length ? <Text>{parts.join(" · ")}</Text> : null;
        }}
      />
    </Stack>
  );
}

// ── Investigation / package orders ───────────────────────────────────────────
interface DraftOrder {
  title: string;
  diagnosticTestId: string | null;
  type: string;
  priority: string;
  quantity: number;
  instruction: string;
}

export function InvestigationsPanel({ patientId, bookingId, canRecord, catalog }: SectionProps) {
  const [term, setTerm] = useState("");
  const [pick, setPick] = useState<{ name: string; diagnosticTestId: string | null } | null>(null);
  const [type, setType] = useState(catalog.investigationTypes[0] ?? "laboratory");
  const [priority, setPriority] = useState(catalog.priorities[0] ?? "routine");
  const [qty, setQty] = useState("1");
  const [instruction, setInstruction] = useState("");
  const [basket, setBasket] = useState<DraftOrder[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const dq = useDebounce(term.trim(), 300);
  const hits = useQuery({ queryKey: ["doctor", "emr", "inv-search", dq], queryFn: () => emrService.searchInvestigations(dq), enabled: dq.length >= 2 });
  const { saveAll } = useAdd(patientId, bookingId);
  const name = pick?.name ?? term.trim();

  const addToBasket = () => {
    if (!name) return;
    setBasket((b) => [...b, { title: name, diagnosticTestId: pick?.diagnosticTestId ?? null, type, priority, quantity: Math.max(1, Number(qty) || 1), instruction: instruction.trim() }]);
    setTerm(""); setPick(null); setQty("1"); setInstruction("");
  };
  const order = (orders: DraftOrder[]) =>
    saveAll(
      orders.map((o) => ({
        kind: "investigation" as const,
        title: o.title,
        category: o.type,
        details: { priority: o.priority, quantity: o.quantity, diagnosticTestId: o.diagnosticTestId },
        remarks: o.instruction || null,
      })),
    );
  const submit = async () => {
    setSubmitting(true);
    try {
      await order(basket);
      toast.success(`${basket.length} investigation${basket.length === 1 ? "" : "s"} ordered`);
      setBasket([]);
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setSubmitting(false);
    }
  };
  // Unsubmitted basket lines — and a test typed but not yet added to the basket —
  // are ordered exactly as shown when the prescription is generated.
  useUnsavedWork(
    "investigation",
    canRecord && bookingId && (basket.length > 0 || name)
      ? {
          label: "Investigation / Package",
          sectionId: sectionDom("investigation"),
          flush: async () => {
            const typed: DraftOrder[] = name
              ? [{ title: name, diagnosticTestId: pick?.diagnosticTestId ?? null, type, priority, quantity: Math.max(1, Number(qty) || 1), instruction: instruction.trim() }]
              : [];
            await order([...basket, ...typed]);
            setBasket([]);
            setTerm(""); setPick(null); setQty("1"); setInstruction("");
          },
        }
      : null,
  );

  return (
    <Stack spacing={1}>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {canRecord && bookingId && (
        <>
          <FormRow>
            <Autocomplete
              freeSolo
              size="small"
              options={hits.data ?? []}
              filterOptions={(x) => x}
              getOptionLabel={(o) => (typeof o === "string" ? o : o.name)}
              inputValue={term}
              onInputChange={(_e, v) => { setTerm(v); if (pick && v !== pick.name) setPick(null); }}
              onChange={(_e, v) => setPick(v && typeof v !== "string" ? { name: v.name, diagnosticTestId: v.diagnosticTestId } : null)}
              renderOption={(props, o) => (
                <li {...props} key={o.diagnosticTestId}>
                  <Box>
                    <Typography variant="body2">{o.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      Offered by {o.labCount} lab{o.labCount === 1 ? "" : "s"}{o.minPrice != null ? ` · from ₹${o.minPrice}` : ""}
                    </Typography>
                  </Box>
                </li>
              )}
              renderInput={(params) => <TextField {...params} label="Investigation / package" helperText="Searches tests IHS labs offer; you may type any test" />}
            />
            <TextField size="small" select label="Type" value={type} onChange={(e) => setType(e.target.value)}>
              {catalog.investigationTypes.map((t) => <MenuItem key={t} value={t}>{titleCase(t)}</MenuItem>)}
            </TextField>
            <TextField size="small" select label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)}>
              {catalog.priorities.map((t) => <MenuItem key={t} value={t}>{t === "stat" ? "STAT" : titleCase(t)}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Qty" type="number" value={qty} onChange={(e) => setQty(e.target.value)} slotProps={{ htmlInput: { min: 1, max: 99 } }} />
            <TextField size="small" label="Special instruction" value={instruction} onChange={(e) => setInstruction(e.target.value)} placeholder="e.g. fasting sample" />
            <Button variant="outlined" startIcon={<Icon name="FiPlus" />} disabled={!name} onClick={addToBasket}>Add</Button>
          </FormRow>
          {basket.length > 0 && (
            <Paper variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Investigation</TableCell><TableCell>Type</TableCell><TableCell>Priority</TableCell><TableCell>Qty</TableCell><TableCell>Instruction</TableCell><TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {basket.map((o, i) => (
                    <TableRow key={`${o.title}-${i}`}>
                      <TableCell>{o.title}</TableCell>
                      <TableCell>{titleCase(o.type)}</TableCell>
                      <TableCell>{o.priority === "stat" ? "STAT" : titleCase(o.priority)}</TableCell>
                      <TableCell>{o.quantity}</TableCell>
                      <TableCell>{o.instruction || "—"}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" aria-label="Remove" onClick={() => setBasket((b) => b.filter((_, j) => j !== i))}><Icon name="FiX" /></IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Stack direction="row" sx={{ justifyContent: "flex-end", p: 1 }}>
                <Button variant="contained" onClick={submit} disabled={submitting}>
                  {submitting ? "Ordering…" : `Submit order (${basket.length})`}
                </Button>
              </Stack>
            </Paper>
          )}
        </>
      )}
      <EntryList
        patientId={patientId}
        kind="investigation"
        bookingId={bookingId}
        empty="No investigations ordered."
        head={(e) => (
          <>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>{e.title}</Typography>
            <Chip size="small" variant="outlined" label={titleCase(e.category)} sx={{ height: 20 }} />
            {e.details?.priority && (
              <Chip size="small" color={e.details.priority === "routine" ? "default" : "warning"} label={e.details.priority === "stat" ? "STAT" : titleCase(String(e.details.priority))} sx={{ height: 20 }} />
            )}
          </>
        )}
        body={(e) => <Text>{[`Qty ${e.details?.quantity ?? 1}`, e.remarks].filter(Boolean).join(" · ")}</Text>}
      />
    </Stack>
  );
}

// ── Doctor's notes ───────────────────────────────────────────────────────────
export function NotesPanel({ patientId, bookingId, canRecord, catalog }: SectionProps) {
  const [type, setType] = useState(catalog.noteTypes[0] ?? "progress");
  const [text, setText] = useState("");
  const [published, setPublished] = useState(false);
  const { save, saveAsync, pending } = useAdd(patientId, bookingId);
  // Saved with the doctor's own Published choice: a private note stays private.
  const noteBody = (): NewEntry => ({ kind: "doctor_note", category: type, remarks: text.trim(), patientVisible: published });
  const noteReset = () => { setText(""); setPublished(false); };
  useUnsavedWork(
    "notes",
    canRecord && bookingId && text.trim()
      ? { label: "Doctor's Notes", sectionId: sectionDom("notes"), flush: async () => { await saveAsync(noteBody()); noteReset(); } }
      : null,
  );
  return (
    <Stack spacing={1}>
      <WriteGuard canRecord={canRecord} bookingId={bookingId} />
      {canRecord && bookingId && (
        <Paper variant="outlined" sx={{ p: 1.25, bgcolor: "action.hover" }}>
          <Stack spacing={1}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField size="small" select label="Note type" value={type} onChange={(e) => setType(e.target.value)} sx={{ minWidth: 180 }}>
                {catalog.noteTypes.map((t) => <MenuItem key={t} value={t}>{titleCase(t)}</MenuItem>)}
              </TextField>
              <FormControlLabel
                control={<Checkbox checked={published} onChange={(e) => setPublished(e.target.checked)} />}
                label={<Typography variant="body2">Published — visible to the patient (final once published)</Typography>}
              />
            </Stack>
            <TextField size="small" label="Notes remarks" value={text} onChange={(e) => setText(e.target.value)} multiline minRows={3} slotProps={{ htmlInput: { maxLength: 10000 } }} />
            <Box>
              <Button variant="contained" startIcon={<Icon name="FiPlus" />} disabled={!text.trim() || pending}
                onClick={() => save(noteBody(), noteReset)}>
                Add note
              </Button>
            </Box>
            <Typography variant="caption" color="text.secondary">
              Unpublished notes are private drafts — only you can see them. Other doctors and the patient see a note only after you publish it.
            </Typography>
          </Stack>
        </Paper>
      )}
      <EntryList
        patientId={patientId}
        kind="doctor_note"
        bookingId={bookingId}
        publishable
        empty="No notes yet."
        head={(e) => <Typography variant="body2" sx={{ fontWeight: 700 }}>{titleCase(e.category)} note</Typography>}
        body={(e) => <Text>{e.remarks}</Text>}
      />
    </Stack>
  );
}
