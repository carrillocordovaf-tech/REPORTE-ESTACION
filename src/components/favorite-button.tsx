"use client";

import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export function FavoriteButton({
  stationId,
  initialFavorite = false,
  requireAuth = false,
}: {
  stationId: string;
  initialFavorite?: boolean;
  requireAuth?: boolean;
}) {
  const router = useRouter();
  const [override, setOverride] = useState<boolean | null>(null);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const favorite = override ?? initialFavorite;

  async function toggle() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setMessage("Configura Supabase para usar favoritos");
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setMessage("Inicia sesión para guardar favoritos");
      return;
    }

    const next = !favorite;
    startTransition(async () => {
      if (favorite) {
        const { error } = await supabase
          .from("favorites")
          .delete()
          .eq("user_id", user.id)
          .eq("station_id", stationId);
        if (error) {
          setMessage("No se pudo quitar el favorito");
          return;
        }
      } else {
        const { error } = await supabase
          .from("favorites")
          .insert({ user_id: user.id, station_id: stationId });
        if (error) {
          setMessage("No se pudo guardar el favorito");
          return;
        }
      }
      setOverride(next);
      setMessage("");
      router.refresh();
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-label={favorite ? "Quitar de favoritos" : "Agregar a favoritos"}
        title={requireAuth && !favorite ? "Inicia sesión para guardar favoritos" : undefined}
        className="rounded-full p-2 text-amber-500 transition hover:bg-amber-50 disabled:opacity-50 dark:hover:bg-amber-500/10"
      >
        <Star size={18} className={cn(favorite && "fill-amber-400")} />
      </button>
      {message && (
        <span className="absolute right-0 top-full z-10 mt-1 whitespace-nowrap rounded bg-ink-900 px-2 py-1 text-[11px] text-white">
          {message}
        </span>
      )}
    </div>
  );
}
