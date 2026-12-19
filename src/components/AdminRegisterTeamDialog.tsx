import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { effectiveRegulationQuery } from "@/lib/league-admin";
import { rpcErrorText } from "@/lib/league";
import type { RegistrationTeam } from "@/lib/admin-registration";
import { notifyDiscord, syncDiscordRoles } from "@/lib/discord-notify.functions";
import { mergeRoleSync, roleSyncMessage, roleSyncPending } from "@/lib/discord-roles";
import { AdminRosterControls } from "@/components/team/AdminRosterControls";
import { canConfirmRosterRegistration, rosterReadiness } from "@/lib/roster-readiness";

export function AdminRegisterTeamDialog({ tournamentId, title, open, onOpenChange }: {
  tournamentId: string; title: string; open: boolean; onOpenChange: (open: boolean) => void;
}) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyDiscord);
  const syncRoles = useServerFn(syncDiscordRoles);
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<RegistrationTeam | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [allowIncomplete, setAllowIncomplete] = useState(false);
  const readiness = selected ? rosterReadiness(selected.members) : null;
  const key = useMemo(() => open ? crypto.randomUUID() : "", [open, selected?.id]);
  const regulation = useQuery({ ...effectiveRegulationQuery(), enabled: open });
  const teams = useQuery({
    queryKey: ["league", "admin-available-teams", tournamentId, search, offset], enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_available_teams", { p_tournament_id: tournamentId, p_search: search.trim(), p_offset: offset });
      if (error) throw error;
      return (data ?? []) as unknown as RegistrationTeam[];
    },
  });
  const submit = useMutation({
    mutationFn: async () => {
      if (!selected || !regulation.data || !agreed) throw new Error("regulation_not_acknowledged");
      if (!canConfirmRosterRegistration(selected.members, allowIncomplete)) throw new Error("Подтвердите регистрацию неполного состава или ожидание CR.");
      const { data, error } = await supabase.rpc("admin_register_team_with_roster", {
        p_tournament_id: tournamentId, p_team_id: selected.id, p_regulation_version_id: regulation.data.id, p_idempotency_key: key,
        p_allow_incomplete: !!readiness?.needsConfirmation && allowIncomplete,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: async (application) => {
      void qc.invalidateQueries({ queryKey: ["league"] });
      toast.success("Команда зарегистрирована и добавлена в участники турнира");
      onOpenChange(false);
      try {
        const result = await notify({ data: { kind: "application_accepted", applicationId: application.id } });
        if (!result.ok) throw new Error("discord_unconfirmed");
        if (result.roles) {
          let total = result.roles;
          for (let round = 0; round < 20 && roleSyncPending(total); round++) {
            await new Promise(resolve => setTimeout(resolve, 3000));
            const next = await syncRoles({ data: { tournamentId, ...(total.nextTeamAfter === undefined ? {} : { teamAfter: total.nextTeamAfter }) } });
            total = mergeRoleSync(total, next);
          }
          const message = roleSyncMessage(total);
          if (message && message.level !== "success") toast[message.level](message.text);
        }
      } catch {
        toast.warning("Команда зарегистрирована, но Discord не обновился. Нажмите «Обновить роли Discord» в управлении турниром.");
      }
    },
    onError: e => toast.error(rpcErrorText(e)),
  });
  return <Dialog open={open} onOpenChange={value => { if (!submit.isPending) onOpenChange(value); }}>
    <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] max-w-lg flex-col overflow-y-auto">
      <DialogHeader><DialogTitle>Зарегистрировать команду</DialogTitle><DialogDescription>«{title}» — регистрация администратором вместо капитана.</DialogDescription></DialogHeader>
      <p className="text-sm text-muted-foreground">Команда сразу станет участником. Администратор может подтвердить неполный состав или ожидание CR — это будет видно в списке на сайте и в Discord. Сроки, свободные места и ограничения известных рейтингов сохраняются.</p>
      <label className="space-y-1 text-sm font-semibold">Поиск команды
        <input className="w-full rounded-lg border border-input bg-background px-3 py-2 font-normal" value={search} onChange={e => { setSearch(e.target.value); setOffset(0); }} placeholder="Название или тег" />
      </label>
      {teams.isPending ? <p className="text-sm">Загружаем команды…</p> : teams.isError ? <p role="alert" className="text-sm text-destructive">Не удалось загрузить команды. <button onClick={() => teams.refetch()} className="underline">Повторить</button></p> : <>
        <div className="max-h-60 space-y-2 overflow-y-auto" role="group" aria-label="Доступные команды">
          {!teams.data?.length && <p className="text-sm text-muted-foreground">Доступных команд не найдено.</p>}
          {teams.data?.slice(0, 30).map(team => <button key={team.id} type="button" aria-pressed={selected?.id === team.id} onClick={() => { setSelected(team); setAgreed(false); setAllowIncomplete(false); }} className={`w-full rounded-lg border p-3 text-left text-sm ${selected?.id === team.id ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
            <span className="block break-words font-semibold">{team.name} [{team.tag}]</span>
            <span className="text-muted-foreground">Основных игроков: {rosterReadiness(team.members).mainCount}/5{rosterReadiness(team.members).incomplete ? " · Неполный состав" : ""}{rosterReadiness(team.members).waitingCR ? " · Ждём CR" : ""}</span>
          </button>)}
        </div>
        <div className="flex justify-between gap-2"><Button variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 30))}>Назад</Button><Button variant="outline" disabled={(teams.data?.length ?? 0) <= 30} onClick={() => setOffset(offset + 30)}>Далее</Button></div>
      </>}
      {selected && <div className="space-y-1 rounded-lg bg-muted p-3 text-sm"><p className="break-words font-bold">Состав: {selected.name}</p>{selected.members.map((m, i) => <p key={i} className="break-words">{m.nickname} · {m.competitive_rating === null ? "Ждём CR" : `${m.competitive_rating} CR`}{m.position >= 5 ? " · запасной" : ""}</p>)}</div>}
      {readiness?.needsConfirmation && <label className="flex items-start gap-2 rounded-lg border border-primary/30 p-3 text-sm"><input type="checkbox" checked={allowIncomplete} onChange={e => setAllowIncomplete(e.target.checked)} className="mt-1" /><span>Разрешаю регистрацию с пометками: {readiness.incomplete ? `Неполный состав (${readiness.mainCount}/5)` : ""}{readiness.incomplete && readiness.waitingCR ? " и " : ""}{readiness.waitingCR ? "Ждём CR" : ""}.</span></label>}
      {selected && <AdminRosterControls teamId={selected.id} members={selected.members} onSaved={() => {
        setAgreed(false);
        setAllowIncomplete(false);
        void teams.refetch().then(result => {
          const updated = result.data?.find(team => team.id === selected.id);
          if (updated) setSelected(updated);
        });
      }} />}
      {regulation.isError ? <p role="alert" className="text-sm text-destructive">Не удалось загрузить регламент. <button className="underline" onClick={() => regulation.refetch()}>Повторить</button></p> : !regulation.isPending && !regulation.data ? <p className="text-sm text-muted-foreground">Сначала опубликуйте действующий регламент.</p> : <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} className="mt-1" /><span>Подтверждаю состав и регистрацию команды по действующему регламенту.</span></label>}
      <Button disabled={!selected || !agreed || !regulation.data || submit.isPending || (!!selected && !canConfirmRosterRegistration(selected.members, allowIncomplete))} onClick={() => submit.mutate()}>{submit.isPending ? "Регистрируем…" : "Подтвердить регистрацию"}</Button>
    </DialogContent>
  </Dialog>;
}