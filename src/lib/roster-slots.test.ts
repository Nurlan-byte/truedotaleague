import { describe, expect, it } from "vitest";
import { defaultMoveTarget, moveHint } from "./roster-slots";
describe("roster movement", () => {
  const main = [1, 2, 3, 4].map(position => ({ profile_id: `${position}`, nickname: `Игрок ${position}`, position }));
  const sub = { profile_id: "sub", nickname: "Makedonskiy", position: 5 };
  it("moves Arena's reserve into the vacant main slot without displacing another player", () => {
    expect(defaultMoveTarget(sub, [...main, sub])).toBe(0);
  });
  it("suggests a free reserve slot for a main player", () => {
    expect(defaultMoveTarget(main[0]!, [...main, sub])).toBe(6);
  });
  it("does not choose an occupied slot automatically when the main roster is full", () => {
    expect(defaultMoveTarget(sub, [...main, { profile_id: "0", nickname: "Игрок 0", position: 0 }, sub])).toBe(5);
  });
  it("explains the swap when the administrator chooses an occupied slot", () => {
    expect(moveHint(sub, 1, main)).toBe("Обмен местами с Игрок 1");
  });
});