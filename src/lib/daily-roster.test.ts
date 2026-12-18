import { describe, expect, it } from "vitest";
import { ROSTER_CHUNK, dailyRosterMessages } from "./daily-roster";

const player = (nickname: string, paid = false, positions: number[] = [], mmr = 5000) => ({ nickname, mmr, positions, paid });

describe("Daily Cup Discord list", () => {
  it("lists every player in one message with fee, rating and position", () => {
    const [message, ...rest] = dailyRosterMessages([player("Aqs", true, [2], 5500), player("Kito", false, [], 4200)]);
    expect(rest).toEqual([]);
    expect(message).toContain("Игроков: 2 · взнос оплатили: 1");
    expect(message).toContain("`1` ✅ **Aqs** — `5500 MMR` · 2 · Mid");
    expect(message).toContain("`2` ❌ **Kito** — `4200 MMR` · любая позиция");
  });
  it("shows every selected position", () => {
    expect(dailyRosterMessages([player("Flex", false, [3, 4])])[0]).toContain("3/4 · Offlane / Soft Support");
  });
  it("keeps nicknames from breaking the formatting", () => {
    expect(dailyRosterMessages([player("**x**_y")])[0]).toContain("**\\*\\*x\\*\\*\\_y**");
  });
  it("says when the list is empty", () => {
    expect(dailyRosterMessages([])).toEqual([expect.stringContaining("Пока никого нет.")]);
  });
  it("splits a long list into messages Discord accepts without losing players", () => {
    const messages = dailyRosterMessages(Array.from({ length: 120 }, (_, i) => player(`Player number ${i}`)));
    expect(messages.length).toBeGreaterThan(1);
    for (const m of messages) expect(m.length).toBeLessThanOrEqual(ROSTER_CHUNK);
    expect(messages.join("\n").match(/❌/g)?.length).toBe(121);
  });
});
