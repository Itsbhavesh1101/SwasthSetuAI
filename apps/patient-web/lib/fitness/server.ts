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

async function authenticateContext(request: NextRequest, isMutation: boolean) {
  if (isMutation) {
    const originCheck = validateMutationOrigin(request);
    if (originCheck) {
      return {
        error: jsonResponse(
          { error: { code: originCheck.code, message: originCheck.message } },
          originCheck.status,
        ),
      };
    }
  }
  const auth = credentials(request);
  if (!auth) {
    return { error: jsonResponse({ state: "ANONYMOUS" }, 401) };
  }
  const origin = backendOrigin();
  if (!origin) {
    return {
      error: jsonResponse(
        { error: { code: "FITNESS_UNAVAILABLE", message: "Backend unavailable." } },
        503,
      ),
    };
  }
  const patientId = await resolvePatientId(origin, auth.token);
  if (patientId === null) {
    return { error: jsonResponse({ state: "ANONYMOUS" }, 401) };
  }
  if (!patientId) {
    return {
      error: jsonResponse(
        { error: { code: "FITNESS_UNAVAILABLE", message: "Could not verify account." } },
        502,
      ),
    };
  }
  return { origin, token: auth.token, patientId };
}

export async function proxyFitnessJson(
  request: NextRequest,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  suffix: string,
  options?: { body?: unknown; forwardQuery?: boolean },
) {
  const ctx = await authenticateContext(request, method !== "GET");
  if ("error" in ctx) return ctx.error;

  const query = options?.forwardQuery ? request.nextUrl.search : "";
  const url = `${ctx.origin}/api/v1/patients/${ctx.patientId}/fitness${suffix}${query}`;

  let requestBody: string | undefined;
  if (method === "POST" || method === "PATCH") {
    if (options && "body" in options) {
      requestBody = JSON.stringify(options.body);
    } else {
      const raw = await request.text();
      requestBody = raw || undefined;
    }
  }

  try {
    const upstream = await fetch(url, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${ctx.token}`,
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
      { error: { code: "FITNESS_UPSTREAM_ERROR", message: "Fitness service unavailable." } },
      502,
    );
  }
}

export async function proxyFitnessPhotoUpload(request: NextRequest) {
  const ctx = await authenticateContext(request, true);
  if ("error" in ctx) return ctx.error;

  try {
    const incoming = await request.formData();
    const file = incoming.get("file");
    if (!(file instanceof File)) {
      return jsonResponse(
        { error: { code: "INVALID_UPLOAD", message: "A single image file is required." } },
        400,
      );
    }
    const outgoing = new FormData();
    outgoing.append("file", file, file.name);
    const upstream = await fetch(`${ctx.origin}/api/v1/patients/${ctx.patientId}/fitness/photos`, {
      method: "POST",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${ctx.token}`,
      },
      body: outgoing,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const payload = await upstream.json().catch(() => ({}));
    return jsonResponse(payload, upstream.status);
  } catch {
    return jsonResponse(
      { error: { code: "UPLOAD_FAILED", message: "Could not upload meal photo." } },
      502,
    );
  }
}

export async function proxyFitnessPhotoRead(request: NextRequest, photoId: string) {
  if (!UUID.test(photoId)) {
    return jsonResponse({ error: { code: "INVALID_ID", message: "Invalid photo ID." } }, 400);
  }
  const ctx = await authenticateContext(request, false);
  if ("error" in ctx) return ctx.error;

  try {
    const upstream = await fetch(
      `${ctx.origin}/api/v1/patients/${ctx.patientId}/fitness/photos/${photoId}`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Authorization: `Bearer ${ctx.token}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!upstream.ok) {
      return new NextResponse(null, { status: upstream.status });
    }
    const bytes = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
