import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { DailyDraft, DailyEntry, DailyPlayer, DailyPrivate } from "./daily-cup";

const PLAYER_COLUMNS = "id,nickname,mmr,dotabuff_url,pos,active,created_at";
const DRAFT_COLUMNS = "id,title,status,pick_order,team_size,pick_seconds,first_team,captain_a_player,captain_b_player,turn_override,turn_started_at,paused_remaining,created_at,started_at,completed_at";
const PAGE = 1000;

export const dailyPlayersQuery = () => queryOptions({
  queryKey: ["daily", "players"],
  queryFn: async (): Promise<DailyPlayer[]> => {
    const all: DailyPlayer[] = [];
    for (;;) {
      const { data, error } = await supabase.from("daily_players").select(PLAYER_COLUMNS).order("created_at").order("id").range(all.length, all.length + PAGE - 1);
      if (error) throw error;
      all.push(...(data as DailyPlayer[]));
      if (!data.length || data.length < PAGE) return all;
    }
  },
});

export const dailyPrivateQuery = (enabled: boolean) => queryOptions({
  queryKey: ["daily", "private"],
  enabled,
  queryFn: async (): Promise<DailyPrivate[]> => {
    const { data, error } = await supabase.rpc("daily_players_private");
    if (error) throw error;
    return data as DailyPrivate[];
  },
});

export const dailyDraftsQuery = () => queryOptions({
  queryKey: ["daily", "drafts"],
  queryFn: async (): Promise<DailyDraft[]> => {
    const { data, error } = await supabase.from("daily_drafts").select(DRAFT_COLUMNS).order("created_at", { ascending: false }).order("id").limit(200);
    if (error) throw error;
    return data as DailyDraft[];
  },
});

export const dailyEntriesQuery = (draftId: string | undefined) => queryOptions({
  queryKey: ["daily", "entries", draftId ?? "none"],
  enabled: !!draftId,
  queryFn: async (): Promise<DailyEntry[]> => {
    const all: DailyEntry[] = [];
    for (;;) {
      const { data, error } = await supabase.from("daily_draft_entries").select("*").eq("draft_id", draftId!).order("id").range(all.length, all.length + PAGE - 1);
      if (error) throw error;
      all.push(...(data as DailyEntry[]));
      if (!data.length || data.length < PAGE) return all;
    }
  },
});

/** Difference between the server clock and this device, so every screen shows the same timer. */
export const dailyClockQuery = () => queryOptions({
  queryKey: ["daily-clock"],
  staleTime: Infinity,
  queryFn: async (): Promise<number> => {
    const sent = Date.now();
    const { data, error } = await supabase.rpc("daily_now");
    if (error) throw error;
    const received = Date.now();
    return new Date(data).getTime() - (sent + received) / 2;
  },
});

async function run<T>(request: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw error;
  return data;
}
const nullable = <T,>(value: T | null) => value as T;

export type PlayerInput = { id: string | null; nickname: string; discord: string; mmr: number; dotabuff: string; pos: number | null; notes: string };
export const dailyApi = {
  savePlayer: (p: PlayerInput) => run(supabase.rpc("daily_save_player", {
    p_id: nullable(p.id), p_nickname: p.nickname, p_discord: p.discord, p_mmr: p.mmr, p_dotabuff: p.dotabuff, p_pos: nullable(p.pos), p_notes: p.notes,
  })),
  importPlayers: (rows: Omit<PlayerInput, "id">[]) => run(supabase.rpc("daily_import_players", { p_players: rows })),
  setActive: (id: string, active: boolean) => run(supabase.rpc("daily_set_player_active", { p_id: id, p_active: active })),
  deletePlayer: (id: string) => run(supabase.rpc("daily_delete_player", { p_id: id })),
  createDraft: (title: string) => run(supabase.rpc("daily_create_draft", { p_title: title })),
  updateDraft: (id: string, s: { title: string; pick_order: string; team_size: number; pick_seconds: number; first_team: string }) =>
    run(supabase.rpc("daily_update_draft", { p_draft: id, p_title: s.title, p_pick_order: s.pick_order, p_team_size: s.team_size, p_pick_seconds: s.pick_seconds, p_first_team: s.first_team })),
  setCaptains: (id: string, a: string | null, b: string | null) =>
    run(supabase.rpc("daily_set_captains", { p_draft: id, p_a: nullable(a), p_b: nullable(b), p_a_user: nullable<string>(null), p_b_user: nullable<string>(null) })),
  start: (id: string) => run(supabase.rpc("daily_start_draft", { p_draft: id })),
  pick: (id: string, entry: string) => run(supabase.rpc("daily_pick", { p_draft: id, p_entry: entry })),
  undo: (id: string) => run(supabase.rpc("daily_undo_pick", { p_draft: id })),
  passTurn: (id: string) => run(supabase.rpc("daily_pass_turn", { p_draft: id })),
  setPaused: (id: string, paused: boolean) => run(supabase.rpc("daily_set_paused", { p_draft: id, p_paused: paused })),
  reset: (id: string) => run(supabase.rpc("daily_reset_draft", { p_draft: id })),
  finish: (id: string) => run(supabase.rpc("daily_finish_draft", { p_draft: id })),
};
