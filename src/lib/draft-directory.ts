import { TEAM_COLORS, type DraftState, type Player } from "./draft";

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
/** Select captains only from the shared list, never duplicate them in the pick pool. */
export function selectDraftCaptain(state: DraftState, id: string): DraftState {
  if (state.phase !== "setup" || state.captains.some((c) => c.id === id)) return state;
  const player = state.players.find((p) => p.id === id);
  if (!player) return state;
  return { ...state, players: state.players.filter((p) => p.id !== id), captains: [...state.captains, {
    ...player, team: `Команда ${player.name}`, color: TEAM_COLORS[state.captains.length % TEAM_COLORS.length]!,
  }] };
}

export function returnDraftCaptain(state: DraftState, id: string): DraftState {
  if (state.phase !== "setup") return state;
  const captain = state.captains.find((c) => c.id === id);
  if (!captain) return state;
  const { team: _team, color: _color, ...player } = captain;
  return { ...state, captains: state.captains.filter((c) => c.id !== id), players: state.players.some((p) => p.id === id) ? state.players : [...state.players, player] };
}
