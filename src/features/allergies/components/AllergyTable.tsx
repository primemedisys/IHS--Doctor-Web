import Chip from "@mui/material/Chip";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { CARD_TONES, type CardTone } from "@/theme/palette";
import type { AllergyRecord, AllergySeverity } from "@/types/allergy";
import { categoryLabel, SEVERITY_LABEL, VERIFICATION_LABEL } from "../format";

const HEADS = [
  "S.No.",
  "Allergy Name",
  "Allergy Category",
  "Reaction",
  "Severity",
  "Recorded Date",
  "Verification Status",
  "Recorded By",
  "Additional Details / Notes",
] as const;

const SEVERITY_TONE: Record<AllergySeverity, CardTone> = {
  severe: "red",
  moderate: "orange",
  mild: "green",
};

const DMY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** An ISO instant → DD-MM-YYYY in IST; em dash when the record has no date. */
function recordedDmy(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const p = Object.fromEntries(DMY.formatToParts(date).map((x) => [x.type, x.value]));
  return `${p.day}-${p.month}-${p.year}`;
}

const stamp = (iso: string | null | undefined) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isNaN(t) ? 0 : t;
};

const headSx = {
  bgcolor: "#F7F8FA",
  color: "text.secondary",
  fontWeight: 700,
  fontSize: 11.5,
  lineHeight: 1.2,
  whiteSpace: "nowrap",
  py: 1,
  px: 1.25,
  borderBottom: 1,
  borderColor: "divider",
} as const;

const cellSx = {
  py: 0.75,
  px: 1.25,
  fontSize: 12.5,
  lineHeight: 1.4,
  borderBottom: 1,
  borderColor: "divider",
  verticalAlign: "top",
} as const;

const dash = (v: string | null | undefined) => (v && v.trim() ? v : "—");

/**
 * Every allergy on the patient's record as a compact, date-wise table:
 * newest first, stored severity shown with its own colour, and a neutral dash
 * for anything not recorded. Presentation only — records are never changed.
 */
export function AllergyTable({ records }: { records: AllergyRecord[] }) {
  const rows = [...records].sort(
    (a, b) => stamp(b.createdAt) - stamp(a.createdAt) || a.name.localeCompare(b.name),
  );

  return (
    <TableContainer sx={{ maxHeight: { xs: "60vh", sm: "min(62vh, 560px)" }, overflow: "auto" }}>
      <Table stickyHeader size="small" aria-label="Patient allergy records" sx={{ minWidth: 900, borderCollapse: "separate", borderSpacing: 0 }}>
        <TableHead>
          <TableRow>
            {HEADS.map((h) => (
              <TableCell key={h} component="th" scope="col" sx={headSx}>
                {h}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r, i) => {
            const tone = r.severity ? CARD_TONES[SEVERITY_TONE[r.severity]] : CARD_TONES.gray;
            const severityText = r.severity ? (SEVERITY_LABEL[r.severity] ?? r.severity) : "Not specified";
            const inactive = r.recordStatus !== "active";
            const details = [r.notes, r.statusReason ? `Status: ${r.statusReason}` : null].filter(Boolean).join(" · ");
            return (
              <TableRow key={r.id} hover sx={{ "&:hover": { bgcolor: "grey.50" }, "&:last-child td": { borderBottom: 0 } }}>
                <TableCell sx={{ ...cellSx, width: 52, color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>{i + 1}</TableCell>
                <TableCell sx={cellSx}>
                  <Typography sx={{ fontWeight: 700, fontSize: 13, color: "text.primary", overflowWrap: "anywhere" }}>{r.name}</Typography>
                  {inactive && (
                    <Chip size="small" label="Inactive" sx={{ mt: 0.4, height: 18, fontSize: 10, fontWeight: 700, bgcolor: CARD_TONES.gray.bg, color: CARD_TONES.gray.heading, border: 1, borderColor: CARD_TONES.gray.border, "& .MuiChip-label": { px: 0.75 } }} />
                  )}
                </TableCell>
                <TableCell sx={{ ...cellSx, color: "text.secondary" }}>{r.category ? categoryLabel(r.category) : "—"}</TableCell>
                <TableCell sx={{ ...cellSx, color: "text.primary", overflowWrap: "anywhere" }}>{dash(r.reaction)}</TableCell>
                <TableCell sx={cellSx}>
                  <Chip
                    size="small"
                    label={severityText}
                    sx={{ height: 21, fontSize: 11, fontWeight: 700, bgcolor: tone.bg, color: tone.heading, border: 1, borderColor: tone.border, "& .MuiChip-label": { px: 1 } }}
                  />
                </TableCell>
                <TableCell sx={{ ...cellSx, whiteSpace: "nowrap", fontWeight: 600 }}>{recordedDmy(r.createdAt)}</TableCell>
                <TableCell sx={{ ...cellSx, color: r.verificationStatus === "confirmed" ? "text.primary" : "text.secondary", fontWeight: 600, whiteSpace: "nowrap" }}>
                  {VERIFICATION_LABEL[r.verificationStatus] ?? r.verificationStatus}
                </TableCell>
                <TableCell sx={{ ...cellSx, color: "text.primary" }}>{r.recordedBy?.name ?? "—"}</TableCell>
                <TableCell sx={{ ...cellSx, color: "text.secondary", overflowWrap: "anywhere", maxWidth: 280 }}>{dash(details)}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
