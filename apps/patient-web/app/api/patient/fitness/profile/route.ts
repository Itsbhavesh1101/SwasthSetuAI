import type { NextRequest } from "next/server";
import { proxyFitnessJson } from "../../../../../lib/fitness/server";

export const PATCH = (request: NextRequest) => proxyFitnessJson(request, "PATCH", "/profile");
