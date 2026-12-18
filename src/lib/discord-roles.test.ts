import { describe, expect, it, vi } from "vitest";
import { DiscordRoleError, diffGrants, ensureTournamentRole, roleSyncMessage, setMemberRole, tournamentRoleName } from "./discord-roles";

const ctx = (request: typeof fetch) => ({ token: "t", guildId: "g", request });

describe("tournament role in Discord", () => {
  it("is one shared role per cup for every season", () => {
    expect(tournamentRoleName("TDL Challenger Cup 9")).toBe("Challenger Cup");
    expect(tournamentRoleName("Challenger Cup #10")).toBe("Challenger Cup");
    expect(tournamentRoleName("Amateur Cup 3")).toBe("Amateur Cup");
    expect(tournamentRoleName("Rising Cup #1")).toBe("Rising Cup");
  });
  it("falls back to the tournament title outside the cups", () => {
    expect(tournamentRoleName("  Шоу   матч ")).toBe("Шоу матч");
  });
  it("gives the role to accepted players and takes it from withdrawn ones", () => {
    expect(diffGrants(["a", "b", "c"], ["b", "x"])).toEqual({ add: ["a", "c"], remove: ["x"] });
    expect(diffGrants(["a"], ["a"])).toEqual({ add: [], remove: [] });
  });
  it("reuses an existing role with the tournament name instead of creating a duplicate", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(JSON.stringify([{ id: "7", name: "tdl challenger cup 9" }])));
    expect(await ensureTournamentRole(ctx(request), "TDL Challenger Cup 9", null)).toEqual({ id: "7", created: false });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("creates the role when the server has none", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "1", name: "Админ" }])))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "9" })));
    expect(await ensureTournamentRole(ctx(request), "TDL Challenger Cup 9", "gone")).toEqual({ id: "9", created: true });
    expect(request.mock.calls[1]?.[1]?.method).toBe("POST");
  });
  it("reports a missing Manage Roles permission", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 403 }));
    await expect(setMemberRole(ctx(request), "u", "r", true)).rejects.toEqual(new DiscordRoleError("missing_permission"));
    expect(roleSyncMessage({ ok: false, roleName: null, added: 0, removed: 0, notOnServer: 0, error: "missing_permission" })?.level).toBe("warning");
  });
  it("skips a player who is not on the league server", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 404 }));
    expect(await setMemberRole(ctx(request), "u", "r", true)).toBe("absent");
  });
  it("adds with PUT and removes with DELETE", async () => {
    const request = vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 204 }));
    await setMemberRole(ctx(request), "u", "r", true);
    await setMemberRole(ctx(request), "u", "r", false);
    expect(request.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["https://discord.com/api/v10/guilds/g/members/u/roles/r", "PUT"],
      ["https://discord.com/api/v10/guilds/g/members/u/roles/r", "DELETE"],
    ]);
  });
});

describe("slow Discord: role sync continues over several short requests", () => {
  const base = { ok: true, roleName: "Challenger Cup", added: 0, removed: 0, notOnServer: 0 };

  it("stops before the deadline instead of holding the request", async () => {
    const request = vi.fn();
    await expect(setMemberRole({ token: "t", guildId: "g", request, deadline: Date.now() - 1 }, "1", "2", true))
      .rejects.toMatchObject({ code: "in_progress" });
    expect(request).not.toHaveBeenCalled();
  });

  it("does not sleep past the deadline on a Discord rate limit", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify({ retry_after: 4 }), { status: 429 }));
    await expect(setMemberRole({ token: "t", guildId: "g", request, deadline: Date.now() + 1000 }, "1", "2", true))
      .rejects.toMatchObject({ code: "in_progress" });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("is pending while the cup role or any team role is unfinished", async () => {
    const { roleSyncPending } = await import("./discord-roles");
    expect(roleSyncPending({ ...base, ok: false, error: "in_progress" })).toBe(true);
    expect(roleSyncPending({ ...base, teamRoles: [{ ...base, ok: false, roleName: null, error: "in_progress" }] })).toBe(true);
    expect(roleSyncPending({ ...base, teamRoles: [{ ...base, roleName: "[A] A" }] })).toBe(false);
  });

  it("adds up what earlier requests issued", async () => {
    const { mergeRoleSync } = await import("./discord-roles");
    const first = { ...base, ok: false, added: 6, error: "in_progress" as const, teamRoles: [] };
    const second = { ...base, added: 4, teamRoles: [{ ...base, roleName: "[A] A", added: 5 }, { ...base, ok: false, roleName: "[B] B", added: 2, error: "in_progress" as const }] };
    const third = { ...base, teamRoles: [{ ...base, roleName: "[A] A" }, { ...base, roleName: "[B] B", added: 3 }] };
    const total = mergeRoleSync(mergeRoleSync(mergeRoleSync(null, first), second), third);
    expect(total).toMatchObject({ ok: true, added: 10 });
    expect(total.error).toBeUndefined();
    expect(total.teamRoles?.map((r) => [r.roleName, r.added])).toEqual([["[A] A", 5], ["[B] B", 5]]);
  });

  it("reports an unfinished or busy update as unfinished, never as a Discord failure", () => {
    const busy = { ...base, teamRoles: [{ ...base, ok: false, roleName: "[STD] SIT DOWN", error: "in_progress" as const }, { ...base, roleName: "[Nexus] Team Nexus" }] };
    expect(roleSyncMessage(busy)?.text).toContain("ещё раз");
    expect(roleSyncMessage(busy)?.text).not.toContain("не ответил");
    expect(roleSyncMessage(busy, "player")?.text).not.toContain("Нажмите");
  });

  it("says so when roles are fine but the shared list was not refreshed", () => {
    const message = roleSyncMessage({ ...base, rosterFailed: true });
    expect(message).toMatchObject({ level: "warning" });
    expect(message?.text).toContain("список команд");
  });
});
