"use client";

/**
 * Active and historical allergy records, their change history, and — for a
 * verified doctor — review / add. Every change is saved with the reviewing
 * doctor and time, and appears in the history.
 */
import { useState } from "react";
import Alert from "@mui/material/Alert";
import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { toast } from "sonner";
import { getErrorMessage } from "@/utils/error";
import type {
  AllergyCatalogItem,
  AllergyCriticality,
  AllergyHistoryEvent,
  AllergyRecord,
  AllergyRecordStatus,
  AllergySeverity,
  DoctorAllergyReview,
  PatientAllergyOverview,
} from "@/types/allergy";
import { useAddAllergy, useAllergyCatalog, useReviewAllergy } from "../api";
import {
  categoryLabel,
  CRITICALITY_LABEL,
  recordedDay,
  SEVERITY_LABEL,
  VERIFICATION_LABEL,
  words,
} from "../format";
import { AllergyCard } from "./AllergyCard";

type TabKey = "active" | "past" | "history" | "add";

export function AllergyManageDialog({
  data,
  readOnly,
  onClose,
}: {
  data: PatientAllergyOverview;
  readOnly: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<TabKey>("active");
  const [reviewing, setReviewing] = useState<string | null>(null);
  const mayEdit = data.canReview && !readOnly;
  const active = data.records.filter((r) => r.recordStatus === "active");
  const past = data.records.filter((r) => r.recordStatus !== "active");

  const list = (rows: AllergyRecord[], empty: string) =>
    rows.length ? (
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1.5 }}>
        {rows.map((r) => (
          <Box component="li" key={r.id}>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
              <AllergyCard record={r} />
            </Box>
            {r.statusReason && (
              <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 0.25 }}>
                Reason: {r.statusReason}
              </Typography>
            )}
            {mayEdit &&
              (reviewing === r.id ? (
                <ReviewForm patientId={data.patient.id} record={r} onDone={() => setReviewing(null)} />
              ) : (
                <Button size="small" sx={{ mt: 0.5 }} onClick={() => setReviewing(r.id)}>
                  Review / update
                </Button>
              ))}
          </Box>
        ))}
      </Box>
    ) : (
      <Typography variant="body2" color="text.secondary">
        {empty}
      </Typography>
    );

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth aria-labelledby="allergy-manage-title">
      <DialogTitle id="allergy-manage-title" sx={{ fontWeight: 700, pb: 0.5 }}>
        Allergies · {data.patient.name}
      </DialogTitle>
      <Tabs value={tab} onChange={(_, v: TabKey) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ px: 2, borderBottom: 1, borderColor: "divider" }}>
        <Tab value="active" label={`Active (${active.length})`} />
        <Tab value="past" label={`Historical (${past.length})`} />
        <Tab value="history" label="Change history" />
        {mayEdit && <Tab value="add" label="Add allergy" />}
      </Tabs>
      <DialogContent sx={{ minHeight: 320 }}>
        {!data.canReview && !readOnly && (
          <Alert severity="info" sx={{ mb: 1.5 }}>
            You can read these records. Reviewing or adding allergies needs a verified doctor account.
          </Alert>
        )}
        {tab === "active" && list(active, data.noKnownAllergies ? "No Known Allergies has been declared." : "No active allergy records.")}
        {tab === "past" && list(past, "No inactive, refuted or removed records.")}
        {tab === "history" && <History events={data.history} />}
        {tab === "add" && mayEdit && <AddForm patientId={data.patient.id} onDone={() => setTab("active")} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

const EVENT_LABEL: Record<string, string> = {
  created: "Recorded",
  reactivated: "Recorded again",
  updated: "Updated",
  deactivated: "Removed",
  reviewed: "Reviewed",
  status_changed: "Status changed",
  review_requested: "Review requested",
  nka_declared: "No Known Allergies declared",
  nka_withdrawn: "No Known Allergies withdrawn",
};

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export function History({ events }: { events: AllergyHistoryEvent[] }) {
  if (!events.length) return <Typography variant="body2" color="text.secondary">No changes recorded yet.</Typography>;
  return (
    <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
      {events.map((e) => (
        <Box component="li" key={e.id} sx={{ py: 1, borderBottom: 1, borderColor: "divider" }}>
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            {EVENT_LABEL[e.event] ?? words(e.event)}
            {e.allergen ? ` · ${e.allergen}` : ""}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div">
            {when(e.createdAt)} · {e.actor ? `${e.actor.name} (${e.actor.role})` : (e.actorRole ?? "system")}
          </Typography>
          {e.changes?.before &&
            Object.keys(e.changes.after).map((k) => (
              <Typography key={k} variant="caption" component="div">
                {words(k.replace(/([A-Z])/g, " $1").toLowerCase())}: {words(e.changes!.before![k])} → {words(e.changes!.after[k])}
              </Typography>
            ))}
          {e.reason && (
            <Typography variant="caption" component="div">
              Reason: {e.reason}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}

/** Severity, criticality, reaction and onset — shared by add and review. */
interface Details {
  severity: AllergySeverity | "";
  criticality: AllergyCriticality | "";
  reaction: string;
  onsetDate: string;
}

function DetailFields({ value, onChange }: { value: Details; onChange: (v: Details) => void }) {
  const set = (patch: Partial<Details>) => onChange({ ...value, ...patch });
  return (
    <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } }}>
      <TextField select size="small" label="Reaction severity" value={value.severity} onChange={(e) => set({ severity: e.target.value as Details["severity"] })} helperText="How bad the reaction was">
        <MenuItem value="">Not assessed / unknown</MenuItem>
        {Object.entries(SEVERITY_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
      </TextField>
      <TextField select size="small" label="Clinical risk (criticality)" value={value.criticality} onChange={(e) => set({ criticality: e.target.value as Details["criticality"] })} helperText="Risk of serious harm on re-exposure">
        <MenuItem value="">Not assessed</MenuItem>
        {Object.entries(CRITICALITY_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
      </TextField>
      <TextField size="small" label="Reaction / symptoms" value={value.reaction} onChange={(e) => set({ reaction: e.target.value })} slotProps={{ htmlInput: { maxLength: 500 } }} />
      <TextField size="small" label="First experienced" value={value.onsetDate} onChange={(e) => set({ onsetDate: e.target.value })} placeholder="YYYY, YYYY-MM or YYYY-MM-DD" />
    </Box>
  );
}

const toBody = (d: Details) => ({
  severity: d.severity || null,
  criticality: d.criticality || null,
  reaction: d.reaction.trim() || null,
  onsetDate: d.onsetDate.trim() || null,
});

function ReviewForm({ patientId, record, onDone }: { patientId: string; record: AllergyRecord; onDone: () => void }) {
  const review = useReviewAllergy(patientId);
  const [verification, setVerification] = useState<DoctorAllergyReview["verificationStatus"] | "">(
    record.verificationStatus === "unverified" ? "" : record.verificationStatus,
  );
  const [status, setStatus] = useState<AllergyRecordStatus>(record.recordStatus);
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState<Details>({
    severity: record.severity ?? "",
    criticality: record.criticality ?? "",
    reaction: record.reaction ?? "",
    onsetDate: record.onsetDate ?? "",
  });
  const negated = verification === "refuted" || verification === "entered_in_error";
  const wasNegated = record.verificationStatus === "refuted" || record.verificationStatus === "entered_in_error";
  // Lifting a refutation reactivates the record unless the doctor says otherwise.
  const effective: AllergyRecordStatus = negated ? "inactive" : wasNegated ? "active" : status;
  const needsReason =
    (negated && !wasNegated) || (record.recordStatus === "active" && effective === "inactive");
  const ready = verification !== "" && (!needsReason || reason.trim().length > 0);

  const submit = () => {
    if (verification === "") return;
    review.mutate(
      {
        recordId: record.id,
        body: {
          ...toBody(details),
          verificationStatus: verification,
          ...(negated || wasNegated ? {} : { recordStatus: status }),
          reason: reason.trim() || null,
        },
      },
      {
        onSuccess: () => {
          toast.success(`${record.name} updated`);
          onDone();
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  return (
    <Stack spacing={1.25} sx={{ mt: 1, p: 1.5, border: 1, borderColor: "divider", borderRadius: 2 }}>
      <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } }}>
        <TextField select size="small" required label="Verification" value={verification} onChange={(e) => setVerification(e.target.value as DoctorAllergyReview["verificationStatus"])}>
          {(["reviewed", "confirmed", "refuted", "entered_in_error"] as const).map((k) => (
            <MenuItem key={k} value={k}>{VERIFICATION_LABEL[k]}</MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Record status" value={effective} disabled={negated || wasNegated} onChange={(e) => setStatus(e.target.value as AllergyRecordStatus)} helperText={negated ? "A refuted / erroneous record is made inactive" : undefined}>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="inactive">Inactive</MenuItem>
        </TextField>
      </Box>
      <DetailFields value={details} onChange={setDetails} />
      <TextField size="small" label={needsReason ? "Reason (required)" : "Reason / review note"} required={needsReason} value={reason} onChange={(e) => setReason(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
      <Stack direction="row" spacing={1}>
        <Button variant="contained" size="small" disabled={!ready || review.isPending} onClick={submit}>
          {review.isPending ? "Saving…" : "Save review"}
        </Button>
        <Button size="small" onClick={onDone}>Cancel</Button>
      </Stack>
    </Stack>
  );
}

function AddForm({ patientId, onDone }: { patientId: string; onDone: () => void }) {
  const add = useAddAllergy(patientId);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<AllergyCatalogItem | null>(null);
  const [verification, setVerification] = useState<"confirmed" | "reviewed">("confirmed");
  const [details, setDetails] = useState<Details>({ severity: "", criticality: "", reaction: "", onsetDate: "" });
  const catalog = useAllergyCatalog(picked ? "" : q, true);

  const submit = () => {
    if (!picked) return;
    add.mutate(
      { ...toBody(details), allergyId: Number(picked.id), verificationStatus: verification },
      {
        onSuccess: (r) => {
          toast.success(`${r.name} recorded ${recordedDay(r.updatedAt)}`);
          onDone();
        },
        onError: (e) => toast.error(getErrorMessage(e)),
      },
    );
  };

  return (
    <Stack spacing={1.5} sx={{ pt: 0.5 }}>
      <Autocomplete
        size="small"
        options={catalog.data?.items ?? []}
        value={picked}
        loading={catalog.isFetching}
        // The server already searched names, generic names and synonyms.
        filterOptions={(o) => o}
        getOptionLabel={(o) => o.name}
        isOptionEqualToValue={(a, b) => a.id === b.id}
        onChange={(_, v) => setPicked(v)}
        onInputChange={(_, v, why) => why === "input" && setQ(v)}
        noOptionsText={catalog.isError ? "Couldn't search the catalogue" : "No catalogue entry — ask an administrator to add it"}
        renderOption={({ key, ...props }, o) => (
          <Box component="li" key={key} {...props} sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
            <span>{o.name}</span>
            <Typography variant="caption" color="text.secondary">{categoryLabel(o.category)}</Typography>
          </Box>
        )}
        renderInput={(params) => <TextField {...params} label="Allergen (search the catalogue)" required />}
      />
      <TextField select size="small" label="Verification" value={verification} onChange={(e) => setVerification(e.target.value as "confirmed" | "reviewed")}>
        <MenuItem value="confirmed">Confirmed</MenuItem>
        <MenuItem value="reviewed">Reviewed</MenuItem>
      </TextField>
      <DetailFields value={details} onChange={setDetails} />
      <Box>
        <Button variant="contained" disabled={!picked || add.isPending} onClick={submit}>
          {add.isPending ? "Saving…" : "Record allergy"}
        </Button>
      </Box>
    </Stack>
  );
}
