import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoadingPanel } from "@/components/league";
import { Button } from "@/components/ui/button";
import { CompletedView, DailyBoard } from "@/components/daily/DailyBoard";
import { CreateDraft, DailySetup } from "@/components/daily/DailySetup";
import { useDailyStaff } from "@/hooks/use-daily-cup";
import { dailyDraftsQuery, dailyEntriesQuery, dailyPlayersQuery, dailyPrivateQuery } from "@/lib/daily-cup-api";
import type { PoolFilter } from "@/lib/daily-cup";

export const Route = createFileRoute("/draft/")({ component: DraftPage });

function DraftPage() {
  const { isStaff, signedIn } = useDailyStaff();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const drafts = useQuery(dailyDraftsQuery());
  const players = useQuery(dailyPlayersQuery());
  const secrets = useQuery(dailyPrivateQuery(isStaff));
  const current = drafts.data?.find((d) => d.status !== "completed") ?? drafts.data?.[0];
  const entries = useQuery(dailyEntriesQuery(current && current.status !== "setup" ? current.id : undefined));
  const onFilter = (patch: PoolFilter) => void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  if (drafts.isLoading || players.isLoading) return <LoadingPanel text="Загружаем драфт…" />;
  if (drafts.error || players.error) {
    return (
      <div className="panel p-5" role="alert">
        <p className="font-semibold">Не удалось загрузить драфт.</p>
        <p className="mt-1 text-sm text-muted-foreground">Проверьте соединение и попробуйте ещё раз.</p>
        <Button className="mt-3" variant="outline" onClick={() => { void drafts.refetch(); void players.refetch(); }}>Повторить</Button>
      </div>
    );
  }
  const completedCount = (drafts.data ?? []).filter((d) => d.status === "completed").length;
  const nextTitle = `Daily Cup #${completedCount + 1}`;

  if (!current) {
    return (
      <div className="panel grid gap-3 p-6">
        <h2 className="text-xl font-bold">Драфт ещё не объявлен</h2>
        {isStaff
          ? <><p className="text-sm text-muted-foreground">Создайте драфт, добавьте игроков в общий список и выберите капитанов.</p><CreateDraft suggested={nextTitle} /></>
          : <p className="text-sm text-muted-foreground">Когда модератор начнёт Daily Cup Draft, пики появятся здесь без обновления страницы.{!signedIn && <> Модераторам нужно <Link to="/auth" className="font-semibold text-primary">войти</Link>.</>}</p>}
      </div>
    );
  }
  if (current.status === "setup") return <DailySetup key={current.id} draft={current} players={players.data ?? []} isStaff={isStaff} completedCount={completedCount} />;
  if (entries.isLoading || !entries.data) return <LoadingPanel text="Загружаем составы…" />;
  if (current.status === "completed") {
    return (
      <div className="grid gap-5">
        {isStaff && <div className="panel grid gap-2 p-5"><p className="text-sm text-muted-foreground">Этот драфт сохранён в истории. Игроки остаются в общем списке для следующего.</p><CreateDraft suggested={nextTitle} /></div>}
        <CompletedView draft={current} entries={entries.data} isStaff={isStaff} canUndo />
      </div>
    );
  }
  return <DailyBoard draft={current} entries={entries.data} isStaff={isStaff} secrets={secrets.data ?? []} filter={search} onFilter={onFilter} />;
}
