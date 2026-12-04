import type { NextRequest } from "next/server";
import { handleAuthRedirect } from "@/lib/auth-callback";

/** Verificación de correo y recuperación (token_hash o code). */
export async function GET(request: NextRequest) {
  return handleAuthRedirect(request, "verify");
}
