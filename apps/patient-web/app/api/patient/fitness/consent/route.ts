import type { NextRequest } from "next/server";
import { proxyFitnessJson } from "../../../../../lib/fitness/server";

export const POST = (request: NextRequest) => proxyFitnessJson(request, "POST", "/privacy-consent");
export const DELETE = (request: NextRequest) =>
  proxyFitnessJson(request, "DELETE", "/privacy-consent");
