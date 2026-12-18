import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { LoadingPanel } from "@/components/league";
import { CompletedView } from "@/components/daily/DailyBoard";
import { useDailyStaff } from "@/hooks/use-daily-cup";
import { dailyDraftsQuery, dailyEntriesQuery } from "@/lib/daily-cup-api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/draft/history")({
  head: () => ({ meta: [
    { title: "История Daily Cup Draft — TrueDotaLeague" },
    { name: "description", content: "Прошедшие драфты Daily Cup: составы команд, капитаны, MMR и история пиков." },
    { property: "og:title", content: "История Daily Cup Draft" },
    { property: "og:description", content: "Составы и пики прошедших драфтов Daily Cup." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: HistoryPage,
});

function HistoryPage() {
  const { isStaff } = useDailyStaff();
  const { draft: selectedId } = Route.useSearch();
  const drafts = useQuery(dailyDraftsQuery());
  const completed = (drafts.data ?? []).filter((d) => d.status === "completed");
  const selected = completed.find((d) => d.id === selectedId) ?? completed[0];
  const entries = useQuery(dailyEntriesQuery(selected?.id));
  const open = (drafts.data ?? []).some((d) => d.status !== "completed");

  if (drafts.isLoading) return <LoadingPanel text="Загружаем историю…" />;
  if (drafts.error) return <div className="panel p-5" role="alert">Не удалось загрузить историю. Обновите страницу.</div>;
  if (!selected) return <div className="panel p-6"><h2 className="text-xl font-bold">Завершённых драфтов пока нет</h2><p className="mt-1 text-sm text-muted-foreground">После первого Daily Cup здесь появятся составы и история пиков.</p></div>;

  return (
    <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)] lg:items-start">
      <nav aria-label="Прошедшие драфты" className="panel grid max-h-[70vh] gap-1 overflow-y-auto p-2">
        {completed.map((d) => (
          <Link key={d.id} to="/draft/history" search={{ draft: d.id }} aria-current={d.id === selected.id ? "page" : undefined}
            className={cn("rounded-xl px-3 py-2 text-sm transition-colors hover:bg-muted", d.id === selected.id && "bg-muted font-bold")}>
            <span className="block truncate">{d.title}</span>
            <span className="block text-xs text-muted-foreground">{d.completed_at ? new Date(d.completed_at).toLocaleDateString("ru-RU", { timeZone: "Asia/Qyzylorda" }) : ""}</span>
          </Link>
        ))}
      </nav>
      {entries.isLoading || !entries.data
        ? <LoadingPanel text="Загружаем составы…" />
        : <CompletedView key={selected.id} draft={selected} entries={entries.data} isStaff={isStaff} canUndo={!open && selected.id === completed[0]?.id} />}
    </div>
  );
}
