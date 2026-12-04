import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSiteUrl } from "@/lib/env";
import { safeNextPath } from "@/lib/redirect";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const OTP_TYPES = ["email", "recovery", "signup", "magiclink"] as const;
type OtpType = (typeof OTP_TYPES)[number];

function isOtpType(value: string | null): value is OtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

/**
 * Completa el flujo de autenticación tanto si Supabase devuelve `code` (PKCE)
 * como si el template de correo envía `token_hash` + `type`.
 */
export async function handleAuthRedirect(
  request: NextRequest,
  fallbackError: "callback" | "verify",
) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const next = safeNextPath(searchParams.get("next"), "/");
  const supabase = await getSupabaseServerClient();

  const success = () => NextResponse.redirect(new URL(next, origin));

  if (supabase) {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return success();
    } else if (tokenHash && isOtpType(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      if (!error) return success();
    }
  }

  return NextResponse.redirect(`${getSiteUrl()}/login?error=${fallbackError}`);
}
