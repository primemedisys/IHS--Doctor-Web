import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { Metadata } from "next";
import { AccountRecovery } from "@/features/auth";

export const metadata: Metadata = { title: "Account Recovery" };

export default async function AccountRecoveryPage({
  searchParams,
}: {
  searchParams: Promise<{ reference?: string }>;
}) {
  const { reference } = await searchParams;

  return (
    <Stack spacing={3}>
      <Stack spacing={0.5}>
        <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
          Admin Assistance
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Can&apos;t receive the email code? Ask an administrator to verify your identity.
        </Typography>
      </Stack>
      <AccountRecovery initialReference={reference ?? ""} />
    </Stack>
  );
}
