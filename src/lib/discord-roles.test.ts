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
