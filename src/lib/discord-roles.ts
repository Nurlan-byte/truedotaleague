// Роль турнира в Discord: игроки принятых команд получают её, при снятии заявки — теряют.
// Здесь только правила и запросы к Discord; чтение базы — в discord-roles.server.ts.

import { DIVISIONS, divisionOf } from "./divisions";

export const DISCORD_API = "https://discord.com/api/v10";

export type RoleSyncError = "not_configured" | "missing_permission" | "discord_unavailable";
export type RoleSyncResult = {
  ok: boolean;
  roleName: string | null;
  added: number;
  removed: number;
  /** Игроки состава, которых нет на сервере лиги: роль выдать некому. */
  notOnServer: number;
  error?: RoleSyncError;
  /** Дополнительные роли команд, сверенные вместе с ролью кубка. */
  teamRoles?: RoleSyncResult[];
};

export class DiscordRoleError extends Error {
  constructor(public readonly code: RoleSyncError) {
    super(code);
  }
}

/**
 * Одна общая роль на кубок для всех его сезонов: «Challenger Cup», «Amateur Cup»…
 * Турнир вне кубков получает роль по своему названию (Discord допускает до 100 символов).
 */
export function tournamentRoleName(title: string): string {
  const division = divisionOf(title);
  const cup = division ? DIVISIONS.find((d) => d.id === division)?.name : undefined;
  return (cup ?? title).trim().replace(/\s+/g, " ").slice(0, 100);
}

/** Кому выдать и у кого снять роль, чтобы она была ровно у игроков принятых команд. */
export function diffGrants(desired: readonly string[], granted: readonly string[]) {
  const want = new Set(desired);
  const have = new Set(granted);
  return { add: [...want].filter((id) => !have.has(id)), remove: [...have].filter((id) => !want.has(id)) };
}

export function roleSyncMessage(result: RoleSyncResult): { level: "warning" | "info" | "success"; text: string } | null {
  const messages = [singleRoleSyncMessage(result), ...(result.teamRoles ?? []).map(singleRoleSyncMessage)].filter((m) => m !== null);
  if (!messages.length) return null;
  const level = messages.some((m) => m.level === "warning") ? "warning" : messages.some((m) => m.level === "info") ? "info" : "success";
  return { level, text: messages.map((m) => m.text).join(" ") };
}

function singleRoleSyncMessage(result: RoleSyncResult): { level: "warning" | "info" | "success"; text: string } | null {
  if (result.error === "missing_permission")
    return { level: "warning", text: "Роли в Discord не выданы: дайте боту право «Управлять ролями» и поднимите его роль выше ролей турниров." };
  if (result.error === "not_configured") return { level: "warning", text: "Роли в Discord не выданы: бот не подключён." };
  if (result.error === "discord_unavailable") return { level: "warning", text: "Роли в Discord не выданы: Discord не ответил, попробуйте ещё раз." };
  if (result.notOnServer > 0)
    return { level: "info", text: `Роль «${result.roleName}» выдана не всем: ${result.notOnServer} игр. нет на сервере Discord.` };
  if (!result.roleName) return null;
  return { level: "success", text: `Роль «${result.roleName}» в Discord: выдана ${result.added}, снята ${result.removed}.` };
}

export type DiscordCtx = { token: string; guildId: string; request?: typeof fetch };

export async function discordRoleRequest(ctx: DiscordCtx, method: string, path: string, body?: unknown): Promise<Response> {
  const request = ctx.request ?? fetch;
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await request(`${DISCORD_API}${path}`, {
        method,
        headers: {
          authorization: `Bot ${ctx.token}`,
          "x-audit-log-reason": "TDL tournament roster",
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new DiscordRoleError("discord_unavailable");
    }
    if (response.status === 429 && attempt < 3) {
      const info = (await response.json().catch(() => ({}))) as { retry_after?: number };
      await new Promise((resolve) => setTimeout(resolve, Math.min(5000, Math.ceil((info.retry_after ?? 1) * 1000))));
      continue;
    }
    if (response.status === 401 || response.status === 403) throw new DiscordRoleError("missing_permission");
    if (response.status === 429 || response.status >= 500) throw new DiscordRoleError("discord_unavailable");
    return response;
  }
}

/** Находит роль турнира (сохранённую или по названию) либо создаёт её. */
export async function ensureTournamentRole(ctx: DiscordCtx, name: string, savedId: string | null): Promise<{ id: string; created: boolean }> {
  const list = await discordRoleRequest(ctx, "GET", `/guilds/${ctx.guildId}/roles`);
  if (!list.ok) throw new DiscordRoleError("discord_unavailable");
  const roles = (await list.json()) as { id: string; name: string; managed?: boolean }[];
  const saved = savedId ? roles.find((r) => r.id === savedId) : undefined;
  if (saved) return { id: saved.id, created: false };
  const lower = name.toLowerCase();
  const byName = roles.find((r) => !r.managed && r.name.trim().toLowerCase() === lower);
  if (byName) return { id: byName.id, created: false };
  const made = await discordRoleRequest(ctx, "POST", `/guilds/${ctx.guildId}/roles`, { name, permissions: "0", mentionable: true });
  if (!made.ok) throw new DiscordRoleError("discord_unavailable");
  const role = (await made.json()) as { id: string };
  return { id: role.id, created: true };
}

/** Выдаёт или снимает роль. "absent" — игрока нет на сервере. */
export async function setMemberRole(ctx: DiscordCtx, discordId: string, roleId: string, on: boolean): Promise<"done" | "absent"> {
  const response = await discordRoleRequest(ctx, on ? "PUT" : "DELETE", `/guilds/${ctx.guildId}/members/${discordId}/roles/${roleId}`);
  if (response.status === 404) return "absent";
  if (!response.ok) throw new DiscordRoleError("discord_unavailable");
  return "done";
}

export async function deleteRole(ctx: DiscordCtx, roleId: string): Promise<void> {
  const response = await discordRoleRequest(ctx, "DELETE", `/guilds/${ctx.guildId}/roles/${roleId}`);
  if (!response.ok && response.status !== 404) throw new DiscordRoleError("discord_unavailable");
}
