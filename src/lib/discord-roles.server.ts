import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DISCORD_GUILD_ID } from "./discord.server";
import {
  DiscordRoleError, diffGrants, ensureTournamentRole, setMemberRole, tournamentRoleName,
  type DiscordCtx, type RoleSyncResult,
} from "./discord-roles";

type Client = SupabaseClient<Database>;

/**
 * Приводит роль турнира в Discord к принятым заявкам. Вызывающий сам проверяет права.
 * Не бросает ошибок: сбой Discord не должен отменять решение по заявке.
 */
export async function syncTournamentRoles(sb: Client, tournamentId: string, deadline?: number): Promise<RoleSyncResult> {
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
    const ctx: DiscordCtx = { token, guildId: DISCORD_GUILD_ID, ...(deadline === undefined ? {} : { deadline }) };

    // Роль общая для всех сезонов кубка: в Discord снимаем её, только если игрок не получил её за другой турнир.
    const keptElsewhere = async (discordId: string, roleId: string) => {
      const { count, error } = await sb.from("discord_role_grants").select("tournament_id", { count: "exact", head: true })
        .eq("discord_id", discordId).eq("role_id", roleId).neq("tournament_id", tournamentId);
      if (error) throw error;
      return (count ?? 0) > 0;
    };
    const revoke = async (discordId: string, roleId: string) => {
      if (!(await keptElsewhere(discordId, roleId))) await setMemberRole(ctx, discordId, roleId, false);
      const { error } = await sb.from("discord_role_grants").delete().eq("tournament_id", tournamentId).eq("discord_id", discordId);
      if (error) throw error;
    };

    if (!tournament) {
      // Турнир удалён полностью: общую роль кубка не удаляем, только снимаем её с игроков этого турнира.
      for (const g of grants ?? []) await revoke(g.discord_id, g.role_id);
      const { error } = await sb.from("discord_tournament_roles").delete().eq("tournament_id", tournamentId);
      if (error) throw error;
      return { ...result, removed: granted.length };
    }

    const name = tournamentRoleName(tournament.title);
    // Сменилось правило названия — сохранённая роль больше не подходит, ищем роль с новым названием.
    const role = await ensureTournamentRole(ctx, name, saved?.role_name === name ? saved.role_id : null);
    result.roleName = name;
    if (!saved || saved.role_id !== role.id) {
      const { error } = await sb.from("discord_tournament_roles").upsert({
        tournament_id: tournamentId, role_id: role.id, role_name: name,
        created_by_bot: role.created, updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }

    // Выдачи другой (старой или пересозданной) роли снимаем, затем выдаём актуальную заново.
    for (const g of (grants ?? []).filter((g) => g.role_id !== role.id)) await revoke(g.discord_id, g.role_id);
    const valid = (grants ?? []).filter((g) => g.role_id === role.id).map((g) => g.discord_id);
    const { add, remove } = diffGrants(desired, valid);
    for (const id of add) {
      if ((await setMemberRole(ctx, id, role.id, true)) === "absent") { result.notOnServer++; continue; }
      const { error } = await sb.from("discord_role_grants").upsert({ tournament_id: tournamentId, discord_id: id, role_id: role.id });
      if (error) throw error;
      result.added++;
    }
    for (const id of remove) {
      await revoke(id, role.id);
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
export async function syncAllTournamentRoles(sb: Client, deadline?: number): Promise<void> {
  const { data, error } = await sb.from("discord_tournament_roles").select("tournament_id");
  if (error) return;
  for (const row of data ?? []) {
    if (deadline !== undefined && Date.now() >= deadline) break;
    await syncTournamentRoles(sb, row.tournament_id, deadline);
  }
}
