import type { NextRequest } from "next/server";

import { deleteAccount } from "../../../../lib/account/server";

export async function POST(request: NextRequest) {
  return deleteAccount(request);
}
