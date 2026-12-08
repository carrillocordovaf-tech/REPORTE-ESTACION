import type { Metadata } from "next";
import Link from "next/link";
import { Flag } from "lucide-react";
import { resolveContentReport } from "@/app/admin/actions";
import { ConfirmSubmit } from "@/app/admin/_components/confirm-submit";
import { AdminNotice, Badge, EmptyState, Section } from "@/app/admin/_components/ui";
import { resolveAdminRange, type SearchParams } from "@/lib/admin";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, stripHtml } from "@/lib/format";
import { signReportImages } from "@/lib/storage";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Denuncias" };
export const dynamic = "force-dynamic";

type ComplaintRow = {
  id: string;
  reporter_id: string;
  reason: string;
  status: string;
  created_at: string;
  reviewed_at: string | null;
  resolution_note: string | null;
  report_id: string | null;
  message_id: string | null;
  report_image_id: string | null;
};

type ProfileRow = { id: string; username: string; display_name: string | null };

type TargetReport = {
  id: string;
  is_hidden: boolean;
  created_at: string;
  stations: { name: string; slug: string } | Array<{ name: string; slug: string }> | null;
};

type TargetMessage = {
  id: string;
  body: string | null;
  is_deleted: boolean;
  conversation_id: string | null;
};

type TargetImage = {
  id: string;
  storage_path: string;
  moderation_status: string;
  reports: { stations: { name: string } | Array<{ name: string }> | null } | Array<{ stations: { name: string } | Array<{ name: string }> | null }> | null;
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function stationName(station: TargetReport["stations"]): string {
  if (!station) return "Estación";
  return Array.isArray(station) ? (station[0]?.name ?? "Estación") : station.name;
}

export default async function AdminComplaintsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const status = first(params.status) || "pending";
  const range = resolveAdminRange(params, 90);
  const supabase = await getSupabaseServerClient();

  if (!supabase) return <EmptyState>Falta configurar Supabase.</EmptyState>;

  let complaintsQuery = supabase
    .from("content_reports")
    .select(
      "id, reporter_id, reason, status, created_at, reviewed_at, resolution_note, report_id, message_id, report_image_id",
    )
    .gte("created_at", range.fromIso)
    .order("created_at", { ascending: false })
    .limit(200);

  if (status !== "all") complaintsQuery = complaintsQuery.eq("status", status);

  const { data: rawComplaints } = await complaintsQuery;
  const complaints = (rawComplaints ?? []) as ComplaintRow[];

  const reporterIds = [...new Set(complaints.map((row) => row.reporter_id))];
  const reportIds = complaints.map((row) => row.report_id).filter((id): id is string => Boolean(id));
  const messageIds = complaints.map((row) => row.message_id).filter((id): id is string => Boolean(id));
  const imageIds = complaints.map((row) => row.report_image_id).filter((id): id is string => Boolean(id));

  const [profilesResult, reportsResult, messagesResult, imagesResult] = await Promise.all([
    reporterIds.length
      ? supabase.from("profiles").select("id, username, display_name").in("id", reporterIds)
      : Promise.resolve({ data: [] }),
    reportIds.length
      ? supabase.from("reports").select("id, is_hidden, created_at, stations(name, slug)").in("id", reportIds)
      : Promise.resolve({ data: [] }),
    messageIds.length
      ? supabase.from("messages").select("id, body, is_deleted, conversation_id").in("id", messageIds)
      : Promise.resolve({ data: [] }),
    imageIds.length
      ? supabase
          .from("report_images")
          .select("id, storage_path, moderation_status, reports(stations(name))")
          .in("id", imageIds)
      : Promise.resolve({ data: [] }),
  ]);

  const profiles = new Map(
    ((profilesResult.data ?? []) as ProfileRow[]).map((profile) => [profile.id, profile]),
  );
  const reports = new Map(
    ((reportsResult.data ?? []) as unknown as TargetReport[]).map((report) => [report.id, report]),
  );
  const messages = new Map(
    ((messagesResult.data ?? []) as TargetMessage[]).map((message) => [message.id, message]),
  );
  const images = new Map(
    ((imagesResult.data ?? []) as unknown as TargetImage[]).map((image) => [image.id, image]),
  );

  const signedImages = await signReportImages(
    supabase,
    [...images.values()].map((image) => image.storage_path),
    600,
  );

  return (
    <div className="space-y-6">
      <AdminNotice searchParams={params} />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-ink-800">
        <span className="inline-flex items-center gap-2 text-sm font-semibold"><Flag size={16} /> Denuncias</span>
        <label className="text-xs font-medium">
          Estado
          <select name="status" defaultValue={status} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm dark:border-white/10 dark:bg-white/5">
            <option value="pending">Pendientes</option>
            <option value="resolved">Resueltas</option>
            <option value="dismissed">Desestimadas</option>
            <option value="all">Todas</option>
          </select>
        </label>
        <label className="text-xs font-medium">
          Desde
          <input type="date" name="from" defaultValue={range.from} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <label className="text-xs font-medium">
          Hasta
          <input type="date" name="to" defaultValue={range.to} className="mt-1 block rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-white/10 dark:bg-white/5" />
        </label>
        <button className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-bold text-white hover:bg-brand-700">Filtrar</button>
      </form>

      <Section
        title={`Denuncias (${complaints.length})`}
        description="Confirmar una denuncia oculta el contenido denunciado. Los mensajes privados se moderan sin revelar su contenido al administrador."
      >
        {complaints.length === 0 ? (
          <EmptyState>No hay denuncias con estos filtros.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {complaints.map((complaint) => {
              const reporter = profiles.get(complaint.reporter_id);
              const report = complaint.report_id ? reports.get(complaint.report_id) : null;
              const message = complaint.message_id ? messages.get(complaint.message_id) : null;
              const image = complaint.report_image_id ? images.get(complaint.report_image_id) : null;
              const imageReport = image && !Array.isArray(image.reports) ? image.reports : Array.isArray(image?.reports) ? image.reports[0] : null;
              const imageStation = imageReport ? (Array.isArray(imageReport.stations) ? imageReport.stations[0] : imageReport.stations) : null;
              const isPrivateMessage = Boolean(message?.conversation_id);

              return (
                <li key={complaint.id} className="rounded-2xl border border-slate-100 p-4 text-sm dark:border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 font-bold">
                        <Badge tone={complaint.status === "pending" ? "warning" : complaint.status === "resolved" ? "success" : "neutral"}>
                          {complaint.status === "pending" ? "Pendiente" : complaint.status === "resolved" ? "Resuelta" : "Desestimada"}
                        </Badge>
                        <span className="text-xs font-medium text-slate-500">
                          {formatDateTime(complaint.created_at)} · denunciante {reporter?.display_name || reporter?.username || "Usuario"}
                        </span>
                      </p>
                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-white/5">{stripHtml(complaint.reason)}</p>

                      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {report && (
                          <p>
                            Reporte en <strong>{stationName(report.stations)}</strong> ·{" "}
                            {report.is_hidden ? "ya retirado" : "visible"} · {formatDateTime(report.created_at)}
                          </p>
                        )}
                        {message && (
                          <p>
                            {isPrivateMessage ? (
                              <>Mensaje de una conversación privada: contenido no expuesto. Solo se marca como eliminado si confirmas la denuncia.</>
                            ) : (
                              <>Mensaje público: “{stripHtml(message.body ?? "Imagen adjunta")}”</>
                            )}
                          </p>
                        )}
                        {image && (
                          <p>
                            Imagen del reporte en <strong>{imageStation?.name ?? "una estación"}</strong> · estado actual {image.moderation_status}
                          </p>
                        )}
                        {!report && !message && complaint.message_id && (
                          <p>
                            Mensaje denunciado: puede pertenecer a una conversación privada o haber
                            sido eliminado. Su contenido no se expone; solo se aplicará la moderación
                            si confirmas la denuncia.
                          </p>
                        )}
                        {!report && !message && !image && !complaint.message_id && (
                          <p>El contenido denunciado ya no existe.</p>
                        )}
                      </div>

                      {image && signedImages[image.storage_path] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={signedImages[image.storage_path]}
                          alt={`Imagen denunciada de ${imageStation?.name ?? "una estación"}`}
                          className="mt-3 h-24 w-36 rounded-lg object-cover"
                        />
                      )}

                      {complaint.resolution_note && (
                        <p className="mt-2 text-xs italic text-slate-500">Resolución: {complaint.resolution_note}</p>
                      )}
                    </div>

                    {complaint.status === "pending" && (
                      <form action={resolveContentReport} className="w-full space-y-2 sm:w-72">
                        <input type="hidden" name="id" value={complaint.id} />
                        <input type="hidden" name="redirectTo" value="/admin/denuncias" />
                        <label className="block text-[11px] font-medium">
                          Nota de resolución (obligatoria, mínimo 5 caracteres)
                          <textarea
                            name="note"
                            required
                            minLength={5}
                            maxLength={500}
                            rows={2}
                            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs dark:border-white/10 dark:bg-white/5"
                          />
                        </label>
                        <div className="flex gap-2">
                          <ConfirmSubmit
                            name="status"
                            value="resolved"
                            message="¿Confirmar la denuncia? El contenido denunciado será ocultado o eliminado."
                            className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                          >
                            Confirmar
                          </ConfirmSubmit>
                        <ConfirmSubmit
                          name="status"
                          value="dismissed"
                          message="¿Desestimar esta denuncia? El contenido permanecerá visible."
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-white/20"
                        >
                          Desestimar
                        </ConfirmSubmit>
                        </div>
                      </form>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <p className="text-xs text-slate-500 dark:text-slate-400">
        La denuncia no muestra conversaciones ni mensajes privados. Puedes revisar el estado de las
        imágenes retiradas en <Link href="/admin/imagenes" className="font-semibold text-brand-600 hover:underline">Imágenes</Link>.
      </p>
    </div>
  );
}
