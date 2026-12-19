import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { removeDiscordPosts } from "@/lib/discord-notify.functions";
import { rpcErrorText } from "@/lib/league";
import { canWithdrawApplication } from "@/lib/application-withdrawal";

export function WithdrawApplicationButton({ applicationId, status, tournamentStatus, blocked = false }: {
  applicationId: string;
  status: string;
  tournamentStatus: string;
  blocked?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const qc = useQueryClient();
  const cleanup = useServerFn(removeDiscordPosts);
  const accepted = status === "accepted";
  const withdraw = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("withdraw_application", { p_id: applicationId });
      if (error) throw error;
    },
    onSuccess: async () => {
      // Discord failure must not turn a successful withdrawal into a failed save.
      try {
        const result = await cleanup({ data: { applicationId } });
        if ("failed" in result && result.failed) toast.warning("Команда снята, но список Discord не обновился. Попросите администратора обновить роли Discord.");
        else toast.success("Команда снята, список участников в Discord обновлён. Измените состав и подайте заявку заново.");
      } catch {
        toast.warning("Команда снята, но Discord не обновился. Попросите администратора обновить роли Discord.");
      }
      setDone(true);
      setOpen(false);
      await qc.invalidateQueries({ queryKey: ["league"] });
    },
    onError: (error) => toast.error(rpcErrorText(error)),
  });

  if (done || !["pending", "accepted"].includes(status)) return null;
  const available = canWithdrawApplication(status, tournamentStatus) && !blocked;
  return (
    <div className="space-y-2">
      <Button variant="outline" className="text-destructive" disabled={!available || withdraw.isPending} onClick={() => setOpen(true)}>
        <LogOut className="size-4" /> {accepted ? "Сняться с турнира" : "Отозвать заявку"}
      </Button>
      <p className="max-w-lg text-xs text-muted-foreground">
        {available ? "Для замены игрока снимите команду, измените состав и подайте заявку заново, пока регистрация открыта."
          : "Турнир уже начался или команда включена в сетку/группы — для замены игрока обратитесь к администратору."}
      </p>
      <Dialog open={open} onOpenChange={(value) => { if (!withdraw.isPending) setOpen(value); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>{accepted ? "Снять команду с турнира?" : "Отозвать заявку?"}</DialogTitle>
            <DialogDescription>
              Команда освободит место в турнире, но её состав и история сохранятся. После замены игрока подайте новую заявку — её снова проверит администратор. Повторная подача доступна только при открытой регистрации.
            </DialogDescription>
          </DialogHeader>
          <Link to="/my-team" className="text-sm font-semibold text-primary hover:underline">Где изменить состав: «Моя команда»</Link>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={withdraw.isPending} onClick={() => setOpen(false)}>Отмена</Button>
            <Button variant="destructive" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
              {withdraw.isPending ? "Снимаем…" : "Подтвердить снятие"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}