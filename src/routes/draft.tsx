import type { CSSProperties } from "react";
import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import draftBg from "@/assets/daily-cup-bg.png.asset.json";
import { seoUrl } from "@/lib/seo";
import { useDailyRealtime } from "@/hooks/use-daily-cup";

export type DraftSearch = { q?: string; pos?: number; sort?: string; min?: number; draft?: string };

export const Route = createFileRoute("/draft")({
  validateSearch: (search: Record<string, unknown>): DraftSearch => {
    const out: DraftSearch = {};
    if (typeof search["q"] === "string" && search["q"]) out.q = search["q"];
    const pos = Number(search["pos"]);
    if (Number.isInteger(pos) && pos >= 1 && pos <= 5) out.pos = pos;
    if (search["sort"] === "mmr_asc" || search["sort"] === "name") out.sort = search["sort"];
    const min = Number(search["min"]);
    if (Number.isFinite(min) && min > 0) out.min = min;
    if (typeof search["draft"] === "string" && search["draft"]) out.draft = search["draft"];
    return out;
  },
  head: () => ({
    meta: [
      { title: "Daily Cup Draft — TrueDotaLeague" },
      { name: "description", content: "Daily Cup Draft: капитанский драфт игроков Dota 2 в прямом эфире — пул игроков, пики по очереди, таймер и составы команд." },
      { property: "og:title", content: "Daily Cup Draft — TrueDotaLeague" },
      { property: "og:description", content: "Капитанский драфт Daily Cup: пул игроков, пики, таймер и итоговые составы." },
      { property: "og:type", content: "website" },
      ...seoUrl("/draft").meta,
      { name: "twitter:card", content: "summary" },
    ],
    links: seoUrl("/draft").links,
  }),
  component: DraftLayout,
});

const tabs = [
  { to: "/draft", label: "Драфт", exact: true },
  { to: "/draft/players", label: "Игроки", exact: false },
  { to: "/draft/history", label: "История", exact: false },
] as const;

function DraftLayout() {
  useDailyRealtime();
  return (
    <div className="relative">
      <div aria-hidden className="draft-backdrop" style={{ "--draft-art": `url("${draftBg.url}")` } as CSSProperties} />
      <div className="relative z-10 mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <p className="label-xs">TrueDotaLeague</p>
        <h1 className="text-3xl text-foreground sm:text-4xl">Daily Cup Draft</h1>
        <nav aria-label="Разделы драфта" className="mt-4 flex gap-1 overflow-x-auto rounded-full bg-muted p-1 sm:w-fit">
          {tabs.map((tab) => (
            <Link key={tab.to} to={tab.to} activeOptions={{ exact: tab.exact, includeSearch: false }}
              className="rounded-full px-4 py-2 text-sm font-bold text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "bg-background text-foreground shadow-xs" }}>
              {tab.label}
            </Link>
          ))}
        </nav>
        <div className="mt-6"><Outlet /></div>
      </div>
    </div>
  );
}
