import type { NextRequest } from "next/server";
import { proxyFitnessJson } from "../../../../../../lib/fitness/server";

export const POST = (request: NextRequest) =>
  proxyFitnessJson(request, "POST", "/snap/estimate-item");
