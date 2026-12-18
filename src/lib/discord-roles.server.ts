import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DISCORD_GUILD_ID } from "./discord.server";
import {
  DiscordRoleError, deleteRole, diffGrants, ensureTournamentRole, setMemberRole, tournamentRoleName,
  type DiscordCtx, type RoleSyncResult,
} from "./discord-roles";

type Client = SupabaseClient<Database>;

/**
 * Приводит роль турнира в Discord к принятым заявкам. Вызывающий сам проверяет права.
 * Не бросает ошибок: сбой Discord не должен отменять решение по заявке.
 */
export async function syncTournamentRoles(sb: Client, tournamentId: string): Promise<RoleSyncResult> {
  const result: RoleSyncResult = { ok: true, roleName: null, added: 0, removed: 0, notOnServer: 0 };
  try {
    const { data: saved, error: savedError } = await sb.from("discord_tournament_roles").select("*").eq("tournament_id", tournamentId).maybeSingle();
    if (savedError) throw savedError;
    const { data: grants, error: grantError } = await sb.from("discord_role_grants").select("discord_id, role_id").eq("tournament_id", tournamentId);
    if (grantError) throw grantError;
    const { data: tournament, error: tournamentError } = await sb.from("tournaments").select("title, status").eq("id", tournamentId).maybeSingle();
    if (tournamentError) throw tournamentError;
    result.roleName = saved?.role_name ?? null;

    // Итоги подведены или турнир отменён — роли остаются как память об участии.
    if (tournament && (tournament.status === "finished" || tournament.status === "cancelled")) return result;

    let desired: string[] = [];
    if (tournament) {
      const { data: applications, error } = await sb.from("applications").select("team_id").eq("tournament_id", tournamentId).eq("status", "accepted");
      if (error) throw error;
      const teamIds = [...new Set((applications ?? []).map((a) => a.team_id))];
      if (teamIds.length) {
        const { data: members, error: memberError } = await sb.from("team_members").select("profile_id").in("team_id", teamIds);
        if (memberError) throw memberError;
        const profileIds = [...new Set((members ?? []).map((m) => m.profile_id).filter((id): id is string => !!id))];
        if (profileIds.length) {
          const { data: profiles, error: profileError } = await sb.from("profiles").select("discord_id").in("id", profileIds);
          if (profileError) throw profileError;
          desired = [...new Set((profiles ?? []).map((p) => p.discord_id).filter((id): id is string => !!id))];
        }
      }
    }
    const granted = (grants ?? []).map((g) => g.discord_id);
    if (!saved && desired.length === 0 && granted.length === 0) return result;

    const token = process.env["DISCORD_BOT_TOKEN"];
    if (!token) return { ...result, ok: false, error: "not_configured" };
    const ctx: DiscordCtx = { token, guildId: DISCORD_GUILD_ID };

    if (!tournament) {
      // Турнир удалён полностью: роль, созданную ботом, убираем; чужую — только снимаем с игроков.
      if (saved?.created_by_bot) await deleteRole(ctx, saved.role_id);
      else for (const g of grants ?? []) await setMemberRole(ctx, g.discord_id, g.role_id, false);
      const { error: e1 } = await sb.from("discord_role_grants").delete().eq("tournament_id", tournamentId);
      if (e1) throw e1;
      const { error: e2 } = await sb.from("discord_tournament_roles").delete().eq("tournament_id", tournamentId);
      if (e2) throw e2;
      return { ...result, removed: granted.length };
    }

    const name = tournamentRoleName(tournament.title);
    const role = await ensureTournamentRole(ctx, name, saved?.role_id ?? null);
    result.roleName = name;
    if (!saved || saved.role_id !== role.id) {
      const { error } = await sb.from("discord_tournament_roles").upsert({
        tournament_id: tournamentId, role_id: role.id, role_name: name,
        created_by_bot: role.created, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }

    // Роль пересоздана — прежние выдачи недействительны, выдаём заново.
    const valid = (grants ?? []).filter((g) => g.role_id === role.id).map((g) => g.discord_id);
    const { add, remove } = diffGrants(desired, valid);
    for (const id of add) {
      if ((await setMemberRole(ctx, id, role.id, true)) === "absent") { result.notOnServer++; continue; }
      const { error } = await sb.from("discord_role_grants").upsert({ tournament_id: tournamentId, discord_id: id, role_id: role.id });
      if (error) throw error;
      result.added++;
    }
    for (const id of remove) {
      await setMemberRole(ctx, id, role.id, false);
      const { error } = await sb.from("discord_role_grants").delete().eq("tournament_id", tournamentId).eq("discord_id", id);
      if (error) throw error;
      result.removed++;
    }
    return result;
  } catch (error) {
    if (error instanceof DiscordRoleError) return { ...result, ok: false, error: error.code };
    console.error("Discord role sync failed", error instanceof Error ? error.message : "unknown");
    return { ...result, ok: false, error: "discord_unavailable" };
  }
}

/** После снятия заявки или удаления команды: сверяет все турниры, где бот выдавал роли. */
export async function syncAllTournamentRoles(sb: Client): Promise<void> {
  const { data, error } = await sb.from("discord_tournament_roles").select("tournament_id");
  if (error) return;
  for (const row of data ?? []) await syncTournamentRoles(sb, row.tournament_id);
}
