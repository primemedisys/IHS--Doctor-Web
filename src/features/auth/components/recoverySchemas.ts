import { z } from "zod";

/** Matches the portal's signup policy; the backend enforces its own as well. */
const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(/[A-Z]/, "Include at least one uppercase letter")
  .regex(/\d/, "Include at least one number");

export const emailOnlySchema = z.object({
  email: z.string().trim().min(1, "Email is required").email("Enter a valid email address"),
});

export const passwordPairSchema = z
  .object({ password: newPassword, confirmPassword: z.string().min(1, "Confirm your password") })
  .refine((v) => v.password === v.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

export const recoveryRequestSchema = z.object({
  email: emailOnlySchema.shape.email,
  fullName: z.string().trim().min(2, "Enter your full name").max(150),
  mobile: z
    .string()
    .trim()
    .refine((v) => /^(\+?91|0)?[6-9]\d{9}$/.test(v.replace(/[\s\-().]/g, "")), "Enter your 10-digit mobile number"),
  reason: z.string().trim().min(10, "Tell us a little more (at least 10 characters)").max(1000),
  additionalInfo: z.string().trim().max(1000).optional(),
});

export const statusLookupSchema = z.object({
  reference: z.string().trim().regex(/^PR-[0-9A-Za-z]{16}$/, "Enter the reference number, starting with PR-"),
});

export const redeemSchema = z.object({
  email: emailOnlySchema.shape.email,
  code: z.string().trim().min(16, "Enter the full recovery code").max(30),
});
