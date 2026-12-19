import { describe, expect, it } from "vitest";
import { canWithdrawApplication } from "./application-withdrawal";

describe("application withdrawal availability", () => {
  it("allows withdrawal of pending and accepted applications before the tournament starts", () => {
    for (const application of ["pending", "accepted"]) {
      for (const tournament of ["announced", "registration_open", "registration_closed"]) {
        expect(canWithdrawApplication(application, tournament)).toBe(true);
      }
    }
  });
  it("does not offer withdrawal after the tournament starts or ends", () => {
    for (const status of ["in_progress", "finished", "cancelled", "draft"]) {
      expect(canWithdrawApplication("accepted", status)).toBe(false);
    }
  });
  it("does not withdraw an already withdrawn or rejected application", () => {
    expect(canWithdrawApplication("withdrawn", "registration_open")).toBe(false);
    expect(canWithdrawApplication("rejected", "registration_open")).toBe(false);
  });
});