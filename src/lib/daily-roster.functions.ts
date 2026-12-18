import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const syncDailyRosterToDiscord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ ok: true; players: number } | { ok: false; error: string }> => {
    const { data: staff, error } = await context.supabase.rpc("daily_is_staff", { _uid: context.userId });
    if (error || !staff) return { ok: false, error: "Список в Discord может обновлять только администратор или модератор." };
    try {
      const { syncDailyRoster } = await import("./daily-roster.server");
      return { ok: true, ...(await syncDailyRoster()) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Список в Discord не обновился. Попробуйте ещё раз." };
    }
  });
