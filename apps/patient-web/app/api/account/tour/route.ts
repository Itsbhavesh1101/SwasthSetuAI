import type { NextRequest } from "next/server";

import { markTourCompleted, readTourStatus } from "../../../../lib/account/tour-server";

export async function GET(request: NextRequest) {
  return readTourStatus(request);
}

export async function POST(request: NextRequest) {
  return markTourCompleted(request);
}
