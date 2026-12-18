import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { DISCORD_GUILD_ID } from "./discord.server";
import { DiscordRoleError, diffGrants, pastDeadline, setMemberRole, type RoleSyncResult, type DiscordCtx } from "./discord-roles";
import { ensureTeamRole, teamRoleMembers, teamRoleName } from "./discord-team-roles";

type Client = SupabaseClient<Database>;

/** Вызывающий проверяет права; состав и допуск берём только из базы, не из запроса. */
export async function syncTeamRoles(sb: Client, teamId: string, deadline?: number): Promise<RoleSyncResult> {
  const result: RoleSyncResult = { ok: true, roleName: null, added: 0, removed: 0, notOnServer: 0 };
  const lease = crypto.randomUUID();
  let claimed = false;
  try {
    const { data: team, error: teamError } = await sb.from("teams").select("name, tag, archived_at").eq("id", teamId).maybeSingle();
    if (teamError) throw teamError;
    const { data: accepted, error: acceptedError } = await sb.from("applications").select("id").eq("team_id", teamId).eq("status", "accepted").limit(1);
    if (acceptedError) throw acceptedError;
    const { data: previous, error: previousError } = await sb.from("discord_team_roles").select("role_id, role_name").eq("team_id", teamId).maybeSingle();
    if (previousError) throw previousError;
    if (!previous && (!team || team.archived_at || !accepted?.length)) return result;
    const { data: lock, error: lockError } = await sb.rpc("claim_discord_team_role", { p_team_id: teamId, p_token: lease });
    if (lockError) throw lockError;
    // Роль команды сейчас обновляет другой запрос (или он оборвался): это не сбой Discord, нужно продолжить позже.
    if (!lock) return { ...result, roleName: previous?.role_name ?? null, ok: false, error: "in_progress" };
    claimed = true;
    // После получения блокировки читаем актуальную привязку роли и список выдач.
    const { data: saved, error: savedError } = await sb.from("discord_team_roles").select("*").eq("team_id", teamId).single();
    if (savedError) throw savedError;
    result.roleName = saved.role_name;
    const { data: grants, error: grantsError } = await sb.from("discord_team_role_grants").select("discord_id, role_id").eq("team_id", teamId);
    if (grantsError) throw grantsError;
    const { data: members, error: membersError } = await sb.from("team_members").select("profile_id").eq("team_id", teamId);
    if (membersError) throw membersError;
    const ids = [...new Set((members ?? []).map((m) => m.profile_id).filter((id): id is string => !!id))];
    let discordIds: (string | null)[] = [];
    if (ids.length) {
      const { data: profiles, error } = await sb.from("profiles").select("discord_id").in("id", ids);
      if (error) throw error;
      discordIds = (profiles ?? []).map((p) => p.discord_id);
    }
    const desired = teamRoleMembers(!!accepted?.length, !team || !!team.archived_at, discordIds);
    const token = process.env["DISCORD_BOT_TOKEN"];
    if (!token) return { ...result, ok: false, error: "not_configured" };
    const ctx: DiscordCtx = { token, guildId: DISCORD_GUILD_ID, ...(deadline === undefined ? {} : { deadline }) };
    let roleId = saved.role_id;
    if (desired.length && team) {
      const name = teamRoleName(team.name, team.tag);
      const role = await ensureTeamRole(ctx, name, saved.role_id ? { roleId: saved.role_id, createdByBot: saved.created_by_bot } : null);
      roleId = role.id;
      result.roleName = name;
      const { error } = await sb.from("discord_team_roles").update({ role_id: role.id, role_name: name, created_by_bot: role.created, updated_at: new Date().toISOString() }).eq("team_id", teamId).eq("lock_token", lease);
      if (error) throw error;
    }
    const revoke = async (id: string, role: string) => {
      await setMemberRole(ctx, id, role, false);
      const { error } = await sb.from("discord_team_role_grants").delete().eq("team_id", teamId).eq("discord_id", id);
      if (error) throw error;
      result.removed++;
    };
    for (const grant of grants ?? []) if (grant.role_id !== roleId) await revoke(grant.discord_id, grant.role_id);
    const valid = (grants ?? []).filter((g) => g.role_id === roleId).map((g) => g.discord_id);
    const { add, remove } = diffGrants(desired, valid);
    if (roleId) {
      for (const id of add) {
        if (await setMemberRole(ctx, id, roleId, true) === "absent") { result.notOnServer++; continue; }
        const { error } = await sb.from("discord_team_role_grants").upsert({ team_id: teamId, discord_id: id, role_id: roleId });
        if (error) throw error;
        result.added++;
      }
      for (const id of remove) await revoke(id, roleId);
    }
    // Пустую роль оставляем для повторной регистрации; роли кубков не трогаем.
    return result;
  } catch (error) {
    if (!(error instanceof DiscordRoleError && error.code === "in_progress")) console.error("Discord team role sync failed", error instanceof DiscordRoleError ? error.code : "database_or_network");
    return { ...result, ok: false, error: error instanceof DiscordRoleError ? error.code : "discord_unavailable" };
  } finally {
    if (claimed) {
      const { error } = await sb.from("discord_team_roles").update({ lock_token: null, locked_until: null }).eq("team_id", teamId).eq("lock_token", lease);
      if (error) console.error("Discord team role lease release failed", error.code);
    }
  }
}

export async function syncTournamentTeamRoles(sb: Client, tournamentId: string, deadline?: number): Promise<RoleSyncResult[]> {
  const { data: apps, error } = await sb.from("applications").select("team_id").eq("tournament_id", tournamentId);
  if (error) return [{ ok: false, roleName: null, added: 0, removed: 0, notOnServer: 0, error: "discord_unavailable" }];
  const results: RoleSyncResult[] = [];
  for (const id of new Set((apps ?? []).map((a) => a.team_id))) {
    // Время запроса вышло — остальные команды обработает следующий вызов.
    if (pastDeadline({ ...(deadline === undefined ? {} : { deadline }) })) {
      results.push({ ok: false, roleName: null, added: 0, removed: 0, notOnServer: 0, error: "in_progress" });
      break;
    }
    results.push(await syncTeamRoles(sb, id, deadline));
  }
  return results;
}

/** Удаление турнира: проверяем только ранее отслеживаемые роли, порциями. */
export async function syncTrackedTeamRoles(sb: Client): Promise<void> {
  let after: string | null = null;
  for (;;) {
    let query = sb.from("discord_team_roles").select("team_id").order("team_id").limit(50);
    if (after) query = query.gt("team_id", after);
    const { data, error } = await query;
    if (error || !data?.length) return;
    for (const row of data) await syncTeamRoles(sb, row.team_id);
    after = data[data.length - 1]!.team_id;
  }
}