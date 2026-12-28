"use client";

/**
 * Chronic conditions in the patient profile strip — sits beside the allergy
 * alert. Shows the number of active long-term conditions (diabetes, hypertension…)
 * and opens the list with who recorded each and since when. Data is the same
 * authorised medical history the record pages already load.
 */
import { useState } from "react";
import ButtonBase from "@mui/material/ButtonBase";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { Icon } from "@/components/common/Icon";
import { CARD_TONES } from "@/theme/palette";
import { useMedicalHistory } from "../hooks";
import { shortDay } from "../format";
import { DataTable, Muted } from "../records/RecordsKit";
import type { ClinicalEntry } from "@/types/emr";

const when = (c: ClinicalEntry) => c.recordedOn ?? c.visitDate ?? c.createdAt?.slice(0, 10) ?? null;

export function ChronicConditionsButton({ patientId }: { patientId: string }) {
  const q = useMedicalHistory(patientId);
  const [open, setOpen] = useState(false);
  if (!q.data) return null;
  const active = q.data.longTermConditions.filter((c) => c.status !== "entered_in_error");
  const tone = active.length ? CARD_TONES.purple : CARD_TONES.gray;
  const names = active.map((c) => c.title).filter(Boolean).slice(0, 2).join(", ");
  return (
    <>
      <ButtonBase
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Chronic conditions — ${active.length ? `${active.length} recorded` : "none recorded"}. Open details`}
        sx={(t) => ({ gap: 0.75, px: 1.25, minHeight: 30, maxWidth: "100%", borderRadius: `${t.tokens.radius.md}px`, border: 1, borderColor: tone.fg, bgcolor: tone.bg, color: tone.heading, fontSize: 13, fontWeight: 700 })}
      >
        <Icon name="FiHeart" size={15} />
        <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {active.length ? `Chronic · ${active.length}${names ? ` (${names}${active.length > 2 ? "…" : ""})` : ""}` : "Chronic: none recorded"}
        </Box>
        <Icon name="FiChevronRight" size={14} />
      </ButtonBase>
      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="md" fullWidth aria-labelledby="chronic-title">
        <DialogTitle id="chronic-title" sx={{ display: "flex", gap: 1, alignItems: "center", fontWeight: 800 }}>
          <Icon name="FiHeart" /> Chronic conditions
        </DialogTitle>
        <DialogContent>
          <DataTable
            rows={active}
            rowKey={(c) => c.id}
            minWidth={560}
            empty={<Muted>No chronic or long-term conditions recorded for this patient.</Muted>}
            columns={[
              { key: "c", header: "Condition", width: "30%", render: (c) => <b>{c.title ?? "Condition"}</b> },
              { key: "k", header: "Category", width: "18%", render: (c) => c.category ?? "—" },
              { key: "s", header: "Since", width: "90px", render: (c) => shortDay(when(c)) },
              { key: "b", header: "Recorded by", render: (c) => c.author?.name ?? "Unknown doctor" },
              { key: "r", header: "Remarks", render: (c) => c.remarks ?? "—" },
            ]}
          />
        </DialogContent>
        <DialogActions><Button onClick={() => setOpen(false)}>Close</Button></DialogActions>
      </Dialog>
    </>
  );
}
