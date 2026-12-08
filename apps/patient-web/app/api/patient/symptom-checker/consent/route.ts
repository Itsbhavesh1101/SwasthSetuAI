import type { NextRequest } from "next/server";
import { proxySymptomCheckerJson } from "../../../../../lib/symptom-checker/server";

export const GET = (request: NextRequest) =>
  proxySymptomCheckerJson(request, "GET", "/privacy-consent");

export const POST = (request: NextRequest) =>
  proxySymptomCheckerJson(request, "POST", "/privacy-consent");

export const DELETE = (request: NextRequest) =>
  proxySymptomCheckerJson(request, "DELETE", "/privacy-consent");
