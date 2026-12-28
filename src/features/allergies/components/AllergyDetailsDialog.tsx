"use client";

/**
 * Every active allergy of one patient, with all that was recorded about each.
 * Opened by clicking the allergy notification shown while a doctor types.
 */
import { useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { usePatientAllergies } from "../api";
import { RISK_ORDER, RISK_STYLE, riskOf, toneOf } from "../format";
import { AllergyCard } from "./AllergyCard";
import { AllergyManageDialog } from "./AllergyManageDialog";

export function AllergyDetailsDialog({
  patientId,
  open,
  onClose,
}: {
  patientId: string | null | undefined;
  open: boolean;
  onClose: () => void;
}) {
  const q = usePatientAllergies(patientId);
  const [managing, setManaging] = useState(false);
  const data = q.data;
  const active = (data?.records ?? [])
    .filter((r) => r.recordStatus === "active")
    .sort((a, b) => RISK_ORDER[riskOf(a)] - RISK_ORDER[riskOf(b)] || a.name.localeCompare(b.name));
  const top = active[0] ? RISK_STYLE[riskOf(active[0])] : null;
  const tone = toneOf(top ? top.tone : "gray");

  return (
    <>
      <Dialog open={open && !managing} onClose={onClose} maxWidth="md" fullWidth aria-labelledby="allergy-notice-title">
        <DialogTitle id="allergy-notice-title" sx={{ display: "flex", gap: 1, alignItems: "center", fontWeight: 800, bgcolor: tone.bg, color: tone.heading }}>
          <Icon name={top ? top.icon : "FiShield"} size={20} /> Allergy details{data ? ` — ${data.patient.name}` : ""}
        </DialogTitle>
        <DialogContent sx={{ pt: "16px !important" }}>
          {q.isError && !data ? (
            <Typography>Allergy records could not be loaded. Do not assume the patient has none.</Typography>
          ) : active.length ? (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
              {active.map((r) => (
                <AllergyCard key={r.id} record={r} />
              ))}
            </Box>
          ) : (
            <Typography>
              {data?.noKnownAllergies
                ? "No Known Allergies — declared on the patient's record."
                : "No active allergy records. Allergies have not been confirmed as none — ask the patient."}
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          {data && (
            <Button color="inherit" variant="outlined" startIcon={<Icon name="FiList" size={14} />} onClick={() => setManaging(true)}>
              {data.canReview ? "Review / add" : "View history"}
            </Button>
          )}
          <Button onClick={onClose} autoFocus>Close</Button>
        </DialogActions>
      </Dialog>
      {open && managing && data && (
        <AllergyManageDialog data={data} readOnly={!data.canReview} onClose={() => setManaging(false)} />
      )}
    </>
  );
}
