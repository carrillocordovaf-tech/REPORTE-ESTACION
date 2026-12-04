import { afterEach, describe, expect, it, vi } from "vitest";
import { getSupabasePublicConfig, isSupabaseConfigured } from "@/lib/env";

const URL = "https://wihimcoqowhmmrdaxmwb.supabase.co";
const PUBLISHABLE = "sb_publishable_abcDEF123_ghiJKL456";
const LEGACY_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.c2lnbmF0dXJl";

function clearEnv() {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", undefined);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", undefined);
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("configuración pública de Supabase", () => {
  it("acepta la clave publishable nueva", () => {
    clearEnv();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE);

    expect(getSupabasePublicConfig()).toEqual({ url: URL, key: PUBLISHABLE });
    expect(isSupabaseConfigured()).toBe(true);
  });

  it("acepta la clave anon JWT legada como alternativa", () => {
    clearEnv();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", LEGACY_ANON);

    expect(getSupabasePublicConfig()?.key).toBe(LEGACY_ANON);
  });

  it("rechaza service_role, marcadores y URLs inválidas", () => {
    clearEnv();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_nunca_usar");
    expect(isSupabaseConfigured()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "TU_PUBLISHABLE_KEY");
    expect(isSupabaseConfigured()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE);
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://TU-PROYECTO.supabase.co");
    expect(isSupabaseConfigured()).toBe(false);
  });
});
