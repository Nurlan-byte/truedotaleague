import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TeamLogo } from "@/components/TeamLogo";
import { btnGhost, btnPrimary, field } from "@/components/TournamentEditor";
import { supabase } from "@/integrations/supabase/client";
import type { TournamentDetail } from "@/lib/league-api";
import { rpcErrorText } from "@/lib/league";
import { isCompletePodium, podiumPoints, topThreePlacements } from "@/lib/podium";

export function CupResultsDialog({ t, open, onOpenChange }: { t: TournamentDetail; open: boolean; onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient();
  const initial = useMemo(
    () => [0, 1, 2].map((index) => topThreePlacements(t.placements)[index]?.team_id ?? null) as (string | null)[],
    [t.placements],
  );
  const [teamIds, setTeamIds] = useState<(string | null)[]>(initial);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const correction = t.status === "finished";
  const participants = t.tournament_participants;

  useEffect(() => {
    if (open) {
      setTeamIds(initial);
      setReason("");
    }
  }, [open, initial]);

  const submit = async () => {
    if (!isCompletePodium(teamIds)) return toast.error("Выберите три разные команды для 1, 2 и 3 места");
    if (correction && !reason.trim()) return toast.error("Укажите причину исправления");
    setBusy(true);
    const { error } = await supabase.rpc("finish_tournament", {
      p_id: t.id,
      p_placements: teamIds.map((team_id, index) => ({ team_id, place: index + 1 })),
      p_reason: reason.trim() || undefined,
    });
    setBusy(false);
    if (error) return toast.error(rpcErrorText(error));
    toast.success(correction ? "Итоги исправлены" : "Итоги опубликованы");
    onOpenChange(false);
    queryClient.invalidateQueries({ queryKey: ["league"] });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{correction ? "Исправить итоги" : "Опубликовать итоги турнира"}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Выберите призёров из подтверждённых участников. После сохранения турнир завершится, а команды получат 50, 25 и 12 TDL Points.
        </p>
        <div className="space-y-3">
          {[0, 1, 2].map((index) => (
            <label key={index} className="block space-y-1.5">
              <span className="flex items-center justify-between gap-3 text-sm font-bold text-foreground">
                <span>{index + 1} место</span>
                <span className="text-xs text-primary">+{podiumPoints(index + 1)} TDL</span>
              </span>
              <select
                className={field}
                aria-label={`${index + 1} место`}
                value={teamIds[index] ?? ""}
                onChange={(event) => {
                  const next = [...teamIds];
                  next[index] = event.target.value || null;
                  setTeamIds(next);
                }}
              >
                <option value="">Выберите команду</option>
                {participants.map((participant) => (
                  <option
                    key={participant.team_id}
                    value={participant.team_id}
                    disabled={teamIds.some((id, selectedIndex) => selectedIndex !== index && id === participant.team_id)}
                  >
                    {participant.team_name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        {participants.length < 3 && <p className="text-sm font-semibold text-destructive">Для публикации подиума нужно минимум три подтверждённые команды.</p>}
        {correction && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Прежние итоги и начисленные за них очки будут заменены.</p>
            <textarea
              className={field + " min-h-20"}
              placeholder="Причина исправления (обязательно)"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </div>
        )}
        {teamIds.some(Boolean) && (
          <div className="flex flex-wrap gap-2 rounded-xl bg-secondary/60 p-3">
            {teamIds.map((id, index) => {
              const participant = participants.find((team) => team.team_id === id);
              return participant ? (
                <span key={id} className="flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-foreground">
                  <TeamLogo name={participant.team_name} logo={participant.logo_url ?? undefined} />
                  {index + 1}. {participant.team_name}
                </span>
              ) : null;
            })}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button className={btnGhost} onClick={() => onOpenChange(false)}>Отмена</button>
          <button className={btnPrimary} disabled={busy || participants.length < 3} onClick={submit}>
            {busy ? "Сохранение…" : correction ? "Сохранить итоги" : "Завершить и опубликовать"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
