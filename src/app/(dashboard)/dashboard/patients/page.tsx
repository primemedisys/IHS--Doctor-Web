import { redirect } from "next/navigation";
import { ROUTES } from "@/constants/routes";

/** My Patients now lives inside the Patient Portal. */
export default function MyPatientsPage() {
  redirect(ROUTES.dashboard.workbench);
}
