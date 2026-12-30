"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useMutation, useQuery } from "@tanstack/react-query";
import NextLink from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { FormContainer } from "@/components/forms/FormContainer";
import { RHFTextField } from "@/components/forms/RHFTextField";
import { ROUTES } from "@/constants/routes";
import { api } from "@/services/api";
import { getErrorMessage as message } from "@/utils/error";
import { PasswordFields } from "./PasswordFields";
import { passwordPairSchema, recoveryRequestSchema, redeemSchema, statusLookupSchema } from "./recoverySchemas";

type Status = "pending" | "under_review" | "approved" | "rejected" | "expired" | "completed";
type RequestView = { reference: string; status: Status; submittedAt: string };
type RequestInput = z.infer<typeof recoveryRequestSchema>;
type LookupInput = z.infer<typeof statusLookupSchema>;
type RedeemInput = z.infer<typeof redeemSchema>;
type PasswordInput = z.infer<typeof passwordPairSchema>;

const STATUS: Record<Status, { label: string; color: "default" | "info" | "success" | "error" | "warning"; text: string }> = {
  pending: { label: "Pending", color: "warning", text: "Your request is awaiting administrator verification." },
  under_review: { label: "Under Review", color: "info", text: "An administrator is verifying your identity." },
  approved: {
    label: "Approved",
    color: "success",
    text: "Enter the one-time recovery code you received to choose a new password.",
  },
  rejected: {
    label: "Rejected",
    color: "error",
    text: "We could not verify this request, so your password has not been changed. Contact support if you still need help.",
  },
  expired: { label: "Expired", color: "default", text: "This request has expired. You can submit a new one." },
  completed: { label: "Completed", color: "success", text: "Your password was reset. You can sign in now." },
};

/** Admin-assisted recovery: submit a request, follow it, and redeem the approval code. */
export function AccountRecovery({ initialReference = "" }: { initialReference?: string }) {
  const [mode, setMode] = useState<"request" | "status">(initialReference ? "status" : "request");
  const [reference, setReference] = useState(initialReference.toUpperCase());
  const [submitted, setSubmitted] = useState(false);

  const show = (ref: string) => {
    setReference(ref);
    setMode("status");
    // Keep the reference in the address bar so a reload doesn't lose it.
    window.history.replaceState(null, "", `?reference=${encodeURIComponent(ref)}`);
  };

  return (
    <Stack spacing={2.5}>
      <ToggleButtonGroup
        exclusive
        fullWidth
        size="small"
        color="primary"
        value={mode}
        onChange={(_, v) => v && setMode(v)}
        aria-label="Admin assistance"
      >
        <ToggleButton value="request">New request</ToggleButton>
        <ToggleButton value="status">Check status</ToggleButton>
      </ToggleButtonGroup>

      {mode === "request" ? (
        <RequestForm
          onSubmitted={(ref) => {
            setSubmitted(true);
            show(ref);
          }}
        />
      ) : (
        <StatusPanel key={reference} reference={reference} justSubmitted={submitted} onLookup={show} />
      )}

      <Typography variant="body2" color="text.secondary" sx={{ textAlign: "center" }}>
        <Link component={NextLink} href="/forgot-password">
          Reset with an email code instead
        </Link>
        {" · "}
        <Link component={NextLink} href={ROUTES.auth.login}>
          Back to Login
        </Link>
      </Typography>
    </Stack>
  );
}

function RequestForm({ onSubmitted }: { onSubmitted: (reference: string) => void }) {
  const methods = useForm<RequestInput>({
    resolver: zodResolver(recoveryRequestSchema),
    defaultValues: { email: "", fullName: "", mobile: "", reason: "", additionalInfo: "" },
  });
  const submit = useMutation({
    mutationFn: async (values: RequestInput) => {
      const { data } = await api.post("/auth/recovery-request", { ...values, accountType: "doctor" });
      return data.data as RequestView;
    },
    onSuccess: (result) => onSubmitted(result.reference),
  });

  return (
    <FormContainer methods={methods} onSubmit={(v) => submit.mutate(v)}>
      <Stack spacing={2}>
        {submit.isError && (
          <Alert severity="error" variant="outlined">
            {message(submit.error)}
          </Alert>
        )}
        <Typography variant="body2" color="text.secondary">
          Account type: <strong>Doctor</strong>. An administrator will verify your identity before anything changes.
        </Typography>
        <RHFTextField<RequestInput> name="email" label="Registered email" type="email" autoComplete="email" fullWidth />
        <RHFTextField<RequestInput> name="fullName" label="Full name on the account" autoComplete="name" fullWidth />
        <RHFTextField<RequestInput> name="mobile" label="Registered mobile number" type="tel" autoComplete="tel" fullWidth />
        <RHFTextField<RequestInput> name="reason" label="Reason for recovery" multiline minRows={3} fullWidth />
        <RHFTextField<RequestInput>
          name="additionalInfo"
          label="Additional information (optional)"
          multiline
          minRows={2}
          fullWidth
        />
        <Button type="submit" size="large" variant="contained" loading={submit.isPending} fullWidth>
          Submit request
        </Button>
      </Stack>
    </FormContainer>
  );
}

function StatusPanel({
  reference,
  justSubmitted,
  onLookup,
}: {
  reference: string;
  justSubmitted: boolean;
  onLookup: (reference: string) => void;
}) {
  const [resetToken, setResetToken] = useState("");
  const [done, setDone] = useState(false);

  const lookup = useForm<LookupInput>({ resolver: zodResolver(statusLookupSchema), defaultValues: { reference } });
  const redeemForm = useForm<RedeemInput>({ resolver: zodResolver(redeemSchema), defaultValues: { email: "", code: "" } });
  const passwordForm = useForm<PasswordInput>({
    resolver: zodResolver(passwordPairSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const status = useQuery({
    queryKey: ["recovery-status", reference],
    queryFn: async () => {
      const { data } = await api.get(`/auth/recovery-request/status/${encodeURIComponent(reference)}`);
      return data.data as RequestView;
    },
    enabled: Boolean(reference),
    retry: false,
  });

  const redeem = useMutation({
    mutationFn: async (values: RedeemInput) => {
      const { data } = await api.post("/auth/recovery-request/redeem", { ...values, reference });
      return data.data.resetToken as string;
    },
    onSuccess: setResetToken,
  });

  const reset = useMutation({
    mutationFn: (password: string) =>
      api.post("/auth/reset-password", { token: resetToken, password, audience: "doctor" }),
    onSuccess: () => setDone(true),
    onError: (error) => passwordForm.setError("password", { message: message(error) }),
  });

  if (done) {
    return (
      <Stack spacing={2}>
        <Alert severity="success" variant="outlined">
          Your password has been updated. For your security, you&apos;ve been signed out on every device.
        </Alert>
        <Button component={NextLink} href={ROUTES.auth.login} variant="contained" size="large" fullWidth>
          Sign in with your new password
        </Button>
      </Stack>
    );
  }

  const view = status.data ? STATUS[status.data.status] : null;

  return (
    <Stack spacing={2}>
      <FormContainer methods={lookup} onSubmit={(v) => onLookup(v.reference.toUpperCase())}>
        <Stack spacing={1.5}>
          <RHFTextField<LookupInput> name="reference" label="Reference number" fullWidth />
          <Button type="submit" variant="outlined" loading={status.isFetching} fullWidth>
            Check status
          </Button>
        </Stack>
      </FormContainer>

      {status.isError && (
        <Alert severity="error" variant="outlined">
          {message(status.error)}
        </Alert>
      )}

      {status.data && view && (
        <Stack spacing={1.5} aria-live="polite">
          {justSubmitted && status.data.status === "pending" && (
            <Alert severity="success" variant="outlined">
              Your password recovery request has been submitted successfully. It is awaiting administrator verification.
              Save your reference number.
            </Alert>
          )}
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography sx={{ fontWeight: 700, wordBreak: "break-all" }}>{status.data.reference}</Typography>
            <Chip label={view.label} color={view.color} size="small" />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {view.text}
          </Typography>
        </Stack>
      )}

      {status.data?.status === "approved" && !resetToken && (
        <FormContainer methods={redeemForm} onSubmit={(v) => redeem.mutate(v)}>
          <Stack spacing={2}>
            {redeem.isError && (
              <Alert severity="error" variant="outlined">
                {message(redeem.error)}
              </Alert>
            )}
            <RHFTextField<RedeemInput> name="email" label="Registered email" type="email" autoComplete="email" fullWidth />
            <RHFTextField<RedeemInput> name="code" label="Recovery code" autoComplete="one-time-code" fullWidth />
            <Button type="submit" size="large" variant="contained" loading={redeem.isPending} fullWidth>
              Continue
            </Button>
          </Stack>
        </FormContainer>
      )}

      {resetToken && (
        <FormContainer methods={passwordForm} onSubmit={(v) => reset.mutate(v.password)}>
          <Stack spacing={2}>
            <PasswordFields />
            <Button type="submit" size="large" variant="contained" loading={reset.isPending} fullWidth>
              Update password
            </Button>
          </Stack>
        </FormContainer>
      )}
    </Stack>
  );
}
