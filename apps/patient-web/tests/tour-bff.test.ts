// @vitest-environment node

import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { GET, POST } from "../app/api/account/tour/route";
import { TOUR_COOKIE } from "../lib/account/tour-server";
import { SESSION_ID_COOKIE, SESSION_TOKEN_COOKIE } from "../lib/onboarding/server";

const sessionId = "1f0bb868-b00b-41c6-9335-f9c8b96ce7b1";
const patientId = "2f0bb868-b00b-41c6-9335-f9c8b96ce7b2";
const otherPatientId = "4f0bb868-b00b-41c6-9335-f9c8b96ce7b4";
const bearer = "test-only-account-session-token";

function makeReq(path: string, init: RequestInit & { cookie?: string } = {}) {
  const headers = new Headers(init.headers);
  if (init.cookie) headers.set("cookie", init.cookie);
  const requestInit: { headers: Headers; method?: string } = { headers };
  if (init.method) requestInit.method = init.method;
  return new NextRequest(`http://localhost:3000${path}`, requestInit);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("account onboarding tour BFF", () => {
  it("reports seen=false on first login and persists per-patient HttpOnly cookie on POST", async () => {
    vi.stubEnv("SWASTHYASETU_BACKEND_URL", "http://127.0.0.1:8000");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () =>
        Response.json({
          patient_id: patientId,
          display_name: "Asha Demo",
          profile_complete: true,
        }),
      ),
    );

    const authCookie = `${SESSION_ID_COOKIE}=${sessionId}; ${SESSION_TOKEN_COOKIE}=${bearer}`;
    const first = await GET(makeReq("/api/account/tour", { cookie: authCookie }));
    expect(await first.json()).toEqual({ seen: false, authenticated: true });

    const crossOrigin = await POST(
      makeReq("/api/account/tour", {
        method: "POST",
        cookie: authCookie,
        headers: { origin: "https://attacker.invalid" },
      }),
    );
    expect(crossOrigin.status).toBe(403);

    const save = await POST(
      makeReq("/api/account/tour", {
        method: "POST",
        cookie: `${authCookie}; ${TOUR_COOKIE}=${otherPatientId}`,
        headers: { origin: "http://localhost:3000" },
      }),
    );
    expect(save.status).toBe(200);
    expect(await save.json()).toEqual({ seen: true, authenticated: true });
    const setCookie = save.headers.getSetCookie().join(";");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=strict");
    expect(setCookie).toContain(patientId);
    expect(setCookie).toContain(otherPatientId);

    const after = await GET(
      makeReq("/api/account/tour", {
        cookie: `${authCookie}; ${TOUR_COOKIE}=${patientId},${otherPatientId}`,
      }),
    );
    expect(await after.json()).toEqual({ seen: true, authenticated: true });
  });
});
