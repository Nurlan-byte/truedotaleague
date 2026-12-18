import { DiscordRoleError, discordRoleRequest, pastDeadline, type DiscordCtx, type RoleSyncResult } from "./discord-roles";

/** Продолжаем после завершённой команды, а не начинаем каждый короткий запрос заново. */
export async function teamRoleBatch(
  teamIds: readonly string[], sync: (id: string) => Promise<RoleSyncResult>,
  deadline?: number, after: string | null = null,
): Promise<{ teamRoles: RoleSyncResult[]; nextTeamAfter?: string | null }> {
  const teamRoles: RoleSyncResult[] = [];
  let completed = after;
  for (const id of [...new Set(teamIds)].sort()) {
    if (after && id <= after) continue;
    if (pastDeadline({ deadline })) {
      teamRoles.push({ ok: false, roleName: null, added: 0, removed: 0, notOnServer: 0, error: "in_progress" });
      return { teamRoles, nextTeamAfter: completed };
    }
    const result = await sync(id);
    teamRoles.push(result);
    if (result.error === "in_progress") return { teamRoles, nextTeamAfter: completed };
    completed = id;
  }
  return { teamRoles };
}

/** Сохраняем тег полностью даже у длинного названия команды. */
export function teamRoleName(name: string, tag: string): string {
  const clean = (text: string) => text.trim().replace(/\s+/g, " ");
  const prefix = clean(tag) ? `[${clean(tag).slice(0, 8)}] ` : "";
  return `${prefix}${clean(name).slice(0, 100 - prefix.length).trimEnd()}`;
}

/** До принятия заявки и у расформированной команды роль не выдаём. Включаем запасных. */
export function teamRoleMembers(accepted: boolean, archived: boolean, discordIds: readonly (string | null)[]): string[] {
  return accepted && !archived ? [...new Set(discordIds.filter((id): id is string => !!id))] : [];
}

export async function ensureTeamRole(ctx: DiscordCtx, name: string, saved: { roleId: string; createdByBot: boolean } | null): Promise<{ id: string; created: boolean }> {
  const response = await discordRoleRequest(ctx, "GET", `/guilds/${ctx.guildId}/roles`);
  if (!response.ok) throw new DiscordRoleError("discord_unavailable");
  const roles = await response.json() as { id: string; name: string; managed?: boolean; permissions: string }[];
  const current = saved ? roles.find((r) => r.id === saved.roleId && !r.managed && r.permissions === "0") : undefined;
  if (current && current.name === name) return { id: current.id, created: saved!.createdByBot };
  // Чужую роль не переименовываем и не используем для выдачи дополнительных прав.
  if (current && saved?.createdByBot) {
    const renamed = await discordRoleRequest(ctx, "PATCH", `/guilds/${ctx.guildId}/roles/${current.id}`, { name });
    if (!renamed.ok) throw new DiscordRoleError("discord_unavailable");
    return { id: current.id, created: true };
  }
  const existing = roles.find((r) => !r.managed && r.name === name && r.permissions === "0");
  if (existing) return { id: existing.id, created: false };
  const made = await discordRoleRequest(ctx, "POST", `/guilds/${ctx.guildId}/roles`, { name, permissions: "0", mentionable: true });
  if (!made.ok) throw new DiscordRoleError("discord_unavailable");
  const role = await made.json() as { id: string };
  return { id: role.id, created: true };
}