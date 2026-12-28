"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { useQueries, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { EmptyState, ErrorState, Loading } from "@/components/feedback";
import { Pagination } from "@/components/ui/Pagination";
import { ROUTES } from "@/constants/routes";
import { getErrorMessage } from "@/utils/error";
import { getInitials } from "@/utils/format";
import { FollowUpChip, useFollowUpStatuses } from "@/features/follow-ups";
import { followUpService } from "@/features/follow-ups/service";
import { queryKeys } from "@/constants/queryKeys";
import { doctorTimelineService } from "@/features/timeline/services/timeline.service";
import { useSetPatientStatus } from "@/features/timeline/hooks";
import { SORTS, STATUS_META, STATUS_ORDER, StatusLabel } from "@/features/timeline/components/MyPatientsTable";
import { timelineDate } from "@/features/timeline/components/TreatmentTimelineTable";
import type { DoctorPatient, MyPatientsQuery, PatientStatus } from "@/types/timeline";
import { useWorkbench } from "../hooks";
import { istToday } from "../format";

const PAGE_SIZE = 15;
const BLUE = "#4353FF";
/** Buttons: medical green. */
const GREEN = "#16834A";
const GREEN_DARK = "#12643B";
/** Every box in this screen uses the same, very slight, corner radius. */
const R = "0.7px";

type Tab = "mine" | "other";
type VisitStatus = "today" | "upcoming" | "consulted" | "not_consulted";

const VISIT_STATUS_META: Record<VisitStatus, { label: string; color: "info" | "success" | "warning" | "primary" }> = {
  today: { label: "Visit today", color: "primary" },
  upcoming: { label: "Upcoming visit", color: "info" },
  consulted: { label: "Consulted", color: "success" },
  not_consulted: { label: "Not yet consulted", color: "warning" },
};

/**
 * The whole roster (the API pages at 100 a time), newest first by default.
 * Search, category and sort run on the server; the date range and the visit
 * status are applied here because the roster endpoint has no such filters.
 */
function useAllMyPatients(q: string, status: PatientStatus | undefined, sort: MyPatientsQuery["sort"]) {
  return useQuery({
    // Same root key as useMyPatients, so a category change refetches this too.
    queryKey: ["doctor", "my-patients", "all", q, status ?? null, sort],
    queryFn: async () => {
      const out: DoctorPatient[] = [];
      for (let page = 1; page <= 30; page++) {
        const r = await doctorTimelineService.myPatients({ q: q || undefined, page, limit: 100, sort, status });
        out.push(...r.patients);
        if (page >= (r.totalPages ?? 1)) break;
      }
      return out;
    },
  });
}

/**
 * Patient Portal — one place for every patient. "My patients" are the ones who
 * consulted or booked with this doctor; each row opens the patient's portal
 * (workspace) or goes straight to writing a prescription.
 */
export function PatientPortal() {
  const [tab, setTab] = useState<Tab>("mine");
  return (
    <Stack component="section" aria-label="Patient portal" spacing={1.5} sx={{ minWidth: 0 }}>
      <Box>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 800 }}>
          Patient Portal
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Open any patient&apos;s record, or write a prescription from the list.
        </Typography>
      </Box>

      <Stack direction="row" spacing={1} role="tablist" aria-label="Patient list">
        <TabButton active={tab === "mine"} icon="FiUsers" label="My Patients" onClick={() => setTab("mine")} />
        <TabButton active={tab === "other"} icon="FiUserPlus" label="Other Patients" onClick={() => setTab("other")} />
      </Stack>

      {tab === "mine" ? <MyPatients /> : <OtherPatients />}
    </Stack>
  );
}

function TabButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) {
  return (
    <Button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      startIcon={<Icon name={icon} size={16} />}
      variant={active ? "contained" : "outlined"}
      sx={(t) => ({
        textTransform: "none",
        fontWeight: 700,
        px: 2,
        borderRadius: R,
        bgcolor: active ? GREEN : "background.paper",
        color: active ? "#fff" : GREEN,
        borderColor: GREEN,
        boxShadow: active ? `0 3px 10px ${alpha(GREEN, 0.35)}` : "none",
        transition: t.transitions.create(["box-shadow", "transform", "background-color"], { duration: 150 }),
        "&:hover": { bgcolor: active ? GREEN_DARK : alpha(GREEN, 0.08), borderColor: GREEN, transform: "translateY(-1px)", boxShadow: `0 4px 12px ${alpha(GREEN, 0.3)}` },
        "&.Mui-focusVisible": { outline: `2px solid ${GREEN}`, outlineOffset: 2 },
      })}
    >
      {label}
    </Button>
  );
}

/* ── Other patients ───────────────────────────────────────────────────── */

function OtherPatients() {
  return (
    <Paper variant="outlined" sx={{ borderRadius: R }}>
      <EmptyState
        icon="FiUserPlus"
        title="No other patients to list"
        description="A patient's record opens only after a confirmed booking with you, so patients you haven't consulted can't be listed here. Once they book you, they appear under My Patients."
      />
      <Box sx={{ textAlign: "center", pb: 2 }}>
        <Button component={Link} href={ROUTES.dashboard.appointments} variant="outlined" startIcon={<Icon name="FiCalendar" size={15} />}>
          Open appointments
        </Button>
      </Box>
    </Paper>
  );
}

/* ── My patients ──────────────────────────────────────────────────────── */

function MyPatients() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  // One "category" filter: the four built-in patient categories ("cat:…") and the
  // doctor's own follow-up statuses ("fu:<id>" / "fu:none").
  const [category, setCategory] = useState<string>("all");
  const [sort, setSort] = useState<MyPatientsQuery["sort"]>("recent");
  const [visit, setVisit] = useState<VisitStatus | "all">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = window.setTimeout(() => setQ(input.trim()), 300);
    return () => window.clearTimeout(t);
  }, [input]);

  const builtIn = category.startsWith("cat:") ? (category.slice(4) as PatientStatus) : undefined;
  const fuFilter = category.startsWith("fu:") ? category.slice(3) : null;
  const roster = useAllMyPatients(q, builtIn, sort);
  const fuStatuses = useFollowUpStatuses();
  const setStatus = useSetPatientStatus();

  // Visit status per patient, from the workbench's real visit lists.
  const today = istToday();
  const wb = useWorkbench(today, "pending", "");
  const visitOf = useMemo(() => {
    const todayIds = new Set((wb.data?.today ?? []).map((v) => v.patient.id));
    const upcomingIds = new Set((wb.data?.upcoming.rows ?? []).map((v) => v.patient.id));
    const consultedIds = new Set((wb.data?.previous.rows ?? []).map((r) => r.patient.id));
    return (id: string): VisitStatus => (todayIds.has(id) ? "today" : upcomingIds.has(id) ? "upcoming" : consultedIds.has(id) ? "consulted" : "not_consulted");
  }, [wb.data]);

  // Follow-ups are stored per booking. Fetch them for the patients on screen; when a
  // follow-up filter is on, for every patient so the filter is complete.
  const base = roster.data ?? [];
  const fuNeeded = fuFilter != null;
  const fuTargets = fuNeeded ? base : base.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const fuQueries = useQueries({
    queries: fuTargets
      .filter((r) => r.lastBookingId)
      .map((r) => ({
        queryKey: queryKeys.followUps.forBooking(r.lastBookingId ?? ""),
        queryFn: () => followUpService.getBookingFollowUp(r.lastBookingId as string),
        staleTime: 60_000,
      })),
  });
  const fuByBooking = new Map<string, import("@/types/followUp").PatientFollowUp | null>();
  fuTargets
    .filter((r) => r.lastBookingId)
    .forEach((r, i) => {
      const d = fuQueries[i];
      if (d && d.isSuccess) fuByBooking.set(r.lastBookingId as string, d.data ?? null);
    });
  const fuLoading = fuNeeded && fuQueries.some((x) => x.isLoading);
  // Changes whenever a follow-up arrives, so the filtered list below recomputes.
  const fuStamp = fuQueries.map((x) => x.dataUpdatedAt).join(",");

  const rows = useMemo(() => {
    return base.filter((r) => {
      if (fuFilter != null) {
        const f = r.lastBookingId ? fuByBooking.get(r.lastBookingId) : null;
        if (fuFilter === "none" ? Boolean(f?.status) : f?.status?.id !== fuFilter) return false;
      }
      if (visit !== "all" && visitOf(r.patient.id) !== visit) return false;
      if (from || to) {
        if (!r.lastSeenOn) return false;
        const d = r.lastSeenOn.slice(0, 10);
        if (from && d < from) return false;
        if (to && d > to) return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roster.data, visit, visitOf, from, to, fuFilter, fuStamp]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const slice = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const filtered = Boolean(q) || category !== "all" || visit !== "all" || Boolean(from) || Boolean(to);
  const reset = () => {
    setInput("");
    setCategory("all");
    setVisit("all");
    setFrom("");
    setTo("");
    setPage(1);
  };

  const head = { fontWeight: 700, whiteSpace: "nowrap" as const, color: BLUE, fontSize: 12.5, bgcolor: alpha(BLUE, 0.06) };
  // One row of compact controls, every box with the same slight radius.
  const field = {
    bgcolor: "background.paper",
    "& .MuiOutlinedInput-root": { borderRadius: R, fontSize: 13, minHeight: 34 },
    "& .MuiOutlinedInput-input": { py: "6px" },
    "& .MuiSelect-select": { py: "6px !important" },
  };

  return (
    <Stack spacing={1.25}>
      {/* Filters: everything on ONE row — search · category · status · sort · date range */}
      <Paper
        variant="outlined"
        sx={{
          p: 1,
          borderRadius: R,
          borderColor: alpha(GREEN, 0.35),
          bgcolor: alpha(GREEN, 0.04),
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          flexWrap: { xs: "wrap", xl: "nowrap" },
          overflowX: { xl: "auto" },
        }}
      >
        <TextField
          size="small"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setPage(1);
          }}
          placeholder="Search name / mobile / reg. no"
          sx={{ ...field, flex: "1 1 190px", minWidth: 170 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Icon name="FiSearch" size={14} />
                </InputAdornment>
              ),
              endAdornment: input ? (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setInput("")} aria-label="Clear search">
                    <Icon name="FiX" size={13} />
                  </IconButton>
                </InputAdornment>
              ) : undefined,
            },
            htmlInput: { "aria-label": "Search patients" },
          }}
        />
        <Select<string>
          size="small"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          sx={{ ...field, flex: "0 1 170px", minWidth: 140 }}
          aria-label="Filter by category"
          renderValue={(v) => {
            if (v === "all") return <Typography variant="body2" sx={{ fontWeight: 600, fontSize: 13 }}>Category: All</Typography>;
            if (v.startsWith("cat:")) return <StatusLabel status={v.slice(4) as PatientStatus} />;
            const fu = (fuStatuses.data ?? []).find((x) => x.id === v.slice(3));
            return <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: 13 }}>{v === "fu:none" ? "No follow-up" : (fu?.label ?? "Follow-up")}</Typography>;
          }}
        >
          <MenuItem value="all">All categories</MenuItem>
          <ListSubheader sx={{ lineHeight: "30px", fontWeight: 700, color: GREEN }}>Patient category</ListSubheader>
          {STATUS_ORDER.map((k) => (
            <MenuItem key={k} value={`cat:${k}`}>
              <StatusLabel status={k} />
            </MenuItem>
          ))}
          <ListSubheader sx={{ lineHeight: "30px", fontWeight: 700, color: GREEN }}>Follow-up status</ListSubheader>
          {(fuStatuses.data ?? []).filter((x) => x.isActive).map((x) => (
            <MenuItem key={x.id} value={`fu:${x.id}`}>
              <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                <Box sx={{ width: 9, height: 9, borderRadius: "50%", bgcolor: x.colorHex, flexShrink: 0 }} />
                <Typography variant="body2" sx={{ fontWeight: 600 }}>{x.label}</Typography>
              </Stack>
            </MenuItem>
          ))}
          <MenuItem value="fu:none">No follow-up set</MenuItem>
        </Select>
        <Select<VisitStatus | "all">
          size="small"
          value={visit}
          onChange={(e) => {
            setVisit(e.target.value as VisitStatus | "all");
            setPage(1);
          }}
          sx={{ ...field, flex: "0 1 160px", minWidth: 130 }}
          aria-label="Filter by status"
          renderValue={(v) => <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: 13 }}>Status: {v === "all" ? "All" : VISIT_STATUS_META[v].label}</Typography>}
        >
          <MenuItem value="all">All statuses</MenuItem>
          {(Object.keys(VISIT_STATUS_META) as VisitStatus[]).map((k) => (
            <MenuItem key={k} value={k}>{VISIT_STATUS_META[k].label}</MenuItem>
          ))}
        </Select>
        <Select<MyPatientsQuery["sort"]>
          size="small"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as MyPatientsQuery["sort"]);
            setPage(1);
          }}
          sx={{ ...field, flex: "0 1 165px", minWidth: 140 }}
          aria-label="Sort patients"
        >
          {SORTS.map((s) => (
            <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
          ))}
        </Select>
        <TextField
          size="small"
          type="date"
          value={from}
          onChange={(e) => { setFrom(e.target.value); setPage(1); }}
          sx={{ ...field, flex: "0 0 auto", width: 150 }}
          title="Last consultation from"
          slotProps={{ htmlInput: { "aria-label": "Last consultation from date" } }}
        />
        <TextField
          size="small"
          type="date"
          value={to}
          onChange={(e) => { setTo(e.target.value); setPage(1); }}
          sx={{ ...field, flex: "0 0 auto", width: 150 }}
          title="Last consultation to"
          slotProps={{ htmlInput: { "aria-label": "Last consultation to date" } }}
        />
        {filtered && (
          <Button size="small" onClick={reset} aria-label="Clear filters" sx={{ minWidth: 0, px: 1, color: GREEN, borderRadius: R, flexShrink: 0 }}>
            <Icon name="FiX" size={15} />
          </Button>
        )}
        <Chip size="small" label={`${rows.length}`} title="Patients shown" sx={{ borderRadius: R, fontWeight: 700, bgcolor: GREEN, color: "#fff", flexShrink: 0 }} />
      </Paper>

      {roster.isLoading || fuLoading ? (
        <Loading label="Loading your patients…" />
      ) : roster.isError ? (
        <ErrorState title="Couldn't load your patients" description={getErrorMessage(roster.error)} onRetry={() => roster.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={filtered ? "FiSearch" : "FiUsers"}
          title={filtered ? "No matching patients" : "No patients yet"}
          description={filtered ? "Try changing or clearing the filters." : "They'll appear here after a confirmed booking or consultation."}
        />
      ) : (
        <Paper variant="outlined" sx={{ overflow: "hidden", borderRadius: R }}>
          {roster.isFetching && <LinearProgress sx={{ height: 2 }} />}
          <Box sx={{ overflowX: "auto" }}>
            <Table size="small" sx={{ minWidth: 1180, "& td, & th": { py: 0.9 } }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={head}>Patient</TableCell>
                  <TableCell sx={head}>Reg. no.</TableCell>
                  <TableCell sx={head}>Mobile</TableCell>
                  <TableCell sx={head}>Last consultation</TableCell>
                  <TableCell sx={head} align="center">Visits</TableCell>
                  <TableCell sx={head}>Category</TableCell>
                  <TableCell sx={head}>Follow-up</TableCell>
                  <TableCell sx={head}>Status</TableCell>
                  <TableCell sx={head} align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {slice.map((p) => {
                  const id = p.patient.id;
                  const name = p.patient.name ?? "Unnamed";
                  const meta = STATUS_META[p.status] ?? { label: String(p.status), color: "info" as const };
                  const vs = VISIT_STATUS_META[visitOf(id)];
                  const ageGender = [p.patient.age != null ? `${p.patient.age} y` : null, p.patient.gender ? p.patient.gender.charAt(0).toUpperCase() + p.patient.gender.slice(1).toLowerCase() : null].filter(Boolean).join(" · ");
                  return (
                    <TableRow key={id} hover sx={{ "&:hover": { bgcolor: alpha(BLUE, 0.04) } }}>
                      <TableCell>
                        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
                          <Avatar src={p.patient.photoUrl ?? undefined} sx={{ width: 34, height: 34, fontSize: 13, bgcolor: BLUE }}>
                            {getInitials(name)}
                          </Avatar>
                          <Box sx={{ minWidth: 0 }}>
                            <Typography variant="body2" noWrap sx={{ fontWeight: 700, maxWidth: 200 }}>{name}</Typography>
                            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>{ageGender || "—"}</Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{p.patient.regNo ?? "—"}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>{p.patient.phone ?? "—"}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.lastSeenOn ? timelineDate(p.lastSeenOn) : "—"}</Typography>
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>{p.consultationCount}</TableCell>
                      <TableCell sx={{ whiteSpace: "nowrap" }}>
                        <Select<PatientStatus>
                          size="small"
                          value={p.status}
                          disabled={setStatus.isPending}
                          onChange={(e) =>
                            setStatus.mutate(
                              { patientId: id, status: e.target.value as PatientStatus },
                              { onSuccess: () => toast.success("Category updated"), onError: (err) => toast.error(getErrorMessage(err)) },
                            )
                          }
                          renderValue={(v) => (STATUS_META[v] ? <StatusLabel status={v} /> : <Typography variant="body2">{String(v)}</Typography>)}
                          sx={{
                            minWidth: 168,
                            borderRadius: R,
                            "& .MuiOutlinedInput-root, &.MuiOutlinedInput-root": { borderRadius: R },
                            bgcolor: (t) => alpha(t.palette[meta.color].main, 0.08),
                            "& .MuiOutlinedInput-notchedOutline": { borderColor: (t) => alpha(t.palette[meta.color].main, 0.4) },
                          }}
                          aria-label={`Category for ${name}`}
                        >
                          {STATUS_ORDER.map((k) => (
                            <MenuItem key={k} value={k}>
                              <StatusLabel status={k} />
                            </MenuItem>
                          ))}
                        </Select>
                      </TableCell>
                      <TableCell sx={{ minWidth: 140 }}>
                        <FollowUpChip followUp={p.lastBookingId ? fuByBooking.get(p.lastBookingId) : null} size="small" />
                      </TableCell>
                      <TableCell>
                        <Chip size="small" color={vs.color} label={vs.label} sx={{ fontWeight: 600, borderRadius: R }} />
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                        <Stack direction="row" spacing={0.75} sx={{ justifyContent: "flex-end" }}>
                          <Button
                            size="small"
                            variant="outlined"
                            onClick={() => router.push(ROUTES.dashboard.patientTimeline(id))}
                            startIcon={<Icon name="FiEye" size={14} />}
                            sx={{ textTransform: "none", fontWeight: 700, borderRadius: R, color: GREEN, borderColor: GREEN, "&:hover": { borderColor: GREEN, bgcolor: alpha(GREEN, 0.08), boxShadow: `0 3px 8px ${alpha(GREEN, 0.3)}` }, "&.Mui-focusVisible": { outline: `2px solid ${GREEN}`, outlineOffset: 2 } }}
                          >
                            View details
                          </Button>
                          <Button
                            size="small"
                            variant="contained"
                            onClick={() => router.push(ROUTES.dashboard.emrPatient(id, p.lastBookingId))}
                            startIcon={<Icon name="FiFileText" size={14} />}
                            sx={{ textTransform: "none", fontWeight: 700, borderRadius: R, bgcolor: GREEN, "&:hover": { bgcolor: GREEN_DARK, boxShadow: `0 3px 8px ${alpha(GREEN, 0.4)}` }, "&.Mui-focusVisible": { outline: `2px solid ${GREEN_DARK}`, outlineOffset: 2 } }}
                          >
                            Make prescription
                          </Button>
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      )}

      <Pagination count={pages} page={current} onChange={setPage} />
    </Stack>
  );
}
