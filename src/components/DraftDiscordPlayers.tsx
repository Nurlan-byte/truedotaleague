import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRouteApi } from "@tanstack/react-router";
import { getDraftDiscordMembers } from "@/lib/draft-discord.functions";
import { addDraftMembers, searchDraftMembers, type DraftMember } from "@/lib/draft-directory";
import { TEAM_COLORS, type DraftState } from "@/lib/draft";

export function DraftDiscordPlayers({ s, setS }: { s: DraftState; setS: React.Dispatch<React.SetStateAction<DraftState>> }) {
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const route = getRouteApi("/draft");
  const { discordSearch = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const fetchPage = useServerFn(getDraftDiscordMembers);
  const load = useMutation({ mutationFn: async () => {
    setError(null); setComplete(false); setMembers([]);
    let after: string | undefined;
    const loaded = new Map<string, DraftMember>();
    do {
      const result = await fetchPage({ data: after ? { after } : {} });
      if (result.error) throw new Error(result.error);
      for (const member of result.players) loaded.set(member.id, member);
      setMembers([...loaded.values()]);
      if (result.next === after) throw new Error("Discord вернул повторную страницу. Обновите список позже.");
      after = result.next ?? undefined;
    } while (after);
    setComplete(true);
  }, onError: (error) => setError(error instanceof Error ? error.message : "Не удалось загрузить Discord. Проверьте соединение и повторите попытку.") });
  const shown = searchDraftMembers(members, discordSearch);
  const taken = new Set([...s.players, ...s.captains].map((p) => p.id));
  const add = (players: DraftMember[]) => setS((state) => ({ ...state, players: addDraftMembers(state.players, state.captains, players) }));
  const captain = (member: DraftMember) => setS((state) => state.captains.some((c) => c.id === member.id) ? state : {
    ...state, players: state.players.filter((p) => p.id !== member.id),
    captains: [...state.captains, { id: member.id, name: member.name, nick: member.nick, team: `Команда ${member.name}`, color: TEAM_COLORS[state.captains.length % TEAM_COLORS.length]! }],
  });
  return <section className="panel p-4" aria-label="Игроки Discord">
    <div className="mb-3 grid gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
      <h2 className="text-xl font-bold">Игроки Discord · {members.length}</h2>
      <button className="btn" disabled={load.isPending} aria-busy={load.isPending} onClick={() => load.mutate()}>{load.isPending ? "Загружаем участников…" : "Загрузить участников Discord"}</button>
    </div>
    <p className="mb-3 text-sm text-muted-foreground">Все люди сервера TrueDotaLeague, даже без аккаунта на сайте. Боты не участвуют. Competitive Rating берётся из роли Discord; без роли игрок добавляется без рейтинга.</p>
    <input className="field w-full" aria-label="Поиск игроков Discord" placeholder="Поиск по имени или Discord-нику" value={discordSearch} onChange={(e) => void navigate({ search: (prev) => ({ ...prev, discordSearch: e.target.value || undefined }), replace: true })} />
    <div className="mt-3 flex flex-wrap gap-2">
      <button className="btn btn-primary" disabled={!complete || load.isPending || !members.some((p) => !taken.has(p.id))} onClick={() => add(members)}>Добавить всех участников в пул</button>
      <button className="btn" disabled={load.isPending || !shown.some((p) => !taken.has(p.id))} onClick={() => add(shown)}>Добавить найденных в пул</button>
    </div>
    {load.isPending && <p className="mt-3 text-sm" role="status">Загружено игроков: {members.length}. Продолжаем загрузку…</p>}
    {error && <p className="mt-3 text-sm text-destructive" role="alert">{error}</p>}
    {complete && <p className="mt-3 text-sm text-muted-foreground" role="status">Список загружен полностью: {members.length}. Найдено: {shown.length}.</p>}
    <ul className="mt-3 grid max-h-[360px] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
      {shown.map((member) => <li key={member.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border border-border bg-background p-3">
        <div className="min-w-0"><div className="truncate text-sm font-semibold">{member.name}</div><div className="truncate text-xs text-muted-foreground">{member.nick} · {member.rating === null ? "без CR" : `${member.rating} CR`}</div><div className="text-xs text-muted-foreground">{member.registered ? "Есть на сайте" : "Без аккаунта на сайте"}{taken.has(member.id) ? " · добавлен" : ""}</div></div>
        <div className="flex gap-1"><button className="btn px-2" aria-label={`Капитан ${member.name}`} disabled={s.captains.some((c) => c.id === member.id)} onClick={() => captain(member)}>👑</button><button className="btn px-2" aria-label={`Добавить ${member.name}`} disabled={taken.has(member.id)} onClick={() => add([member])}>+</button></div>
      </li>)}
    </ul>
    {complete && !shown.length && <p className="mt-3 text-sm text-muted-foreground">Никого не найдено. Попробуйте другой ник.</p>}
  </section>;
}