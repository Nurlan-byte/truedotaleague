import type { Player } from "./draft";

export type DraftMember = { id: string; name: string; nick: string; rating: number | null; registered: boolean };

export function searchDraftMembers<T extends { name: string; nick?: string | undefined }>(members: T[], query: string): T[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return members.filter((member) => terms.every((term) => `${member.name} ${member.nick ?? ""}`.toLocaleLowerCase().includes(term)));
}

export function addDraftMembers(players: Player[], captains: { id: string }[], members: DraftMember[]): Player[] {
  const taken = new Set([...players, ...captains].map((p) => p.id));
  const additions: Player[] = [];
  for (const member of members) {
    if (taken.has(member.id)) continue;
    taken.add(member.id);
    additions.push({ id: member.id, name: member.name, nick: member.nick, rating: member.rating ?? undefined });
  }
  return [...players, ...additions];
}