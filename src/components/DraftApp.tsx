import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getRouteApi } from "@tanstack/react-router";
import { DraftDiscordPlayers } from "./DraftDiscordPlayers";
import { searchDraftMembers, selectDraftCaptain, returnDraftCaptain } from "@/lib/draft-directory";
import {
  type Captain, type DraftState, type Player, ORG, availablePlayers, currentTurn, initialState,
  parseBulk, pick, resultsCsv, resultsText, rosterOf, skip, slotsPerTeam, uid, undo, validate,
} from "@/lib/draft";

const KEY = "draft-night-v1";

function usePersisted() {
  const [s, setS] = useState<DraftState>(initialState);
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const v = { ...initialState(), ...JSON.parse(raw) } as DraftState;
        setS(v);
        if (v.phase === "live") setRestored(true);
      }
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem(KEY, JSON.stringify(s));
  }, [s, ready]);
  return { s, setS, restored, dismissRestored: () => setRestored(false) };
}

const fmtTime = (t: number) => new Date(t).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + content], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export function DraftApp() {
  const { s, setS, restored, dismissRestored } = usePersisted();
  const [broadcast, setBroadcast] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2200); };

  const cur = currentTurn(s);
  const totalPicks = s.captains.length * slotsPerTeam(s);
  const madePicks = s.history.filter((h) => h.kind === "pick").length;
  const status = s.phase === "setup" ? "Настройка" : s.phase === "done" ? "Завершён" : s.paused ? "Пауза" : "В эфире";

  const exportCsv = () => download(`${s.title || "draft"}.csv`, resultsCsv(s), "text/csv;charset=utf-8");
  const copyText = async () => { await navigator.clipboard.writeText(resultsText(s)); flash("Результаты скопированы"); };

  const reset = (keep: boolean) => {
    if (!confirm(keep ? "Начать новый драфт? Текущие результаты сохранятся в архиве." : "Сбросить драфт? Все пики будут удалены.")) return;
    setS((p) => ({
      ...p,
      phase: "setup", paused: false, turn: 0, history: [],
      archive: keep && p.history.length ? [{ title: p.title, at: Date.now(), text: resultsText(p) }, ...p.archive].slice(0, 10) : p.archive,
    }));
  };

  // auto-finish when nothing left
  useEffect(() => {
    if (s.phase === "live" && !cur) setS((p) => ({ ...p, phase: "done" }));
  }, [s.phase, cur, setS]);

  return (
    <div className={broadcast ? "dark fixed inset-0 z-[100] overflow-y-auto bg-background text-foreground" : "min-h-screen"}>
      <header className="no-print sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground">TDL</div>
            <div className="min-w-0 flex-1">
              <div className="font-display text-[11px] font-bold uppercase leading-none tracking-[0.22em] text-primary">{ORG}</div>
              <input
                className="mt-1 w-full min-w-0 bg-transparent font-display text-xl font-bold uppercase tracking-wide outline-none sm:text-2xl"
                value={s.title}
                onChange={(e) => setS((p) => ({ ...p, title: e.target.value }))}
                aria-label="Название турнира"
              />
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-widest ${s.phase === "live" && !s.paused ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
              {status}
            </span>
          </div>
          <button className="btn" aria-pressed={broadcast} onClick={() => setBroadcast((v) => !v)}>{broadcast ? "Выйти из режима трансляции" : "Режим трансляции"}</button>
          {s.phase !== "setup" && (
            <div className="flex flex-wrap gap-2">
              {s.phase === "live" && (
                <>
                  <button className="btn" onClick={() => setS(undo)} disabled={!s.history.length}>↶ Отменить пик</button>
                  <button className="btn" onClick={() => setS(skip)} disabled={s.paused}>Пропустить ход</button>
                  <button className="btn" onClick={() => setS((p) => ({ ...p, paused: !p.paused }))}>{s.paused ? "▶ Продолжить" : "❚❚ Пауза"}</button>
                  <button className="btn" onClick={() => confirm("Завершить драфт?") && setS((p) => ({ ...p, phase: "done" }))}>Завершить</button>
                </>
              )}
              {s.phase === "done" && <button className="btn" onClick={() => setS(undo)} disabled={!s.history.length}>↶ Отменить пик</button>}
              <button className="btn" onClick={exportCsv}>Экспорт CSV</button>
              <button className="btn btn-danger" onClick={() => reset(false)}>Сбросить</button>
            </div>
          )}
        </div>
      </header>

      {restored && (
        <div className="no-print mx-auto mt-3 flex max-w-[1600px] items-center justify-between gap-3 px-4">
          <div className="panel flex w-full items-center justify-between gap-3 px-4 py-2 text-sm">
            <span>Активный драфт восстановлен после перезагрузки.</span>
            <button className="btn" onClick={dismissRestored}>OK</button>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1600px] px-4 py-4">
        {s.phase === "setup" && (broadcast ? <BroadcastLobby s={s} /> : <Setup s={s} setS={setS} />)}
        {s.phase === "live" && <Live s={s} setS={setS} cur={cur} madePicks={madePicks} totalPicks={totalPicks} broadcast={broadcast} />}
        {s.phase === "done" && (
          <section className="space-y-4">
            <div className="panel flex flex-wrap items-center justify-between gap-3 p-5">
              <div>
                <div className="label-xs">{ORG} · Драфт завершён · {madePicks} пиков</div>
                <h2 className="text-3xl font-bold sm:text-4xl">Итоговые составы</h2>
              </div>
              <div className="no-print flex flex-wrap gap-2">
                <button className="btn" onClick={copyText}>Копировать текст</button>
                <button className="btn" onClick={exportCsv}>Скачать CSV</button>
                <button className="btn" onClick={() => window.print()}>Печать</button>
                <button className="btn btn-primary" onClick={() => reset(true)}>Новый драфт</button>
              </div>
            </div>
            <Teams s={s} setS={setS} activeId={null} />
            <History s={s} />
          </section>
        )}
      </main>

      {toast && (
        <div className="no-print fixed bottom-5 left-1/2 z-50 -translate-x-1/2 animate-slide rounded-md bg-primary px-4 py-2 text-sm font-bold text-primary-foreground">
          {toast}
        </div>
      )}
    </div>
  );
}

type SP = { s: DraftState; setS: React.Dispatch<React.SetStateAction<DraftState>> };

/* ---------------- SETUP ---------------- */
function Setup({ s, setS }: SP) {
  const route = getRouteApi("/draft");
  const { playerSearch = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const [name, setName] = useState("");
  const [rating, setRating] = useState("");
  const [bulk, setBulk] = useState("");
  const errors = validate(s);
  const all = [...s.captains, ...s.players];
  const shown = searchDraftMembers(all, playerSearch);
  const add = () => {
    if (!name.trim()) return;
    const n = Number(rating);
    setS((p) => ({ ...p, players: [...p.players, { id: uid(), name: name.trim(), rating: rating.trim() && Number.isFinite(n) ? n : undefined }] }));
    setName(""); setRating("");
  };
  const move = (i: number, d: number) => setS((p) => {
    const captains = [...p.captains]; const j = i + d;
    if (j < 0 || j >= captains.length) return p;
    [captains[i], captains[j]] = [captains[j]!, captains[i]!];
    return { ...p, captains };
  });
  return <div className="space-y-5">
    <section className="panel p-5 sm:p-6">
      <div className="label-xs">Подготовка драфта</div>
      <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Сначала игроки. Затем капитаны.</h1>
      <p className="mt-2 text-muted-foreground">1. Найдите игроков и добавьте в общий список. 2. Назначьте капитанов из списка. 3. Начните драфт.</p>
    </section>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="panel min-w-0 p-4 sm:p-5" aria-label="Общий список игроков">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-2xl font-bold">Общий список · {all.length}</h2><span className="text-sm text-muted-foreground">{s.players.length} игроков · {s.captains.length} капитанов</span></div>
        <input className="field mt-4 w-full" aria-label="Поиск в списке драфта" placeholder="Найти по имени или нику" value={playerSearch} onChange={(e) => void navigate({ search: (prev) => ({ ...prev, playerSearch: e.target.value || undefined }), replace: true })} />
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {shown.map((p) => { const isCaptain = s.captains.some((c) => c.id === p.id); return <li key={p.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border p-4 ${isCaptain ? "border-primary bg-primary/10" : "border-border bg-background"}`}>
            <div className="min-w-0"><div className="break-words text-lg font-bold">{p.name}</div><div className="break-words text-sm text-muted-foreground">{p.nick ? `${p.nick} · ` : ""}{p.rating != null ? `${p.rating} CR` : "Без рейтинга"}</div><div className="mt-1 text-xs font-semibold text-primary">{isCaptain ? "Капитан" : "Игрок"}</div></div>
            <div className="flex flex-col gap-2"><button className="btn" aria-label={`${isCaptain ? "Вернуть в игроки" : "Назначить капитаном"} ${p.name}`} onClick={() => setS((st) => isCaptain ? returnDraftCaptain(st, p.id) : selectDraftCaptain(st, p.id))}>{isCaptain ? "Вернуть" : "👑 Капитан"}</button>{!isCaptain && <button className="text-xs text-muted-foreground" aria-label={`Удалить игрока ${p.name}`} onClick={() => setS((st) => ({ ...st, players: st.players.filter((x) => x.id !== p.id) }))}>Удалить</button>}</div>
          </li>; })}
        </ul>
        {!shown.length && <p className="py-8 text-center text-muted-foreground">{all.length ? "Игрок не найден. Попробуйте другой ник." : "Список пуст. Добавьте игроков ниже."}</p>}
        <details className="mt-5 rounded-xl border border-border p-4"><summary className="cursor-pointer font-semibold">Добавить игрока вручную / вставить список</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px_auto]"><input className="field" aria-label="Имя игрока" placeholder="Имя или ник" value={name} onChange={(e) => setName(e.target.value)} /><input className="field" aria-label="Рейтинг игрока" placeholder="CR" inputMode="numeric" value={rating} onChange={(e) => setRating(e.target.value)} /><button className="btn btn-primary" onClick={add}>Добавить игрока</button></div>
          <textarea className="field mt-3 w-full" aria-label="Список игроков для вставки" placeholder="Один игрок на строку: имя; ник; рейтинг" value={bulk} onChange={(e) => setBulk(e.target.value)} />
          <button className="btn mt-2" disabled={!bulk.trim()} onClick={() => { setS((p) => ({ ...p, players: [...p.players, ...parseBulk(bulk)] })); setBulk(""); }}>Добавить список</button>
        </details>
      </section>
      <aside className="space-y-4">
        <section className="panel p-4" aria-label="Выбранные капитаны"><h2 className="text-xl font-bold">Капитаны · порядок выбора</h2><p className="mt-2 text-sm text-muted-foreground">Нажмите «Капитан» рядом с игроком в общем списке.</p>
          <ol className="mt-4 space-y-3">{s.captains.map((c, i) => <li key={c.id} className="rounded-xl border border-border bg-background p-3" style={{ borderLeftColor: c.color, borderLeftWidth: 4 }}><div className="flex items-center gap-2"><b className="min-w-0 flex-1 break-words">{i + 1}. {c.name}</b><button className="btn px-2" aria-label={`Выше ${c.name}`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button><button className="btn px-2" aria-label={`Ниже ${c.name}`} disabled={i === s.captains.length - 1} onClick={() => move(i, 1)}>↓</button></div><input className="field mt-2 w-full" aria-label={`Команда капитана ${c.name}`} value={c.team} onChange={(e) => setS((p) => ({ ...p, captains: p.captains.map((x) => x.id === c.id ? { ...x, team: e.target.value } : x) }))} /></li>)}</ol>
        </section>
        <section className="panel space-y-4 p-4"><h2 className="text-xl font-bold">Формат драфта</h2>
          <label className="block text-sm">Порядок выбора<select className="field mt-2 w-full" value={s.snake ? "snake" : "normal"} onChange={(e) => setS((p) => ({ ...p, snake: e.target.value === "snake" }))}><option value="snake">Змейка — A→B, B→A</option><option value="normal">По очереди — A→B, A→B</option></select></label>
          <label className="block text-sm">Игроков в команде<input className="field mt-2 w-full" type="number" min={2} value={s.teamSize} onChange={(e) => setS((p) => ({ ...p, teamSize: Math.max(2, Number(e.target.value) || 5) }))} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s.captainCounts} onChange={(e) => setS((p) => ({ ...p, captainCounts: e.target.checked }))} />Капитан входит в состав команды</label>
          <p className="text-sm text-muted-foreground">В пуле: {s.players.length} · мест: {slotsPerTeam(s) * s.captains.length}</p>
          {errors.length > 0 && <ul className="space-y-1 text-sm text-destructive">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
          <button className="btn btn-primary w-full py-3 text-lg" disabled={errors.length > 0} onClick={() => setS((p) => ({ ...p, phase: "live", paused: false, turn: 0, history: [] }))}>Начать драфт →</button>
        </section>
      </aside>
    </div>
    <details className="panel p-4" open={!all.length}><summary className="cursor-pointer text-xl font-bold">Поиск и добавление игроков Discord</summary><div className="mt-4"><DraftDiscordPlayers s={s} setS={setS} /></div></details>
    <details className="panel p-4"><summary className="cursor-pointer text-xl font-bold">Поиск и добавление игроков сайта</summary><div className="mt-4"><SitePlayers s={s} setS={setS} /></div></details>
  </div>;
}

function BroadcastLobby({ s }: { s: DraftState }) {
  return <section className="space-y-6" aria-label="Лобби трансляции"><div className="panel p-6"><div className="label-xs">Immortal Draft · Подготовка</div><h1 className="mt-2 text-4xl font-bold">Участники драфта</h1><p className="mt-3 text-lg text-muted-foreground">{s.players.length + s.captains.length} участников · {s.captains.length} капитанов</p></div><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[...s.captains, ...s.players].map((p) => <div key={p.id} className="panel p-5"><div className="break-words text-2xl font-bold">{p.name}</div><div className="mt-2 text-lg text-primary">{s.captains.some((c) => c.id === p.id) ? "👑 Капитан · " : ""}{p.rating != null ? `${p.rating} CR` : "Без рейтинга"}</div></div>)}</div></section>;
}

/* ---------------- LIVE ---------------- */
function Live({ s, setS, cur, madePicks, totalPicks, broadcast }: SP & { broadcast: boolean; cur: ReturnType<typeof currentTurn>; madePicks: number; totalPicks: number }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"rating" | "name">("rating");
  const [minR, setMinR] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [showTaken, setShowTaken] = useState(false);
  const [last, setLast] = useState<{ name: string; team: string; color: string; key: number } | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const avail = availablePlayers(s);
  const availIds = new Set(avail.map((p) => p.id));
  const hasRatings = s.players.some((p) => p.rating != null);
  const list = useMemo(() => {
    const src = showTaken ? s.players : avail;
    const mr = Number(minR);
    return src
      .filter((p) => (p.name + " " + (p.nick ?? "")).toLowerCase().includes(q.toLowerCase()))
      .filter((p) => !minR || (p.rating ?? -Infinity) >= mr)
      .sort((a, b) => sort === "name" ? a.name.localeCompare(b.name, "ru") : (b.rating ?? -Infinity) - (a.rating ?? -Infinity) || a.name.localeCompare(b.name, "ru"));
  }, [s.players, avail, q, minR, sort, showTaken]);

  useEffect(() => { if (sel && !availIds.has(sel)) setSel(null); }, [sel, availIds]);

  const selected = s.players.find((p) => p.id === sel);
  const confirmPick = () => {
    if (!selected || !cur) return;
    setS((p) => pick(p, selected.id));
    setLast({ name: selected.name, team: cur.captain.team, color: cur.captain.color, key: Date.now() });
    setSel(null); setQ("");
  };
  useEffect(() => { if (!last) return; const t = setTimeout(() => setLast(null), 1800); return () => clearTimeout(t); }, [last]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Enter" && sel && !(e.target instanceof HTMLInputElement)) confirmPick(); if (e.key === "Escape") setSel(null); };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  });

  const n = s.captains.length;
  const upcoming = cur ? Array.from({ length: Math.min(n * 2, 8) }, (_, i) => {
    // simulate future turns without considering team fullness changes beyond current
    const t = cur.turn + i; const r = Math.floor(t / n);
    const idx = s.snake && r % 2 ? n - 1 - (t % n) : t % n;
    return { c: s.captains[idx]!, round: r + 1, key: t };
  }) : [];
  const curRoster = cur ? rosterOf(s, cur.captain.id).length : 0;

  return (
    <div className={broadcast ? "space-y-5 pb-28" : "space-y-4"}>
      {/* On the clock */}
      {cur && (
        <section className="panel relative overflow-hidden p-5 glow" style={{ borderColor: cur.captain.color }}>
          <div className="absolute inset-y-0 left-0 w-1.5" style={{ background: cur.captain.color }} />
          <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr_auto]">
            <div className="flex gap-6">
              <div><div className="label-xs">Раунд</div><div className="font-display text-5xl font-bold leading-none">{cur.round}</div></div>
              <div><div className="label-xs">Пик</div><div className="font-display text-5xl font-bold leading-none text-primary">#{madePicks + 1}</div></div>
            </div>
            <div className="min-w-0">
              <div className="label-xs">{s.paused ? "Драфт на паузе" : "Выбирает"}</div>
              <div className="truncate font-display text-3xl font-bold uppercase leading-tight sm:text-5xl" style={{ color: cur.captain.color }}>{cur.captain.team}</div>
              <div className="text-sm text-muted-foreground">Капитан {cur.captain.name}{cur.captain.nick ? ` «${cur.captain.nick}»` : ""} · в составе {curRoster + (s.captainCounts ? 1 : 0)}/{s.teamSize}</div>
            </div>
            <div className="text-right">
              <div className="label-xs">Выбрано / всего</div>
              <div className="font-display text-3xl font-bold">{madePicks}<span className="text-muted-foreground">/{totalPicks}</span></div>
              <div className="mt-1 h-1.5 w-40 overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-primary transition-all" style={{ width: `${totalPicks ? (madePicks / totalPicks) * 100 : 0}%` }} />
              </div>
              <div className="mt-1 text-xs text-muted-foreground">в пуле {avail.length}</div>
            </div>
          </div>
        </section>
      )}

      {broadcast && <Teams s={s} setS={setS} activeId={cur?.captain.id ?? null} broadcast />}
      <div className={broadcast ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]" : "grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_320px]"}>
        {/* Teams compact */}
        <aside className={broadcast ? "hidden" : "panel order-2 p-3 lg:order-1"}>
          <h3 className="mb-2 text-lg font-bold">Команды</h3>
          <ul className="space-y-1.5">
            {s.captains.map((c) => {
              const cnt = rosterOf(s, c.id).length; const active = cur?.captain.id === c.id;
              return (
                <li key={c.id} className={`flex items-center gap-2 rounded-md border p-2 transition ${active ? "border-primary bg-primary/10" : "border-border bg-background"}`}>
                  <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{c.team}</div>
                    <div className="truncate text-xs text-muted-foreground">{c.name}</div>
                  </div>
                  <span className="shrink-0 font-display text-lg">{cnt}<span className="text-muted-foreground">/{slotsPerTeam(s)}</span></span>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Pool */}
        <section className="panel order-1 p-3 lg:order-2">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="mr-auto text-lg font-bold">Пул игроков <span className="text-primary">{avail.length}</span></h3>
            <input className="field w-44" aria-label="Поиск игрока во время драфта" placeholder="Поиск…" value={q} onChange={(e) => setQ(e.target.value)} />
            {hasRatings && <input className="field w-24" placeholder="Рейтинг ≥" inputMode="decimal" value={minR} onChange={(e) => setMinR(e.target.value)} />}
            <select className="field w-auto" value={sort} onChange={(e) => setSort(e.target.value as "rating" | "name")}>
              <option value="rating">По рейтингу</option>
              <option value="name">По имени</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input type="checkbox" checked={showTaken} onChange={(e) => setShowTaken(e.target.checked)} /> выбранные
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {list.map((p) => {
              const taken = !availIds.has(p.id);
              const owner = taken ? s.captains.find((c) => c.id === s.history.find((h) => h.playerId === p.id)?.captainId) : undefined;
              const isSel = sel === p.id;
              return (
                <button key={p.id} disabled={taken || s.paused || !cur} onClick={() => setSel(isSel ? null : p.id)}
                  className={`group relative min-w-0 rounded-md border p-2.5 text-left transition ${taken ? "border-border bg-background opacity-40" : isSel ? "border-primary bg-primary/15 glow" : "border-border bg-background hover:border-muted-foreground"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`break-words text-lg font-bold ${taken ? "line-through" : ""}`}>{p.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{owner ? owner.team : p.nick ?? "\u00a0"}</div>
                    </div>
                    {p.rating != null && <span className="shrink-0 rounded bg-secondary px-1.5 font-display text-base">{p.rating}</span>}
                  </div>
                </button>
              );
            })}
          </div>
          {!list.length && <p className="py-10 text-center text-sm text-muted-foreground">Никого не найдено</p>}
        </section>

        {/* Right: order + history */}
        <aside className="order-3 space-y-4">
          <section className="panel p-3">
            <h3 className="mb-2 text-lg font-bold">Очередь</h3>
            <ol className="space-y-1">
              {upcoming.map((u, i) => (
                <li key={u.key} className={`flex items-center gap-2 rounded px-2 py-1 text-sm ${i === 0 ? "bg-primary text-primary-foreground font-bold" : ""}`}>
                  <span className="w-7 shrink-0 text-xs opacity-70">Р{u.round}</span>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: u.c.color }} />
                  <span className="truncate">{u.c.team}</span>
                </li>
              ))}
            </ol>
          </section>
          <History s={s} compact />
        </aside>
      </div>

      {!broadcast && <Teams s={s} setS={setS} activeId={cur?.captain.id ?? null} />}

      {/* Confirm bar */}
      {selected && cur && (
        <div className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-primary bg-card/95 backdrop-blur animate-slide">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <div className="label-xs">Пик #{madePicks + 1} · {cur.captain.team}</div>
              <div className="truncate font-display text-2xl font-bold uppercase">{selected.name}{selected.rating != null && <span className="ml-2 text-primary">{selected.rating}</span>}</div>
            </div>
            <button className="btn" onClick={() => setSel(null)}>Отмена</button>
            <button ref={confirmRef} className="btn btn-primary px-6 py-3 font-display text-lg uppercase tracking-wider" onClick={confirmPick}>Подтвердить пик ⏎</button>
          </div>
        </div>
      )}

      {/* Pick animation */}
      {last && (
        <div key={last.key} className="no-print pointer-events-none fixed inset-0 z-50 grid place-items-center bg-background/60">
          <div className="animate-pick panel px-10 py-8 text-center" style={{ borderColor: last.color, boxShadow: `0 0 60px -10px ${last.color}` }}>
            <div className="label-xs">Выбор сделан</div>
            <div className="font-display text-4xl font-bold uppercase sm:text-6xl">{last.name}</div>
            <div className="mt-1 font-display text-xl uppercase" style={{ color: last.color }}>→ {last.team}</div>
          </div>
        </div>
      )}
      {selected && <div className="h-20" />}
    </div>
  );
}

/* ---------------- TEAMS ---------------- */
function Teams({ s, setS, activeId, broadcast = false }: SP & { activeId: string | null; broadcast?: boolean }) {
  const slots = slotsPerTeam(s);
  const upd = (id: string, patch: Partial<Captain>) => setS((p) => ({ ...p, captains: p.captains.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
  return (
    <section>
      <h3 className="mb-2 text-lg font-bold">Составы</h3>
      <div className={broadcast ? "grid gap-4 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"}>
        {s.captains.map((c) => {
          const roster = rosterOf(s, c.id);
          return (
            <div key={c.id} className={`panel overflow-hidden ${activeId === c.id ? "glow" : ""}`}>
              <div className="flex items-center gap-2 border-b border-border p-3" style={{ borderTop: `4px solid ${c.color}` }}>
                <input type="color" value={c.color} onChange={(e) => upd(c.id, { color: e.target.value })} className="no-print h-6 w-6 shrink-0 cursor-pointer rounded border-0 bg-transparent" aria-label="Цвет команды" />
                <input className="min-w-0 flex-1 bg-transparent font-display text-lg font-bold uppercase outline-none" value={c.team} onChange={(e) => upd(c.id, { team: e.target.value })} aria-label="Название команды" />
                <span className="shrink-0 text-xs text-muted-foreground">{roster.length}/{slots} · осталось {Math.max(0, slots - roster.length)}</span>
              </div>
              <ol className={broadcast ? "space-y-3 p-5 text-xl" : "space-y-0.5 p-3 text-sm"}>
                <li className="flex items-center gap-2 text-muted-foreground">
                  <span className="w-5 text-xs">К</span>
                  <span className="truncate">{c.name}{c.nick ? ` «${c.nick}»` : ""}</span>
                  <span className="ml-auto text-[10px] uppercase tracking-widest">{s.captainCounts ? "капитан" : "вне состава"}</span>
                </li>
                {roster.map((p, i) => (
                  <li key={p.id} className="flex items-center gap-2 animate-slide">
                    <span className="w-5 text-xs text-muted-foreground">{i + 1}</span>
                    <span className="break-words font-medium">{p.name}</span>
                    {p.rating != null && <span className="ml-auto font-display text-muted-foreground">{p.rating}</span>}
                  </li>
                ))}
                {Array.from({ length: Math.max(0, slots - roster.length) }).map((_, i) => (
                  <li key={"e" + i} className="flex items-center gap-2 text-muted-foreground/40">
                    <span className="w-5 text-xs">{roster.length + i + 1}</span><span>—</span>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------------- HISTORY ---------------- */
function History({ s, compact }: { s: DraftState; compact?: boolean }) {
  const items = [...s.history].reverse();
  return (
    <section className="panel p-3">
      <h3 className="mb-2 text-lg font-bold">История пиков</h3>
      <ul className={`space-y-1 overflow-y-auto pr-1 ${compact ? "max-h-[360px]" : ""}`}>
        {items.map((h, i) => {
          const c = s.captains.find((x) => x.id === h.captainId);
          const p = s.players.find((x) => x.id === h.playerId);
          return (
            <li key={h.at + "-" + i} className="grid grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-2 rounded bg-background px-2 py-1.5 text-sm animate-slide">
              <span className="font-display text-primary">{h.kind === "pick" ? `#${h.pickNo}` : "—"}</span>
              <div className="min-w-0">
                <div className="truncate font-bold">{h.kind === "pick" ? p?.name : <span className="text-muted-foreground">ход пропущен</span>}</div>
                <div className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c?.color }} />Р{h.round} · {c?.team}
                </div>
              </div>
              <span className="text-[11px] text-muted-foreground">{fmtTime(h.at)}</span>
            </li>
          );
        })}
        {!items.length && <p className="py-4 text-center text-sm text-muted-foreground">Пиков пока нет</p>}
      </ul>
    </section>
  );
}

type SiteProfile = { id: string; nickname: string; avatar_url: string | null; competitive_rating: number | null; mmr: number | null };

function SitePlayers({ s, setS }: SP) {
  const [list, setList] = useState<SiteProfile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const route = getRouteApi("/draft");
  const { siteSearch: q = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const load = async () => {
    setErr(null);
    setLoading(true);
    try {
      const profiles: SiteProfile[] = [];
      let offset = 0;
      while (true) {
        const { data, error } = await supabase.from("profiles").select("id,nickname,avatar_url,competitive_rating,mmr").order("nickname").order("id").range(offset, offset + 199);
        if (error) throw error;
        if (!data?.length) break;
        profiles.push(...data);
        offset += data.length;
      }
      setList(profiles);
    } catch { setErr("Не удалось загрузить игроков сайта. Нажмите «Обновить»."); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, []);
  const pid = (id: string) => `site:${id}`;
  const inPlayers = new Set(s.players.map((p) => p.id));
  const inCaps = new Set(s.captains.map((c) => c.id));
  const rating = (p: SiteProfile) => p.competitive_rating ?? p.mmr ?? undefined;
  const asPlayer = (p: SiteProfile) => setS((st) => st.players.some((x) => x.id === pid(p.id)) || st.captains.some((c) => c.id === pid(p.id)) ? st
    : { ...st, players: [...st.players, { id: pid(p.id), name: p.nickname || "Игрок", rating: rating(p) }] });
  const addAll = () => setS((st) => {
    const have = new Set([...st.players.map((x) => x.id), ...st.captains.map((c) => c.id)]);
    const add = shown.filter((p) => !have.has(pid(p.id))).map((p) => ({ id: pid(p.id), name: p.nickname || "Игрок", rating: rating(p) }));
    return { ...st, players: [...st.players, ...add] };
  });
  const shown = (list ?? []).filter((p) => !q.trim() || (p.nickname ?? "").toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <section className="panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Игроки сайта <span className="text-primary">{list?.length ?? "…"}</span></h2>
        <div className="flex gap-2">
          <button className="btn" onClick={() => void load()} disabled={loading}>{loading ? "Загружаем игроков…" : "Обновить"}</button>
          <button className="btn btn-primary" onClick={addAll} disabled={loading || !!err || !shown.length}>Добавить всех найденных</button>
        </div>
      </div>
      <p className="mb-2 text-xs text-muted-foreground">Добавьте игроков в общий список (+), затем выберите капитанов из него. Рейтинг берётся из Competitive Rating.</p>
      <input className="field" aria-label="Поиск игроков сайта" placeholder="Поиск по нику" value={q} onChange={(e) => void navigate({ search: (prev) => ({ ...prev, siteSearch: e.target.value || undefined }), replace: true })} />
      {err && <p className="mt-2 text-sm text-destructive">{err}</p>}
      <ul className="mt-3 grid max-h-[360px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((p) => {
          const isCap = inCaps.has(pid(p.id)); const isPl = inPlayers.has(pid(p.id));
          return (
            <li key={p.id} className="flex items-center gap-2 rounded-md border border-border bg-background p-2">
              {p.avatar_url ? <img src={p.avatar_url} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover" loading="lazy" /> : <div className="h-8 w-8 shrink-0 rounded-full bg-muted" />}
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{p.nickname || "—"}</div>
                <div className="text-xs text-muted-foreground">{rating(p) ?? "без рейтинга"}{isCap ? " · капитан" : isPl ? " · в пуле" : ""}</div>
              </div>
              
              <button className="btn px-2 py-1 text-xs" disabled={isCap || isPl} onClick={() => asPlayer(p)} aria-label={`Добавить игрока сайта ${p.nickname}`}>+</button>
            </li>
          );
        })}
        {list && !shown.length && <p className="py-4 text-sm text-muted-foreground">Никого не найдено</p>}
      </ul>
    </section>
  );
}
