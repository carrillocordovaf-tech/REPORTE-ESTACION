"use client";

import { AlertCircle, Camera, CheckCircle2, LoaderCircle, Send } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { submitReport } from "@/app/reportar/actions";
import { CONGESTION_META, DIRECTION_META, INCIDENT_OPTIONS, WAIT_META } from "@/lib/constants";
import { compressImage, validateImageFile } from "@/lib/image";
import {
  CONGESTION_LEVELS,
  DIRECTIONS,
  WAIT_BUCKETS,
  type CongestionLevel,
  type Direction,
  type WaitBucket,
} from "@/lib/types";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type StationOption = { id: string; slug: string; name: string };

export function ReportForm({ stations }: { stations: StationOption[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const preselected = params.get("station") ?? "";

  const [stationId, setStationId] = useState(
    stations.find((station) => station.slug === preselected)?.id ?? stations[0]?.id ?? "",
  );
  const [level, setLevel] = useState<Exclude<CongestionLevel, "gray">>("yellow");
  const [people, setPeople] = useState(40);
  const [queue, setQueue] = useState(20);
  const [wait, setWait] = useState<WaitBucket>("5-15");
  const [direction, setDirection] = useState<Direction>("north");
  const [incident, setIncident] = useState("Ninguna");
  const [comment, setComment] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<{ slug: string; id: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const selectedStation = stations.find((station) => station.id === stationId);

  async function uploadPhoto(reportId: string) {
    if (!image) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const blob = await compressImage(image);
    const path = `${user.id}/${reportId}-${Date.now()}.webp`;
    const { error: uploadError } = await supabase.storage
      .from("report-images")
      .upload(path, blob, { contentType: "image/webp", upsert: true });
    if (uploadError) throw uploadError;

    const { error: insertError } = await supabase.from("report_images").insert({
      report_id: reportId,
      storage_path: path,
      uploaded_by: user.id,
    });
    if (insertError) throw insertError;
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess(null);

    if (!stationId) {
      setError("Selecciona una estación.");
      return;
    }
    if (image) {
      const invalid = validateImageFile(image);
      if (invalid) {
        setError(invalid);
        return;
      }
    }

    startTransition(async () => {
      const result = await submitReport({
        station_id: stationId,
        congestion_level: level,
        people_count: people,
        queue_length_m: queue,
        wait_minutes: wait,
        direction,
        incident_type: incident === "Ninguna" ? null : incident,
        comment: comment.trim() || null,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      try {
        await uploadPhoto(result.reportId);
      } catch {
        // El reporte ya quedó guardado; la foto es opcional y no invalida el reporte.
      }

      setSuccess({ slug: selectedStation?.slug ?? "", id: result.reportId });
      setComment("");
      setImage(null);
      router.refresh();
    });
  }

  if (success) {
    return (
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 text-center dark:border-emerald-500/30 dark:bg-emerald-500/10">
        <CheckCircle2 className="mx-auto text-emerald-600 dark:text-emerald-400" size={36} />
        <h2 className="mt-3 text-lg font-bold">Reporte publicado</h2>
        <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
          Gracias por contribuir. Tu reporte ayudará a otros pasajeros durante los próximos minutos.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {success.slug && (
            <Link
              href={`/estaciones/${success.slug}`}
              className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700"
            >
              Ver la estación
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSuccess(null)}
            className="rounded-xl border border-emerald-300 px-4 py-2 text-sm font-semibold dark:border-emerald-500/30"
          >
            Publicar otro
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-ink-800 sm:p-6">
      <div>
        <label htmlFor="station" className="text-sm font-semibold">
          Estación
        </label>
        <select
          id="station"
          value={stationId}
          onChange={(event) => setStationId(event.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"
        >
          {stations.map((station) => (
            <option key={station.id} value={station.id}>
              {station.name}
            </option>
          ))}
        </select>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">¿Cómo está la afluencia?</legend>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Es tu percepción como pasajero, no un dato oficial del operador.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {CONGESTION_LEVELS.filter((item) => item !== "gray").map((item) => {
            const meta = CONGESTION_META[item];
            const active = level === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setLevel(item as Exclude<CongestionLevel, "gray">)}
                aria-pressed={active}
                className={cn(
                  "rounded-xl border px-3 py-3 text-sm font-semibold transition",
                  active
                    ? "border-brand-600 bg-brand-50 text-brand-700 ring-2 ring-brand-500/20 dark:bg-brand-500/10 dark:text-brand-300"
                    : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5",
                )}
              >
                <span className={cn("mx-auto mb-2 block size-3 rounded-full", meta.dot)} />
                {meta.short}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Personas aproximadas
          <input
            type="number"
            min={0}
            max={5000}
            value={people}
            onChange={(event) => setPeople(Number(event.target.value))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"
          />
          <span className="text-xs font-normal text-slate-500">Estimación visual, no conteo exacto.</span>
        </label>
        <label className="text-sm font-semibold">
          Largo aproximado de la cola (m)
          <input
            type="number"
            min={0}
            max={3000}
            value={queue}
            onChange={(event) => setQueue(Number(event.target.value))}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"
          />
        </label>
      </div>

      <fieldset>
        <legend className="text-sm font-semibold">Espera estimada</legend>
        <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
          Estimación de pasajeros; no representa un tiempo oficial de la ATU o del Metro.
        </p>
        <div className="flex flex-wrap gap-2">
          {WAIT_BUCKETS.map((bucket) => (
            <button
              key={bucket}
              type="button"
              onClick={() => setWait(bucket)}
              aria-pressed={wait === bucket}
              className={cn(
                "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                wait === bucket
                  ? "border-brand-600 bg-brand-600 text-white"
                  : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/5",
              )}
            >
              {WAIT_META[bucket]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="text-sm font-semibold">Dirección del tren</legend>
        <div className="mt-2 flex gap-2">
          {DIRECTIONS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setDirection(item)}
              aria-pressed={direction === item}
              className={cn(
                "rounded-xl border px-4 py-2 text-sm font-semibold transition",
                direction === item
                  ? "border-brand-600 bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-brand-300"
                  : "border-slate-200 dark:border-white/10",
              )}
            >
              {DIRECTION_META[item]}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Incidencia (opcional)
          <select
            value={incident}
            onChange={(event) => setIncident(event.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"
          >
            {INCIDENT_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Foto (opcional)
          <span className="mt-1 flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-normal text-slate-500 dark:border-white/20">
            <Camera size={16} />
            {image ? image.name : "JPG, PNG o WebP · máx. 5 MB"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => setImage(event.target.files?.[0] ?? null)}
            />
          </span>
          <span className="text-xs font-normal text-slate-500">Se comprime y se eliminan metadatos EXIF.</span>
        </label>
      </div>

      <label className="block text-sm font-semibold">
        Comentario (opcional)
        <textarea
          value={comment}
          maxLength={500}
          rows={3}
          placeholder="Ej.: hay cola en el acceso norte, pero el andén está despejado."
          onChange={(event) => setComment(event.target.value)}
          className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm dark:border-white/10 dark:bg-white/5"
        />
        <span className="text-xs font-normal text-slate-500">{comment.length}/500</span>
      </label>

      {error && (
        <p role="alert" className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending || !stationId}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 py-3 text-sm font-bold text-white hover:bg-brand-700 disabled:opacity-50"
      >
        {pending ? <LoaderCircle size={18} className="animate-spin" /> : <Send size={18} />}
        {pending ? "Publicando…" : "Publicar reporte"}
      </button>
    </form>
  );
}
