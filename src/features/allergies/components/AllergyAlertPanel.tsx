"use client";

/**
 * The clinical allergy alert shown on every screen where a doctor reads a
 * patient: ALL active allergies, highest assessed risk first, each with what was
 * recorded about it. Colour always comes with an icon and a text label.
 */
import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ButtonBase from "@mui/material/ButtonBase";
import Dialog from "@mui/material/Dialog";
import Divider from "@mui/material/Divider";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Paper from "@mui/material/Paper";
import { alpha } from "@mui/material/styles";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { Icon } from "@/components/common/Icon";
import { getErrorMessage } from "@/utils/error";
import type { AllergyRecord } from "@/types/allergy";
import { usePatientAllergies } from "../api";
import { categoryLabel, RISK_ORDER, RISK_STYLE, riskOf, toneOf } from "../format";
import { AllergyCard } from "./AllergyCard";
import { AllergyManageDialog } from "./AllergyManageDialog";
import { AllergyTable } from "./AllergyTable";

const byRisk = (a: AllergyRecord, b: AllergyRecord) =>
  RISK_ORDER[riskOf(a)] - RISK_ORDER[riskOf(b)] || a.name.localeCompare(b.name);

export function AllergyAlertPanel({
  patientId,
  popup = false,
  readOnly = false,
  variant = "panel",
}: {
  patientId: string | null | undefined;
  /** "card": a small tile for the clinical summary row; "button": a compact pill for a profile strip. Both open every allergy in a popup. */
  variant?: "panel" | "card" | "button";
  /** Open a blocking dialog once, on arrival, when a severe / high-risk allergy is on record. */
  popup?: boolean;
  /** View only: no review or add actions (past-consultation views). */
  readOnly?: boolean;
}) {
  const q = usePatientAllergies(patientId);
  // Both are keyed by patient, so a different patient on the same screen starts
  // with the dialog closed and the popup armed again.
  const [managing, setManaging] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  // The allergy whose full record is open in the detail dialog.
  const [detail, setDetail] = useState<string | null>(null);

  if (!patientId) return null;
  if (q.isLoading) return <Skeleton variant="rounded" height={64} aria-label="Checking allergy records" />;
  if (q.isError || !q.data) {
    // A failed check must never look like "no allergies".
    return (
      <Alert severity="warning" action={<Button color="inherit" size="small" onClick={() => void q.refetch()}>Retry</Button>}>
        <b>Allergy records could not be loaded.</b> Do not assume the patient has none. {q.error ? getErrorMessage(q.error) : ""}
      </Alert>
    );
  }

  const data = q.data;
  const active = data.records.filter((r) => r.recordStatus === "active").sort(byRisk);
  const past = data.records.length - active.length;
  const top = active[0] ? riskOf(active[0]) : null;
  const style = top ? RISK_STYLE[top] : null;
  const severe = active.filter((r) => riskOf(r) === "severe");
  const manageButton = (
    <Button size="small" variant="outlined" color="inherit" onClick={() => setManaging(patientId)} startIcon={<Icon name="FiList" size={14} />}>
      {readOnly || !data.canReview ? "View history" : "Review / add"}
      {past ? ` · ${past} past` : ""}
    </Button>
  );

  if (variant === "card" || variant === "button") {
    const tone = toneOf(style && top ? style.tone : data.noKnownAllergies ? "green" : "gray");
    const names = active.map((r) => r.name);
    const trigger =
      variant === "button" ? (
        <ButtonBase
          onClick={() => setDetail("all")}
          aria-haspopup="dialog"
          aria-label={`Allergies — ${active.length ? `${active.length} recorded, highest risk ${style?.label}` : "none recorded"}. Open allergy details`}
          sx={(t) => ({
            gap: 0.75,
            px: 1.25,
            minHeight: 30,
            maxWidth: "100%",
            borderRadius: `${t.tokens.radius.md}px`,
            border: 1,
            borderColor: tone.fg,
            bgcolor: tone.bg,
            color: tone.heading,
            fontSize: 13,
            fontWeight: 700,
            transition: t.transitions.create(["box-shadow", "transform"], { duration: 150 }),
            "&:hover": { transform: "translateY(-1px)", boxShadow: `0 4px 10px ${alpha(tone.fg, 0.3)}` },
            "&.Mui-focusVisible": { outline: "2px solid", outlineColor: tone.fg, outlineOffset: 2 },
            "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
          })}
        >
          <Box sx={{ display: "inline-flex", color: tone.fg }}>
            <Icon name={style && top ? style.icon : "FiShield"} size={15} />
          </Box>
          <Box component="span" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {style && top ? `Allergy alert · ${active.length} (${style.label})` : data.noKnownAllergies ? "No known allergies" : "Allergies: none recorded"}
          </Box>
          <Icon name="FiChevronRight" size={14} />
        </ButtonBase>
      ) : null;
    return (
      <>
        {trigger}
        {variant === "card" && <Paper
          variant="outlined"
          sx={(t) => ({
            display: "flex",
            minWidth: 0,
            borderRadius: `${t.tokens.radius.xl}px`,
            overflow: "hidden",
            bgcolor: tone.bg,
            borderColor: tone.border,
            boxShadow: `0 1px 2px ${alpha(tone.fg, 0.08)}`,
            transition: t.transitions.create(["box-shadow", "transform", "border-color"], { duration: 150 }),
            "&:hover": { transform: "translateY(-2px)", borderColor: tone.fg, boxShadow: `0 6px 16px ${alpha(tone.fg, 0.22)}` },
            "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
          })}
        >
          <ButtonBase
            onClick={() => setDetail("all")}
            aria-haspopup="dialog"
            aria-label={`Allergies — ${active.length ? `${active.length} recorded, highest risk ${style?.label}` : "none recorded"}. Open allergy details`}
            sx={(t) => ({
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "stretch",
              textAlign: "left",
              px: 1.5,
              pt: 1.25,
              pb: 1,
              minHeight: 132,
              "&.Mui-focusVisible": { boxShadow: `inset 0 0 0 2px ${tone.fg}` },
              transition: t.transitions.create("background-color", { duration: 150 }),
              "&:hover": { bgcolor: "rgba(255,255,255,0.35)" },
              "&:hover .allergy-arrow": { transform: "translateX(2px)" },
            })}
          >
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
              <Box sx={{ display: "grid", placeItems: "center", width: 30, height: 30, borderRadius: 2, bgcolor: "rgba(255,255,255,0.7)", color: tone.fg, flexShrink: 0 }}>
                <Icon name={style && top ? style.icon : "FiShield"} size={15} />
              </Box>
              <Typography component="h3" className="keep-heading-color" sx={{ fontWeight: 700, fontSize: 14, color: tone.heading, lineHeight: 1.3 }}>
                Allergies
              </Typography>
            </Stack>
            <Box sx={{ flex: 1, mt: 1 }}>
              {style && top ? (
                <>
                  <Typography sx={{ fontSize: 11, fontWeight: 600, color: tone.fg, lineHeight: 1.35 }}>{style.label}</Typography>
                  <Typography sx={{ fontSize: 14.5, fontWeight: 700, color: tone.heading, lineHeight: 1.25 }}>
                    {active.length} recorded
                  </Typography>
                  <Typography noWrap title={names.join(", ")} sx={{ fontSize: 12.5, color: tone.heading, mt: 0.25 }}>
                    {names.slice(0, 2).join(", ")}{names.length > 2 ? ` +${names.length - 2}` : ""}
                  </Typography>
                </>
              ) : (
                <Typography sx={{ fontSize: 13, color: tone.fg, fontWeight: 600 }}>
                  {data.noKnownAllergies ? "No known allergies" : "No active allergy records"}
                </Typography>
              )}
            </Box>
            <Divider sx={{ mt: 1, mb: 0.75, borderColor: tone.border }} />
            <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", color: tone.fg }}>
              <Typography variant="caption" sx={{ fontWeight: 700, fontSize: 12 }}>View allergy details</Typography>
              <Box className="allergy-arrow" sx={{ display: "flex", transition: "transform 150ms" }}>
                <Icon name="FiArrowRight" size={14} />
              </Box>
            </Stack>
          </ButtonBase>
        </Paper>}

        <Dialog open={detail === "all"} onClose={() => setDetail(null)} maxWidth="md" fullWidth aria-labelledby="allergy-all-title">
          <DialogTitle id="allergy-all-title" sx={{ display: "flex", gap: 1, alignItems: "center", fontWeight: 800, bgcolor: tone.bg, color: tone.heading }}>
            <Icon name={style && top ? style.icon : "FiShield"} size={20} /> Allergy details — {data.patient.name}
          </DialogTitle>
          <DialogContent sx={{ p: 0 }}>
            {data.records.length ? (
              <AllergyTable records={data.records} />
            ) : (
              <Typography sx={{ p: 2 }}>
                {data.noKnownAllergies
                  ? "No Known Allergies — declared on the patient's record."
                  : "No allergy records. Allergies have not been confirmed as none — ask the patient."}
              </Typography>
            )}
          </DialogContent>
          <DialogActions>
            {manageButton}
            <Button onClick={() => setDetail(null)}>Close</Button>
          </DialogActions>
        </Dialog>

        <Dialog open={popup && severe.length > 0 && dismissed !== patientId} onClose={() => setDismissed(patientId)} maxWidth="sm" fullWidth aria-labelledby="allergy-popup-title">
          <DialogTitle id="allergy-popup-title" sx={{ display: "flex", gap: 1, alignItems: "center", bgcolor: toneOf("red").bg, color: toneOf("red").heading, fontWeight: 800 }}>
            <Icon name="FiAlertOctagon" size={22} /> SEVERE ALLERGY ALERT
          </DialogTitle>
          <DialogContent sx={{ pt: "16px !important" }}>
            <Typography sx={{ mb: 1 }}>
              <b>{data.patient.name}</b> — review before prescribing medication.
              {active.length > severe.length ? ` ${active.length - severe.length} further allergy record(s) are listed in the allergy details.` : ""}
            </Typography>
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
              {severe.map((r) => (
                <AllergyCard key={r.id} record={r} />
              ))}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button variant="contained" color="error" onClick={() => setDismissed(patientId)} autoFocus>
              I have seen this alert
            </Button>
          </DialogActions>
        </Dialog>

        {managing === patientId && <AllergyManageDialog data={data} readOnly={readOnly} onClose={() => setManaging(null)} />}
      </>
    );
  }

  return (
    <>
      {style && top ? (
        <Paper
          component="section"
          aria-label="Allergy alert"
          role="region"
          variant="outlined"
          sx={(t) => ({ borderColor: toneOf(style.tone).fg, borderWidth: 1, borderLeftWidth: 5, borderRadius: `${t.tokens.radius.lg}px`, overflow: "hidden", boxShadow: `0 2px 10px ${toneOf(style.tone).border}` })}
        >
          <Stack
            direction="row"
            useFlexGap
            sx={{ alignItems: "center", gap: 1, flexWrap: "wrap", px: 1.25, py: 0.5, bgcolor: "#ECEFF3", color: toneOf(style.tone).heading, borderBottom: 1, borderColor: "#D9DEE5" }}
          >
            <Icon name={style.icon} size={20} />
            <Box sx={{ flex: "1 1 240px", minWidth: 0 }}>
              <Typography component="h2" className="keep-heading-color" sx={{ fontWeight: 800, letterSpacing: "0.03em", lineHeight: 1.25, fontSize: 14 }}>
                {style.heading}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.primary", fontSize: 13 }}>
                {active.length === 1 ? "1 allergy" : `${active.length} allergies`}: <b>{active.map((r) => r.name).join(", ")}</b>. Review before prescribing.
              </Typography>
            </Box>
            {manageButton}
          </Stack>
          <Box
            component="ul"
            sx={{ listStyle: "none", m: 0, p: 0.75, display: "grid", gap: 0.5, bgcolor: "#F4F6F8", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}
          >
            {active.map((r) => {
              const rs = RISK_STYLE[riskOf(r)];
              const rt = toneOf(rs.tone);
              return (
                <Box component="li" key={r.id} sx={{ minWidth: 0 }}>
                  <ButtonBase
                    onClick={() => setDetail(r.id)}
                    aria-label={`${r.name}, ${rs.label}, ${categoryLabel(r.category)}. Open allergy details`}
                    sx={(t) => ({
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      gap: 0.75,
                      textAlign: "left",
                      px: 0.75,
                      py: 0.3,
                      border: 1,
                      borderColor: rt.border,
                      borderLeft: `4px solid ${rt.fg}`,
                      borderRadius: `${t.tokens.radius.md}px`,
                      bgcolor: rt.bg,
                      color: rt.heading,
                      transition: t.transitions.create(["box-shadow", "transform"], { duration: 150 }),
                      "&:hover": { transform: "translateY(-1px)", boxShadow: `0 3px 8px ${rt.border}` },
                      "&:hover .allergy-arrow": { transform: "translateX(2px)" },
                      "&.Mui-focusVisible": { outline: "2px solid", outlineColor: rt.fg, outlineOffset: 2 },
                      "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
                    })}
                  >
                    <Box sx={{ color: rt.fg, display: "inline-flex" }}>
                      <Icon name={rs.icon} size={15} />
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography noWrap title={r.name} sx={{ fontWeight: 800, fontSize: 12.5, lineHeight: 1.2 }}>
                        {r.name}
                      </Typography>
                      <Typography noWrap sx={{ fontSize: 11, lineHeight: 1.2, color: "text.secondary" }}>
                        <b style={{ color: rt.heading }}>{rs.label}</b> · {categoryLabel(r.category)}
                      </Typography>
                    </Box>
                    <Box className="allergy-arrow" sx={{ display: "inline-flex", color: rt.fg, transition: "transform 150ms" }}>
                      <Icon name="FiChevronRight" size={16} />
                    </Box>
                  </ButtonBase>
                </Box>
              );
            })}
          </Box>
        </Paper>
      ) : (
        <Alert severity={data.noKnownAllergies ? "success" : "info"} action={manageButton}>
          {data.noKnownAllergies
            ? "No Known Allergies — declared on the patient's record."
            : "No active allergy records. Allergies have not been confirmed as none — ask the patient."}
        </Alert>
      )}

      <Dialog
        open={popup && severe.length > 0 && dismissed !== patientId}
        onClose={() => setDismissed(patientId)}
        maxWidth="sm"
        fullWidth
        aria-labelledby="allergy-popup-title"
      >
        <DialogTitle id="allergy-popup-title" sx={{ display: "flex", gap: 1, alignItems: "center", bgcolor: toneOf("red").bg, color: toneOf("red").heading, fontWeight: 800 }}>
          <Icon name="FiAlertOctagon" size={22} /> SEVERE ALLERGY ALERT
        </DialogTitle>
        <DialogContent sx={{ pt: "16px !important" }}>
          <Typography sx={{ mb: 1 }}>
            <b>{data.patient.name}</b> — review before prescribing medication.
            {active.length > severe.length ? ` ${active.length - severe.length} further allergy record(s) are listed in the alert panel.` : ""}
          </Typography>
          <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: 1 }}>
            {severe.map((r) => (
              <AllergyCard key={r.id} record={r} />
            ))}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="error" onClick={() => setDismissed(patientId)} autoFocus>
            I have seen this alert
          </Button>
        </DialogActions>
      </Dialog>

      {(() => {
        const rec = active.find((r) => r.id === detail);
        return (
          <Dialog open={Boolean(rec)} onClose={() => setDetail(null)} maxWidth="sm" fullWidth aria-labelledby="allergy-detail-title">
            <DialogTitle id="allergy-detail-title" sx={{ display: "flex", gap: 1, alignItems: "center", fontWeight: 800 }}>
              <Icon name="FiAlertTriangle" size={20} /> Allergy details
            </DialogTitle>
            <DialogContent sx={{ pt: "8px !important" }}>
              <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>{rec && <AllergyCard record={rec} />}</Box>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetail(null)} autoFocus>Close</Button>
            </DialogActions>
          </Dialog>
        );
      })()}

      {managing === patientId && (
        <AllergyManageDialog data={data} readOnly={readOnly} onClose={() => setManaging(null)} />
      )}
    </>
  );
}
