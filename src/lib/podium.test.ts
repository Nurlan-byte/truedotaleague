import { describe, expect, it } from "vitest";
import { isCompletePodium, podiumPoints, topThreePlacements } from "./podium";

describe("cup podium", () => {
  it("publishes only first, second and third place in order", () => {
    const rows = [
      { place: 4, team_id: "fourth" },
      { place: 2, team_id: "second" },
      { place: 1, team_id: "winner" },
      { place: 3, team_id: "third" },
    ];
    expect(topThreePlacements(rows).map((row) => row.team_id)).toEqual(["winner", "second", "third"]);
  });

  it("requires exactly three different participating teams", () => {
    expect(isCompletePodium(["a", "b", "c"])).toBe(true);
    expect(isCompletePodium(["a", "b", null])).toBe(false);
    expect(isCompletePodium(["a", "a", "c"])).toBe(false);
    expect(isCompletePodium(["a", "b"])).toBe(false);
  });

  it("awards 50, 25 and 12 TDL Points and no points outside the podium", () => {
    expect([1, 2, 3, 4].map(podiumPoints)).toEqual([50, 25, 12, 0]);
  });
});
