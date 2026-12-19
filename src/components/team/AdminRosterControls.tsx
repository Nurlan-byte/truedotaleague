import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { rpcErrorText } from "@/lib/league";
import { syncDiscordTeamRole } from "@/lib/discord-notify.functions";
import { roleSyncMessage } from "@/lib/discord-roles";
import { defaultMoveTarget, moveHint, ROSTER_SLOTS, slotLabel, type SlotMember } from "@/lib/roster-slots";

export function AdminRosterControls({ teamId, members, onSaved }: { teamId: string; members: SlotMember[]; onSaved?: () => void }) {
  const qc = useQueryClient();
  const syncRole = useServerFn(syncDiscordTeamRole);
  const [targets, setTargets] = useState<Record<string, number>>({});
  const save = useMutation({
    mutationFn: async ({ member, target }: { member: SlotMember; target: number }) => {
      if (!member.profile_id) throw new Error("profile_required");
      const { error } = await supabase.rpc("set_member_slot", { p_team_id: teamId, p_user_id: member.profile_id, p_position: target });
      if (error) throw error;
    },
    onSuccess: () => {
      setTargets({});
      void qc.invalidateQueries({ queryKey: ["league"] });
      void qc.invalidateQueries({ queryKey: ["team-page", teamId] });
      onSaved?.();
      toast.success("Место игрока в составе изменено");
      syncRole({ data: { teamId } }).then(result => {
        const message = roleSyncMessage(result, "player");
        if (message && message.level !== "success") toast[message.level](message.text);
      }).catch(() => toast.warning("Состав сохранён, но обновление Discord не подтверждено."));
    },
    onError: e => toast.error(rpcErrorText(e)),
  });
  return <section className="space-y-3 rounded-lg border border-primary/30 p-3">
    <h3 className="font-bold text-foreground">Управление составом · администратор</h3>
    <p className="text-xs text-muted-foreground">Можно управлять любой командой без вступления. Выбор занятого места меняет двух игроков местами. Состав уже поданной заявки не меняется — для этого нужно снять команду и подать заявку заново.</p>
    {members.map((member, index) => {
      const id = member.profile_id ?? `legacy-${index}`;
      const target = targets[id] ?? defaultMoveTarget(member, members);
      return <div key={id} className="space-y-2 rounded-lg bg-muted/50 p-3">
        <p className="break-words text-sm font-semibold">{member.nickname} · {slotLabel(member.position)}</p>
        <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <Select value={String(target)} onValueChange={value => setTargets(old => ({ ...old, [id]: Number(value) }))} disabled={save.isPending || !member.profile_id}>
            <SelectTrigger className="min-w-0" aria-label={`Место для ${member.nickname}`}><SelectValue /></SelectTrigger>
            <SelectContent>{ROSTER_SLOTS.map(slot => <SelectItem key={slot} value={String(slot)}>{slotLabel(slot)}</SelectItem>)}</SelectContent>
          </Select>
          <Button size="sm" disabled={save.isPending || !member.profile_id || target === member.position} aria-label={`Переместить ${member.nickname}`} onClick={() => save.mutate({ member, target })}>Переместить</Button>
        </div>
        {target !== member.position && <p className="break-words text-xs text-muted-foreground">{moveHint(member, target, members)}</p>}
        {!member.profile_id && <p className="text-xs text-muted-foreground">У игрока нет связанного профиля.</p>}
      </div>;
    })}
  </section>;
}