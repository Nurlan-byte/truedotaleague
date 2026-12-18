import type { DraftMember } from "./draft-directory";
import { DISCORD_GUILD_ID } from "./discord.server";

export type GuildMember = { user: { id: string; username: string; global_name?: string | null; bot?: boolean }; nick?: string | null; roles: string[] };
type Role = { id: string; name: string };
export const DRAFT_MEMBER_PAGE_SIZE = 200;

export function memberRating(member: GuildMember, roles: Role[]): number | null {
  let rating: number | null = null;
  for (const role of roles) {
    if (!member.roles.includes(role.id)) continue;
    const match = /^comp[a-z]*\s*rating\s*:?\s*(\d+)/i.exec(role.name.trim());
    if (match) rating = Math.max(rating ?? 0, Number(match[1]));
  }
  return rating;
}

export async function draftMember(member: GuildMember, roles: Role[], profileId?: string): Promise<DraftMember> {
  // Unregistered people are draft entries, never new website accounts. Hide raw Discord IDs.
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${DISCORD_GUILD_ID}:${member.user.id}`));
  const key = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return {
    id: profileId ? `site:${profileId}` : `discord:${key}`,
    name: member.nick || member.user.global_name || member.user.username,
    nick: member.user.username,
    rating: memberRating(member, roles),
    registered: !!profileId,
  };
}

export async function fetchDraftMemberPage(after?: string) {
  const token = process.env["DISCORD_BOT_TOKEN"];
  if (!token) throw new Error("Бот Discord не настроен.");
  const headers = { authorization: `Bot ${token}`, "user-agent": "DiscordBot (https://truedotaleague.kz, 1.0)" };
  const params = new URLSearchParams({ limit: String(DRAFT_MEMBER_PAGE_SIZE), ...(after ? { after } : {}) });
  const response = await fetch(`https://discord.com/api/v10/guilds/${DISCORD_GUILD_ID}/members?${params}`, { headers, signal: AbortSignal.timeout(6000) });
  if (!response.ok) {
    console.error("Discord draft members unavailable", response.status);
    if (response.status === 403) throw new Error("Discord не разрешил загрузить участников. В настройках бота TrueDotaLeague включите Server Members Intent (Discord Developer Portal → Bot). Одних прав администратора недостаточно.");
    if (response.status === 429) throw new Error("Discord временно ограничил запросы. Подождите и обновите список позже.");
    throw new Error("Не удалось загрузить участников Discord. Попробуйте позже.");
  }
  const members = await response.json() as GuildMember[];
  const rolesResponse = await fetch(`https://discord.com/api/v10/guilds/${DISCORD_GUILD_ID}/roles`, { headers, signal: AbortSignal.timeout(6000) });
  if (!rolesResponse.ok) throw new Error("Не удалось получить Competitive Rating из Discord. Обновите список позже.");
  const roles = await rolesResponse.json() as Role[];
  return { members: members.filter((member) => !member.user.bot), roles, next: members.length ? members[members.length - 1]?.user.id ?? null : null };
}