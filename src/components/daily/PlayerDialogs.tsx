import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDailyPlayerAction } from "@/hooks/use-daily-cup";
import { dailyApi, type PlayerInput } from "@/lib/daily-cup-api";
import { POSITIONS, parsePlayerList, searchDraftMembers, type DailyPlayer, type DailyPrivate, type DraftMember } from "@/lib/daily-cup";
import { getDraftDiscordMembers } from "@/lib/draft-discord.functions";

type PlayerForm = { nickname: string; discord: string; mmr: string; dotabuff: string; positions: number[]; notes: string };
const blank: PlayerForm = { nickname: "", discord: "", mmr: "", dotabuff: "", positions: [], notes: "" };

export function PlayerFormDialog({ open, onOpenChange, player, secret }: { open: boolean; onOpenChange: (open: boolean) => void; player: DailyPlayer | null; secret: DailyPrivate | undefined }) {
  const initial = player
    ? { nickname: player.nickname, discord: secret?.discord_username ?? "", mmr: String(player.mmr), dotabuff: player.dotabuff_url, positions: [...player.positions], notes: secret?.notes ?? "" }
    : blank;
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState(player?.id ?? "new");
  if (open && key !== (player?.id ?? "new")) { setKey(player?.id ?? "new"); setForm(initial); setError(null); }
  const save = useDailyPlayerAction((input: PlayerInput) => dailyApi.savePlayer(input));
  const set = (field: Exclude<keyof PlayerForm, "positions">) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [field]: e.target.value }));
  const togglePosition = (position: number) => setForm((f) => ({
    ...f,
    positions: f.positions.includes(position) ? f.positions.filter((pos) => pos !== position) : [...f.positions, position].sort((a, b) => a - b),
  }));

  const submit = (keepOpen: boolean) => {
    const nickname = form.nickname.trim();
    const mmr = Number(form.mmr || 0);
    if (!nickname) return setError("Укажите ник игрока.");
    if (nickname.length > 40) return setError("Ник не длиннее 40 символов.");
    if (!Number.isInteger(mmr) || mmr < 0 || mmr > 20000) return setError("MMR — целое число от 0 до 20 000.");
    if (form.dotabuff.trim() && !/^https?:\/\//i.test(form.dotabuff.trim())) return setError("Ссылка Dotabuff должна начинаться с https://");
    setError(null);
    save.mutate({ id: player?.id ?? null, nickname, discord: form.discord.trim(), mmr, dotabuff: form.dotabuff.trim(), positions: form.positions, notes: form.notes.trim() }, {
      onSuccess: () => {
        toast.success(player ? "Игрок сохранён" : `${nickname} добавлен в общий список`);
        if (keepOpen) setForm(blank); else onOpenChange(false);
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{player ? "Изменить игрока" : "Добавить игрока"}</DialogTitle>
          <DialogDescription>Игрок сразу появится в общем списке Daily Cup.</DialogDescription>
        </DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); submit(!player); }}>
          <div className="grid gap-1.5"><Label htmlFor="dp-nick">Ник</Label><Input id="dp-nick" autoFocus maxLength={40} value={form.nickname} onChange={set("nickname")} /></div>
          <div className="grid gap-1.5"><Label htmlFor="dp-mmr">MMR</Label><Input id="dp-mmr" type="number" inputMode="numeric" min={0} max={20000} value={form.mmr} onChange={set("mmr")} /></div>
          <fieldset className="grid gap-1.5">
            <legend className="text-sm font-medium">Позиции (можно несколько)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(POSITIONS).map(([pos, name]) => {
                const position = Number(pos);
                const selected = form.positions.includes(position);
                return <Button key={pos} type="button" variant={selected ? "default" : "outline"} aria-pressed={selected} className="h-auto min-h-10 px-2 text-xs" onClick={() => togglePosition(position)}>{pos} · {name}</Button>;
              })}
            </div>
            <p className="text-xs text-muted-foreground">Например, 3 и 4. Если ничего не выбрано — любая позиция.</p>
          </fieldset>
          <div className="grid gap-1.5"><Label htmlFor="dp-discord">Discord-ник</Label><Input id="dp-discord" maxLength={40} value={form.discord} onChange={set("discord")} /></div>
          <div className="grid gap-1.5"><Label htmlFor="dp-dotabuff">Ссылка Dotabuff</Label><Input id="dp-dotabuff" type="url" maxLength={300} placeholder="https://www.dotabuff.com/players/…" value={form.dotabuff} onChange={set("dotabuff")} /></div>
          <div className="grid gap-1.5"><Label htmlFor="dp-notes">Заметки (необязательно)</Label><Textarea id="dp-notes" rows={2} maxLength={500} value={form.notes} onChange={set("notes")} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            {!player && <Button type="button" variant="outline" disabled={save.isPending} onClick={() => submit(false)}>Сохранить и закрыть</Button>}
            <Button type="submit" disabled={save.isPending}>{save.isPending ? "Сохраняем…" : player ? "Сохранить" : "Сохранить и добавить ещё"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function BulkImportDialog({ open, onOpenChange, existing }: { open: boolean; onOpenChange: (open: boolean) => void; existing: DailyPlayer[] }) {
  const [text, setText] = useState("");
  const parsed = useMemo(() => parsePlayerList(text), [text]);
  const taken = useMemo(() => new Set(existing.map((p) => p.nickname.toLocaleLowerCase())), [existing]);
  const fresh = parsed.rows.filter((r) => !taken.has(r.nickname.toLocaleLowerCase()));
  const skipped = parsed.rows.length - fresh.length;
  const load = useDailyPlayerAction((rows: typeof fresh) => dailyApi.importPlayers(rows));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Добавить списком</DialogTitle>
          <DialogDescription>Один игрок на строку: ник, MMR, позиции 1–5, Discord-ник, ссылка Dotabuff — через запятую, точку с запятой или из CSV. Несколько позиций пишите через /, например 3/4. Обязателен только ник.</DialogDescription>
        </DialogHeader>
        <Textarea aria-label="Список игроков" rows={9} placeholder={"Axelo, 6500, 3/4, axelo\nKito, 4200, 5"} value={text} onChange={(e) => setText(e.target.value)} />
        <label className="text-sm text-muted-foreground">
          Или выберите CSV-файл: <input type="file" accept=".csv,.txt,text/csv,text/plain" className="mt-1 block text-sm" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setText(await file.text()); }} />
        </label>
        <p className="text-sm" role="status">Будет добавлено: {fresh.length}{skipped ? ` · уже есть в списке: ${skipped}` : ""}</p>
        {parsed.errors.length > 0 && <ul role="alert" className="max-h-28 overflow-y-auto text-sm text-destructive">{parsed.errors.map((e) => <li key={e}>{e}</li>)}</ul>}
        <DialogFooter>
          <Button disabled={!fresh.length || fresh.length > 300 || load.isPending} onClick={() => load.mutate(fresh, { onSuccess: () => { toast.success(`Добавлено игроков: ${fresh.length}`); setText(""); onOpenChange(false); } })}>
            {load.isPending ? "Добавляем…" : `Добавить ${fresh.length}`}
          </Button>
        </DialogFooter>
        {fresh.length > 300 && <p role="alert" className="text-sm text-destructive">За один раз можно добавить не больше 300 игроков.</p>}
      </DialogContent>
    </Dialog>
  );
}

export function DiscordImportDialog({ open, onOpenChange, existing, secrets, onManual }: { open: boolean; onOpenChange: (open: boolean) => void; existing: DailyPlayer[]; secrets: DailyPrivate[]; onManual: () => void }) {
  const [members, setMembers] = useState<DraftMember[]>([]);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const fetchPage = useServerFn(getDraftDiscordMembers);
  const load = useMutation({
    mutationFn: async () => {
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
    },
    onError: (e) => setError(e instanceof Error ? e.message : "Не удалось загрузить Discord. Проверьте соединение и повторите попытку."),
  });
  const started = useRef(false);
  const startLoad = load.mutate;
  useEffect(() => {
    if (!open || started.current) return;
    started.current = true;
    startLoad();
  }, [open, startLoad]);
  const taken = useMemo(() => new Set([...secrets.map((s) => s.discord_username.toLocaleLowerCase()).filter(Boolean), ...existing.map((p) => p.nickname.toLocaleLowerCase())]), [secrets, existing]);
  const isTaken = (m: DraftMember) => taken.has(m.nick.toLocaleLowerCase()) || taken.has(m.name.toLocaleLowerCase());
  const shown = searchDraftMembers(members, q);
  const add = useDailyPlayerAction((list: DraftMember[]) => dailyApi.importPlayers(list.map((m) => ({ nickname: m.name.slice(0, 40), discord: m.nick.slice(0, 40), mmr: m.rating ?? 0, dotabuff: "", positions: [], notes: "" }))));
  const addList = (list: DraftMember[]) => {
    const fresh = list.filter((m) => !isTaken(m)).slice(0, 300);
    if (fresh.length) add.mutate(fresh, { onSuccess: () => toast.success(`Добавлено из Discord: ${fresh.length}`) });
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Добавить игрока</DialogTitle>
          <DialogDescription>Найдите человека на сервере TrueDotaLeague и добавьте его в общий список. MMR берётся из роли Competitive Rating; без роли — 0.</DialogDescription>
        </DialogHeader>
        <Input aria-label="Поиск участников Discord" autoFocus placeholder="Поиск по имени или Discord-нику" value={q} onChange={(e) => setQ(e.target.value)} />
        <p role="status" className="text-sm text-muted-foreground">{load.isPending ? `Загружаем участников Discord… ${members.length}` : complete ? `Участников на сервере: ${members.length}` : ""}</p>
        {error && (
          <div role="alert" className="grid gap-2 rounded-lg border border-destructive/40 p-3 text-sm">
            <p className="text-destructive">{error}</p>
            <Button variant="outline" size="sm" onClick={() => load.mutate()}>Загрузить ещё раз</Button>
          </div>
        )}
        {members.length > 0 && (
          <>
            {q.trim() && <Button variant="secondary" disabled={!complete || add.isPending || !shown.some((m) => !isTaken(m))} onClick={() => addList(shown)}>Добавить найденных ({shown.filter((m) => !isTaken(m)).length})</Button>}
            <ul className="grid max-h-72 gap-2 overflow-y-auto">
              {shown.slice(0, 200).map((m) => (
                <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2">
                  <span className="min-w-0"><span className="block truncate text-sm font-semibold">{m.name}</span><span className="block truncate text-xs text-muted-foreground">{m.nick} · {m.rating === null ? "без рейтинга" : `${m.rating} MMR`}</span></span>
                  <Button size="sm" variant="outline" disabled={isTaken(m) || add.isPending} aria-label={`Добавить ${m.name}`} onClick={() => addList([m])}>{isTaken(m) ? "В списке" : "Добавить"}</Button>
                </li>
              ))}
            </ul>
            {shown.length > 200 && <p className="text-xs text-muted-foreground">Показаны первые 200 — уточните поиск.</p>}
            {complete && !shown.length && <p className="text-sm text-muted-foreground">Никого не найдено. Попробуйте другой ник.</p>}
          </>
        )}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" onClick={() => { onOpenChange(false); onManual(); }}>Нет в Discord — добавить вручную</Button>
          {complete && <Button variant="outline" disabled={load.isPending} onClick={() => load.mutate()}>Обновить список</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
