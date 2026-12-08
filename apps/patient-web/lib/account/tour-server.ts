import { NextRequest, NextResponse } from "next/server";

import { SESSION_ID_COOKIE, SESSION_TOKEN_COOKIE } from "../onboarding/server";
import { validateMutationOrigin } from "../security/request-origin";

export const TOUR_COOKIE = "swasthyasetu_tour_seen";
const TIMEOUT_MS = 5_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function tourJson(body: unknown, status = 200) {
  const res = NextResponse.json(body, { status });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

function backendOrigin(): string | undefined {
  const configured = process.env.SWASTHYASETU_BACKEND_URL?.trim();
  if (!configured) return undefined;
  try {
    const url = new URL(configured);
    const loopback = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
    if (
      (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      return undefined;
    }
    return url.origin;
  } catch {
    return undefined;
  }
}

async function resolveAuthenticatedPatientId(request: NextRequest): Promise<string | null> {
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const token = request.cookies.get(SESSION_TOKEN_COOKIE)?.value;
  const origin = backendOrigin();
  if (!sessionId || !token || !origin) return null;
  try {
    const res = await fetch(`${origin}/api/v1/accounts/me`, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { patient_id?: unknown };
    if (typeof data?.patient_id === "string" && UUID.test(data.patient_id)) {
      return data.patient_id;
    }
    return null;
  } catch {
    return null;
  }
}

function parseSeenPatientIds(cookieValue: string | undefined): string[] {
  if (!cookieValue) return [];
  return cookieValue
    .split(",")
    .map((id) => id.trim())
    .filter((id) => UUID.test(id));
}

function cookieOptions(hostname?: string) {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "strict" as const,
    maxAge: 60 * 60 * 24 * 365,
    secure:
      process.env.NODE_ENV === "production" && hostname !== "localhost" && hostname !== "127.0.0.1",
  };
}

export async function readTourStatus(request: NextRequest) {
  const patientId = await resolveAuthenticatedPatientId(request);
  if (!patientId) {
    return tourJson({ seen: true, authenticated: false });
  }
  const seenIds = parseSeenPatientIds(request.cookies.get(TOUR_COOKIE)?.value);
  return tourJson({
    seen: seenIds.includes(patientId),
    authenticated: true,
  });
}

export async function markTourCompleted(request: NextRequest) {
  const failure = validateMutationOrigin(request);
  if (failure) {
    return tourJson({ error: { code: failure.code, message: failure.message } }, failure.status);
  }
  const patientId = await resolveAuthenticatedPatientId(request);
  if (!patientId) {
    return tourJson({ seen: true, authenticated: false });
  }
  const existing = parseSeenPatientIds(request.cookies.get(TOUR_COOKIE)?.value).filter(
    (id) => id !== patientId,
  );
  const updated = [patientId, ...existing].slice(0, 16);
  const res = tourJson({ seen: true, authenticated: true });
  res.cookies.set(
    TOUR_COOKIE,
    updated.join(","),
    cookieOptions(request.nextUrl.hostname || undefined),
  );
  return res;
}
