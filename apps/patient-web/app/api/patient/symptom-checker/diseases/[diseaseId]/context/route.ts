import { NextRequest, NextResponse } from "next/server";
import { proxySymptomCheckerJson } from "../../../../../../../lib/symptom-checker/server";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ diseaseId: string }> },
) {
  const { diseaseId } = await context.params;
  if (!/^\d{1,6}$/.test(diseaseId)) {
    return NextResponse.json(
      { error: { code: "INVALID_ID", message: "Invalid disease identifier." } },
      { status: 400 },
    );
  }
  return proxySymptomCheckerJson(request, "GET", `/diseases/${diseaseId}/context`, {
    forwardQuery: true,
  });
}
