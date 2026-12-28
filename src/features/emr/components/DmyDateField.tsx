"use client";

import { useRef, useState } from "react";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import TextField from "@mui/material/TextField";
import { Icon } from "@/components/common/Icon";
import { dmyToIso, isoToDmy } from "../vitalsDisplay";

/**
 * A date filter that is always typed and shown as DD-MM-YYYY (a native date
 * input follows the browser's locale instead). The value it reports upward is
 * still the ISO "YYYY-MM-DD" the API expects, or "" when cleared; a calendar
 * button opens the browser's picker for mouse users.
 */
export function DmyDateField({ label, value, onChange, width = 160 }: { label: string; value: string; onChange: (iso: string) => void; width?: number }) {
  // `draft` is what is being typed; null = show the committed value.
  const [draft, setDraft] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  const picker = useRef<HTMLInputElement>(null);

  // An outside change (Clear dates, the calendar) replaces a draft that no longer matches it.
  if (seen !== value) {
    setSeen(value);
    if (draft !== null && dmyToIso(draft) !== value) setDraft(null);
  }
  const text = draft ?? isoToDmy(value);

  const invalid = text.length === 10 && dmyToIso(text) === null;

  const type = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    const next = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("-");
    // A trailing hyphen only appears while typing forward ("07-" after "07").
    const shown = digits.length === 2 || digits.length === 4 ? (raw.length >= text.length ? `${next}-` : next) : next;
    setDraft(shown);
    if (!digits) onChange("");
    else {
      const iso = dmyToIso(next);
      if (iso) onChange(iso);
    }
  };

  return (
    <TextField
      size="small"
      label={label}
      value={text}
      onChange={(e) => type(e.target.value)}
      onBlur={() => setDraft(null)}
      placeholder="DD-MM-YYYY"
      error={invalid}
      helperText={invalid ? "Not a valid date" : undefined}
      sx={{ width }}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { inputMode: "numeric", maxLength: 10, "aria-label": `${label} date (DD-MM-YYYY)` },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <IconButton size="small" edge="end" aria-label={`Pick ${label} date`} onClick={() => picker.current?.showPicker?.()}>
                <Icon name="FiCalendar" size={15} />
              </IconButton>
              {/* Invisible native input: only its calendar popup is used. */}
              <input
                ref={picker}
                type="date"
                tabIndex={-1}
                aria-hidden
                value={value}
                onChange={(e) => onChange(e.target.value)}
                style={{ position: "absolute", opacity: 0, width: 0, height: 0, pointerEvents: "none" }}
              />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
