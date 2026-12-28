"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { FiActivity, FiArrowLeft, FiCalendar, FiClipboard, FiDownload, FiEdit3, FiInfo, FiMessageSquare, FiPackage } from "react-icons/fi";
import { toast } from "sonner";
import { ROUTES } from "@/constants/routes";
import { AllergyAlertPanel } from "@/features/allergies";
import { getErrorMessage } from "@/utils/error";
import type { Prescription } from "@/types/prescription";
import { useAmendPrescription, usePrescriptionPdf } from "../hooks";
import { RxPdfPreviewDialog } from "./RxPdfPreviewDialog";
import { WorkbenchSummary } from "./WorkbenchSummary";
import { durationText, fmtDate } from "./rx-format";

/**
 * A finalized prescription: signed, numbered, frozen. The only writes available
 * are "amend" (which creates a new version) and "download".
 */
export function PrescriptionView({ prescription: rx, onBack }: { prescription: Prescription; onBack?: () => void }) {
  const router = useRouter();
  const amend = useAmendPrescription(rx.id);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [amendOpen, setAmendOpen] = useState(false);
  const [reason, setReason] = useState("");

  // `pdfUrl` may legitimately be null when the render failed after signing —
  // the endpoint rebuilds it from the frozen snapshot. Always ask the endpoint.
  const pdf = usePrescriptionPdf(rx.id, pdfOpen);

  const superseded = !!rx.supersededById;

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ justifyContent: "space-between", alignItems: { md: "center" } }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", minWidth: 0 }}>
          <IconButton onClick={() => (onBack ? onBack() : router.back())} aria-label="Back">
            <FiArrowLeft />
          </IconButton>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="h6" sx={{ fontWeight: 700 }} noWrap>
              {rx.rxNumber}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", alignItems: "center" }}>
              <Chip size="small" color={superseded ? "default" : "success"} label={superseded ? "Superseded" : "Signed"} variant={superseded ? "outlined" : "filled"} />
              <Chip size="small" variant="outlined" label={`v${rx.version}`} />
              <Typography variant="caption" color="text.secondary">
                {rx.patient.name} · {fmtDate(rx.finalizedAt)}
              </Typography>
            </Stack>
          </Box>
        </Stack>

        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<FiDownload />} onClick={() => setPdfOpen(true)}>
            View &amp; download
          </Button>
          {!superseded && (
            <Button variant="contained" startIcon={<FiEdit3 />} onClick={() => setAmendOpen(true)}>
              Amend
            </Button>
          )}
        </Stack>
      </Stack>

      {/* Current allergies, whatever was true when this was signed. */}
      <AllergyAlertPanel patientId={rx.patient.id} />

      {rx.amendReason && (
        <Typography variant="body2" color="text.secondary">
          Amended: {rx.amendReason}
        </Typography>
      )}

      <Summary rx={rx} />

      {/* The Patient Workbench record frozen with the signature (migration 059). */}
      {rx.clinicalSnapshot && <WorkbenchSummary snapshot={rx.clinicalSnapshot} readOnly />}

      <RxPdfPreviewDialog
        open={pdfOpen}
        onClose={() => setPdfOpen(false)}
        title={rx.rxNumber ?? "Prescription"}
        blob={pdf.data}
        isLoading={pdf.isLoading || pdf.isFetching}
        isError={pdf.isError}
        onRetry={() => pdf.refetch()}
        fileName={`${rx.rxNumber ?? "prescription"}.pdf`}
      />

      <Dialog open={amendOpen} onClose={() => setAmendOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 700 }}>Amend this prescription</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ mb: 2 }}>
            The signed copy stays on record and is marked superseded. A new editable version opens,
            pre-filled with everything you wrote.
          </DialogContentText>
          <TextField autoFocus fullWidth size="small" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAmendOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!reason.trim() || amend.isPending}
            onClick={() =>
              amend.mutate(reason.trim(), {
                onSuccess: (draft) => {
                  setAmendOpen(false);
                  toast.success("Amendment started");
                  router.push(ROUTES.dashboard.prescription(draft.id));
                },
                onError: (e) => toast.error(getErrorMessage(e)),
              })
            }
          >
            Start amendment
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

const CARD_BG = [
  "linear-gradient(135deg, #FFFFFF 0%, #EAF7EE 100%)",
  "linear-gradient(135deg, #FFFFFF 0%, #E3F4F1 100%)",
];

/** One white-to-green card of the prescription (alternates mint / teal). */
function InfoCard({ title, icon, index, wide, children }: { title: string; icon: ReactNode; index: number; wide?: boolean; children: ReactNode }) {
  const teal = index % 2 === 1;
  const fg = teal ? "#138477" : "#16834A";
  return (
    <Box
      sx={{
        gridColumn: wide ? "1 / -1" : undefined,
        minWidth: 0,
        p: 1.5,
        borderRadius: 2.5,
        border: 1,
        borderColor: teal ? "#B8E4DC" : "#CFE8D8",
        borderLeft: `5px solid ${fg}`,
        background: CARD_BG[index % 2],
        transition: "box-shadow 150ms, transform 150ms",
        "&:hover": { transform: "translateY(-2px)", boxShadow: `0 6px 16px ${teal ? "rgba(19,132,119,0.2)" : "rgba(22,131,74,0.2)"}` },
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
      }}
    >
      <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 0.75, color: fg }}>
        <Box sx={{ display: "grid", placeItems: "center", width: 26, height: 26, borderRadius: 1.5, bgcolor: "#fff", border: `1px solid ${teal ? "#B8E4DC" : "#CFE8D8"}` }}>{icon}</Box>
        <Typography variant="overline" sx={{ fontWeight: 800, letterSpacing: "0.06em", lineHeight: 1.6, color: fg }}>
          {title}
        </Typography>
      </Stack>
      {children}
    </Box>
  );
}

function Summary({ rx }: { rx: Prescription }) {
  const cards: { title: string; icon: ReactNode; wide?: boolean; body: ReactNode }[] = [];
  const text = (v: string) => <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>{v}</Typography>;
  if (rx.diagnosis) cards.push({ title: "Diagnosis", icon: <FiActivity size={14} />, body: text(rx.diagnosis) });
  if (rx.chiefComplaint) cards.push({ title: "Chief complaint", icon: <FiMessageSquare size={14} />, body: text(rx.chiefComplaint) });
  cards.push({
    title: "Medicines",
    icon: <FiPackage size={14} />,
    wide: true,
    body:
      rx.items.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ fontStyle: "italic" }}>None prescribed.</Typography>
      ) : (
        <Stack spacing={0.5}>
          {rx.items.map((i, idx) => (
            <Typography key={idx} variant="body2">
              <b>{i.medicineName}</b>
              {[i.dosage, i.frequency, durationText(i.durationDays, i.durationUnit)].filter(Boolean).map((part) => ` · ${part}`).join("")}
            </Typography>
          ))}
        </Stack>
      ),
  });
  if (rx.adviceSelected.length > 0) cards.push({ title: "Investigations advised", icon: <FiClipboard size={14} />, body: text(rx.adviceSelected.join(", ")) });
  if (rx.advice) cards.push({ title: "Advice", icon: <FiInfo size={14} />, body: text(rx.advice) });
  if (rx.followUpDate) cards.push({ title: "Follow-up", icon: <FiCalendar size={14} />, body: text(fmtDate(rx.followUpDate)) });

  return (
    <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
      {cards.map((c, i) => (
        <InfoCard key={c.title} title={c.title} icon={c.icon} index={i} wide={c.wide}>{c.body}</InfoCard>
      ))}
    </Box>
  );
}
