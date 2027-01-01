import { describe, expect, it } from "vitest";
import {
  teamLabel, dailyError, draftTeams, exportCsv, exportDiscord, filterPool, parsePlayerList, playerStatus, positionLabel, remainingSeconds, teamMmr, turnTeam,
  type DailyDraft, type DailyEntry, type Team,
} from "./daily-cup";

const TEAMS = draftTeams({ team_count: 8 });

const draft = (over: Partial<DailyDraft> = {}): DailyDraft => ({
  id: "d", title: "Daily Cup #1", status: "live", pick_order: "snake", team_size: 5, pick_seconds: 60, first_team: "A",
  captain_a_player: "ca", captain_b_player: "cb", turn_override: null, turn_started_at: "2026-12-18T12:00:00Z",
  paused_remaining: null, created_at: "", started_at: null, completed_at: null, ...over,
});
const entry = (id: string, team: Team | null, pick_no: number | null, over: Partial<DailyEntry> = {}): DailyEntry => ({
  id, draft_id: "d", player_id: id, nickname: id, mmr: 1000, pos: null, positions: [], team, is_captain: false, pick_no, picked_at: null, ...over,
});
const base = () => [entry("ca", "A", null, { is_captain: true }), entry("cb", "B", null, { is_captain: true }), ...Array.from({ length: 10 }, (_, i) => entry(`p${i}`, null, null))];

function play(d: DailyDraft, picks: number): Team[] {
  const entries = base();
  const order: Team[] = [];
  for (let i = 0; i < picks; i++) {
    const team = turnTeam(d, entries);
    if (!team) break;
    order.push(team);
    const free = entries.find((e) => e.team === null)!;
    free.team = team; free.pick_no = i + 1;
  }
  return order;
}

describe("daily cup pick order", () => {
  it("snake draft uses the whole pool and then completes", () => {
    expect(play(draft(), 20)).toEqual(["A", "B", "B", "A", "A", "B", "B", "A", "A", "B"]);
  });
  it("alternate order goes A B A B", () => {
    expect(play(draft({ pick_order: "alternate" }), 4)).toEqual(["A", "B", "A", "B"]);
  });
  it("team B can pick first", () => {
    expect(play(draft({ first_team: "B" }), 4)).toEqual(["B", "A", "A", "B"]);
  });
  it("a passed turn chooses the requested captain without a roster-size cutoff", () => {
    expect(turnTeam(draft({ turn_override: "B" }), base())).toBe("B");
    const full = [...base(), ...[1, 2, 3, 4].map((n) => entry(`a${n}`, "A", n))];
    expect(turnTeam(draft({ turn_override: "A", team_size: 2 }), full)).toBe("A");
  });
  it("no turn before the start, after the end or when the pool is empty", () => {
    expect(turnTeam(draft({ status: "setup" }), base())).toBeNull();
    expect(turnTeam(draft({ status: "completed" }), base())).toBeNull();
    expect(turnTeam(draft(), base().slice(0, 2))).toBeNull();
  });
  it("allows any pool size and leaves teams uneven until the pool is empty", () => {
    const d = draft({ team_size: 2, pick_order: "alternate" });
    const entries = [entry("ca", "A", null, { is_captain: true }), entry("cb", "B", null, { is_captain: true }), ...Array.from({ length: 5 }, (_, i) => entry(`odd${i}`, null, null))];
    const order: Team[] = [];
    for (let i = 0; i < 5; i++) {
      const team = turnTeam(d, entries)!;
      order.push(team);
      const free = entries.find((e) => e.team === null)!;
      free.team = team; free.pick_no = i + 1;
    }
    expect(order).toEqual(["A", "B", "A", "B", "A"]);
    expect(entries.filter((e) => e.team === "A")).toHaveLength(4);
    expect(entries.filter((e) => e.team === "B")).toHaveLength(3);
    expect(turnTeam(d, entries)).toBeNull();
  });
});

describe("daily draft eight teams", () => {
  const eight = (freeCount = 40) => [
    ...TEAMS.map((team) => entry(`cap${team}`, team, null, { is_captain: true })),
    ...Array.from({ length: freeCount }, (_, i) => entry(`free${i}`, null, null)),
  ];
  it("supports eight separate captain rosters and consumes the whole pool", () => {
    const d = draft({ team_count: 8 });
    const entries = eight();
    const order: Team[] = [];
    for (let i = 0; i < 40; i++) {
      const team = turnTeam(d, entries);
      if (!team) break;
      order.push(team);
      const free = entries.find((e) => e.team === null)!;
      free.team = team; free.pick_no = i + 1;
    }
    expect(order).toEqual([...TEAMS, ...[...TEAMS].reverse(), ...TEAMS, ...[...TEAMS].reverse(), ...TEAMS]);
    expect(TEAMS.map((team) => entries.filter((e) => e.team === team).length)).toEqual([6,6,6,6,6,6,6,6]);
    expect(turnTeam(d, entries)).toBeNull();
  });
  it("keeps picking beyond five per team when the pool is not divisible by eight", () => {
    const d = draft({ team_count: 8 });
    const entries = eight(43);
    const order: Team[] = [];
    for (let i = 0; i < 43; i++) {
      const team = turnTeam(d, entries)!;
      order.push(team);
      const free = entries.find((e) => e.team === null)!;
      free.team = team; free.pick_no = i + 1;
    }
    expect(order).toHaveLength(43);
    expect(TEAMS.map((team) => entries.filter((e) => e.team === team).length)).toEqual([6,6,6,6,6,7,7,7]);
    expect(turnTeam(d, entries)).toBeNull();
  });
  it("rotates circular picks from any of the eight teams", () => {
    const d = draft({ team_count: 8, pick_order: "alternate", first_team: "H" });
    const entries = eight();
    const order: Team[] = [];
    for (let i = 0; i < 9; i++) {
      const team = turnTeam(d, entries)!;
      order.push(team);
      const free = entries.find((e) => e.team === null)!;
      free.team = team; free.pick_no = i + 1;
    }
    expect(order).toEqual(["H","A","B","C","D","E","F","G","H"]);
  });
  it("honors a passed turn beyond B without skipping a full roster", () => {
    const entries = [...eight(), ...[1,2,3,4].map((n) => entry(`g${n}`, "G", n))];
    expect(turnTeam(draft({ team_count: 8, turn_override: "G" }), entries)).toBe("G");
  });
  it("recognizes the eighth captain and exports all eight teams", () => {
    const d = draft({ team_count: 8, captain_players: TEAMS.map((t) => `cap${t}`) });
    const entries = eight();
    expect(draftTeams(d)).toEqual(TEAMS);
    expect(playerStatus({ id: "capH", active: true }, d, entries)).toBe("captain");
    expect(exportCsv(d, entries)).toContain("Team capH,Captain,,capH,1000");
    expect(exportDiscord(d, entries)).toContain("**Team capH**");
  });
});

describe("unlimited daily captains", () => {
  it("generates team labels beyond eight and beyond the alphabet", () => {
    expect([7, 8, 25, 26, 27, 51, 52, 701, 702].map(teamLabel)).toEqual(["H", "I", "Z", "AA", "AB", "AZ", "BA", "ZZ", "AAA"]);
    expect(draftTeams({ team_count: 1000 })).toHaveLength(1000);
    expect(draftTeams({ captain_players: Array(30).fill(null), team_count: 2 })).toHaveLength(30);
  });
  it.each(["alternate", "snake"] as const)("picks through thirty teams in %s order from AA", (pick_order) => {
    const teams = draftTeams({ team_count: 30 });
    const d = draft({ team_count: 30, pick_order, first_team: "AA" });
    const entries = [...teams.map((t) => entry(`cap${t}`, t, null, { is_captain: true })), ...Array.from({ length: 61 }, (_, i) => entry(`free${i}`, null, null))];
    const cycle = [...teams.slice(26), ...teams.slice(0, 26)];
    const order: Team[] = [];
    for (let i = 0; i < 61; i++) {
      const t = turnTeam(d, entries)!;
      order.push(t);
      const e = entries.find((e) => e.team === null)!;
      e.team = t; e.pick_no = i + 1;
    }
    expect(order).toEqual([...cycle, ...(pick_order === "snake" ? [...cycle].reverse() : cycle), "AA"]);
    expect(turnTeam(d, entries)).toBeNull();
    expect(turnTeam({ ...d, turn_override: "AD" }, [...entries, entry("extra", null, null)])).toBe("AD");
  });
  it("recognizes setup captains beyond B and keeps legacy captain fallback", () => {
    expect(playerStatus({ id: "capAA", active: true }, draft({ status: "setup", captain_players: [...Array(26).fill(null), "capAA"] }), [])).toBe("captain");
    expect(playerStatus({ id: "cb", active: true }, draft({ status: "setup" }), [])).toBe("captain");
  });
  it("exports rosters beyond eight teams", () => {
    const d = draft({ team_count: 30 });
    const entries = [entry("capAD", "AD", null, { is_captain: true })];
    expect(exportCsv(d, entries)).toContain("Team capAD,Captain,,capAD,1000");
    expect(exportDiscord(d, entries)).toContain("**Team capAD**");
  });
});

describe("daily cup timer", () => {
  const start = new Date("2026-12-18T12:00:00Z").getTime();
  it("counts down from the shared start time and stops at zero", () => {
    expect(remainingSeconds(draft(), start + 15_000)).toBe(45);
    expect(remainingSeconds(draft(), start + 90_000)).toBe(0);
  });
  it("keeps the remaining time while paused", () => {
    expect(remainingSeconds(draft({ status: "paused", paused_remaining: 22 }), start + 500_000)).toBe(22);
  });
});

describe("daily cup players", () => {
  it("parses a pasted list in any field order and skips the header", () => {
    const { rows, errors } = parsePlayerList("Nickname,MMR,Position\nAxelo, 6500, 4/3, axelo#1, https://www.dotabuff.com/players/1\nKito;5;4200\n\nGuest");
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { nickname: "Axelo", discord: "axelo#1", mmr: 6500, positions: [3, 4], dotabuff: "https://www.dotabuff.com/players/1", notes: "" },
      { nickname: "Kito", discord: "", mmr: 4200, positions: [5], dotabuff: "", notes: "" },
      { nickname: "Guest", discord: "", mmr: 0, positions: [], dotabuff: "", notes: "" },
    ]);
    expect(positionLabel(rows[0]?.positions)).toBe("3/4 · Offlane / Soft Support");
  });
  it("reports duplicates, missing nicknames and impossible numbers instead of importing them", () => {
    const { rows, errors } = parsePlayerList("Axelo,6500\naxelo,5000\n,4000\nBig,99999");
    expect(rows.map((r) => r.nickname)).toEqual(["Axelo"]);
    expect(errors).toHaveLength(3);
  });
  it("filters by search, position and minimum MMR and sorts by MMR", () => {
    const list = [{ nickname: "Low", mmr: 2000, positions: [1] }, { nickname: "Mid", mmr: 6500, positions: [2] }, { nickname: "High", mmr: 8000, positions: [2] }, { nickname: "Flex", mmr: 7000, positions: [3, 4] }];
    expect(filterPool(list, { pos: 2 }).map((p) => p.nickname)).toEqual(["High", "Mid"]);
    expect(filterPool(list, { pos: 3 }).map((p) => p.nickname)).toEqual(["Flex"]);
    expect(filterPool(list, { pos: 4 }).map((p) => p.nickname)).toEqual(["Flex"]);
    expect(filterPool(list, { min: 6000, sort: "mmr_asc" }).map((p) => p.nickname)).toEqual(["Mid", "Flex", "High"]);
    expect(filterPool(list, { q: "lo" }).map((p) => p.nickname)).toEqual(["Low"]);
  });
  it("shows captain, in team, available and inactive statuses", () => {
    const d = draft();
    const entries = [entry("ca", "A", null, { is_captain: true }), entry("x", "B", 1), entry("y", null, null)];
    expect(playerStatus({ id: "ca", active: true }, d, entries)).toBe("captain");
    expect(playerStatus({ id: "x", active: true }, d, entries)).toBe("in_team");
    expect(playerStatus({ id: "y", active: true }, d, entries)).toBe("available");
    expect(playerStatus({ id: "z", active: false }, d, entries)).toBe("inactive");
  });
});

describe("daily cup results", () => {
  const entries = [entry("Cap_A", "A", null, { is_captain: true, mmr: 7000 }), entry("p,1", "A", 1, { mmr: 5000, pos: 3, positions: [3, 4] }), entry("CapB", "B", null, { is_captain: true, mmr: 6000 })];
  it("sums team MMR including the captain", () => {
    expect(teamMmr(entries, "A")).toBe(12000);
    expect(teamMmr(entries, "B")).toBe(6000);
  });
  it("exports CSV with quoting and a Discord post with escaped nicknames", () => {
    expect(exportCsv(draft(), entries)).toContain('Team Cap_A,Player,1,"p,1",5000,3/4');
    const post = exportDiscord(draft(), entries);
    expect(post).toContain("pos 3/4");
    expect(post).toContain("Team Cap\\_A");
    expect(post).toContain("12000 MMR");
  });
  it("turns database codes into plain messages", () => {
    expect(dailyError(new Error("player_taken"))).toBe("Этот игрок уже выбран.");
    expect(dailyError({ message: "forbidden" })).toContain("модератору");
  });
});
