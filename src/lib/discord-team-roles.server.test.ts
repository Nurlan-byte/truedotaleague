import { beforeEach, describe, expect, it, vi } from "vitest";
import { syncTeamRoles } from "./discord-team-roles.server";

vi.mock("./discord.server", () => ({ DISCORD_GUILD_ID: "guild" }));
vi.mock("./discord-team-roles", async (load) => ({ ...await load<typeof import("./discord-team-roles")>(), ensureTeamRole: vi.fn(async () => ({ id: "role", created: true })) }));
vi.mock("./discord-roles", async (load) => ({ ...await load<typeof import("./discord-roles")>(), setMemberRole: vi.fn(async () => "done") }));
import { ensureTeamRole } from "./discord-team-roles";
import { setMemberRole } from "./discord-roles";

function database(accepted: boolean, archived = false) {
  const state = {
    teams: [{ name: "TDL Esports", tag: "TDLESP", archived_at: archived ? "date" : null }],
    applications: accepted ? [{ id: "application" }] : [],
    discord_team_roles: [] as Record<string, unknown>[],
    discord_team_role_grants: [] as Record<string, unknown>[],
    team_members: [{ profile_id: "p1" }, { profile_id: "p2" }],
    profiles: [{ discord_id: "d1" }, { discord_id: "d2" }],
  };
  const sb = {
    rpc: vi.fn(async () => {
      if (!state.discord_team_roles.length) state.discord_team_roles.push({ role_id: null, role_name: null, created_by_bot: false });
      return { data: true, error: null };
    }),
    from: (table: keyof typeof state) => {
      const filters: Record<string, unknown> = {};
      let action = "select"; let value: Record<string, unknown> = {}; let single = false;
      const q: any = {
        select: () => q, eq: (key: string, val: unknown) => { filters[key] = val; return q; }, in: () => q, limit: () => q,
        maybeSingle: () => { single = true; return q; }, single: () => { single = true; return q; },
        update: (val: Record<string, unknown>) => { action = "update"; value = val; return q; },
        upsert: (val: Record<string, unknown>) => { action = "upsert"; value = val; return q; },
        delete: () => { action = "delete"; return q; },
        then: (resolve: (v: unknown) => unknown) => {
          const rows = state[table] as Record<string, unknown>[];
          if (action === "update") rows.forEach((r) => Object.assign(r, value));
          if (action === "upsert") rows.push(value);
          if (action === "delete") {
            const index = rows.findIndex((r) => r['discord_id'] === filters['discord_id']);
            if (index >= 0) rows.splice(index, 1);
          }
          return Promise.resolve(resolve({ data: single ? rows[0] ?? null : rows, error: null }));
        },
      };
      return q;
    },
  };
  return { state, sb: sb as unknown as Parameters<typeof syncTeamRoles>[0] };
}

beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("DISCORD_BOT_TOKEN", "test"); });
describe("team role reconciliation", () => {
  it("pending application neither creates nor grants a role", async () => {
    const { sb } = database(false);
    await syncTeamRoles(sb, "team");
    expect(ensureTeamRole).not.toHaveBeenCalled();
    expect(setMemberRole).not.toHaveBeenCalled();
  });
  it("accepted roster grants once, repeat does not duplicate, departed member loses role", async () => {
    const { sb, state } = database(true);
    expect((await syncTeamRoles(sb, "team")).added).toBe(2);
    expect(setMemberRole).toHaveBeenCalledWith(expect.anything(), "d1", "role", true);
    expect((await syncTeamRoles(sb, "team")).added).toBe(0);
    state.profiles.splice(1, 1); state.team_members.splice(1, 1);
    expect((await syncTeamRoles(sb, "team")).removed).toBe(1);
    expect(setMemberRole).toHaveBeenCalledWith(expect.anything(), "d2", "role", false);
  });
  it("archiving removes tracked assignments while keeping the role mapping", async () => {
    const { sb, state } = database(true);
    await syncTeamRoles(sb, "team");
    state.teams[0]!.archived_at = "date";
    expect((await syncTeamRoles(sb, "team")).removed).toBe(2);
    expect(state.discord_team_role_grants).toHaveLength(0);
    expect(state.discord_team_roles).toHaveLength(1);
  });
  it("withdrawal removes the team role when no accepted applications remain", async () => {
    const { sb, state } = database(true);
    await syncTeamRoles(sb, "team");
    state.applications.splice(0);
    expect((await syncTeamRoles(sb, "team")).removed).toBe(2);
    expect(state.discord_team_role_grants).toHaveLength(0);
  });
});

describe("team role already being updated by another request", () => {
  it("reports it as unfinished, not as a Discord failure, and touches nothing", async () => {
    vi.mocked(setMemberRole).mockClear();
    const { sb, state } = database(true);
    state.discord_team_roles.push({ role_id: "role", role_name: "[TDLESP] TDL Esports", created_by_bot: true });
    sb.rpc.mockResolvedValueOnce({ data: false, error: null } as never);
    const result = await syncTeamRoles(sb as never, "team");
    expect(result).toMatchObject({ ok: false, error: "in_progress", roleName: "[TDLESP] TDL Esports" });
    expect(setMemberRole).not.toHaveBeenCalled();
  });
});
