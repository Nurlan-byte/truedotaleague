import { beforeEach, describe, expect, it, vi } from "vitest";
import { dailyApi, type PlayerInput } from "./daily-cup-api";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));

describe("unlimited daily player imports", () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockResolvedValue({ data: null, error: null });
  });

  it("imports every player even when the list exceeds one request", async () => {
    const rows: Omit<PlayerInput, "id">[] = Array.from({ length: 607 }, (_, i) => ({
      nickname: `Player ${i}`, discord: "", mmr: 5000, dotabuff: "", positions: [3, 4], notes: "",
    }));
    await dailyApi.importPlayers(rows);
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(rpc).toHaveBeenNthCalledWith(1, "daily_import_players", { p_players: rows.slice(0, 300) });
    expect(rpc).toHaveBeenNthCalledWith(2, "daily_import_players", { p_players: rows.slice(300, 600) });
    expect(rpc).toHaveBeenNthCalledWith(3, "daily_import_players", { p_players: rows.slice(600) });
  });

  it("reports a failed batch instead of claiming the entire list was saved", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: null });
    rpc.mockResolvedValueOnce({ data: null, error: new Error("save failed") });
    const rows: Omit<PlayerInput, "id">[] = Array.from({ length: 607 }, (_, i) => ({
      nickname: `Player ${i}`, discord: "", mmr: 5000, dotabuff: "", positions: [], notes: "",
    }));
    await expect(dailyApi.importPlayers(rows)).rejects.toThrow("save failed");
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
describe("unlimited daily captain submission", () => {
  it("sends every selected captain without cutting the array at eight", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const captains = Array.from({ length: 30 }, (_, i) => `captain-${i}`);
    await dailyApi.setCaptains("draft", captains);
    expect(rpc).toHaveBeenLastCalledWith("daily_set_captains_multi", { p_draft: "draft", p_captains: captains });
  });
});
