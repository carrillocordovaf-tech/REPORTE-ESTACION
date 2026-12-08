"use client";

import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { compressImage, validateImageFile } from "@/lib/image";
import { ROLE_LABELS } from "@/lib/roles";
import { profileSchema } from "@/lib/validation";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/types";

const PREF_LABELS: Record<string, string> = {
  high_congestion: "Congestión alta en favoritas",
  improvement: "Cuando baje la congestión",
  incident: "Incidencias del servicio",
  new_report: "Cada nuevo reporte",
  private_message: "Mensajes privados",
};

export function ProfileForm({
  initial,
  notificationPrefs,
  role,
  reputation,
  reportsCount,
}: {
  initial: { username: string; displayName: string; avatarUrl: string };
  notificationPrefs: Record<string, boolean>;
  role: UserRole;
  reputation: number;
  reportsCount: number;
}) {
  const [username, setUsername] = useState(initial.username);
  const [displayName, setDisplayName] = useState(initial.displayName);
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [prefs, setPrefs] = useState<Record<string, boolean>>(notificationPrefs);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const defaults = Object.keys(PREF_LABELS).reduce<Record<string, boolean>>((acc, key) => {
    acc[key] = prefs[key] ?? true;
    return acc;
  }, {});

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    const parsed = profileSchema.safeParse({ username, display_name: displayName || username });
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message ?? "Revisa los datos");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setMessage("Falta configurar Supabase.");
      return;
    }
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setMessage("Inicia sesión nuevamente.");
      setLoading(false);
      return;
    }

    const { error } = await supabase
      .from("profiles")
      .update({ username: parsed.data.username, display_name: parsed.data.display_name, notification_prefs: defaults })
      .eq("id", user.id);
    setMessage(error ? error.message : "Perfil actualizado.");
    setLoading(false);
  }

  async function uploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const invalid = validateImageFile(file);
    if (invalid) {
      setMessage(invalid);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    setLoading(true);
    try {
      const blob = await compressImage(file, 512, 0.8);
      const path = `${user.id}/avatar-${Date.now()}.webp`;
      const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(path, blob, { contentType: "image/webp", upsert: true });
      if (uploadError) throw uploadError;

      const { data: publicUrl } = supabase.storage.from("avatars").getPublicUrl(path);
      const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: publicUrl.publicUrl })
        .eq("id", user.id);
      if (updateError) throw updateError;
      setAvatarUrl(publicUrl.publicUrl);
      setMessage("Fotografía actualizada (metadatos eliminados).");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo subir la imagen.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-white/10 dark:bg-ink-800">
      <div className="flex items-center gap-4">
        <div className="grid size-16 place-items-center overflow-hidden rounded-full bg-slate-200 text-xl font-bold text-slate-500 dark:bg-white/10">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarUrl} alt="Fotografía de perfil" className="size-full object-cover" />
          ) : (
            (displayName || username || "?")[0]?.toUpperCase()
          )}
        </div>
        <div>
          <label className="cursor-pointer rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/10">
            Cambiar foto
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={uploadAvatar} />
          </label>
          <p className="mt-1 text-[11px] text-slate-500">Se comprime y se quitan metadatos EXIF.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Nombre de usuario público
          <input value={username} onChange={(event) => setUsername(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-sm font-medium">
          Nombre visible
          <input value={displayName} onChange={(event) => setDisplayName(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs dark:bg-white/5">
        <div><p className="font-bold">{ROLE_LABELS[role]}</p><p className="text-slate-500">Rol</p></div>
        <div><p className="font-bold">{reputation}</p><p className="text-slate-500">Reputación</p></div>
        <div><p className="font-bold">{reportsCount}</p><p className="text-slate-500">Reportes</p></div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Notificaciones</legend>
        <div className="space-y-2">
          {Object.entries(PREF_LABELS).map(([key, label]) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={defaults[key]}
                onChange={(event) => setPrefs((current) => ({ ...current, [key]: event.target.checked }))}
                className="size-4 accent-emerald-600"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {message && <p role="status" className="text-sm text-brand-700 dark:text-brand-400">{message}</p>}
      <button type="submit" disabled={loading} className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50">
        {loading && <LoaderCircle size={16} className="animate-spin" />} Guardar cambios
      </button>
    </form>
  );
}
