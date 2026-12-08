import { NextRequest, NextResponse } from "next/server";
import { proxyFitnessJson } from "../../../../../../../../../lib/fitness/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ planId: string; mealId: string }> },
) {
  const { planId, mealId } = await context.params;
  if (!UUID.test(planId) || !UUID.test(mealId)) {
    return NextResponse.json(
      { error: { code: "INVALID_ID", message: "Invalid meal plan or meal ID." } },
      { status: 400 },
    );
  }
  return proxyFitnessJson(request, "POST", `/meal-plans/${planId}/meals/${mealId}/log`);
}
