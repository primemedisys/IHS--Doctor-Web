"use client";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { FiEye, FiEyeOff } from "react-icons/fi";
import { RHFTextField } from "@/components/forms/RHFTextField";

type Fields = { password: string; confirmPassword: string };

/** A hint only — the backend enforces the actual password policy. */
function strength(value: string): { score: number; label: string; color: "error" | "warning" | "success" } {
  const score = [
    value.length >= 8,
    value.length >= 12,
    /[a-z]/.test(value) && /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  if (score <= 2) return { score, label: "Weak", color: "error" };
  if (score === 3) return { score, label: "Fair", color: "warning" };
  return { score, label: "Strong", color: "success" };
}

/** New password + confirmation, with a visibility toggle and strength meter. */
export function PasswordFields() {
  const [show, setShow] = useState(false);
  const { control } = useFormContext<Fields>();
  const value = useWatch({ control, name: "password" }) ?? "";
  const meter = strength(value);

  const toggle = {
    input: {
      endAdornment: (
        <InputAdornment position="end">
          <IconButton aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)} edge="end">
            {show ? <FiEyeOff /> : <FiEye />}
          </IconButton>
        </InputAdornment>
      ),
    },
  };

  return (
    <Stack spacing={2}>
      <Box>
        <RHFTextField<Fields>
          name="password"
          label="New password"
          type={show ? "text" : "password"}
          autoComplete="new-password"
          helperText="At least 8 characters, with an uppercase letter and a number."
          autoFocus
          fullWidth
          slotProps={toggle}
        />
        {value && (
          <Box sx={{ mt: 1 }} aria-live="polite">
            <LinearProgress
              variant="determinate"
              value={(meter.score / 5) * 100}
              color={meter.color}
              aria-label="Password strength"
              sx={{ height: 6, borderRadius: 3 }}
            />
            <Typography variant="caption" color="text.secondary">
              Password strength: {meter.label}
            </Typography>
          </Box>
        )}
      </Box>
      <RHFTextField<Fields>
        name="confirmPassword"
        label="Confirm new password"
        type={show ? "text" : "password"}
        autoComplete="new-password"
        fullWidth
        slotProps={toggle}
      />
    </Stack>
  );
}
