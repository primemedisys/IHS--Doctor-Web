"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { FiFileText, FiSettings } from "react-icons/fi";
import { EmptyState, ErrorState, Loading } from "@/components/feedback";
import { ROUTES } from "@/constants/routes";
import type { PrescriptionStatus } from "@/types/prescription";
import { usePrescriptions } from "../hooks";
import { fmtDate } from "./rx-format";

type Filter = "all" | PrescriptionStatus;

/** Everything the doctor has written, newest first. */
export function PrescriptionHistory() {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isLoading, isError, refetch } = usePrescriptions(
    filter === "all" ? {} : { status: filter },
  );

  return (
    <Stack spacing={3}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Prescriptions
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Written from your appointments. Finalized ones are locked.
          </Typography>
        </Box>
        <Button variant="outlined" startIcon={<FiSettings />} onClick={() => router.push(ROUTES.dashboard.prescriptionTemplates)}>
          Letterheads
        </Button>
      </Stack>

      <Tabs value={filter} onChange={(_e, v) => setFilter(v as Filter)}>
        <Tab value="all" label="All" />
        <Tab value="draft" label="Drafts" />
        <Tab value="finalized" label="Signed" />
      </Tabs>

      {isLoading ? (
        <Loading label="Loading prescriptions…" />
      ) : isError ? (
        <ErrorState onRetry={() => refetch()} />
      ) : !data?.length ? (
        <EmptyState
          icon="FiFileText"
          title="No prescriptions yet"
          description="Open a confirmed appointment and choose “Write prescription”."
        />
      ) : (
        <Stack spacing={1.5}>
          {data.map((rx) => (
            <Card
              key={rx.id}
              variant="outlined"
              sx={(t) => ({
                borderRadius: `${t.tokens.radius.lg}px`,
                borderColor: "#CFE8D8",
                borderLeft: "5px solid #16834A",
                background: "linear-gradient(135deg, #FFFFFF 0%, #EAF7EE 100%)",
                transition: t.transitions.create(["box-shadow", "transform"], { duration: 150 }),
                "&:hover": { transform: "translateY(-2px)", boxShadow: "0 6px 16px rgba(22,131,74,0.2)" },
                "@media (prefers-reduced-motion: reduce)": { transition: "none", "&:hover": { transform: "none" } },
              })}
            >
              <CardContent
                sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap", cursor: "pointer" }}
                onClick={() => router.push(ROUTES.dashboard.prescription(rx.id))}
              >
                <Stack direction="row" spacing={2} sx={{ alignItems: "center", minWidth: 0 }}>
                  <Box sx={{ display: "grid", placeItems: "center", width: 36, height: 36, borderRadius: 2, bgcolor: "#fff", color: "#16834A", border: "1px solid #CFE8D8", flexShrink: 0 }}>
                    <FiFileText />
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontWeight: 700, color: "#12643B" }} noWrap>
                      {rx.patient.name ?? "—"}
                      {rx.rxNumber && (
                        <Typography component="span" variant="body2" color="text.secondary">
                          {" "}
                          · {rx.rxNumber}
                        </Typography>
                      )}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {rx.diagnosis || "No diagnosis recorded"}
                      {rx.clinic ? ` · ${rx.clinic.name}` : ""}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                  {rx.version > 1 && <Chip size="small" variant="outlined" label={`v${rx.version}`} />}
                  {rx.supersededById ? (
                    <Chip size="small" variant="outlined" label="Superseded" />
                  ) : (
                    <Chip
                      size="small"
                      color={rx.status === "finalized" ? "success" : "warning"}
                      label={rx.status === "finalized" ? "Signed" : "Draft"}
                    />
                  )}
                  <Typography variant="caption" color="text.secondary">
                    {fmtDate(rx.finalizedAt ?? rx.createdAt)}
                  </Typography>
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
