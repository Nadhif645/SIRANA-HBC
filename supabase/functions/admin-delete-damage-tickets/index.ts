import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type JsonRecord = Record<string, unknown>;
type DeleteRecord = { ticket_id: string; photo_paths: string[] | null; report_path: string | null };

function jsonResponse(status: number, body: JsonRecord) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function resolveKey(...values: (string | undefined)[]) {
  for (const value of values) {
    if (!value) continue;
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === "object" && "default" in parsed && typeof parsed.default === "string") {
        return parsed.default;
      }
    } catch {
      return value;
    }
    return value;
  }
  return undefined;
}

type StorageBucketApi = {
  list(path?: string, options?: { search?: string; limit?: number }): Promise<{
    data: Array<{ name: string }> | null;
    error: { message: string } | null;
  }>;
};

async function findRemainingPaths(
  storage: StorageBucketApi,
  paths: string[],
): Promise<{ remaining: string[]; errors: string[] }> {
  const remaining: string[] = [];
  const errors: string[] = [];
  for (const path of paths) {
    const slash = path.lastIndexOf("/");
    const folder = slash >= 0 ? path.slice(0, slash) : "";
    const filename = slash >= 0 ? path.slice(slash + 1) : path;
    const { data, error } = await storage.list(folder, { search: filename, limit: 100 });
    if (error) {
      errors.push(`${path}: ${error.message}`);
    } else if (data?.some((entry) => entry.name === filename)) {
      remaining.push(path);
    }
  }
  return { remaining, errors };
}

function pathsFromAuditSnapshot(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const snapshot = value as Record<string, unknown>;
  const paths = new Set<string>();
  const photoUrls = snapshot.photo_urls;
  if (Array.isArray(photoUrls)) {
    for (const path of photoUrls) if (typeof path === "string" && path.trim()) paths.add(path.trim());
  } else if (typeof photoUrls === "string" && photoUrls.trim()) {
    try {
      const parsed: unknown = JSON.parse(photoUrls);
      if (Array.isArray(parsed)) {
        for (const path of parsed) if (typeof path === "string" && path.trim()) paths.add(path.trim());
      } else {
        paths.add(photoUrls.trim());
      }
    } catch {
      paths.add(photoUrls.trim());
    }
  }
  if (typeof snapshot.photo_url === "string" && snapshot.photo_url.trim()) paths.add(snapshot.photo_url.trim());
  return [...paths];
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse(405, { message: "Metode tidak diizinkan." });

  const authorization = request.headers.get("Authorization");
  const accessToken = authorization?.replace(/^Bearer\s+/i, "");
  if (!accessToken) return jsonResponse(401, { message: "Sesi login tidak ditemukan." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = resolveKey(
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY"),
    Deno.env.get("SUPABASE_ANON_KEY"),
    Deno.env.get("SUPABASE_PUBLISHABLE_KEYS"),
  );
  const serviceRoleKey = resolveKey(
    Deno.env.get("SUPABASE_SECRET_KEY"),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    Deno.env.get("SUPABASE_SECRET_KEYS"),
  );
  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(500, { message: "Konfigurasi fungsi penghapusan belum lengkap." });
  }

  try {
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !user) return jsonResponse(401, { message: "Sesi login tidak valid." });

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: caller, error: callerError } = await adminClient
      .from("profiles")
      .select("role, approval_status, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (callerError) return jsonResponse(500, { message: "Peran Admin tidak dapat diverifikasi." });
    if (!caller || caller.role !== "admin" || caller.approval_status !== "approved" || !caller.is_active) {
      return jsonResponse(403, { message: "Hanya Admin aktif yang dapat menghapus laporan permanen." });
    }

    let body: { ticketIds?: unknown; reason?: unknown; confirmation?: unknown };
    try {
      body = await request.json();
    } catch {
      return jsonResponse(400, { message: "Permintaan penghapusan tidak valid." });
    }
    const ticketIds = Array.isArray(body.ticketIds)
      ? [...new Set(body.ticketIds.filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)))]
      : [];
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (ticketIds.length === 0 || ticketIds.length > 100) {
      return jsonResponse(400, { message: "Pilih antara 1 sampai 100 laporan." });
    }
    if (reason.length < 5) return jsonResponse(400, { message: "Alasan penghapusan minimal 5 karakter." });
    if (body.confirmation !== "DELETE") return jsonResponse(400, { message: "Ketik DELETE persis untuk mengonfirmasi." });

    const userClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: deletedRows, error: deleteError } = await userClient.rpc("admin_delete_damage_tickets", {
      p_ticket_ids: ticketIds,
      p_reason: reason,
      p_confirmation: "DELETE",
    });

    const { data: remainingTickets, error: verifyDeleteError } = await adminClient
      .from("damage_tickets")
      .select("id")
      .in("id", ticketIds);
    if (verifyDeleteError) {
      return jsonResponse(500, { message: "Status penghapusan tidak dapat diverifikasi. Periksa kembali daftar laporan sebelum mencoba lagi." });
    }
    if ((remainingTickets ?? []).length > 0) {
      const returnedCount = Array.isArray(deletedRows) ? deletedRows.length : 0;
      const remainingIds = (remainingTickets ?? []).map((ticket) => ticket.id);
      console.error("Damage ticket deletion verification failed", {
        ticketIds,
        remainingIds,
        returnedCount,
        rpcError: deleteError?.message ?? null,
      });
      return jsonResponse(500, {
        message: deleteError?.message
          ? `RPC gagal menghapus laporan: ${deleteError.message}`
          : `RPC tidak melaporkan error, tetapi ${remainingIds.length} laporan masih ada (RPC mengembalikan ${returnedCount} baris). Periksa Logs Edge Function untuk detail ID.`,
      });
    }

    let records = (deletedRows ?? []) as DeleteRecord[];
    let recoveredFromAudit = false;
    if (deleteError || records.length !== ticketIds.length) {
      const { data: audits, error: auditError } = await adminClient
        .from("damage_ticket_audit")
        .select("ticket_id, before_data")
        .in("ticket_id", ticketIds)
        .eq("action", "deleted");
      if (auditError) return jsonResponse(500, { message: "Laporan terhapus, tetapi catatan file untuk pembersihan ulang tidak dapat dibaca." });
      const auditByTicket = new Map((audits ?? []).map((audit) => [audit.ticket_id, audit.before_data]));
      if (!ticketIds.every((id) => auditByTicket.has(id))) {
        return jsonResponse(400, {
          message: deleteError?.message ?? "Laporan belum dihapus atau belum diarsipkan. Pastikan status laporan selesai/ditolak dan sudah diarsipkan.",
        });
      }
      records = ticketIds.map((ticketId) => {
        const snapshot = auditByTicket.get(ticketId) as Record<string, unknown> | null;
        return {
          ticket_id: ticketId,
          photo_paths: pathsFromAuditSnapshot(snapshot),
          report_path: typeof snapshot?.sarpras_report_path === "string" ? snapshot.sarpras_report_path : null,
        };
      });
      recoveredFromAudit = true;
    }

    const photoPaths = [...new Set(records.flatMap((record) => record.photo_paths ?? []).filter((path) => typeof path === "string" && path.trim()))];
    const reportPaths = [...new Set(records.map((record) => record.report_path).filter((path): path is string => typeof path === "string" && Boolean(path.trim())))];
    const cleanupErrors: string[] = [];
    let removedPhotos = 0;
    let removedReports = 0;

    if (photoPaths.length > 0) {
      const { error } = await adminClient.storage.from("damage-photos").remove(photoPaths);
      if (error) cleanupErrors.push(`Foto: ${error.message}`);
      const verification = await findRemainingPaths(adminClient.storage.from("damage-photos"), photoPaths);
      if (verification.errors.length > 0) cleanupErrors.push(`Verifikasi foto: ${verification.errors.join("; ")}`);
      if (verification.remaining.length > 0) cleanupErrors.push(`Foto masih ada: ${verification.remaining.join(", ")}`);
      removedPhotos = photoPaths.length - verification.remaining.length;
    }
    if (reportPaths.length > 0) {
      const { error } = await adminClient.storage.from("sarpras-reports").remove(reportPaths);
      if (error) cleanupErrors.push(`PDF: ${error.message}`);
      const verification = await findRemainingPaths(adminClient.storage.from("sarpras-reports"), reportPaths);
      if (verification.errors.length > 0) cleanupErrors.push(`Verifikasi PDF: ${verification.errors.join("; ")}`);
      if (verification.remaining.length > 0) cleanupErrors.push(`PDF masih ada: ${verification.remaining.join(", ")}`);
      removedReports = reportPaths.length - verification.remaining.length;
    }

    return jsonResponse(cleanupErrors.length > 0 ? 207 : 200, {
      deletedCount: recoveredFromAudit ? 0 : records.length,
      recoveredFromAudit,
      photoPaths: photoPaths.length,
      removedPhotos,
      reportPaths: reportPaths.length,
      removedReports,
      cleanupErrors,
      message: cleanupErrors.length > 0
        ? "Baris laporan sudah dihapus, tetapi sebagian file Storage gagal dibersihkan. Jalankan ulang pembersihan dari audit."
        : recoveredFromAudit
          ? "Pembersihan ulang file laporan selesai menggunakan data audit."
          : "Laporan dan file terkait berhasil dihapus.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan saat menghapus laporan.";
    return jsonResponse(500, { message });
  }
});
