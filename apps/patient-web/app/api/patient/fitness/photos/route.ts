import type { NextRequest } from "next/server";
import { proxyFitnessPhotoUpload } from "../../../../../lib/fitness/server";

export const POST = (request: NextRequest) => proxyFitnessPhotoUpload(request);
