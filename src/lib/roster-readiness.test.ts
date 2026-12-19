import { describe, expect, it } from "vitest";
import { canConfirmRosterRegistration, rosterReadiness } from "./roster-readiness";

describe("registration with an unfinished roster", () => {
  it("marks fewer than five main slots as incomplete even with reserves", () => {
    const members = [0, 1, 2, 5, 6].map(position => ({ position, competitive_rating: 4000 }));
    expect(rosterReadiness(members)).toEqual({ mainCount: 3, incomplete: true, waitingCR: false, needsConfirmation: true });
  });
  it("keeps Kingslayer in a full roster while waiting for CR", () => {
    const members = [0, 1, 2, 3, 4].map(position => ({ position, competitive_rating: position === 2 ? null : 4000 }));
    expect(rosterReadiness(members)).toEqual({ mainCount: 5, incomplete: false, waitingCR: true, needsConfirmation: true });
  });
  it("removes warnings when the main roster and all CR are supplied", () => {
    expect(rosterReadiness([0, 1, 2, 3, 4].map(position => ({ position, competitive_rating: 4000 })))).toEqual({ mainCount: 5, incomplete: false, waitingCR: false, needsConfirmation: false });
  });
  it("does not count duplicate main slots as a full roster", () => {
    expect(rosterReadiness([0, 1, 2, 3, 3].map(position => ({ position, competitive_rating: 4000 }))).mainCount).toBe(4);
  });
  it("requires explicit confirmation to register an incomplete team or a player without CR", () => {
    const incomplete = [{ position: 0, competitive_rating: 4000 }];
    const waitingCR = [0, 1, 2, 3, 4].map(position => ({ position, competitive_rating: position === 2 ? null : 4000 }));
    for (const members of [incomplete, waitingCR]) {
      expect(canConfirmRosterRegistration(members, false)).toBe(false);
      expect(canConfirmRosterRegistration(members, true)).toBe(true);
    }
    expect(canConfirmRosterRegistration([0, 1, 2, 3, 4].map(position => ({ position, competitive_rating: 4000 })), false)).toBe(true);
  });
});