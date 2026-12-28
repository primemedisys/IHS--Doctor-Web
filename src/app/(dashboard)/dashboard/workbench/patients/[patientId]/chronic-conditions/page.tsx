"use client";

import { useParams } from "next/navigation";
import { ChronicConditionsPage } from "@/features/emr/records";

/** Long-term conditions, recorded separately from diagnoses — the patient comes from the route; the server re-authorises every request. */
export default function Page() {
  const params = useParams<{ patientId: string }>();
  return <ChronicConditionsPage patientId={params?.patientId ?? ""} />;
}
