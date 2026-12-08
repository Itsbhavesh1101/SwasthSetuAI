import type { NextRequest } from "next/server";
import { proxyFitnessJson } from "../../../../../lib/fitness/server";

export const GET = (request: NextRequest) =>
  proxyFitnessJson(request, "GET", "/entries", { forwardQuery: true });

export const POST = (request: NextRequest) => proxyFitnessJson(request, "POST", "/entries");
