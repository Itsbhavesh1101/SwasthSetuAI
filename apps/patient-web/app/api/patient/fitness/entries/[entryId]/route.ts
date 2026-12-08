import { NextRequest, NextResponse } from "next/server";
import { proxyFitnessJson } from "../../../../../../lib/fitness/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function badId() {
  return NextResponse.json(
    { error: { code: "INVALID_ID", message: "Invalid fitness entry ID." } },
    { status: 400 },
  );
}

export async function GET(request: NextRequest, context: { params: Promise<{ entryId: string }> }) {
  const { entryId } = await context.params;
  if (!UUID.test(entryId)) return badId();
  return proxyFitnessJson(request, "GET", `/entries/${entryId}`);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ entryId: string }> },
) {
  const { entryId } = await context.params;
  if (!UUID.test(entryId)) return badId();
  return proxyFitnessJson(request, "PATCH", `/entries/${entryId}`);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ entryId: string }> },
) {
  const { entryId } = await context.params;
  if (!UUID.test(entryId)) return badId();
  return proxyFitnessJson(request, "DELETE", `/entries/${entryId}`);
}
