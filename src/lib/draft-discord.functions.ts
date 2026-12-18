import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getDraftDiscordMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ after: z.string().regex(/^\d{1,20}$/).optional() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: role, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
    if (error || !role || !["admin", "moderator"].includes(role.role)) throw new Error("Список Discord доступен только администратору или модератору сайта.");
    try {
      const { fetchDraftMemberPage, draftMember } = await import("./draft-discord.server");
      const { members, roles, next } = await fetchDraftMemberPage(data.after);
      const people = members.filter((member) => !member.user.bot);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: profiles, error: profileError } = people.length
        ? await supabaseAdmin.from("profiles").select("id,discord_id").in("discord_id", people.map((member) => member.user.id))
        : { data: [], error: null };
      if (profileError) throw new Error("Не удалось сопоставить игроков сайта. Попробуйте обновить список.");
      const profileIds = new Map((profiles ?? []).map((profile) => [profile.discord_id, profile.id]));
      const players = await Promise.all(people.map((member) => draftMember(member, roles, profileIds.get(member.user.id))));
      return { players, next, error: null };
    } catch (error) {
      return { players: [], next: null, error: error instanceof Error ? error.message : "Discord не ответил. Обновите список позже." };
    }
  });