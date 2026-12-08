import { NextRequest, NextResponse } from "next/server";

import { SESSION_ID_COOKIE, SESSION_TOKEN_COOKIE } from "../onboarding/server";
import { validateMutationOrigin } from "../security/request-origin";

const TIMEOUT_MS = 20_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function jsonResponse(body: unknown, status = 200) {
  const result = NextResponse.json(body, { status });
  result.headers.set("Cache-Control", "no-store");
  return result;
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

function credentials(request: NextRequest) {
  const sessionId = request.cookies.get(SESSION_ID_COOKIE)?.value;
  const token = request.cookies.get(SESSION_TOKEN_COOKIE)?.value;
  return sessionId && UUID.test(sessionId) && token ? { token } : undefined;
}

async function resolvePatientId(origin: string, token: string): Promise<string | null | undefined> {
  try {
    const res = await fetch(`${origin}/api/v1/accounts/me`, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
    });
    if (res.status === 401) return null;
    if (!res.ok) return undefined;
    const data = (await res.json()) as { patient_id?: unknown };
    return typeof data.patient_id === "string" && UUID.test(data.patient_id)
      ? data.patient_id
      : undefined;
  } catch {
    return undefined;
  }
}

export async function proxySymptomCheckerJson(
  request: NextRequest,
  method: "GET" | "POST" | "DELETE",
  suffix: string,
  options?: { forwardQuery?: boolean },
) {
  if (method !== "GET") {
    const originCheck = validateMutationOrigin(request);
    if (originCheck) {
      return jsonResponse(
        { error: { code: originCheck.code, message: originCheck.message } },
        originCheck.status,
      );
    }
  }

  const auth = credentials(request);
  if (!auth) {
    return jsonResponse({ state: "ANONYMOUS" }, 401);
  }

  const origin = backendOrigin();
  if (!origin) {
    return jsonResponse(
      { error: { code: "SYMPTOM_CHECKER_UNAVAILABLE", message: "Backend unavailable." } },
      503,
    );
  }

  const patientId = await resolvePatientId(origin, auth.token);
  if (patientId === null) {
    return jsonResponse({ state: "ANONYMOUS" }, 401);
  }
  if (!patientId) {
    return jsonResponse(
      { error: { code: "SYMPTOM_CHECKER_UNAVAILABLE", message: "Could not verify account." } },
      502,
    );
  }

  const query = options?.forwardQuery ? request.nextUrl.search : "";
  const url = `${origin}/api/v1/patients/${patientId}/symptom-checker${suffix}${query}`;

  let requestBody: string | undefined;
  if (method === "POST") {
    const raw = await request.text();
    requestBody = raw || undefined;
  }

  try {
    const upstream = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${auth.token}`,
        ...(requestBody ? { "Content-Type": "application/json" } : {}),
      },
      ...(requestBody ? { body: requestBody } : {}),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (upstream.status === 204) {
      const empty = new NextResponse(null, { status: 204 });
      empty.headers.set("Cache-Control", "no-store");
      return empty;
    }

    const payload = await upstream.json().catch(() => ({}));
    return jsonResponse(payload, upstream.status);
  } catch {
    return jsonResponse(
      {
        error: { code: "SYMPTOM_CHECKER_UPSTREAM_ERROR", message: "Symptom service unavailable." },
      },
      502,
    );
  }
}
