import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { dailyRosterMessages } from "./daily-roster";

const LEASE_MS = 45_000;

async function discord(url: string, method: "POST" | "PATCH" | "DELETE", content?: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(url, {
      method, signal: AbortSignal.timeout(15000),
      ...(content === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify({ content, username: "TrueDotaLeague", allowed_mentions: { parse: [] } }) }),
    });
    if (response.status !== 429 || attempt >= 2) return response;
    const wait = Number(((await response.json().catch(() => ({}))) as { retry_after?: number }).retry_after ?? 1);
    await new Promise((resolve) => setTimeout(resolve, Math.min(Math.max(wait, 0.2), 5) * 1000));
  }
}

async function fail(response: Response): Promise<never> {
  console.error(`Daily Cup Discord list failed [${response.status}]: ${await response.text()}`);
  throw new Error(response.status === 404 || response.status === 401 ? "Discord не принял адрес канала Daily Cup. Проверьте, что вебхук не удалён." : "Discord не ответил. Попробуйте обновить список ещё раз.");
}

/** Caller authorizes first. One lease at a time rebuilds the whole list and edits the same messages. */
export async function syncDailyRoster(): Promise<{ players: number }> {
  const url = process.env["DISCORD_WEBHOOK_DAILY_URL"];
  if (!url) throw new Error("Discord-канал Daily Cup не настроен.");
  const base = url.split("?")[0] ?? url;
  const token = crypto.randomUUID();
  let saved: string[] | null = null;
  for (let attempt = 0; attempt < 60 && !saved; attempt++) {
    const now = new Date();
    const { data, error } = await supabaseAdmin.from("daily_roster_post")
      .update({ lock_token: token, locked_until: new Date(now.getTime() + LEASE_MS).toISOString() })
      .eq("id", true).or(`lock_token.is.null,locked_until.lt."${now.toISOString()}"`).select("message_ids");
    if (error) throw new Error("Не удалось начать обновление списка в Discord.");
    const row = data[0];
    if (row) saved = row.message_ids;
    else await new Promise((resolve) => setTimeout(resolve, 300));
  }
  if (!saved) throw new Error("Список в Discord уже обновляется. Попробуйте через минуту.");
  const ids = [...saved];
  try {
    const { data: players, error } = await supabaseAdmin.from("daily_players").select("nickname,mmr,positions,paid").eq("active", true).order("created_at").order("id").limit(1000);
    if (error) throw new Error("Не удалось прочитать список игроков.");
    const messages = dailyRosterMessages(players);
    for (const [index, content] of messages.entries()) {
      const existing = ids[index];
      let response = existing ? await discord(`${base}/messages/${existing}`, "PATCH", content) : await discord(`${base}?wait=true`, "POST", content);
      if (existing && response.status === 404) response = await discord(`${base}?wait=true`, "POST", content);
      if (!response.ok) await fail(response);
      const id = ((await response.json()) as { id?: string }).id;
      if (!id) throw new Error("Discord не вернул номер сообщения.");
      ids[index] = id;
    }
    for (const extra of ids.splice(messages.length)) {
      const response = await discord(`${base}/messages/${extra}`, "DELETE");
      if (!response.ok && response.status !== 404) await fail(response);
    }
    return { players: players.length };
  } finally {
    const { error } = await supabaseAdmin.from("daily_roster_post")
      .update({ message_ids: ids, lock_token: null, locked_until: null, updated_at: new Date().toISOString() }).eq("id", true).eq("lock_token", token);
    if (error) console.error("Daily Cup Discord list release failed", error.code);
  }
}
