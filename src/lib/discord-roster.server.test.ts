import { describe, expect, it, vi } from "vitest";
import { syncChangedTeamRosters, syncTournamentRoster } from "./discord-roster.server";

function database(summaries: { tournament_id: string }[], posts: { tournament_id: string | null }[]) {
  const sb = {
    from: (table: string) => {
      const q = {
        select: () => q,
        contains: () => Promise.resolve({ data: summaries, error: null }),
        eq: () => Promise.resolve({ data: table === "discord_posts" ? posts : summaries, error: null }),
      };
      return q;
    },
  };
  return sb as unknown as Parameters<typeof syncChangedTeamRosters>[0];
}

describe("roster refresh after withdrawal", () => {
  it("rebuilds the same Discord message from accepted applications and removes a withdrawn team", async () => {
    const state: Record<string, Record<string, unknown>[]> = {
      discord_roster_messages: [{ tournament_id: "cup", message_id: "123", team_ids: ["withdrawn", "remaining"] }],
      tournaments: [{ id: "cup", title: "Challenger Cup" }],
      applications: [
        { tournament_id: "cup", team_id: "withdrawn", status: "withdrawn" },
        { tournament_id: "cup", team_id: "remaining", status: "accepted" },
      ],
      teams: [{ id: "withdrawn", name: "Withdrawn Team" }, { id: "remaining", name: "Remaining Team" }],
      discord_team_roles: [{ team_id: "remaining", role_id: "456" }, { team_id: "withdrawn", role_id: "789" }],
      team_members: [{ team_id: "remaining", nickname: "kingslayer", mmr: 7000, position: 2, profiles: { nickname: "kingslayer", competitive_rating: null, mmr: 7000 } }], discord_posts: [],
    };
    const sb = {
      rpc: async () => ({ data: true, error: null }),
      from: (table: string) => {
        let single = false;
        let update: Record<string, unknown> | null = null;
        const filters: ((row: Record<string, unknown>) => boolean)[] = [];
        const q: any = {
          select: () => q, order: () => q,
          eq: (key: string, value: unknown) => { if (key !== "lock_token") filters.push((row) => row[key] === value); return q; },
          in: (key: string, values: unknown[]) => { filters.push((row) => values.includes(row[key])); return q; },
          single: () => { single = true; return q; },
          maybeSingle: () => { single = true; return q; },
          update: (value: Record<string, unknown>) => { update = value; return q; },
          then: (resolve: (value: unknown) => unknown) => {
            const rows = (state[table] ?? []).filter((row) => filters.every((f) => f(row)));
            if (update) rows.forEach((row) => Object.assign(row, update));
            return Promise.resolve(resolve({ data: single ? rows[0] ?? null : rows, error: null }));
          },
        };
        return q;
      },
    };
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: "123" })));
    vi.stubEnv("DISCORD_WEBHOOK_CHALLENGER_URL", "https://discord.test/webhook");
    vi.stubGlobal("fetch", request);
    try {
      await syncTournamentRoster(sb as unknown as Parameters<typeof syncTournamentRoster>[0], "cup");
      expect(request).toHaveBeenCalledOnce();
      const [url, options] = request.mock.calls[0]!;
      expect(url).toBe("https://discord.test/webhook/messages/123");
      expect(options?.method).toBe("PATCH");
      const body = String(options?.body);
      expect(body).toContain("Remaining Team");
      expect(body).not.toContain("Withdrawn Team");
      expect(body).toContain("<@&456>");
      expect(body).not.toContain("<@&789>");
      expect(body).toContain("kingslayer ⏳ Ждём CR");
      expect(body).not.toContain("7000 CR");
      expect(body).toContain("Неполный состав (1/5)");
      expect(state["discord_roster_messages"]?.[0]?.["team_ids"]).toEqual(["remaining"]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
  it("refreshes the application tournament even with no saved roster or legacy cards", async () => {
    const sb = database([], []);
    const sync = vi.fn(async () => {});
    expect(await syncChangedTeamRosters(sb, "withdrawn-team", "cup", sync)).toEqual(["cup"]);
    expect(sync).toHaveBeenCalledExactlyOnceWith(sb, "cup");
  });
  it("updates each affected tournament once, including legacy-only messages", async () => {
    const sb = database([{ tournament_id: "cup" }], [{ tournament_id: "cup" }, { tournament_id: "legacy-cup" }, { tournament_id: null }]);
    const sync = vi.fn(async () => {});
    expect(await syncChangedTeamRosters(sb, "withdrawn-team", "cup", sync)).toEqual(["cup", "legacy-cup"]);
    expect(sync.mock.calls).toEqual([[sb, "cup"], [sb, "legacy-cup"]]);
  });
});