"use client";

import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { API_ENDPOINTS } from "@/constants/api";
import { emrKeys } from "@/features/emr/hooks";
import { api, requestData } from "@/services/api";
import type { ApiResponse } from "@/types/common";
import type {
  AllergyCatalogItem,
  AllergyCheckLine,
  AllergyCheckResult,
  AllergyRecord,
  DoctorAllergyAdd,
  DoctorAllergyReview,
  PatientAllergyOverview,
} from "@/types/allergy";

const E = API_ENDPOINTS.doctor.allergies;

export const allergyService = {
  overview: (patientId: string) =>
    requestData<PatientAllergyOverview>(api.get<ApiResponse<PatientAllergyOverview>>(E.patient(patientId))),
  catalog: (q: string) =>
    requestData<{ items: AllergyCatalogItem[] }>(
      api.get<ApiResponse<{ items: AllergyCatalogItem[] }>>(E.catalog, { params: { q, pageSize: 20 } }),
    ),
  add: (patientId: string, body: DoctorAllergyAdd) =>
    requestData<AllergyRecord>(api.post<ApiResponse<AllergyRecord>>(E.patient(patientId), body)),
  review: (patientId: string, recordId: string, body: DoctorAllergyReview) =>
    requestData<AllergyRecord>(api.patch<ApiResponse<AllergyRecord>>(E.record(patientId, recordId), body)),
  check: (prescriptionId: string, items: AllergyCheckLine[]) =>
    requestData<AllergyCheckResult>(
      api.post<ApiResponse<AllergyCheckResult>>(E.check(prescriptionId), { items }),
    ),
};

/** The doctor site has no push channel: alerts re-read on a short interval and on focus. */
const REFRESH_MS = 30_000;

/**
 * The patient's current and past allergies. Lives under the EMR patient key, so
 * any EMR write (or an allergy change) refreshes it with the rest of the record.
 */
export function usePatientAllergies(patientId: string | null | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...emrKeys.patient(patientId ?? ""), "allergies"] as const,
    queryFn: () => allergyService.overview(patientId!),
    enabled: Boolean(patientId),
    staleTime: 10_000,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });

  // A change made elsewhere (the patient, another doctor) also refreshes the
  // patient header, record strip and timeline that show the same allergies.
  const data = query.data;
  const signature = data
    ? `${data.noKnownAllergies}|${data.records.map((r) => `${r.id}:${r.updatedAt}:${r.recordStatus}`).join(",")}`
    : null;
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (!patientId || signature == null) return;
    const key = `${patientId}|${signature}`;
    if (seen.current && seen.current !== key && seen.current.startsWith(`${patientId}|`)) {
      void qc.invalidateQueries({
        queryKey: emrKeys.patient(patientId),
        predicate: (q) => !q.queryKey.includes("allergies"),
      });
    }
    seen.current = key;
  }, [patientId, signature, qc]);

  return query;
}

export function useAllergyCatalog(q: string, enabled: boolean) {
  return useQuery({
    queryKey: ["doctor", "allergy-catalog", q] as const,
    queryFn: () => allergyService.catalog(q),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });
}

function useRefreshPatient(patientId: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: emrKeys.patient(patientId) });
    void qc.invalidateQueries({ queryKey: ["doctor", "allergy-check"] });
  };
}

export function useAddAllergy(patientId: string) {
  const refresh = useRefreshPatient(patientId);
  return useMutation({ mutationFn: (body: DoctorAllergyAdd) => allergyService.add(patientId, body), onSuccess: refresh });
}

export function useReviewAllergy(patientId: string) {
  const refresh = useRefreshPatient(patientId);
  return useMutation({
    mutationFn: (v: { recordId: string; body: DoctorAllergyReview }) => allergyService.review(patientId, v.recordId, v.body),
    onSuccess: refresh,
  });
}

/** The lines worth checking, in order — the server's `itemIndex` refers to this list. */
export const checkLines = (items: AllergyCheckLine[]): AllergyCheckLine[] =>
  items.map((i) => ({
    medicineName: i.medicineName,
    medicineId: i.medicineId ?? null,
    medicineMasterId: i.medicineMasterId ?? null,
  }));

/** `value` once it has stopped changing for `ms` — typing must not fire a check per keystroke. */
function useSettled(value: string, ms: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/**
 * Allergy warnings for a draft's medicine lines. Re-run whenever the picked
 * medicines change and on an interval, so a new allergy reaches an open draft.
 * `lines` are the ones the returned `itemIndex` values refer to, and `pending`
 * is true while the result does not yet cover the current lines.
 */
export function useAllergyCheck(prescriptionId: string, items: AllergyCheckLine[], enabled = true) {
  const current = JSON.stringify(checkLines(items));
  const settled = useSettled(current, 400);
  const query = useQuery({
    queryKey: ["doctor", "allergy-check", prescriptionId, settled] as const,
    queryFn: async () => ({
      lines: JSON.parse(settled) as AllergyCheckLine[],
      result: await allergyService.check(prescriptionId, JSON.parse(settled) as AllergyCheckLine[]),
    }),
    enabled: enabled && Boolean(prescriptionId),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const lines = query.data?.lines ?? [];
  return {
    data: query.data?.result,
    lines,
    pending: enabled && !query.isError && (current !== settled || query.isPlaceholderData || !query.data),
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  };
}
