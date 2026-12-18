import { createFileRoute } from "@tanstack/react-router";
import { NOINDEX } from "@/lib/seo";
import { DraftApp } from "@/components/DraftApp";

export const Route = createFileRoute("/draft")({
  validateSearch: (search: Record<string, unknown>): { discordSearch?: string; playerSearch?: string; siteSearch?: string } => ({
    ...(typeof search["discordSearch"] === "string" ? { discordSearch: search["discordSearch"] } : {}),
    ...(typeof search["playerSearch"] === "string" ? { playerSearch: search["playerSearch"] } : {}),
    ...(typeof search["siteSearch"] === "string" ? { siteSearch: search["siteSearch"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Immortal Draft — TrueDotaLeague" },
      { name: "description", content: "Драфт игроков Immortal Draft: капитаны по очереди выбирают игроков в составы. Змейка, таймер, экспорт результатов." },
      { property: "og:title", content: "Immortal Draft — TrueDotaLeague" },
      { property: "og:description", content: "Драфт игроков Immortal Draft: капитаны по очереди выбирают игроков в составы." },
      { property: "og:type", content: "website" },
      NOINDEX,
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DraftPage,
});

function DraftPage() {
  return <DraftApp />;
}
