import { describe, expect, it } from "vitest";
import { canAdminRegister } from "./admin-registration";

describe("admin registration availability", () => {
  const deadline = "2027-01-01T00:00:00Z";
  const now = Date.parse("2026-12-19T14:00:00Z");
  it("allows registering an available team during open registration", () => {
    expect(canAdminRegister("registration_open", 2, 16, deadline, now)).toBe(true);
  });
  it("does not allow adding teams to a full tournament", () => {
    expect(canAdminRegister("registration_open", 16, 16, deadline, now)).toBe(false);
  });
  it("does not allow registration after its deadline", () => {
    expect(canAdminRegister("registration_open", 2, 16, deadline, Date.parse(deadline))).toBe(false);
    expect(canAdminRegister("registration_open", 2, 16, null, now)).toBe(false);
  });
  it.each(["draft", "announced", "registration_closed", "live", "finished", "cancelled"] as const)("does not register in %s", status => {
    expect(canAdminRegister(status, 2, 16, deadline, now)).toBe(false);
  });
});