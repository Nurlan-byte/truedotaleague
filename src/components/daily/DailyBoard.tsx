import { useState } from "react";
import { toast } from "sonner";
import { Download, Copy, Pause, Play, RotateCcw, SkipForward, Trophy, Undo2, Flag, MonitorPlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useDailyAction, useServerNow } from "@/hooks/use-daily-cup";
import { dailyApi } from "@/lib/daily-cup-api";
import {
  draftTeams, exportCsv, exportDiscord, filterPool, pickHistory, positionLabel, remainingSeconds, teamAverage, teamMmr, teamName, turnTeam,
  type DailyDraft, type DailyEntry, type DailyPrivate, type PoolFilter,
} from "@/lib/daily-cup";
import { PickHistory, PoolFilters, TeamPanel, teamText, teamVar } from "./shared";

function TurnTimer({ draft, large }: { draft: DailyDraft; large: boolean }) {
  const now = useServerNow(draft.status === "live");
  const left = remainingSeconds(draft, now) ?? 0;
  const r = 52;
  const length = 2 * Math.PI * r;
  const low = left <= 10;
  return (
    <div className={cn("relative mx-auto grid place-items-center", large ? "size-56" : "size-40")} role="timer" aria-label={`Осталось ${left} секунд`}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" className="stroke-muted" />
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={length}
          strokeDashoffset={length * (1 - left / draft.pick_seconds)} className={cn("transition-[stroke-dashoffset] duration-300 ease-linear", low ? "stroke-destructive" : "stroke-primary")} />
      </svg>
      <div className="text-center">
        <p className={cn("font-extrabold tabular-nums leading-none", large ? "text-7xl" : "text-5xl", low && draft.status === "live" && "text-destructive")}>{left}</p>
        <p className="label-xs mt-1">{draft.status === "paused" ? "пауза" : left === 0 ? "время вышло" : "секунд"}</p>
      </div>
    </div>
  );
}

export function DailyBoard({ draft, entries, isStaff, secrets, filter, onFilter }: {
  draft: DailyDraft; entries: DailyEntry[]; isStaff: boolean; secrets: DailyPrivate[]; filter: PoolFilter; onFilter: (patch: PoolFilter) => void;
}) {
  const [target, setTarget] = useState<DailyEntry | null>(null);
  const [broadcast, setBroadcast] = useState(false);
  const teams = draftTeams(draft);
  const turn = turnTeam(draft, entries);
  const discord = new Map(secrets.map((s) => [s.id, s.discord_username]));
  const pool = filterPool(entries.filter((e) => e.team === null), filter, (e) => (e.player_id ? discord.get(e.player_id) ?? "" : ""));
  const freeCount = entries.filter((e) => e.team === null).length;
  const last = pickHistory(entries).at(-1);
  const pick = useDailyAction((entryId: string) => dailyApi.pick(draft.id, entryId));
  const undo = useDailyAction(() => dailyApi.undo(draft.id), "Последний пик отменён");
  const pass = useDailyAction(() => dailyApi.passTurn(draft.id), "Ход передан");
  const pause = useDailyAction((paused: boolean) => dailyApi.setPaused(draft.id, paused));
  const reset = useDailyAction(() => dailyApi.reset(draft.id), "Драфт сброшен");
  const finish = useDailyAction(() => dailyApi.finish(draft.id), "Драфт завершён");
  const busy = pick.isPending || undo.isPending || pass.isPending || pause.isPending || reset.isPending || finish.isPending;
  const canPick = isStaff && draft.status === "live" && !!turn;

  return (
    <div className={cn("grid gap-5", broadcast && "fixed inset-x-0 bottom-0 top-14 z-[100] content-start overflow-y-auto bg-background p-4 lg:p-8")}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <h2 className={cn("truncate font-extrabold", broadcast ? "text-3xl" : "text-xl")}>{draft.title}</h2>
        <Button variant="outline" size="sm" className="justify-self-start sm:justify-self-end" aria-pressed={broadcast} onClick={() => setBroadcast((v) => !v)}><MonitorPlay /> {broadcast ? "Выйти из режима трансляции" : "Режим трансляции"}</Button>
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <section className="panel grid min-w-0 gap-3 p-4 text-center lg:sticky lg:top-4" aria-label="Текущий ход">
          <p className="label-xs">Daily Cup Draft · пик {pickHistory(entries).length + 1}</p>
          <TurnTimer draft={draft} large={broadcast} />
          {turn && (
            <p key={`${turn}-${pickHistory(entries).length}`} style={teamVar(turn)} className={cn("animate-daily-pop text-lg font-extrabold", teamText(turn))} role="status">
              Выбирает {teamName(entries, turn)}
            </p>
          )}
          {last && (
            <div key={last.id} className="animate-daily-pop rounded-xl bg-muted px-3 py-2 text-sm">
              Последний пик: <span className="font-bold">{last.nickname}</span> → <span className={cn("font-bold", last.team && teamText(last.team))}>{last.team ? teamName(entries, last.team) : ""}</span>
            </div>
          )}
          {isStaff && !broadcast && (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" disabled={busy} onClick={() => pause.mutate(draft.status === "live")}>{draft.status === "live" ? <><Pause /> Пауза</> : <><Play /> Продолжить</>}</Button>
              <Button variant="outline" size="sm" disabled={busy || !turn} onClick={() => pass.mutate(undefined)}><SkipForward /> Передать ход</Button>
              <Button variant="outline" size="sm" disabled={busy || !last} onClick={() => undo.mutate(undefined)}><Undo2 /> Отменить пик</Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => { if (window.confirm("Сбросить драфт? Все пики будут отменены, игроки и капитаны останутся.")) reset.mutate(undefined); }}><RotateCcw /> Сбросить</Button>
              <Button variant="secondary" size="sm" className="col-span-2" disabled={busy} onClick={() => { if (window.confirm("Завершить драфт сейчас? Он попадёт в историю с текущими составами.")) finish.mutate(undefined); }}><Flag /> Завершить драфт</Button>
            </div>
          )}
          <div className="text-left"><p className="label-xs mb-2">Последние пики</p><PickHistory entries={entries} limit={5} /></div>
        </section>

        <section className="panel min-w-0 p-3 sm:p-4" aria-label="Пул игроков">
          <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <h2 className="text-lg font-bold">Пул игроков · {freeCount}</h2>
            {!isStaff && <p className="text-xs text-muted-foreground">Игроков выбирает модератор</p>}
          </div>
          <PoolFilters filter={filter} onChange={onFilter} label="Поиск в пуле" />
          <ul className={cn("mt-3 grid max-h-[65vh] gap-1.5 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-2 lg:max-h-[calc(100dvh-17rem)] lg:min-h-96", broadcast ? "xl:grid-cols-3 2xl:grid-cols-4" : "xl:grid-cols-3")}>
            {pool.map((e) => {
              const body = (
                <>
                  <span className="min-w-0 text-left"><span className="block truncate font-bold">{e.nickname}</span>
                    <span className="block truncate text-xs text-muted-foreground">{positionLabel(e.positions)}{isStaff && e.player_id && discord.get(e.player_id) ? ` · ${discord.get(e.player_id)}` : ""}</span></span>
                  <span className="font-extrabold tabular-nums">{e.mmr.toLocaleString("ru-RU")}</span>
                </>
              );
              const cls = "animate-daily-pop grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-background px-2.5 py-2";
              return (
                <li key={e.id}>
                  {canPick
                    ? <button type="button" aria-label={`Выбрать ${e.nickname}`} className={cn(cls, "transition-colors hover:border-primary focus-visible:border-primary")} onClick={() => setTarget(e)}>{body}</button>
                    : <div className={cls}>{body}</div>}
                </li>
              );
            })}
          </ul>
          {!pool.length && <p className="mt-4 text-sm text-muted-foreground">{freeCount ? "Никого не найдено. Измените поиск или фильтр." : "В пуле не осталось игроков."}</p>}
        </section>
      </div>

      <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {teams.map((team) => <TeamPanel key={team} entries={entries} team={team} size={draft.team_size} active={turn === team} large={broadcast} />)}
      </div>

      <Dialog open={!!target} onOpenChange={(open) => { if (!open) setTarget(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Подтвердить пик</DialogTitle>
            <DialogDescription>{target && turn ? `${target.nickname} (${target.mmr.toLocaleString("ru-RU")} MMR) переходит в ${teamName(entries, turn)}.` : ""}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setTarget(null)}>Отмена</Button>
            <Button disabled={pick.isPending || !target} onClick={() => target && pick.mutate(target.id, { onSettled: () => setTarget(null) })}>{pick.isPending ? "Выбираем…" : "PICK"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CompletedView({ draft, entries, isStaff, canUndo }: { draft: DailyDraft; entries: DailyEntry[]; isStaff: boolean; canUndo: boolean }) {
  const undo = useDailyAction(() => dailyApi.undo(draft.id), "Последний пик отменён, драфт продолжается");
  const teams = draftTeams(draft);
  const total = teams.reduce((sum, team) => sum + teamMmr(entries, team), 0);
  const count = entries.filter((e) => e.team).length;
  const download = () => {
    const url = URL.createObjectURL(new Blob(["\ufeff", exportCsv(draft, entries)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `${draft.title.replace(/[^\p{L}\p{N}]+/gu, "-") || "daily-cup"}.csv`;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(exportDiscord(draft, entries)); toast.success("Результаты скопированы — вставьте в Discord"); }
    catch { toast.error("Не удалось скопировать. Разрешите доступ к буферу обмена и попробуйте ещё раз."); }
  };
  return (
    <div className="grid gap-5">
      <section className="panel animate-rise p-6 text-center">
        <Trophy className="mx-auto size-10 text-gold" aria-hidden />
        <p className="label-xs mt-2">Daily Cup — Draft Completed</p>
        <h2 className="mt-1 text-3xl font-extrabold">{draft.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {draft.completed_at ? new Date(draft.completed_at).toLocaleString("ru-RU", { timeZone: "Asia/Qyzylorda", dateStyle: "long", timeStyle: "short" }) : ""} · средний MMR {count ? Math.round(total / count).toLocaleString("ru-RU") : 0}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button onClick={download}><Download /> Скачать CSV</Button>
          <Button variant="outline" onClick={copy}><Copy /> Скопировать для Discord</Button>
          {isStaff && canUndo && <Button variant="outline" disabled={undo.isPending} onClick={() => undo.mutate(undefined)}><Undo2 /> Отменить последний пик</Button>}
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-2">
        {teams.map((team) => <TeamPanel key={team} entries={entries} team={team} size={draft.team_size} />)}
      </div>
      <section className="panel p-5" aria-label="История пиков">
        <h2 className="mb-3 text-lg font-bold">История пиков</h2>
        <PickHistory entries={entries} />
        <p className="mt-3 text-xs text-muted-foreground">{teams.map((team) => `Team ${team}: средний ${teamAverage(entries, team).toLocaleString("ru-RU")}`).join(" · ")}</p>
      </section>
    </div>
  );
}
