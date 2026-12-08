import type { NextRequest } from "next/server";
import { proxyFitnessJson } from "../../../../../lib/fitness/server";

export const GET = (request: NextRequest) =>
  proxyFitnessJson(request, "GET", "/overview", { forwardQuery: true });
