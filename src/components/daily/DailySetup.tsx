import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Crown, Play, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { useDailyAction } from "@/hooks/use-daily-cup";
import { dailyApi, dailyPrivateQuery } from "@/lib/daily-cup-api";
import { STATUS_LABEL, TEAMS, draftTeams, filterPool, positionLabel, type DailyDraft, type DailyPlayer, type Team } from "@/lib/daily-cup";
import { DiscordImportDialog, PlayerFormDialog } from "./PlayerDialogs";
import { selectCls, teamBorder, teamText } from "./shared";

export function CreateDraft({ suggested }: { suggested: string }) {
  const [title, setTitle] = useState(suggested);
  const create = useDailyAction((t: string) => dailyApi.createDraft(t), "Драфт создан");
  return (
    <form className="grid gap-2 sm:flex" onSubmit={(e) => { e.preventDefault(); create.mutate(title); }}>
      <Input aria-label="Название драфта" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className="sm:max-w-xs" />
      <Button type="submit" disabled={create.isPending || !title.trim()}>{create.isPending ? "Создаём…" : "Создать новый драфт"}</Button>
    </form>
  );
}

function CaptainCard({ team, player }: { team: Team; player: DailyPlayer | undefined }) {
  return (
    <div className={cn("rounded-2xl border-2 bg-background p-4", player ? teamBorder(team) : "border-dashed border-border")}>
      <p className={cn("label-xs", teamText(team))}>Капитан Team {team}</p>
      {player ? (
        <div className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <span className={cn("grid size-12 place-items-center rounded-full bg-muted text-lg font-extrabold", teamText(team))} aria-hidden>{player.nickname.slice(0, 1).toUpperCase()}</span>
          <span className="min-w-0"><span className="block truncate text-xl font-extrabold">{player.nickname}</span><span className="block text-sm text-muted-foreground">{player.mmr.toLocaleString("ru-RU")} MMR · {positionLabel(player.positions)}</span></span>
        </div>
      ) : <p className="mt-2 text-sm text-muted-foreground">Не выбран</p>}
    </div>
  );
}

function CaptainsDialog({ open, onOpenChange, draft, players }: { open: boolean; onOpenChange: (open: boolean) => void; draft: DailyDraft; players: DailyPlayer[] }) {
  const initial = () => draft.captain_players ?? [draft.captain_a_player, draft.captain_b_player];
  const [captains, setCaptains] = useState<(string | null)[]>(initial);
  const [slot, setSlot] = useState(0);
  const [q, setQ] = useState("");
  const save = useDailyAction(() => dailyApi.setCaptains(draft.id, captains), "Капитаны сохранены");
  const pool = filterPool(players.filter((p) => p.active), { q });
  const choose = (id: string) => {
    setCaptains((prev) => prev.map((value, index) => index === slot ? (value === id ? null : id) : value === id ? null : value));
  };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (next) { setCaptains(initial()); setSlot(0); setQ(""); } onOpenChange(next); }}>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100%-1rem)] flex-col gap-3 overflow-y-auto p-4 sm:max-w-3xl sm:p-6">
        <DialogHeader>
          <DialogTitle>Выбор капитанов</DialogTitle>
          <DialogDescription>Выберите от 2 до 8 команд. У каждой — свой капитан из общего списка. Пики за всех делает модератор.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5"><Label htmlFor="captain-count">Количество команд</Label>
          <select id="captain-count" className={selectCls} value={captains.length} onChange={(e) => {
            const count = Number(e.target.value);
            setCaptains((prev) => Array.from({ length: count }, (_, i) => prev[i] ?? null));
            setSlot((prev) => Math.min(prev, count - 1));
          }}>{[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n} команд · {n} капитанов</option>)}</select>
        </div>
        <p className="text-sm text-muted-foreground">Выбрано капитанов: {captains.filter(Boolean).length} из {captains.length}. Нажмите на команду, затем на игрока.</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {captains.map((id, index) => <Button key={TEAMS[index]} variant={slot === index ? "default" : "outline"} className="h-auto min-w-0 flex-col items-start px-3 py-2" aria-pressed={slot === index} aria-label={`Назначить капитана Team ${TEAMS[index]}`} onClick={() => setSlot(index)}>
            <span>Team {TEAMS[index]}</span><span className="block w-full truncate text-xs">{players.find((p) => p.id === id)?.nickname ?? "Не выбран"}</span>
          </Button>)}
        </div>
        <Input aria-label="Поиск капитана" placeholder="Поиск по нику" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="grid min-h-16 max-h-72 shrink gap-2 overflow-y-auto">
          {pool.map((p) => (
            <li key={p.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2">
              <span className="min-w-0"><span className="block truncate font-semibold">{p.nickname}</span><span className="block text-xs text-muted-foreground">{p.mmr.toLocaleString("ru-RU")} MMR · {positionLabel(p.positions)}{captains.includes(p.id) ? ` · Капитан Team ${TEAMS[captains.indexOf(p.id)]}` : ""}</span></span>
              <Button size="sm" variant={captains[slot] === p.id ? "default" : "outline"} aria-pressed={captains[slot] === p.id} aria-label={`${p.nickname} — капитан Team ${TEAMS[slot]}`} onClick={() => choose(p.id)}>Team {TEAMS[slot]}</Button>
            </li>
          ))}
          {!pool.length && <li className="text-sm text-muted-foreground">Никого не найдено. Добавьте игроков в общий список.</li>}
        </ul>
        <DialogFooter>
          <Button disabled={save.isPending} onClick={() => save.mutate(undefined, { onSuccess: () => onOpenChange(false) })}>{save.isPending ? "Сохраняем…" : "Подтвердить капитанов"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return <div className="panel p-4"><p className="label-xs">{label}</p><p className="mt-1 text-2xl font-extrabold tabular-nums">{value}</p></div>;
}

export function DailySetup({ draft, players, isStaff, completedCount }: { draft: DailyDraft; players: DailyPlayer[]; isStaff: boolean; completedCount: number }) {
  const [addOpen, setAddOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const secrets = useQuery(dailyPrivateQuery(isStaff));
  const [captainsOpen, setCaptainsOpen] = useState(false);
  const [settings, setSettings] = useState({ title: draft.title, pick_order: draft.pick_order as string, team_size: draft.team_size, pick_seconds: draft.pick_seconds, first_team: draft.first_team as string });
  const saveSettings = useDailyAction(() => dailyApi.updateDraft(draft.id, { ...settings, first_team: effectiveFirst }), "Настройки сохранены");
  const start = useDailyAction(() => dailyApi.start(draft.id), "Драфт начался");
  const active = players.filter((p) => p.active);
  const teams = draftTeams(draft);
  const effectiveFirst = teams.includes(settings.first_team as Team) ? settings.first_team : draft.first_team;
  const captainIds = draft.captain_players ?? [draft.captain_a_player, draft.captain_b_player];
  const captains = teams.map((_, i) => active.find((p) => p.id === captainIds[i]));
  const free = active.length - captains.filter(Boolean).length;
  const needed = (draft.team_size - 1) * teams.length;
  const problems = [
    ...(captains.some((p) => !p) ? ["Выберите капитана для каждой команды"] : []),
    ...(free < 1 ? ["Добавьте игроков в пул"] : []),
  ];
  const dirty = settings.title !== draft.title || settings.pick_order !== draft.pick_order || settings.team_size !== draft.team_size || settings.pick_seconds !== draft.pick_seconds || effectiveFirst !== draft.first_team;

  return (
    <div className="grid gap-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Зарегистрировано" value={players.length} />
        <Stat label="В пуле" value={active.length} />
        <Stat label="Проведено драфтов" value={completedCount} />
        <Stat label="Статус" value={STATUS_LABEL[draft.status]} />
      </div>

      <section className="panel p-5" aria-label="Капитаны">
        <p className="mb-3 text-sm font-semibold">Команд: {teams.length} · Капитанов: {captains.filter(Boolean).length}/{teams.length}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{teams.map((team, i) => <CaptainCard key={team} team={team} player={captains[i]} />)}</div>
        {!isStaff && <p className="mt-4 text-sm text-muted-foreground">Драфт «{draft.title}» готовится: в пуле {active.length} игроков. Страница обновится сама, когда модератор начнёт.</p>}
      </section>

      {isStaff && (
        <>
          <section className="panel grid gap-3 p-5" aria-label="Управление драфтом">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Button variant="outline" onClick={() => setAddOpen(true)}><UserPlus /> Добавить игрока</Button>
              <Button variant="outline" asChild><Link to="/draft/players"><Users /> Пул игроков</Link></Button>
              <Button variant="outline" onClick={() => setCaptainsOpen(true)}><Crown /> Выбрать капитанов</Button>
              <Button disabled={problems.length > 0 || dirty || start.isPending} onClick={() => start.mutate(undefined)}><Play /> {start.isPending ? "Запускаем…" : "Начать драфт"}</Button>
            </div>
            {problems.length > 0 && <ul className="text-sm text-muted-foreground">{problems.map((p) => <li key={p}>• {p}</li>)}</ul>}
            {dirty && <p className="text-sm text-muted-foreground">• Сохраните настройки перед стартом</p>}
            {!problems.length && free < needed && <p className="text-sm text-muted-foreground">В пуле {free} свободных игроков, а для полных команд нужно {needed}. Драфт закончится, когда пул опустеет.</p>}
          </section>

          <section className="panel p-5" aria-label="Настройки драфта">
            <h2 className="text-lg font-bold">Настройки</h2>
            <form className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5" onSubmit={(e) => { e.preventDefault(); saveSettings.mutate(undefined); }}>
              <div className="grid gap-1.5 lg:col-span-1"><Label htmlFor="ds-title">Название</Label><Input id="ds-title" maxLength={80} value={settings.title} onChange={(e) => setSettings({ ...settings, title: e.target.value })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="ds-order">Порядок пиков</Label>
                <select id="ds-order" className={selectCls} value={settings.pick_order} onChange={(e) => setSettings({ ...settings, pick_order: e.target.value })}>
                  <option value="snake">Змейка: вперёд, затем назад</option>
                  <option value="alternate">По очереди: по кругу</option>
                </select>
              </div>
              <div className="grid gap-1.5"><Label htmlFor="ds-first">Первым выбирает</Label>
                <select id="ds-first" className={selectCls} value={effectiveFirst} onChange={(e) => setSettings({ ...settings, first_team: e.target.value })}>
                  {teams.map((team) => <option key={team} value={team}>Team {team}</option>)}
                </select>
              </div>
              <div className="grid gap-1.5"><Label htmlFor="ds-size">Игроков в команде</Label><Input id="ds-size" type="number" min={2} max={10} value={settings.team_size} onChange={(e) => setSettings({ ...settings, team_size: Number(e.target.value) })} /></div>
              <div className="grid gap-1.5"><Label htmlFor="ds-sec">Секунд на ход</Label><Input id="ds-sec" type="number" min={10} max={600} value={settings.pick_seconds} onChange={(e) => setSettings({ ...settings, pick_seconds: Number(e.target.value) })} /></div>
              <div className="sm:col-span-2 lg:col-span-5"><Button type="submit" variant="secondary" disabled={!dirty || saveSettings.isPending}>{saveSettings.isPending ? "Сохраняем…" : "Сохранить настройки"}</Button></div>
            </form>
          </section>
          <DiscordImportDialog open={addOpen} onOpenChange={setAddOpen} existing={players} secrets={secrets.data ?? []} onManual={() => setManualOpen(true)} />
          <PlayerFormDialog open={manualOpen} onOpenChange={setManualOpen} player={null} secret={undefined} />
          {captainsOpen && <CaptainsDialog open={captainsOpen} onOpenChange={setCaptainsOpen} draft={draft} players={players} />}
        </>
      )}
    </div>
  );
}
