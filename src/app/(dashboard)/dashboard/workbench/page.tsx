import type { Metadata } from "next";
import { PatientPortal } from "@/features/emr";

export const metadata: Metadata = { title: "Patient Portal" };

/** Patient Portal: My Patients / Other Patients, with search and filters. */
export default function WorkbenchPage() {
  return <PatientPortal />;
}
