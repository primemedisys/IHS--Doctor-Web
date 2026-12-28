"use client";

import type { ReactNode } from "react";
import ButtonBase from "@mui/material/ButtonBase";
import Box from "@mui/material/Box";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import { Icon } from "@/components/common/Icon";
import { CARD_TONES, type CardTone } from "@/theme/palette";

/**
 * One compact "view past records" button for a clinical section. The records
 * themselves open in a popup (HistoryDialog) instead of expanding the page.
 */
export function HistoryButton({
  label,
  count,
  tone = "blue",
  icon = "FiClock",
  onClick,
}: {
  label: string;
  count?: number;
  tone?: CardTone;
  icon?: string;
  onClick: () => void;
}) {
  const c = CARD_TONES[tone];
  return (
    <ButtonBase
      onClick={onClick}
      aria-haspopup="dialog"
      sx={(t) => ({
        gap: 0.75,
        px: 1.25,
        minHeight: 32,
        borderRadius: `${t.tokens.radius.md}px`,
        border: 1,
        borderColor: c.border,
        bgcolor: c.bg,
        color: c.heading,
        fontSize: 13,
        fontWeight: 700,
        whiteSpace: "nowrap",
        transition: t.transitions.create(["box-shadow", "transform", "border-color"], { duration: 150 }),
        "&:hover": { transform: "translateY(-1px)", borderColor: c.fg, boxShadow: `0 4px 10px ${alpha(c.fg, 0.25)}` },
        "&:hover .history-arrow": { transform: "translateX(2px)" },
        "&.Mui-focusVisible": { outline: "2px solid", outlineColor: c.fg, outlineOffset: 2 },
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
      })}
    >
      <Box sx={{ display: "inline-flex", color: c.fg }}><Icon name={icon} size={15} /></Box>
      {label}
      {count != null && (
        <Box component="span" sx={{ px: 0.75, minWidth: 20, borderRadius: 999, bgcolor: c.fg, color: "#fff", fontSize: 11.5, lineHeight: "18px", textAlign: "center" }}>
          {count}
        </Box>
      )}
      <Box className="history-arrow" sx={{ display: "inline-flex", color: c.fg, transition: "transform 150ms" }}>
        <Icon name="FiChevronRight" size={15} />
      </Box>
    </ButtonBase>
  );
}

/** The popup that holds a section's full history. */
export function HistoryDialog({
  open,
  onClose,
  title,
  subtitle,
  tone = "blue",
  icon = "FiClock",
  wide = false,
  maxWidth,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  tone?: CardTone;
  icon?: string;
  wide?: boolean;
  /** Overrides the width the `wide` flag picks (e.g. "xl" for a many-column table). */
  maxWidth?: "sm" | "md" | "lg" | "xl";
  children: ReactNode;
}) {
  const c = CARD_TONES[tone];
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={maxWidth ?? (wide ? "lg" : "md")} fullScreen={fullScreen} aria-labelledby="history-dialog-title" scroll="paper">
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 2, py: 1.25, bgcolor: c.bg, borderBottom: 1, borderColor: c.border }}>
        <Box sx={{ display: "grid", placeItems: "center", width: 34, height: 34, borderRadius: 2, bgcolor: "#fff", color: c.fg, flexShrink: 0 }}>
          <Icon name={icon} size={17} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography id="history-dialog-title" component="h2" sx={{ fontWeight: 800, fontSize: 16, color: c.heading, lineHeight: 1.3 }}>
            {title}
          </Typography>
          {subtitle && <Typography variant="caption" sx={{ color: c.fg }}>{subtitle}</Typography>}
        </Box>
        <IconButton onClick={onClose} aria-label="Close" size="small" sx={{ color: c.heading }}>
          <Icon name="FiX" size={18} />
        </IconButton>
      </Stack>
      <DialogContent sx={{ p: 2 }}>{children}</DialogContent>
    </Dialog>
  );
}
