"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import NextLink from "next/link";
import { useForm } from "react-hook-form";
import { FormContainer } from "@/components/forms/FormContainer";
import { ROUTES } from "@/constants/routes";
import { PasswordFields } from "./PasswordFields";
import { useResetPassword } from "../hooks/useResetPassword";
import { resetPasswordSchema, type ResetPasswordInput } from "../schemas";

/**
 * Sets a new password using the single-use token from the emailed link.
 * On success the backend also revokes every existing session for the account.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const reset = useResetPassword();

  const methods = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token, password: "", confirmPassword: "" },
  });

  if (!token) {
    return (
      <Stack spacing={2.5}>
        <Alert severity="error" variant="outlined">
          This reset link is missing its token. Open the link from your email again, or
          request a new one.
        </Alert>
        <Button component={NextLink} href={ROUTES.auth.forgotPassword} size="large" variant="contained" fullWidth>
          Request a new link
        </Button>
      </Stack>
    );
  }

  return (
    <FormContainer methods={methods} onSubmit={(values) => reset.mutate(values)}>
      <Stack spacing={2.5}>
        <PasswordFields />

        <Button type="submit" size="large" variant="contained" loading={reset.isPending} fullWidth>
          Set new password
        </Button>

        <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
          Link expired?{" "}
          <Link component={NextLink} href={ROUTES.auth.forgotPassword}>
            Request a new one
          </Link>
        </Typography>
      </Stack>
    </FormContainer>
  );
}
