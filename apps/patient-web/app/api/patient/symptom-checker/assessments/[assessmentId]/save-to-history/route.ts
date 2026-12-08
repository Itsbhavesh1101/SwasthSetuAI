import { NextRequest, NextResponse } from "next/server";
import { proxySymptomCheckerJson } from "../../../../../../../lib/symptom-checker/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ assessmentId: string }> },
) {
  const { assessmentId } = await context.params;
  if (!UUID.test(assessmentId)) {
    return NextResponse.json(
      { error: { code: "INVALID_ID", message: "Invalid assessment ID." } },
      { status: 400 },
    );
  }
  return proxySymptomCheckerJson(request, "POST", `/assessments/${assessmentId}/save-to-history`);
}
