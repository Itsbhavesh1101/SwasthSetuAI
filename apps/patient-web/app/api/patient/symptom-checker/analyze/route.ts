import type { NextRequest } from "next/server";
import { proxySymptomCheckerJson } from "../../../../../lib/symptom-checker/server";

export const POST = (request: NextRequest) => proxySymptomCheckerJson(request, "POST", "/analyze");
