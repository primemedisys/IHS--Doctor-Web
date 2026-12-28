import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import type { AllergyRecord } from "@/types/allergy";
import {
  categoryLabel,
  CRITICALITY_LABEL,
  recordedDay,
  RISK_STYLE,
  riskOf,
  severityLabel,
  SOURCE_LABEL,
  toneOf,
  VERIFICATION_LABEL,
} from "../format";

/** One allergy, with every fact on record. */
export function AllergyCard({ record }: { record: AllergyRecord }) {
  const style = RISK_STYLE[riskOf(record)];
  const t = toneOf(style.tone);
  const facts: [string, string][] = [
    ["Reaction", record.reaction || "Not recorded"],
    ["Severity", severityLabel(record.severity)],
    ["Clinical risk", record.criticality ? CRITICALITY_LABEL[record.criticality] : "Not assessed"],
    ["Status", VERIFICATION_LABEL[record.verificationStatus]],
    ["Source", SOURCE_LABEL[record.source] ?? record.source],
    ["Recorded", recordedDay(record.createdAt)],
  ];
  if (record.reviewedBy) facts.push(["Reviewed by", `${record.reviewedBy.name} · ${recordedDay(record.reviewedAt)}`]);
  if (record.onsetDate) facts.push(["First experienced", record.onsetDate]);
  return (
    <Box
      component="li"
      sx={{ minWidth: 0, border: 1, borderColor: t.border, borderLeft: `5px solid ${t.fg}`, borderRadius: 2, bgcolor: t.bg, px: 1, py: 0.6 }}
    >
      <Stack direction="row" useFlexGap sx={{ alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
        <Box sx={{ color: t.fg, display: "inline-flex" }}>
          <Icon name={style.icon} size={16} />
        </Box>
        <Typography component="h3" sx={{ fontWeight: 800, fontSize: 14, color: t.heading, overflowWrap: "anywhere" }}>
          {record.name}
        </Typography>
        <Chip size="small" label={style.label} sx={{ height: 20, fontWeight: 700, bgcolor: "#fff", color: t.heading, border: 1, borderColor: t.fg }} />
        <Chip size="small" variant="outlined" label={categoryLabel(record.category)} sx={{ height: 20 }} />
      </Stack>
      <Box
        component="dl"
        sx={{
          m: 0,
          mt: 0.5,
          display: "grid",
          columnGap: 1.5,
          rowGap: 0.25,
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          "& dt": { fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.03em", color: "text.secondary" },
          "& dd": { m: 0, fontSize: 12.5, fontWeight: 600, color: "text.primary", overflowWrap: "anywhere" },
        }}
      >
        {facts.map(([k, v]) => (
          <Box key={k} sx={{ minWidth: 0 }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </Box>
        ))}
      </Box>
      {record.notes && (
        <Typography variant="body2" sx={{ mt: 0.5, overflowWrap: "anywhere" }}>
          Notes: {record.notes}
        </Typography>
      )}
      {record.reviewRequest && (
        <Alert severity="warning" sx={{ mt: 0.75, py: 0 }}>
          The patient asked for a {record.reviewRequest.type} review
          {record.reviewRequest.note ? `: ${record.reviewRequest.note}` : "."}
        </Alert>
      )}
    </Box>
  );
}
