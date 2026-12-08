import type { NextRequest } from "next/server";
import { proxySymptomCheckerJson } from "../../../../../lib/symptom-checker/server";

export const GET = (request: NextRequest) =>
  proxySymptomCheckerJson(request, "GET", "/ayurvedic-upchar", { forwardQuery: true });
