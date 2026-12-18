import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { dailyClockQuery } from "@/lib/daily-cup-api";
import { dailyError } from "@/lib/daily-cup";
import { syncDailyRosterToDiscord } from "@/lib/daily-roster.functions";

/** Admins and moderators run the draft; the database enforces the same rule on every action. */
export function useDailyStaff() {
  const { user, loading } = useAuth();
  const query = useQuery({
    queryKey: ["daily-staff", user?.id ?? "anon"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("daily_is_staff", { _uid: user!.id });
      if (error) throw error;
      return !!data;
    },
  });
  return { isStaff: !!user && query.data === true, checking: loading || (!!user && query.isLoading), signedIn: !!user };
}

/** One tiny signal row changes after every draft action; every open screen refetches on it. */
export function useDailyRealtime() {
  const queryClient = useQueryClient();
  useEffect(() => {
    let joined = false;
    const refresh = () => void queryClient.invalidateQueries({ queryKey: ["daily"] });
    const channel = supabase
      .channel(`daily-sync-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "daily_sync" }, refresh)
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        if (joined) refresh();
        joined = true;
      });
    return () => { void supabase.removeChannel(channel); };
  }, [queryClient]);
}

/** Server time in milliseconds, ticking while `running`. */
export function useServerNow(running: boolean) {
  const { data: offset = 0 } = useQuery(dailyClockQuery());
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [running]);
  return now + offset;
}

export function useDailyAction<T>(action: (input: T) => Promise<unknown>, success?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => { if (success) toast.success(success); },
    onError: (error) => toast.error(dailyError(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["daily"] }),
  });
}

/** Rebuilds the Daily Cup player list message in Discord from the current list. */
export function useDailyRosterSync(success?: string) {
  const sync = useServerFn(syncDailyRosterToDiscord);
  return useMutation({
    mutationFn: async () => {
      const result = await sync();
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    onSuccess: () => { if (success) toast.success(success); },
    onError: (error) => toast.error(`Список в Discord не обновился: ${error instanceof Error ? error.message : "попробуйте ещё раз."}`),
  });
}

/** A change to the player list: saved through the database, then mirrored to the Discord list. */
export function useDailyPlayerAction<T>(action: (input: T) => Promise<unknown>, success?: string) {
  const queryClient = useQueryClient();
  const roster = useDailyRosterSync();
  return useMutation({
    mutationFn: action,
    onSuccess: () => { if (success) toast.success(success); roster.mutate(); },
    onError: (error) => toast.error(dailyError(error)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["daily"] }),
  });
}
