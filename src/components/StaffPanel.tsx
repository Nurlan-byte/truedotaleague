import { notifyDiscord, removeDiscordPosts, syncDiscordRoles } from "@/lib/discord-notify.functions";
import { mergeRoleSync, roleSyncMessage, roleSyncPending, type RoleSyncResult } from "@/lib/discord-roles";
import { Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowDown, ArrowUp, Check, History, LoaderCircle, Pencil, Trash2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TeamLogo } from "@/components/TeamLogo";
import { Button } from "@/components/ui/button";
import { CupResultsDialog } from "@/components/tournament/CupResultsDialog";
import { AdminRegisterTeamDialog } from "@/components/AdminRegisterTeamDialog";
import { canAdminRegister } from "@/lib/admin-registration";
import { deleteTournament } from "@/lib/tournament-delete";
import { useReasonDialog } from "@/components/ReasonDialog";
import { btnGhost, btnPrimary, field } from "@/components/TournamentEditor";
import type { TournamentDetail } from "@/lib/league-api";
import {
  APPLICATION_LABEL,
  formatLeagueDate,
  rpcErrorText,
  toViewModel,
  type TournamentStatus,
} from "@/lib/league";
import {
  AUDIT_LABEL,
  auditQuery,
  changedFields,
  fromLeagueInput,
  rosterChanged,
  toLeagueInput,
  tournamentApplicationsQuery,
  usersWithRolesQuery,
} from "@/lib/league-admin";
import { PLACE_POINTS, stageName } from "@/lib/tournament";
import { FREEDOM_KEY, freedomCalendar, freedomTable, isBo2 } from "@/lib/freedom";

type Props = { t: TournamentDetail; isAdmin: boolean; isStaff: boolean; userId: string };

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel space-y-3 border-primary/30 p-5">
      <h2 className="text-xl text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function StaffPanel({ t, isAdmin, isStaff, userId }: Props) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { ask, dialog } = useReasonDialog();
  const [finishOpen, setFinishOpen] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ["league"] });
  const syncRoles = useServerFn(syncDiscordRoles);
  const roleSync = useMutation({
    // Сервер работает короткими запросами; продолжаем, пока Discord не выдаст все роли.
    mutationFn: async () => {
      let total: RoleSyncResult | null = null;
      for (let round = 0; round < 20; round++) {
        const next = await syncRoles({ data: { tournamentId: t.id, ...(total?.nextTeamAfter === undefined ? {} : { teamAfter: total.nextTeamAfter }) } });
        total = mergeRoleSync(total, next);
        if (!roleSyncPending(total)) break;
        // Пауза: Discord ограничивает частоту выдачи, а занятая роль команды освобождается не сразу.
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
      return total as RoleSyncResult;
    },
    retry: false,
    onSuccess: (result) => showRoleSync(result, false),
    onError: () => toast.error("Не удалось обновить роли Discord. Проверьте соединение и попробуйте снова."),
  });
  const roleMessage = roleSync.data ? roleSyncMessage(roleSync.data) : null;

  const run = useMutation({
    mutationFn: async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await fn();
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Готово");
      refresh();
    },
    onError: (e) => toast.error(rpcErrorText(e)),
  });

  const status = (to: TournamentStatus, title: string, required: boolean, withReason = true) => async () => {
    const reason = withReason ? await ask({ title, required, confirmLabel: title }) : await ask({ title, withReason: false });
    if (reason === null) return;
    run.mutate(() => supabase.rpc("change_tournament_status", { p_id: t.id, p_new_status: to, p_reason: reason || undefined }));
  };

  const vm = toViewModel(t.tournament_participants, t.matches, t.groups);
  const s = t.status;
  const isFreedom = t.legacy_id === FREEDOM_KEY;
  return (
    <div className="space-y-5">
      {dialog}
      {isAdmin && (
        <Box title="Управление турниром">
          <div className="flex flex-wrap gap-2">
            <Button disabled={!canAdminRegister(s, t.tournament_participants.length, t.team_limit, t.registration_closes_at)} onClick={() => setRegisterOpen(true)}>Зарегистрировать команду</Button>
            <Link to="/tournaments/$tournamentId/edit" params={{ tournamentId: t.id }} className={btnGhost}>
              <Pencil className="size-4" /> Редактировать
            </Link>
            {s === "draft" && <button className={btnPrimary} onClick={status("announced", "Анонсировать", false, false)}>Анонсировать</button>}
            {s === "announced" && (
              <button className={btnPrimary} onClick={status("registration_open", "Открыть регистрацию", false, false)}>Открыть регистрацию</button>
            )}
            {s === "registration_open" && (
              <button className={btnPrimary} onClick={status("registration_closed", "Закрыть регистрацию", false)}>Закрыть регистрацию</button>
            )}
            {s === "registration_closed" && (
              <>
                <button className={btnPrimary} onClick={status("live", "Начать турнир", false, false)}>Начать турнир</button>
                <button className={btnGhost} onClick={status("registration_open", "Повторно открыть регистрацию", true)}>
                  Повторно открыть регистрацию
                </button>
              </>
            )}
            {s === "live" && <button className={btnPrimary} onClick={() => setFinishOpen(true)}>{isFreedom ? "Завершить" : "Опубликовать итоги"}</button>}
            {s === "finished" && <button className={btnGhost} onClick={() => setFinishOpen(true)}>Исправить итоги</button>}
            {s !== "cancelled" && s !== "finished" && (
              <button className={btnGhost + " hover:border-destructive hover:text-destructive"} onClick={status("cancelled", "Отменить турнир", true)}>
                Отменить
              </button>
            )}
            {s !== "cancelled" && s !== "finished" && (
              <button
                type="button"
                className={btnGhost}
                disabled={roleSync.isPending}
                aria-busy={roleSync.isPending}
                onClick={() => roleSync.mutate()}
              >
                {roleSync.isPending && <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
                {roleSync.isPending ? "Обновляем роли Discord…" : "Обновить роли Discord"}
              </button>
            )}
              <Button
                variant="destructive"
                disabled={deleting}
                onClick={async () => {
                  const ok = await ask({ title: `Удалить «${t.title}» навсегда?`, withReason: false, confirmLabel: "Удалить навсегда", description: "Турнир исчезнет с сайта и из архива. Заявки, участники турнира, группы, матчи, результаты и начисленные за этот турнир TDL Points будут удалены. Карточки его составов в Discord тоже будут удалены. Команды и профили игроков сохранятся. Отменить удаление нельзя." });
                  if (ok === null) return;
                  setDeleting(true);
                  try {
                    const result = await deleteTournament(t.id, t.version, (request) => supabase.rpc("admin_delete_tournament", request), () => removeDiscordPosts({ data: { tournamentId: t.id } }));
                    toast.success("Турнир удалён полностью");
                    if (result.discordCleanupFailed) toast.warning("Турнир удалён, но не все карточки Discord удалось убрать.");
                    await refresh();
                    await navigate({ to: "/tournaments" });
                  } catch (error) {
                    const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Не удалось удалить турнир";
                    toast.error(rpcErrorText({ message }));
                  } finally {
                    setDeleting(false);
                  }
                }}
              >
                <Trash2 className="size-4" /> {deleting ? "Удаление…" : "Удалить турнир"}
              </Button>
          </div>
          <div role="status" aria-live="polite" aria-atomic="true" className="break-words text-sm">
            {roleSync.isPending ? (
              <p className="text-muted-foreground">Обновляем роли игроков принятых команд. Дождитесь результата — Discord может отвечать не сразу.</p>
            ) : roleSync.isError ? (
              <p className="text-destructive">Не удалось получить результат обновления. Уже выданные роли сохранены — нажмите «Обновить роли Discord» ещё раз, чтобы продолжить.</p>
            ) : roleSync.isSuccess ? (
              <p className={roleMessage?.level === "warning" ? "text-destructive" : "text-foreground"}>
                {roleMessage?.text ?? "Обновление завершено: нет принятых игроков, которым нужно выдать роль."}
              </p>
            ) : null}
          </div>
        </Box>
      )}

      {isAdmin && isFreedom && s !== "finished" && s !== "cancelled" && (
        <Box title="Календарь лиги">
          <p className="text-sm text-muted-foreground">Строится из принятых команд ({vm.teams.length}).</p>
          <Button disabled={run.isPending || t.matches.length > 0 || (s !== "registration_closed" && s !== "live") || vm.teams.length < 2} onClick={() => {
            run.mutate(() => supabase.rpc("generate_freedom_calendar", { p_tournament_id: t.id, p_matches: freedomCalendar(vm.teams.map(team => team.id)) }));
          }}>Сформировать все туры и расписание</Button>
          <p className="text-sm text-muted-foreground">После закрытия регистрации: каждый с каждым, два тура в день в 12:00 и 14:00 (UTC+5), параллельные матчи. Время можно изменить ниже.</p>
        </Box>
      )}

      {isStaff && isFreedom && t.matches.length > 0 && <StaffMatches t={t} isAdmin={isAdmin} />}
      {isStaff && <StaffApplications tournamentId={t.id} isAdmin={isAdmin} userId={userId} />}
      {isAdmin && <AuditHistory tournamentId={t.id} />}
      {isAdmin && registerOpen && <AdminRegisterTeamDialog tournamentId={t.id} title={t.title} open={registerOpen} onOpenChange={setRegisterOpen} />}
      {isAdmin && (isFreedom
        ? <FinishDialog t={t} open={finishOpen} onOpenChange={setFinishOpen} />
        : <CupResultsDialog t={t} open={finishOpen} onOpenChange={setFinishOpen} />)}
    </div>
  );
}

function StaffMatches({ t, isAdmin }: { t: TournamentDetail; isAdmin: boolean }) {
  const qc = useQueryClient();
  const { ask, dialog } = useReasonDialog();
  const name = new Map(t.tournament_participants.map((p) => [p.team_id, p.team_name]));
  const groupName = new Map(t.groups.map((g) => [g.id, g.name]));
  const vmBracket = toViewModel(t.tournament_participants, t.matches, t.groups).bracket;
  const bOrder = { upper: 0, lower: 1, grand: 2 } as Record<string, number>;
  const list = [...t.matches].sort((a, b) =>
    a.stage === b.stage
      ? bOrder[a.bracket ?? "upper"] - bOrder[b.bracket ?? "upper"] || a.round - b.round || a.slot - b.slot
      : a.stage === "group" ? -1 : 1,
  );
  const [edit, setEdit] = useState<Record<string, { time?: string; a?: string; b?: string }>>({});

  const saveTime = async (id: string, value: string) => {
    const { error } = await supabase.rpc("set_match_schedule", { p_match_id: id, p_scheduled_at: fromLeagueInput(value) as string });
    if (error) return toast.error(rpcErrorText(error));
    toast.success("Время сохранено");
    qc.invalidateQueries({ queryKey: ["league"] });
  };

  const saveScore = async (m: (typeof list)[number], a: string, b: string) => {
    const sa = a === "" ? null : Number(a);
    const sb = b === "" ? null : Number(b);
    if ((sa === null) !== (sb === null) || (sa !== null && (!Number.isInteger(sa) || sa < 0 || !Number.isInteger(sb) || (sb as number) < 0)))
      return toast.error("Введите оба счёта — целые числа ≥ 0");
    let reason: string | null = "";
    if (m.score_a !== null) {
      reason = await ask({ title: "Исправление результата", required: true, description: "Укажите причину исправления счёта." });
      if (reason === null) return;
    }
    const { error } = await supabase.rpc("set_match_score", {
      p_match_id: m.id,
      p_score_a: sa as number,
      p_score_b: sb as number,
      p_reason: reason || undefined,
    });
    if (error) {
      if (error.message.includes("admin_required")) return toast.error("Решение передано администратору");
      return toast.error(rpcErrorText(error));
    }
    toast.success("Счёт сохранён");
    setEdit((e) => ({ ...e, [m.id]: {} }));
    qc.invalidateQueries({ queryKey: ["league"] });
  };

  return (
    <Box title="Матчи: время и счёт">
      {dialog}
      <p className="text-xs text-muted-foreground">
        Время — по UTC+5. {isAdmin ? "" : "Если изменение затрагивает уже сыгранные следующие матчи, решение принимает администратор."}
      </p>
      <ul className="space-y-2">
        {list.map((m) => {
          const e = edit[m.id] ?? {};
          const stage = m.stage === "group" ? (groupName.get(m.group_id ?? "") ?? "Группа") : stageName(vmBracket.find((x) => x.id === m.id)!, vmBracket);
          const ready = m.team_a_id && m.team_b_id;
          return (
            <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/50 px-3 py-2 text-sm">
              <span className="w-32 shrink-0 text-xs font-semibold text-primary">{stage}</span>
              <span className="min-w-0 flex-1 truncate">
                {name.get(m.team_a_id ?? "") ?? "—"} vs {name.get(m.team_b_id ?? "") ?? "—"}
              </span>
              <input
                type="datetime-local"
                className={field + " w-auto"}
                value={e.time ?? toLeagueInput(m.scheduled_at)}
                onChange={(ev) => setEdit((x) => ({ ...x, [m.id]: { ...e, time: ev.target.value } }))}
              />
              {e.time !== undefined && (
                <button className="text-xs font-semibold text-primary" onClick={() => saveTime(m.id, e.time!)}>
                  Сохранить время
                </button>
              )}
              {ready && (
                <span className="flex items-center gap-1">
                  <input
                    inputMode="numeric"
                    className={field + " w-14 text-center"}
                    value={e.a ?? (m.score_a ?? "").toString()}
                    onChange={(ev) => setEdit((x) => ({ ...x, [m.id]: { ...e, a: ev.target.value.trim() } }))}
                  />
                  :
                  <input
                    inputMode="numeric"
                    className={field + " w-14 text-center"}
                    value={e.b ?? (m.score_b ?? "").toString()}
                    onChange={(ev) => setEdit((x) => ({ ...x, [m.id]: { ...e, b: ev.target.value.trim() } }))}
                  />
                  {(e.a !== undefined || e.b !== undefined) && (
                    <button
                      className="text-xs font-semibold text-primary"
                      onClick={() => saveScore(m, e.a ?? (m.score_a ?? "").toString(), e.b ?? (m.score_b ?? "").toString())}
                    >
                      Сохранить счёт
                    </button>
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </Box>
  );
}

/** quiet: после принятия заявки показываем только то, что требует внимания. */
export function showRoleSync(result: RoleSyncResult, quiet: boolean) {
  const message = roleSyncMessage(result);
  if (!message || (quiet && message.level === "success")) return;
  toast[message.level](message.text);
}

type Snap = { name?: string; tag?: string; logo_url?: string | null; members?: { nickname: string; role?: string; mmr?: number | null }[] };

function StaffApplications({ tournamentId, isAdmin, userId }: { tournamentId: string; isAdmin: boolean; userId: string }) {
  const qc = useQueryClient();
  const notify = useServerFn(notifyDiscord);
  const syncRoles = useServerFn(syncDiscordRoles);
  const { ask, dialog } = useReasonDialog();
  const { data = [], isLoading } = useQuery(tournamentApplicationsQuery(tournamentId));
  const decide = async (id: string, accept: boolean) => {
    let reason: string | null = "";
    if (!accept) {
      reason = await ask({ title: "Отклонить заявку", required: true, confirmLabel: "Отклонить" });
      if (reason === null) return;
    }
    const { error } = await supabase.rpc("decide_application", { p_id: id, p_accept: accept, p_reason: reason || undefined });
    if (error) return toast.error(rpcErrorText(error));
    if (accept) notify({ data: { kind: "application_accepted", applicationId: id } }).then(async (r) => {
      if (!r.roles) return;
      let total = r.roles;
      for (let round = 0; round < 20 && roleSyncPending(total); round++) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        const next = await syncRoles({ data: { tournamentId, ...(total.nextTeamAfter === undefined ? {} : { teamAfter: total.nextTeamAfter }) } });
        total = mergeRoleSync(total, next);
      }
      showRoleSync(total, true);
    }).catch(() => {
      toast.warning("Заявка принята, но обновление Discord не подтверждено. Нажмите «Обновить роли Discord» в управлении турниром.");
    });
    if (!accept) removeDiscordPosts({ data: { applicationId: id } }).catch(() => {});
    toast.success(accept ? "Заявка принята" : "Заявка отклонена");
    qc.invalidateQueries({ queryKey: ["league"] });
  };
  const order = { pending: 0, accepted: 1, rejected: 2, withdrawn: 3 } as const;
  const sorted = [...data].sort((a, b) => order[a.status] - order[b.status]);

  return (
    <Box title={`Заявки (${data.length})`}>
      {dialog}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Загружаем…</p>
      ) : sorted.length === 0 ? (
        <p className="text-sm text-muted-foreground">Заявок пока нет.</p>
      ) : (
        <ul className="space-y-2">
          {sorted.map((a) => {
            const s = (a.roster_snapshot ?? {}) as Snap;
            const team = a.teams;
            const own =
              !isAdmin &&
              !!team &&
              (team.owner_id === userId ||
                team.team_captains.some((c) => c.user_id === userId) ||
                team.team_members.some((m) => m.profile_id === userId));
            const changed = a.status !== "withdrawn" && a.status !== "rejected" && team && rosterChanged(a.roster_snapshot, team.team_members);
            return (
              <li key={a.id} className="rounded-lg bg-white/50 p-3 text-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <TeamLogo name={s.name ?? "?"} logo={s.logo_url ?? undefined} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-foreground">
                      {s.name} {s.tag && <span className="text-xs text-primary">[{s.tag}]</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {APPLICATION_LABEL[a.status]} · подана {formatLeagueDate(a.created_at)} · регламент{" "}
                      {a.regulation_version_id ? a.regulation_version_id.slice(0, 8) : "—"}
                      {a.reject_reason ? ` · причина: ${a.reject_reason}` : ""}
                    </p>
                  </div>
                  {a.status === "pending" &&
                    (own ? (
                      <span className="text-xs font-semibold text-muted-foreground">Это ваша команда — решение за другим сотрудником</span>
                    ) : (
                      <div className="flex gap-2">
                        <button className={btnPrimary + " px-3 py-1.5"} onClick={() => decide(a.id, true)}>
                          <Check className="size-4" /> Принять
                        </button>
                        <button className={btnGhost + " px-3 py-1.5"} onClick={() => decide(a.id, false)}>
                          <X className="size-4" /> Отклонить
                        </button>
                      </div>
                    ))}
                </div>
                {changed && (
                  <p className="mt-2 flex items-center gap-1 text-xs font-semibold text-accent">
                    <AlertTriangle className="size-3.5" /> Состав изменён — требуется повторное рассмотрение
                  </p>
                )}
                {s.members && s.members.length > 0 && (
                  <p className="mt-1 break-words text-xs text-muted-foreground">
                    Состав в заявке: {s.members.map((m) => `${m.nickname}${m.role ? ` (${m.role})` : ""}${m.mmr ? `, ${m.mmr} MMR` : ""}`).join("; ")}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Box>
  );
}

const FIELD_LABEL: Record<string, string> = {
  title: "название",
  starts_at: "начало",
  registration_opens_at: "открытие регистрации",
  registration_closes_at: "закрытие регистрации",
  mode: "онлайн/офлайн",
  venue_name: "площадка",
  venue_address: "адрес",
  prize_amount: "призовой фонд",
  prize_currency: "валюта",
  prize_tba: "приз объявляется позже",
  team_limit: "лимит команд",
  format: "формат",
  status: "статус",
  description: "описание",
  image_url: "изображение",
};

function AuditHistory({ tournamentId }: { tournamentId: string }) {
  const { data = [] } = useQuery(auditQuery(tournamentId));
  const users = useQuery(usersWithRolesQuery());
  const nick = new Map((users.data ?? []).map((u) => [u.id, u.nickname]));
  if (!data.length) return null;
  return (
    <Box title="История изменений">
      <ul className="max-h-96 space-y-1.5 overflow-y-auto text-sm">
        {data.map((e) => {
          const fields = e.entity === "tournaments" && e.before ? changedFields(e.before, e.after) : [];
          return (
            <li key={e.id} className="flex flex-wrap gap-x-2 rounded-lg bg-white/50 px-3 py-1.5">
              <History className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span className="text-xs text-muted-foreground">{formatLeagueDate(e.created_at)}</span>
              <span className="font-semibold text-foreground">{AUDIT_LABEL[e.action] ?? e.action}</span>
              {fields.length > 0 && <span className="text-muted-foreground">: {fields.map((f) => FIELD_LABEL[f] ?? f).join(", ")}</span>}
              {e.reason && <span className="text-muted-foreground">· причина: {e.reason}</span>}
              <span className="text-xs text-muted-foreground">· {nick.get(e.actor_id ?? "") ?? "система"}</span>
            </li>
          );
        })}
      </ul>
    </Box>
  );
}

/** Итоговый порядок Freedom League рассчитывается только по таблице Bo2. */
function computePlacements(t: TournamentDetail): string[] {
  return freedomTable(t.tournament_participants, t.matches).map((row) => row.team_id);
}

function FinishDialog({ t, open, onOpenChange }: { t: TournamentDetail; open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const initial = useMemo(() => {
    const cur = [...t.placements].sort((a, b) => a.place - b.place).map((p) => p.team_id);
    return cur.length ? cur : computePlacements(t);
  }, [t]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const list = order ?? initial;
  const name = new Map(t.tournament_participants.map((p) => [p.team_id, p]));
  const notIn = t.tournament_participants.filter((p) => !list.includes(p.team_id));
  const correction = t.status === "finished";
  const oldPoints = new Map(t.placements.map((p) => [p.team_id, p.points]));

  const move = (i: number, d: number) => {
    const next = [...list];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };

  const submit = async () => {
    if (t.legacy_id === FREEDOM_KEY && (!t.matches.length || t.matches.some(m => !isBo2(m.score_a, m.score_b)))) return toast.error("Сначала внесите результаты всех матчей сезона");
    if (list.length < 1) return toast.error("Добавьте хотя бы победителя");
    if (correction && !reason.trim()) return toast.error("Укажите причину исправления");
    setBusy(true);
    const { error } = await supabase.rpc("finish_tournament", {
      p_id: t.id,
      p_placements: list.map((team_id, i) => ({ team_id, place: i + 1 })),
      p_reason: reason.trim() || undefined,
    });
    setBusy(false);
    if (error) return toast.error(rpcErrorText(error));
    toast.success(correction ? "Итоги исправлены" : "Турнир завершён");
    onOpenChange(false);
    setOrder(null);
    qc.invalidateQueries({ queryKey: ["league"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{correction ? "Исправить итоги" : "Завершить турнир"}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Места рассчитаны по таблице лиги. Проверьте порядок. Очки TDL: 1 — 50, 2 — 25, 3 — 12, 4 — 6. Календарь и результаты матчей сохраняются.
        </p>
        <ol className="space-y-1.5">
          {list.map((id, i) => {
            const p = name.get(id);
            const now = PLACE_POINTS[i + 1] ?? 0;
            const was = oldPoints.get(id) ?? 0;
            return (
              <li key={id} className="flex items-center gap-2 rounded-lg bg-white/60 px-2 py-1.5 text-sm">
                <span className="w-6 font-bold">{i + 1}</span>
                <TeamLogo name={p?.team_name ?? "?"} logo={p?.logo_url ?? undefined} />
                <span className="flex-1 truncate">{p?.team_name}</span>
                <span className="text-xs font-semibold">
                  +{now}
                  {correction && was !== now && <span className="text-accent"> (было {was})</span>}
                </span>
                <button aria-label="Выше" onClick={() => move(i, -1)}><ArrowUp className="size-4" /></button>
                <button aria-label="Ниже" onClick={() => move(i, 1)}><ArrowDown className="size-4" /></button>
                <button aria-label="Убрать" onClick={() => setOrder(list.filter((x) => x !== id))}><X className="size-4" /></button>
              </li>
            );
          })}
        </ol>
        {correction &&
          t.placements
            .filter((p) => !list.includes(p.team_id) && p.points > 0)
            .map((p) => (
              <p key={p.id} className="text-xs text-accent">{p.team_name}: −{p.points} (убирается из итогов)</p>
            ))}
        {notIn.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {notIn.map((p) => (
              <button key={p.team_id} className="rounded-full border border-border px-2 py-0.5 text-xs" onClick={() => setOrder([...list, p.team_id])}>
                + {p.team_name}
              </button>
            ))}
          </div>
        )}
        {correction && (
          <textarea className={field + " min-h-20"} placeholder="Причина исправления (обязательно)" value={reason} onChange={(e) => setReason(e.target.value)} />
        )}
        <div className="flex justify-end gap-2">
          <button className={btnGhost} onClick={() => onOpenChange(false)}>Отмена</button>
          <button className={btnPrimary} disabled={busy} onClick={submit}>{correction ? "Сохранить исправление" : "Завершить турнир"}</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
