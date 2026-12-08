import { NextRequest, NextResponse } from "next/server";
import { proxyFitnessJson } from "../../../../../../lib/fitness/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ itemId: string }> },
) {
  const { itemId } = await context.params;
  if (!UUID.test(itemId)) {
    return NextResponse.json(
      { error: { code: "INVALID_ID", message: "Invalid grocery item ID." } },
      { status: 400 },
    );
  }
  return proxyFitnessJson(request, "PATCH", `/grocery-items/${itemId}`);
}
