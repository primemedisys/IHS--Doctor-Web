"use client";

/**
 * The allergy notification shown while a doctor writes a prescription: the
 * moment they START typing in the chief complaint or the medicine field, a card
 * lists the patient's active allergies, highest risk first. Clicking the card
 * opens the full allergy details.
 *
 * It shows once per field each time the field goes from empty to typed, never on
 * every keystroke. It reads the same cached allergy overview as the rest of the
 * page, so it adds no request. If the overview could not be loaded it says so
 * rather than staying silent, since silence would read as "no allergies".
 *
 * Returns the `notify` function and a `dialog` element the caller must render.
 */
import { useCallback, useRef, useState, type ReactElement, type ReactNode } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { AllergyDetailsDialog } from "./components/AllergyDetailsDialog";
import { RISK_ORDER, RISK_STYLE, riskOf, toneOf } from "./format";
import { usePatientAllergies } from "./api";

const SHOW_MS = 12000;
const MAX_CHIPS = 4;

interface Chip {
  name: string;
  label: string;
  fg: string;
  bg: string;
  border: string;
}

/** The notification card. Plain inline styles so it never depends on the toast's theme context. */
function NoticeCard({
  tone,
  icon,
  title,
  headline,
  chips,
  extra,
  onOpen,
  onClose,
}: {
  tone: ReturnType<typeof toneOf>;
  icon: string;
  title: string;
  headline: string;
  chips: Chip[];
  extra: number;
  onOpen: () => void;
  onClose: () => void;
}) {
  return (
    <div
      role="alert"
      aria-label={`${title}. ${headline}. Click for details`}
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      style={{
        width: 380,
        maxWidth: "calc(100vw - 32px)",
        cursor: "pointer",
        display: "flex",
        gap: 12,
        padding: "12px 12px 10px 14px",
        background: "#fff",
        border: `1px solid ${tone.border}`,
        borderLeft: `6px solid ${tone.fg}`,
        borderRadius: 14,
        boxShadow: `0 10px 28px ${tone.border}, 0 2px 6px rgba(15,23,42,0.12)`,
        fontFamily: "inherit",
        textAlign: "left",
      }}
    >
      <div
        aria-hidden
        style={{ flexShrink: 0, width: 38, height: 38, borderRadius: 12, display: "grid", placeItems: "center", background: tone.bg, color: tone.fg }}
      >
        <Icon name={icon} size={20} />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", color: tone.fg, textTransform: "uppercase" }}>{title}</div>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", lineHeight: 1.3, marginTop: 1 }}>{headline}</div>
          </div>
          <button
            type="button"
            aria-label="Dismiss allergy alert"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            style={{ border: 0, background: "transparent", color: "#64748B", cursor: "pointer", padding: 2, lineHeight: 0, borderRadius: 6 }}
          >
            <Icon name="FiX" size={16} />
          </button>
        </div>
        {chips.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {chips.map((c) => (
              <span
                key={c.name}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 5,
                  maxWidth: "100%",
                  padding: "2px 9px",
                  borderRadius: 999,
                  border: `1px solid ${c.border}`,
                  background: c.bg,
                  color: "#0F172A",
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                <span aria-hidden style={{ width: 8, height: 8, borderRadius: "50%", background: c.fg, flexShrink: 0 }} />
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</span>
                <span style={{ fontWeight: 600, color: c.fg, fontSize: 11.5 }}>· {c.label}</span>
              </span>
            ))}
            {extra > 0 && <span style={{ fontSize: 12, fontWeight: 700, color: "#475569", alignSelf: "center" }}>+{extra} more</span>}
          </div>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, fontSize: 12, fontWeight: 700, color: tone.fg }}>
          View allergy details <Icon name="FiArrowRight" size={13} />
        </div>
      </div>
    </div>
  );
}

export function useAllergyTypingNotice(patientId: string | null | undefined): {
  notify: (field: string, text: string) => void;
  dialog: ReactNode;
} {
  const q = usePatientAllergies(patientId);
  const data = q.data;
  const failed = q.isError && !data;
  const [open, setOpen] = useState(false);
  // Fields that have already shown the notice for the current run of typing.
  const shown = useRef(new Set<string>());

  const notify = useCallback(
    (field: string, text: string) => {
      if (!patientId) return;
      if (!text.trim()) {
        shown.current.delete(field); // emptied: the next keystroke notifies again
        return;
      }
      if (shown.current.has(field)) return;

      const id = `allergy-typing-${patientId}`; // one card at a time, replaced not stacked
      const show = (card: (close: () => void) => ReactElement) => {
        shown.current.add(field);
        toast.custom((tid) => card(() => toast.dismiss(tid)), { id, duration: SHOW_MS, position: "top-right" });
      };

      if (failed) {
        show((close) => (
          <NoticeCard
            tone={toneOf("orange")}
            icon="FiAlertTriangle"
            title="Allergy check unavailable"
            headline="Allergy records could not be loaded. Do not assume the patient has none."
            chips={[]}
            extra={0}
            onOpen={() => {
              setOpen(true);
              close();
            }}
            onClose={close}
          />
        ));
        return;
      }
      if (!data) return; // still loading: try again on the next keystroke

      const active = data.records
        .filter((r) => r.recordStatus === "active")
        .sort((a, b) => RISK_ORDER[riskOf(a)] - RISK_ORDER[riskOf(b)] || a.name.localeCompare(b.name));
      shown.current.add(field);
      if (!active.length) return; // nothing recorded: no notification

      const top = RISK_STYLE[riskOf(active[0]!)];
      const tone = toneOf(top.tone);
      const chips: Chip[] = active.slice(0, MAX_CHIPS).map((r) => {
        const rt = toneOf(RISK_STYLE[riskOf(r)].tone);
        return { name: r.name, label: RISK_STYLE[riskOf(r)].label, fg: rt.fg, bg: rt.bg, border: rt.border };
      });
      show((close) => (
        <NoticeCard
          tone={tone}
          icon={top.icon}
          title={top.heading}
          headline={`${data.patient.name} has ${active.length === 1 ? "1 recorded allergy" : `${active.length} recorded allergies`}`}
          chips={chips}
          extra={active.length - chips.length}
          onOpen={() => {
            setOpen(true);
            close();
          }}
          onClose={close}
        />
      ));
    },
    [patientId, data, failed],
  );

  return { notify, dialog: <AllergyDetailsDialog patientId={patientId} open={open} onClose={() => setOpen(false)} /> };
}
