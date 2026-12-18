// Роль турнира в Discord: игроки принятых команд получают её, при снятии заявки — теряют.
// Здесь только правила и запросы к Discord; чтение базы — в discord-roles.server.ts.

import { DIVISIONS, divisionOf } from "./divisions";

export const DISCORD_API = "https://discord.com/api/v10";

/** "in_progress" — отведённое на один запрос время вышло; следующий вызов продолжит с того же места. */
export type RoleSyncError = "not_configured" | "missing_permission" | "discord_unavailable" | "in_progress";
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
  /** Последняя завершённая команда; null — этап команд ещё не начат. */
  nextTeamAfter?: string | null;
  /** Роли сверены, но общий список команд в канале обновить не удалось. */
  rosterFailed?: boolean;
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

/** audience: у игрока нет кнопки «Обновить роли Discord», ему подсказываем обратиться к администратору. */
export function roleSyncMessage(result: RoleSyncResult, audience: "staff" | "player" = "staff"): { level: "warning" | "info" | "success"; text: string } | null {
  if (roleSyncPending(result))
    return {
      level: "warning",
      text: audience === "staff"
        ? "Роли в Discord обновлены не до конца: Discord отвечает медленно. Нажмите «Обновить роли Discord» ещё раз, чтобы продолжить."
        : "Изменения сохранены, роль в Discord ещё обновляется. Если она не появится, попросите администратора обновить роли в турнире.",
    };
  const messages = [singleRoleSyncMessage(result), ...(result.teamRoles ?? []).map(singleRoleSyncMessage)].filter((m) => m !== null);
  if (result.rosterFailed) messages.push({ level: "warning", text: "Общий список команд в Discord не обновлён: нажмите «Обновить роли Discord» ещё раз." });
  if (!messages.length) return null;
  const level = messages.some((m) => m.level === "warning") ? "warning" : messages.some((m) => m.level === "info") ? "info" : "success";
  return { level, text: messages.map((m) => m.text).join(" ") };
}

/** Обновление не уложилось в один запрос и должно быть продолжено. */
export function roleSyncPending(result: RoleSyncResult): boolean {
  return result.error === "in_progress" || (result.teamRoles ?? []).some((r) => r.error === "in_progress");
}

/** Складывает выданное и снятое за предыдущие запросы с результатом последнего. */
export function mergeRoleSync(previous: RoleSyncResult | null, next: RoleSyncResult): RoleSyncResult {
  if (!previous) return next;
  const before = new Map<string, RoleSyncResult>();
  for (const r of previous.teamRoles ?? []) if (r.roleName) before.set(r.roleName, r);
  const add = (now: RoleSyncResult, old: RoleSyncResult | undefined): RoleSyncResult =>
    old ? { ...now, added: now.added + old.added, removed: now.removed + old.removed } : now;
  const merged = add(next, previous);
  const seen = new Set<string>();
  const teamRoles = (next.teamRoles ?? []).map((r) => {
    if (r.roleName) seen.add(r.roleName);
    return add(r, r.roleName ? before.get(r.roleName) : undefined);
  });
  for (const [name, r] of before) if (!seen.has(name)) teamRoles.push(r);
  return { ...merged, roleName: next.roleName ?? previous.roleName, teamRoles };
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

/** deadline — момент (мс), после которого новые запросы к Discord не начинаются: долгий запрос обрывается у пользователя. */
export type DiscordCtx = { token: string; guildId: string; request?: typeof fetch; deadline?: number };

export function pastDeadline(ctx: Pick<DiscordCtx, "deadline">, extraMs = 0): boolean {
  return ctx.deadline !== undefined && Date.now() + extraMs > ctx.deadline;
}

export async function discordRoleRequest(ctx: DiscordCtx, method: string, path: string, body?: unknown): Promise<Response> {
  const request = ctx.request ?? fetch;
  for (let attempt = 0; ; attempt++) {
    if (pastDeadline(ctx)) throw new DiscordRoleError("in_progress");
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
      const wait = Math.min(5000, Math.ceil((info.retry_after ?? 1) * 1000));
      if (pastDeadline(ctx, wait)) throw new DiscordRoleError("in_progress");
      await new Promise((resolve) => setTimeout(resolve, wait));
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
