import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { divisionOf } from "@/lib/divisions";
import { roleSyncPending, type RoleSyncResult } from "@/lib/discord-roles";

const ROLE_SYNC_BUDGET_MS = 8000;

// У каждого дивизиона свой Discord-канал; без отдельного вебхука — канал Amateur.
function webhookFor(title: string | null | undefined): string | undefined {
  const div = title ? divisionOf(title) : null;
  const specific = div ? process.env[`DISCORD_WEBHOOK_${div.toUpperCase()}_URL`] : undefined;
  return specific || process.env["DISCORD_WEBHOOK_AMATEUR_URL"] || process.env["DISCORD_WEBHOOK_URL"];
}
async function titleOf(sb: any, id: string | null | undefined): Promise<string | null> {
  if (!id) return null;
  const { data } = await sb.from("tournaments").select("title").eq("id", id).maybeSingle();
  return data?.title ?? null;
}

const input = z.object({
  kind: z.enum(["team_created", "application_submitted", "application_accepted"]),
  teamId: z.string().uuid().optional(),
  applicationId: z.string().uuid().optional(),
  tournamentId: z.string().uuid().optional(),
});

// Только принятие заявки меняет публичный список; отправка заявки не публикует команду.
export const notifyDiscord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => input.parse(d))
  .handler(async ({ data, context }) => {
    if (data.kind !== "application_accepted" || !data.applicationId) return { ok: false };
    const { data: application, error } = await context.supabase.from("applications")
      .select("team_id, tournament_id, status").eq("id", data.applicationId).maybeSingle();
    if (error) throw error;
    if (!application || application.status !== "accepted") return { ok: false };
    const { data: staff, error: staffError } = await context.supabase.rpc("is_staff_for", { _tournament_id: application.tournament_id, _uid: context.userId });
    if (staffError) throw staffError;
    if (!staff) throw new Error("forbidden");
    const { data: members, error: memberError } = await context.supabase.from("team_members").select("profile_id").eq("team_id", application.team_id);
    if (memberError) throw memberError;
    const { syncGuildProfiles } = await import("@/lib/discord.server");
    await syncGuildProfiles((members ?? []).map((m) => m.profile_id).filter((id): id is string => !!id));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncTournamentRoles } = await import("@/lib/discord-roles.server");
    // Тот же предел времени, что и у ручного обновления: недовыданное завершит кнопка «Обновить роли Discord».
    const deadline = Date.now() + ROLE_SYNC_BUDGET_MS;
    const roles = await syncTournamentRoles(supabaseAdmin, application.tournament_id, deadline);
    const { syncTeamRoles } = await import("@/lib/discord-team-roles.server");
    roles.teamRoles = [await syncTeamRoles(supabaseAdmin, application.team_id, deadline)];
    const { syncTournamentRoster } = await import("@/lib/discord-roster.server");
    await syncTournamentRoster(supabaseAdmin, application.tournament_id);
    return { ok: true, roles };
  });

// Ручная сверка ролей турнира: для уже принятых команд и после изменения состава.
export const syncDiscordRoles = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ tournamentId: z.string().uuid(), teamAfter: z.string().uuid().nullable().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: staff, error } = await context.supabase.rpc("is_staff_for", { _tournament_id: data.tournamentId, _uid: context.userId });
    if (error) throw error;
    if (!staff) throw new Error("forbidden");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncTournamentRoles } = await import("@/lib/discord-roles.server");
    // Discord выдаёт роли медленно; один запрос работает недолго, страница сама продолжает до конца.
    const deadline = Date.now() + ROLE_SYNC_BUDGET_MS;
    const roles: RoleSyncResult = data.teamAfter === undefined
      ? await syncTournamentRoles(supabaseAdmin, data.tournamentId, deadline)
      : { ok: true, roleName: null, added: 0, removed: 0, notOnServer: 0 };
    const { syncTournamentTeamRoles } = await import("@/lib/discord-team-roles.server");
    if (roles.error !== "in_progress") Object.assign(roles, await syncTournamentTeamRoles(supabaseAdmin, data.tournamentId, deadline, data.teamAfter));
    if (roleSyncPending(roles)) return roles;
    const { syncTournamentRoster } = await import("@/lib/discord-roster.server");
    try { await syncTournamentRoster(supabaseAdmin, data.tournamentId); }
    catch { console.error("Discord roster after role sync failed"); roles.rosterFailed = true; }
    return roles;
  });

const removeInput = z.object({ teamId: z.string().uuid().optional(), applicationId: z.string().uuid().optional(), tournamentId: z.string().uuid().optional() });

// Убирает из Discord карточки состава, которые больше не актуальны:
// команда удалена — убираются все; заявка снята/отклонена — карточка этого турнира.
// Решение принимается по состоянию базы, поэтому вызов безопасен для любого пользователя.
export const removeDiscordPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => removeInput.parse(d))
  .handler(async ({ data, context }) => {
    if (data.tournamentId) {
      const { data: admin, error } = await context.supabase.rpc("is_admin", { _uid: context.userId });
      if (error || !admin) throw new Error("forbidden");
      const { data: tournament, error: readError } = await context.supabase.from("tournaments").select("id").eq("id", data.tournamentId).maybeSingle();
      if (readError) throw readError;
      if (tournament) return { removed: 0, failed: false };
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { syncTournamentRoles } = await import("@/lib/discord-roles.server");
      await syncTournamentRoles(supabaseAdmin, data.tournamentId);
      const { syncTrackedTeamRoles } = await import("@/lib/discord-team-roles.server");
      await syncTrackedTeamRoles(supabaseAdmin);
      const { syncTournamentRoster } = await import("@/lib/discord-roster.server");
      await syncTournamentRoster(supabaseAdmin, data.tournamentId);
      const { data: posts, error: postsError } = await supabaseAdmin.from("discord_posts").select("id, message_id").eq("tournament_id", data.tournamentId);
      if (postsError) throw postsError;
      // Турнир уже удалён — название недоступно; пробуем все каналы.
      const url = process.env["DISCORD_WEBHOOK_AMATEUR_URL"] || process.env["DISCORD_WEBHOOK_URL"];
      const urls = [...new Set([url, ...["RISING", "CHALLENGER", "FREEDOM"].map((d) => process.env[`DISCORD_WEBHOOK_${d}_URL`])].filter((u): u is string => !!u))];
      if (!posts?.length) return { removed: 0, failed: false };
      if (!urls.length) return { removed: 0, failed: true };
      let removed = 0;
      for (const post of posts) {
        try {
          let done = false;
          for (const u of urls) {
            const response = await fetch(`${u.split("?")[0]}/messages/${post.message_id}`, { method: "DELETE", signal: AbortSignal.timeout(10000) });
            if (response.ok) { done = true; break; }
          }
          if (done) {
            const { error: deleteError } = await supabaseAdmin.from("discord_posts").delete().eq("id", post.id);
            if (!deleteError) removed++;
          }
        } catch { /* Preserve failed records for a later cleanup retry. */ }
      }
      return { removed, failed: removed !== posts.length };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let teamId = data.teamId;
    let applicationTournamentId: string | undefined;
    if (data.applicationId) {
      const { data: app, error } = await supabaseAdmin.from("applications").select("team_id, tournament_id").eq("id", data.applicationId).maybeSingle();
      if (error) throw error;
      teamId = app?.team_id ?? teamId;
      applicationTournamentId = app?.tournament_id;
    }
    if (!teamId) return { removed: 0 };
    // The roster must be updated before potentially slow Discord role reconciliation.
    const { syncChangedTeamRosters } = await import("@/lib/discord-roster.server");
    const rosterTournamentIds = await syncChangedTeamRosters(supabaseAdmin, teamId, applicationTournamentId);
    const deadline = Date.now() + ROLE_SYNC_BUDGET_MS;
    const { syncTournamentRoles, syncAllTournamentRoles } = await import("@/lib/discord-roles.server");
    if (applicationTournamentId) {
      for (const id of rosterTournamentIds) {
        if (Date.now() >= deadline) break;
        await syncTournamentRoles(supabaseAdmin, id, deadline);
      }
    } else {
      await syncAllTournamentRoles(supabaseAdmin, deadline);
    }
    const { syncTeamRoles } = await import("@/lib/discord-team-roles.server");
    await syncTeamRoles(supabaseAdmin, teamId, deadline);
    const { data: posts } = await supabaseAdmin
      .from("discord_posts")
      .select("id, tournament_id, message_id")
      .eq("team_id", teamId);
    if (!posts?.length) return { removed: 0 };
    const { data: team } = await supabaseAdmin.from("teams").select("id").eq("id", teamId).maybeSingle();
    const { data: apps } = await supabaseAdmin
      .from("applications")
      .select("tournament_id, status")
      .eq("team_id", teamId)
      .in("status", ["pending", "accepted"]);
    const active = new Set((apps ?? []).map((a) => a.tournament_id));
    const stale = posts.filter((p) => !team || (p.tournament_id && !active.has(p.tournament_id)));
    let removed = 0;
    for (const p of stale) {
      const url = webhookFor(await titleOf(supabaseAdmin, p.tournament_id));
      if (!url) continue;
      const r = await fetch(`${url.split("?")[0]}/messages/${p.message_id}`, { method: "DELETE" });
      if (r.ok || r.status === 404) {
        await supabaseAdmin.from("discord_posts").delete().eq("id", p.id);
        removed++;
      }
    }
    return { removed };
  });

// Состав меняется после принятия заявки: синхронизируем только реальную команду,
// разрешая также только что вышедшему игроку завершить снятие своей роли.
export const syncDiscordTeamRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ teamId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: team, error: teamError } = await context.supabase.from("teams").select("owner_id").eq("id", data.teamId).maybeSingle();
    if (teamError) throw teamError;
    const { data: members, error: memberError } = await context.supabase.from("team_members").select("profile_id").eq("team_id", data.teamId);
    if (memberError) throw memberError;
    const { data: admin, error: adminError } = await context.supabase.rpc("is_admin", { _uid: context.userId });
    if (adminError) throw adminError;
    let allowed = !!admin || team?.owner_id === context.userId || (members ?? []).some((m) => m.profile_id === context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!allowed) {
      const { data: audit, error } = await supabaseAdmin.from("audit_log").select("id").eq("actor_id", context.userId).eq("entity", "teams").eq("entity_id", data.teamId).eq("action", "manage_team").eq("reason", "leave").gte("created_at", new Date(Date.now() - 300000).toISOString()).limit(1);
      if (error) throw error;
      allowed = !!audit?.length;
    }
    if (!allowed) throw new Error("forbidden");
    const { syncTeamRoles } = await import("@/lib/discord-team-roles.server");
    return syncTeamRoles(supabaseAdmin, data.teamId, Date.now() + ROLE_SYNC_BUDGET_MS);
  });
