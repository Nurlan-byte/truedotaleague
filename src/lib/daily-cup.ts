export type Team = string;
/** Spreadsheet-style labels preserve A–H and extend without a fixed team limit. */
export function teamLabel(index: number): Team {
  let n = index + 1;
  let label = "";
  while (n > 0) {
    label = String.fromCharCode(65 + (n - 1) % 26) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}
export const captainPlayers = (draft: Pick<DailyDraft, "captain_players" | "captain_a_player" | "captain_b_player">) =>
  draft.captain_players ?? [draft.captain_a_player, draft.captain_b_player];
export const draftTeams = (draft: { team_count?: number; captain_players?: (string | null)[] }) =>
  Array.from({ length: draft.captain_players?.length ?? draft.team_count ?? 2 }, (_, i) => teamLabel(i));
export type DraftStatus = "setup" | "live" | "paused" | "completed";
export type PickOrder = "snake" | "alternate";

export type DailyPlayer = { id: string; nickname: string; mmr: number; dotabuff_url: string; pos: number | null; positions: number[]; active: boolean; created_at: string };
export type DailyPrivate = { id: string; discord_username: string; notes: string; paid: boolean };
export type DailyDraft = {
  id: string; title: string; status: DraftStatus; pick_order: PickOrder; team_size: number; pick_seconds: number; first_team: Team;
  captain_players?: (string | null)[]; team_count?: number;
  captain_a_player: string | null; captain_b_player: string | null; turn_override: Team | null; turn_started_at: string | null;
  paused_remaining: number | null; created_at: string; started_at: string | null; completed_at: string | null;
};
export type DailyEntry = {
  id: string; draft_id: string; player_id: string | null; nickname: string; mmr: number; pos: number | null; positions: number[];
  team: Team | null; is_captain: boolean; pick_no: number | null; picked_at: string | null;
};
/** A person on the league's Discord server, offered for quick registration. */
export type DraftMember = { id: string; name: string; nick: string; rating: number | null; registered: boolean };

export const POSITIONS: Record<number, string> = { 1: "Carry", 2: "Mid", 3: "Offlane", 4: "Soft Support", 5: "Hard Support" };
export const normalizePositions = (positions: readonly number[] | null | undefined): number[] =>
  [...new Set((positions ?? []).filter((pos) => Number.isInteger(pos) && pos >= 1 && pos <= 5))].sort((a, b) => a - b);
export const positionNumbers = (positions: readonly number[] | null | undefined) => normalizePositions(positions).join("/");
export const positionLabel = (positions: readonly number[] | null | undefined) => {
  const valid = normalizePositions(positions);
  return valid.length ? `${valid.join("/")} · ${valid.map((pos) => POSITIONS[pos]).join(" / ")}` : "Любая";
};
export const STATUS_LABEL: Record<DraftStatus, string> = { setup: "Подготовка", live: "Идёт драфт", paused: "Пауза", completed: "Завершён" };

/** Whose pick it is; mirrors the database rule so every screen agrees with the server. */
export function turnTeam(draft: Pick<DailyDraft, "status" | "pick_order" | "first_team" | "turn_override" | "team_count">, entries: Pick<DailyEntry, "team" | "pick_no">[]): Team | null {
  if (draft.status !== "live" && draft.status !== "paused") return null;
  const picks = entries.filter((e) => e.pick_no !== null).length;
  const teams = draftTeams(draft);
  if (!entries.some((e) => e.team === null)) return null;
  const firstIndex = Math.max(0, teams.indexOf(draft.first_team));
  const round = Math.floor(picks / teams.length);
  const offset = draft.pick_order === "snake" && round % 2 === 1 ? teams.length - 1 - picks % teams.length : picks % teams.length;
  const scheduled = draft.turn_override ?? teams[(firstIndex + offset) % teams.length]!;
  return teams.includes(scheduled) ? scheduled : teams[0] ?? null;
}

export function teamRoster(entries: DailyEntry[], team: Team): DailyEntry[] {
  return entries.filter((e) => e.team === team).sort((x, y) => Number(y.is_captain) - Number(x.is_captain) || (x.pick_no ?? 0) - (y.pick_no ?? 0));
}
export const teamMmr = (entries: DailyEntry[], team: Team) => teamRoster(entries, team).reduce((sum, e) => sum + e.mmr, 0);
export function teamAverage(entries: DailyEntry[], team: Team): number {
  const roster = teamRoster(entries, team);
  return roster.length ? Math.round(teamMmr(entries, team) / roster.length) : 0;
}
export const pickHistory = (entries: DailyEntry[]) => entries.filter((e) => e.pick_no !== null).sort((x, y) => (x.pick_no ?? 0) - (y.pick_no ?? 0));
export const teamName = (entries: DailyEntry[], team: Team) => {
  const captain = entries.find((e) => e.team === team && e.is_captain);
  return captain ? `Team ${captain.nickname}` : `Team ${team}`;
};

/** Seconds left on the shared turn timer, from the server's start time and the local clock offset. */
export function remainingSeconds(draft: Pick<DailyDraft, "status" | "pick_seconds" | "turn_started_at" | "paused_remaining">, serverNowMs: number): number | null {
  if (draft.status === "paused") return draft.paused_remaining ?? draft.pick_seconds;
  if (draft.status !== "live" || !draft.turn_started_at) return null;
  const left = draft.pick_seconds - (serverNowMs - new Date(draft.turn_started_at).getTime()) / 1000;
  return Math.max(0, Math.min(draft.pick_seconds, Math.ceil(left)));
}

export type PlayerStatus = "available" | "captain" | "in_team" | "inactive";
export const PLAYER_STATUS_LABEL: Record<PlayerStatus, string> = { available: "Доступен", captain: "Капитан", in_team: "В команде", inactive: "Не участвует" };

export function playerStatus(player: Pick<DailyPlayer, "id" | "active">, draft: DailyDraft | null, entries: DailyEntry[]): PlayerStatus {
  if (draft && draft.status !== "completed") {
    if (captainPlayers(draft).includes(player.id)) return "captain";
    const entry = entries.find((e) => e.player_id === player.id);
    if (entry?.is_captain) return "captain";
    if (entry?.team) return "in_team";
  }
  return player.active ? "available" : "inactive";
}

export type PoolFilter = { q?: string | undefined; pos?: number | undefined; sort?: string | undefined; min?: number | undefined };
export function filterPool<T extends { nickname: string; mmr: number; positions: number[] }>(list: T[], filter: PoolFilter, extra?: (item: T) => string): T[] {
  const terms = (filter.q ?? "").trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter((item) => {
    const text = `${item.nickname} ${extra?.(item) ?? ""}`.toLocaleLowerCase();
    return terms.every((t) => text.includes(t)) && (!filter.pos || item.positions.includes(filter.pos)) && (!filter.min || item.mmr >= filter.min);
  });
  if (filter.sort === "mmr_asc") return shown.sort((x, y) => x.mmr - y.mmr || x.nickname.localeCompare(y.nickname));
  if (filter.sort === "name") return shown.sort((x, y) => x.nickname.localeCompare(y.nickname));
  return shown.sort((x, y) => y.mmr - x.mmr || x.nickname.localeCompare(y.nickname));
}

export function searchDraftMembers<T extends { name: string; nick?: string | undefined }>(members: T[], query: string): T[] {
  const terms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return members.filter((member) => terms.every((term) => `${member.name} ${member.nick ?? ""}`.toLocaleLowerCase().includes(term)));
}

export type ImportRow = { nickname: string; discord: string; mmr: number; positions: number[]; dotabuff: string; notes: string };
/**
 * Parse a pasted list or CSV: one player per line, fields split by comma, semicolon or tab.
 * The first field is the nickname; a number above 5 is MMR, 1–5 is a position (several can use 3/4),
 * a link is Dotabuff, the first other text is the Discord username and the rest are notes.
 */
export function parsePlayerList(text: string): { rows: ImportRow[]; errors: string[] } {
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, index) => {
    const fields = raw.split(/[,;\t]/).map((f) => f.trim().replace(/^"(.*)"$/, "$1"));
    const nickname = fields[0] ?? "";
    if (!raw.trim()) return;
    if (index === 0 && /^(nickname|ник|player|игрок)$/i.test(nickname)) return;
    const line = index + 1;
    if (!nickname) return void errors.push(`Строка ${line}: нет ника`);
    if (nickname.length > 40) return void errors.push(`Строка ${line}: ник длиннее 40 символов`);
    const key = nickname.toLocaleLowerCase();
    if (seen.has(key)) return void errors.push(`Строка ${line}: «${nickname}» повторяется`);
    const row: ImportRow = { nickname, discord: "", mmr: 0, positions: [], dotabuff: "", notes: "" };
    let bad = false;
    for (const field of fields.slice(1)) {
      if (!field) continue;
      if (/^\d+(?:\s*[\/|+]\s*\d+)+$/.test(field)) {
        const positions = field.split(/[\/|+]/).map(Number);
        if (positions.some((pos) => pos < 1 || pos > 5)) { errors.push(`Строка ${line}: позиции только от 1 до 5`); bad = true; }
        else row.positions.push(...positions);
      } else if (/^\d+$/.test(field)) {
        const n = Number(field);
        if (n >= 1 && n <= 5) row.positions.push(n);
        else if (n <= 20000 && row.mmr === 0) row.mmr = n;
        else { errors.push(`Строка ${line}: непонятное число ${field}`); bad = true; }
      } else if (/^https?:\/\//i.test(field)) row.dotabuff = field;
      else if (!row.discord) row.discord = field.slice(0, 40);
      else row.notes = row.notes ? `${row.notes}, ${field}` : field;
    }
    if (bad) return;
    seen.add(key);
    rows.push({ ...row, positions: normalizePositions(row.positions), notes: row.notes.slice(0, 500) });
  });
  return { rows, errors };
}

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export function exportCsv(draft: DailyDraft, entries: DailyEntry[]): string {
  const lines = [["Team", "Role", "Pick", "Nickname", "MMR", "Positions"].join(",")];
  for (const team of draftTeams(draft)) {
    for (const e of teamRoster(entries, team)) {
      lines.push([teamName(entries, team), e.is_captain ? "Captain" : "Player", e.pick_no ?? "", e.nickname, e.mmr, positionNumbers(e.positions)].map(csvCell).join(","));
    }
  }
  return `${csvCell(draft.title)}\n${lines.join("\n")}\n`;
}

const md = (text: string) => text.replace(/([\\*_~`|>#\[\]()-])/g, "\\$1");
export function exportDiscord(draft: DailyDraft, entries: DailyEntry[]): string {
  const block = (team: Team) => [
    `**${md(teamName(entries, team))}** — ${teamMmr(entries, team)} MMR (средний ${teamAverage(entries, team)})`,
    ...teamRoster(entries, team).map((e) => `${e.is_captain ? "👑" : `${e.pick_no}.`} ${md(e.nickname)} — ${e.mmr}${positionNumbers(e.positions) ? ` · pos ${positionNumbers(e.positions)}` : ""}`),
  ].join("\n");
  return `🏆 **${md(draft.title)} — DRAFT COMPLETED**\n\n${draftTeams(draft).map(block).join("\n\n")}`;
}

const ERRORS: Record<string, string> = {
  forbidden: "Это действие доступно только администратору или модератору.",
  nickname_required: "Укажите ник игрока.",
  bad_mmr: "MMR должен быть числом от 0 до 20 000.",
  bad_position: "Позиции — от 1 до 5, без повторов.",
  bad_link: "Ссылка Dotabuff должна начинаться с https://",
  bad_list: "Список пуст или в нём больше 300 игроков.",
  player_not_found: "Игрок уже удалён. Обновите страницу.",
  player_in_team: "Игрок уже в команде текущего драфта. Сначала отмените пик или сбросьте драфт.",
  draft_open: "Сначала завершите текущий драфт.",
  bad_settings: "Проверьте настройки: размер команды 2–10, время на ход 10–600 секунд.",
  not_in_setup: "Драфт уже начался — настройки и капитаны меняются только до старта.",
  same_captain: "Капитаны должны быть разными игроками.",
  captain_not_in_pool: "Капитан должен быть в общем списке и участвовать в драфте.",
  bad_captain_count: "Выберите минимум две команды. Верхнего предела нет.",
  captains_required: "Выберите капитана для каждой команды.",
  pool_empty: "В пуле нет игроков для выбора. Добавьте игроков.",
  draft_paused: "Драфт на паузе. Продолжите его, чтобы выбирать игроков.",
  draft_not_live: "Драфт сейчас не идёт.",
  not_your_turn: "Выбирать игроков может только модератор.",
  player_taken: "Этот игрок уже выбран.",
  nothing_to_undo: "Пока нет пиков, которые можно отменить.",
};
export function dailyError(error: unknown): string {
  const message = error instanceof Error ? error.message : typeof error === "object" && error && "message" in error ? String((error as { message: unknown }).message) : "";
  const code = Object.keys(ERRORS).find((key) => message.includes(key));
  if (code) return ERRORS[code]!;
  if (/check constraint|violates/i.test(message)) return "Проверьте заполненные поля: слишком длинное или недопустимое значение.";
  return "Не удалось сохранить. Проверьте соединение и попробуйте ещё раз.";
}
