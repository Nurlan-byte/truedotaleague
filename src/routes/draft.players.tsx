import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileUp, Pencil, Send, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { LoadingPanel } from "@/components/league";
import { Button } from "@/components/ui/button";
import { BulkImportDialog, DiscordImportDialog, PlayerFormDialog } from "@/components/daily/PlayerDialogs";
import { PoolFilters } from "@/components/daily/shared";
import { useDailyPlayerAction, useDailyRosterSync, useDailyStaff } from "@/hooks/use-daily-cup";
import { dailyApi, dailyDraftsQuery, dailyEntriesQuery, dailyPlayersQuery, dailyPrivateQuery } from "@/lib/daily-cup-api";
import { PLAYER_STATUS_LABEL, filterPool, playerStatus, positionLabel, type DailyPlayer, type PlayerStatus, type PoolFilter } from "@/lib/daily-cup";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/draft/players")({
  head: () => ({ meta: [
    { title: "Игроки Daily Cup — TrueDotaLeague" },
    { name: "description", content: "Зарегистрированные игроки Daily Cup: ники, MMR, позиции и статус в текущем драфте." },
    { property: "og:title", content: "Daily Cup — Registered Players" },
    { property: "og:description", content: "Общий список участников Daily Cup с MMR и позициями." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: PlayersPage,
});

const badge: Record<PlayerStatus, string> = {
  available: "bg-primary/15 text-primary",
  captain: "bg-gold-soft text-gold-foreground",
  in_team: "bg-secondary text-secondary-foreground",
  inactive: "bg-muted text-muted-foreground",
};

function PlayersPage() {
  const { isStaff } = useDailyStaff();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const players = useQuery(dailyPlayersQuery());
  const drafts = useQuery(dailyDraftsQuery());
  const secrets = useQuery(dailyPrivateQuery(isStaff));
  const current = drafts.data?.find((d) => d.status !== "completed") ?? null;
  const entries = useQuery(dailyEntriesQuery(current && current.status !== "setup" ? current.id : undefined));
  const [form, setForm] = useState<{ open: boolean; player: DailyPlayer | null }>({ open: false, player: null });
  const [bulk, setBulk] = useState(false);
  const [discord, setDiscord] = useState(false);
  const setPaid = useDailyPlayerAction(({ id, paid }: { id: string; paid: boolean }) => dailyApi.setPaid(id, paid));
  const roster = useDailyRosterSync("Список в Discord обновлён");
  const setActive = useDailyPlayerAction(({ id, active }: { id: string; active: boolean }) => dailyApi.setActive(id, active));
  const remove = useDailyPlayerAction((id: string) => dailyApi.deletePlayer(id), "Игрок удалён");
  const onFilter = (patch: PoolFilter) => void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  if (players.isLoading) return <LoadingPanel text="Загружаем игроков…" />;
  if (players.error) return <div className="panel p-5" role="alert">Не удалось загрузить игроков. <Button variant="outline" size="sm" className="ml-2" onClick={() => void players.refetch()}>Повторить</Button></div>;
  const all = players.data ?? [];
  const secretById = new Map((secrets.data ?? []).map((s) => [s.id, s]));
  const paidCount = all.filter((p) => secretById.get(p.id)?.paid).length;
  const shown = filterPool(all, search, (p) => secretById.get(p.id)?.discord_username ?? "");

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Users className="size-5 text-primary" /> Daily Cup — Registered Players · {all.length}</h2>
        {isStaff && (
          <div className="grid grid-cols-1 gap-2 sm:flex">
            <Button onClick={() => setDiscord(true)}><UserPlus /> Добавить игрока</Button>
            <Button variant="outline" onClick={() => setForm({ open: true, player: null })}><Pencil /> Вручную</Button>
            <Button variant="outline" onClick={() => setBulk(true)}><FileUp /> Списком или CSV</Button>
            <Button variant="outline" disabled={roster.isPending} onClick={() => roster.mutate()}><Send /> {roster.isPending ? "Обновляем…" : "Обновить список в Discord"}</Button>
          </div>
        )}
      </div>
      {isStaff && <p className="text-sm text-muted-foreground">Взнос оплатили: {paidCount} из {all.length}. Список игроков в Discord обновляется сам после каждого изменения.</p>}
      <PoolFilters filter={search} onChange={onFilter} withMin label="Поиск игрока" />
      <div className="panel overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,2fr)_6rem_10rem_9rem_minmax(0,20rem)] gap-3 border-b border-border px-4 py-2 sm:grid">
          <span className="label-xs">Игрок</span><span className="label-xs">MMR</span><span className="label-xs">Позиция</span><span className="label-xs">Статус</span><span className="label-xs">{isStaff ? "Действия" : ""}</span>
        </div>
        <ul>
          {shown.map((p) => {
            const status = playerStatus(p, current, entries.data ?? []);
            const secret = secretById.get(p.id);
            return (
              <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,2fr)_6rem_10rem_9rem_minmax(0,20rem)]">
                <div className="min-w-0">
                  <p className="truncate font-bold">{p.nickname}
                    {p.dotabuff_url && <a href={p.dotabuff_url} target="_blank" rel="noreferrer noopener" aria-label={`Dotabuff ${p.nickname}`} className="ml-2 inline-flex align-middle text-primary"><ExternalLink className="size-3.5" /></a>}
                  </p>
                  {isStaff && (secret?.discord_username || secret?.notes) && <p className="truncate text-xs text-muted-foreground">{[secret.discord_username, secret.notes].filter(Boolean).join(" · ")}</p>}
                </div>
                <p className="text-right font-extrabold tabular-nums sm:text-left">{p.mmr.toLocaleString("ru-RU")}</p>
                <p className="text-sm text-muted-foreground">{positionLabel(p.positions)}</p>
                <p className="text-right sm:text-left"><span className={cn("inline-block rounded-full px-2.5 py-1 text-xs font-bold", badge[status])}>{PLAYER_STATUS_LABEL[status]}</span></p>
                {isStaff && (
                  <div className="col-span-2 flex flex-wrap gap-1 sm:col-span-1 sm:justify-end">
                    <Button size="sm" variant={secret?.paid ? "default" : "outline"} aria-pressed={!!secret?.paid} disabled={setPaid.isPending || !secret}
                      onClick={() => setPaid.mutate({ id: p.id, paid: !secret?.paid }, { onSuccess: () => toast.success(secret?.paid ? `${p.nickname}: взнос не оплачен` : `${p.nickname}: взнос оплачен`) })}>
                      {secret?.paid ? "Взнос оплачен" : "Взнос не оплачен"}
                    </Button>
                    <Button size="sm" variant="outline" disabled={setActive.isPending || status === "in_team" || (status === "captain" && current?.status !== "setup")}
                      onClick={() => setActive.mutate({ id: p.id, active: !p.active }, { onSuccess: () => toast.success(p.active ? `${p.nickname} исключён из драфта` : `${p.nickname} возвращён в пул`) })}>
                      {p.active ? "Исключить" : "Вернуть в пул"}
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={`Изменить ${p.nickname}`} onClick={() => setForm({ open: true, player: p })}><Pencil /></Button>
                    <Button size="icon" variant="ghost" aria-label={`Удалить ${p.nickname}`} disabled={remove.isPending}
                      onClick={() => { if (window.confirm(`Удалить ${p.nickname} из базы игроков? Прошедшие драфты сохранят его в составах.`)) remove.mutate(p.id); }}><Trash2 /></Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {!shown.length && <p className="p-5 text-sm text-muted-foreground">{all.length ? "Никого не найдено. Измените поиск или фильтры." : isStaff ? "Список пуст. Добавьте первого игрока." : "Игроки ещё не зарегистрированы."}</p>}
      </div>
      {isStaff && (
        <>
          <PlayerFormDialog open={form.open} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} player={form.player} secret={form.player ? secretById.get(form.player.id) : undefined} />
          <BulkImportDialog open={bulk} onOpenChange={setBulk} existing={all} />
          <DiscordImportDialog open={discord} onOpenChange={setDiscord} existing={all} secrets={secrets.data ?? []} onManual={() => setForm({ open: true, player: null })} />
        </>
      )}
    </div>
  );
}
