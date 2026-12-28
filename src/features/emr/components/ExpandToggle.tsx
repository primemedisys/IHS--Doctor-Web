"use client";

import Button from "@mui/material/Button";
import { alpha } from "@mui/material/styles";
import { Icon } from "@/components/common/Icon";

/**
 * Compact expand / collapse button used to keep the workbench short: it states
 * what it will do, shows its state with a chevron, and exposes it to assistive
 * tech via aria-expanded.
 */
export function ExpandToggle({
  expanded,
  onClick,
  collapsedLabel,
  expandedLabel,
  controls,
}: {
  expanded: boolean;
  onClick: () => void;
  collapsedLabel: string;
  expandedLabel: string;
  /** id of the region this button shows / hides. */
  controls?: string;
}) {
  return (
    <Button
      size="small"
      variant="outlined"
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
      endIcon={
        <Icon
          name="FiChevronDown"
          size={14}
        />
      }
      sx={(t) => ({
        flexShrink: 0,
        minHeight: 28,
        py: 0.25,
        px: 1.25,
        fontSize: 12.5,
        fontWeight: 700,
        textTransform: "none",
        whiteSpace: "nowrap",
        borderRadius: `${t.tokens.radius.md}px`,
        color: expanded ? "primary.contrastText" : "primary.main",
        bgcolor: expanded ? "primary.main" : "background.paper",
        borderColor: "primary.main",
        transition: t.transitions.create(["background-color", "color", "box-shadow", "transform"], { duration: 150 }),
        "& .MuiButton-endIcon": {
          ml: 0.5,
          transition: "transform 200ms",
          transform: expanded ? "rotate(180deg)" : "none",
        },
        "&:hover": {
          bgcolor: expanded ? "primary.dark" : alpha(t.palette.primary.main, 0.08),
          borderColor: "primary.main",
          boxShadow: `0 3px 8px ${alpha(t.palette.primary.main, 0.28)}`,
          transform: "translateY(-1px)",
        },
        "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
        "@media (prefers-reduced-motion: reduce)": { transition: "none", "& .MuiButton-endIcon": { transition: "none" }, "&:hover": { transform: "none" } },
      })}
    >
      {expanded ? expandedLabel : collapsedLabel}
    </Button>
  );
}
