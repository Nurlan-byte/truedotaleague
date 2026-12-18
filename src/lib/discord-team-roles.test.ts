import { describe, expect, it, vi } from "vitest";
import { ensureTeamRole, teamRoleBatch, teamRoleMembers, teamRoleName } from "./discord-team-roles";
import { mergeRoleSync, roleSyncMessage, roleSyncPending, type RoleSyncResult } from "./discord-roles";
import { rosterPayload } from "./discord-roster";

describe("team Discord roles", () => {
  it("continues to all four teams across short requests without restarting completed teams", async () => {
    const now = vi.spyOn(Date, "now");
    let clock = 0;
    now.mockImplementation(() => clock);
    const sync = vi.fn(async (id: string): Promise<RoleSyncResult> => {
      clock += 6;
      return { ok: true, roleName: id, added: 5, removed: 0, notOnServer: 0 };
    });
    try {
      const first = await teamRoleBatch(["d", "b", "a", "c"], sync, 8);
      expect(first.nextTeamAfter).toBe("b");
      const second = await teamRoleBatch(["d", "b", "a", "c"], sync, clock + 8, first.nextTeamAfter);
      expect(second.nextTeamAfter).toBeUndefined();
      expect(sync.mock.calls.map(([id]) => id)).toEqual(["a", "b", "c", "d"]);
      const base = { ok: true, roleName: "Challenger Cup", added: 0, removed: 0, notOnServer: 0 };
      const merged = mergeRoleSync({ ...base, ...first }, { ...base, ...second });
      expect(roleSyncPending(merged)).toBe(false);
      expect(merged.teamRoles).toHaveLength(4);
    } finally { now.mockRestore(); }
  });
  it("retries an unfinished team rather than skipping it", async () => {
    const sync = vi.fn(async (id: string): Promise<RoleSyncResult> => ({ ok: false, roleName: id, added: 2, removed: 0, notOnServer: 0, error: "in_progress" }));
    const first = await teamRoleBatch(["a", "b"], sync);
    expect(first.nextTeamAfter).toBeNull();
    await teamRoleBatch(["a", "b"], sync, undefined, first.nextTeamAfter);
    expect(sync.mock.calls.map(([id]) => id)).toEqual(["a", "a"]);
  });
  it("combines tag and name as in the owner's screenshot", () => {
    expect(teamRoleName(" TDL  Esports ", "TDLESP")).toBe("[TDLESP] TDL Esports");
    expect(teamRoleName("x".repeat(100), "12345678")).toHaveLength(100);
    expect(teamRoleName("x".repeat(100), "12345678")).toMatch(/^\[12345678\] /);
  });
  it("does not grant a role before tournament acceptance", () => {
    expect(teamRoleMembers(false, false, ["one", "two"])).toEqual([]);
    expect(teamRoleMembers(true, false, ["one", "two", "one", null])).toEqual(["one", "two"]);
  });
  it("removes members of an archived team from the desired role", () => {
    expect(teamRoleMembers(true, true, ["one"])).toEqual([]);
  });
  it("renames a bot-owned role rather than duplicating it", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "1", name: "[OLD] Old", permissions: "0" }])))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "1" })));
    expect(await ensureTeamRole({ token: "test", guildId: "g", request }, "[NEW] New", { roleId: "1", createdByBot: true })).toEqual({ id: "1", created: true });
    expect(request.mock.calls[1]?.[1]?.method).toBe("PATCH");
  });
  it("does not reuse a privileged role for a team", async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([{ id: "1", name: "[T] Team", permissions: "8" }])))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: "2" })));
    expect(await ensureTeamRole({ token: "test", guildId: "g", request }, "[T] Team", null)).toEqual({ id: "2", created: true });
    expect(JSON.parse(String(request.mock.calls[1]?.[1]?.body)).permissions).toBe("0");
  });
  it("puts real role mentions in the roster without notifying everyone", () => {
    const body = rosterPayload("Cup", "t", [{ id: "team", name: "Team", roleId: "123", players: [] }]);
    expect(body.payload.content).toBe("<@&123>");
    expect(body.payload.allowed_mentions.parse).toEqual([]);
  });
  it("shows a team-role failure even when the cup role succeeded", () => {
    expect(roleSyncMessage({ ok: true, roleName: "Challenger Cup", added: 0, removed: 0, notOnServer: 0, teamRoles: [{ ok: false, roleName: "[T] Team", added: 0, removed: 0, notOnServer: 0, error: "missing_permission" }] })?.level).toBe("warning");
  });
});