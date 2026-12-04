"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { isSupabaseConfigured } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/** Suscribe el evento de Realtime y refresca los datos del servidor. */
export function RealtimeRefresher() {
  const router = useRouter();

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 600);
    };

    const channel = supabase
      .channel("estado-general")
      .on("postgres_changes", { event: "*", schema: "public", table: "reports" }, scheduleRefresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "report_confirmations" }, scheduleRefresh)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, scheduleRefresh)
      .subscribe();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router]);

  return null;
}
