import type { NextRequest } from "next/server";
import { proxyFitnessPhotoRead } from "../../../../../../lib/fitness/server";

export async function GET(request: NextRequest, context: { params: Promise<{ photoId: string }> }) {
  const { photoId } = await context.params;
  return proxyFitnessPhotoRead(request, photoId);
}
