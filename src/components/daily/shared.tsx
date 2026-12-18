import { Crown, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  POSITIONS, pickHistory, positionLabel, teamAverage, teamMmr, teamName, teamRoster,
  type DailyEntry, type PoolFilter, type Team,
} from "@/lib/daily-cup";

export const selectCls = "h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground";
export const teamText = (team: Team) => (team === "A" ? "text-primary" : "text-accent");
export const teamBorder = (team: Team) => (team === "A" ? "border-primary" : "border-accent");
export const teamVar = (team: Team) => ({ "--daily-team": team === "A" ? "var(--primary)" : "var(--accent)" }) as React.CSSProperties;

export function PoolFilters({ filter, onChange, withMin, label }: { filter: PoolFilter; onChange: (patch: PoolFilter) => void; withMin?: boolean; label: string }) {
  return (
    <div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center">
      <div className="relative min-w-0 sm:flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label={label} placeholder="Поиск по нику" className="pl-9" value={filter.q ?? ""} onChange={(e) => onChange({ q: e.target.value || undefined })} />
      </div>
      <div className="grid grid-cols-2 gap-2 sm:flex">
        <select aria-label="Позиция" className={selectCls} value={filter.pos ?? ""} onChange={(e) => onChange({ pos: Number(e.target.value) || undefined })}>
          <option value="">Все позиции</option>
          {Object.entries(POSITIONS).map(([pos, name]) => <option key={pos} value={pos}>{pos} · {name}</option>)}
        </select>
        <select aria-label="Сортировка" className={selectCls} value={filter.sort ?? "mmr_desc"} onChange={(e) => onChange({ sort: e.target.value === "mmr_desc" ? undefined : e.target.value })}>
          <option value="mmr_desc">MMR: сначала высокий</option>
          <option value="mmr_asc">MMR: сначала низкий</option>
          <option value="name">По нику</option>
        </select>
        {withMin && (
          <Input aria-label="MMR от" type="number" min={0} step={500} placeholder="MMR от" className="col-span-2 sm:w-28" value={filter.min ?? ""} onChange={(e) => onChange({ min: Number(e.target.value) || undefined })} />
        )}
      </div>
    </div>
  );
}

export function TeamPanel({ entries, team, size, active, large }: { entries: DailyEntry[]; team: Team; size: number; active?: boolean; large?: boolean }) {
  const roster = teamRoster(entries, team);
  const empty = Math.max(0, size - roster.length);
  return (
    <section
      aria-label={teamName(entries, team)}
      style={teamVar(team)}
      className={cn("panel border-2 p-4 transition-colors", active ? cn(teamBorder(team), "daily-turn") : "border-transparent")}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <div className="min-w-0">
          <p className={cn("label-xs", teamText(team))}>Team {team}{active ? " · выбирает" : ""}</p>
          <h2 className={cn("truncate font-extrabold", large ? "text-2xl" : "text-xl")}>{teamName(entries, team)}</h2>
        </div>
        <div className="text-right">
          <p className={cn("font-extrabold tabular-nums", large ? "text-3xl" : "text-2xl", teamText(team))}>{teamMmr(entries, team).toLocaleString("ru-RU")}</p>
          <p className="label-xs">MMR · {roster.length}/{size}</p>
        </div>
      </div>
      <ul className="mt-3 grid gap-2">
        {roster.map((e) => (
          <li key={e.id} className={cn("animate-daily-pop grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-background px-3 py-2", e.is_captain ? teamBorder(team) : "border-border")}>
            <span className={cn("grid size-8 place-items-center rounded-full bg-muted text-xs font-bold", e.is_captain && teamText(team))}>
              {e.is_captain ? <Crown className="size-4" aria-label="Капитан" /> : e.pick_no}
            </span>
            <span className="min-w-0">
              <span className={cn("block truncate font-bold", large && "text-lg")}>{e.nickname}</span>
              <span className="block truncate text-xs text-muted-foreground">{e.is_captain ? "Капитан" : e.positions.length ? positionLabel(e.positions) : "Игрок"}</span>
            </span>
            <span className="font-bold tabular-nums">{e.mmr.toLocaleString("ru-RU")}</span>
          </li>
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <li key={`empty-${i}`} className="rounded-xl border border-dashed border-border px-3 py-3 text-sm text-muted-foreground">Свободное место</li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Средний MMR: {teamAverage(entries, team).toLocaleString("ru-RU")}</p>
    </section>
  );
}

export function PickHistory({ entries, limit }: { entries: DailyEntry[]; limit?: number }) {
  const picks = pickHistory(entries);
  const shown = limit ? picks.slice(-limit).reverse() : picks;
  if (!picks.length) return <p className="text-sm text-muted-foreground">Пиков пока нет.</p>;
  return (
    <ol className="grid gap-1.5">
      {shown.map((e) => (
        <li key={e.id} className="animate-daily-pop grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-lg bg-muted px-3 py-1.5 text-sm">
          <span className="font-bold tabular-nums text-muted-foreground">#{e.pick_no}</span>
          <span className="truncate font-semibold">{e.nickname}</span>
          <span className={cn("text-xs font-bold", e.team && teamText(e.team))}>{e.team ? teamName(entries, e.team) : ""}</span>
        </li>
      ))}
    </ol>
  );
}
