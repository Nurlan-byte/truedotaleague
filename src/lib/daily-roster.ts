import { positionLabel } from "./daily-cup";
import { discordText } from "./discord-roster";

export type RosterPlayer = { nickname: string; mmr: number; positions: number[]; paid: boolean };
export const ROSTER_CHUNK = 1900;
export const ROSTER_MAX_MESSAGES = 10;

/** The whole Daily Cup list as Discord messages: one while it fits, further ones only for a long list. */
export function dailyRosterMessages(players: RosterPlayer[]): string[] {
  const paid = players.filter((p) => p.paid).length;
  const header = `📋 **Daily Cup — список игроков**\nИгроков: ${players.length} · взнос оплатили: ${paid}\n✅ взнос оплачен · ❌ не оплачен`;
  if (!players.length) return [`${header}\n\nПока никого нет.`];
  const width = String(players.length).length;
  const lines = players.map((p, index) =>
    `\`${String(index + 1).padStart(width, "0")}\` ${p.paid ? "✅" : "❌"} **${discordText(p.nickname)}** — \`${p.mmr} MMR\` · ${p.positions.length ? positionLabel(p.positions) : "любая позиция"}`);
  const chunks = [header];
  let shown = 0;
  for (const line of lines) {
    const last = chunks.length - 1;
    const separator = last === 0 && shown === 0 ? "\n\n" : "\n";
    if ((chunks[last]?.length ?? 0) + separator.length + line.length <= ROSTER_CHUNK) chunks[last] += `${separator}${line}`;
    else if (chunks.length < ROSTER_MAX_MESSAGES) chunks.push(line);
    else { chunks[last] += `\n…и ещё ${players.length - shown}`; break; }
    shown++;
  }
  return chunks;
}
