import { createFileRoute } from "@tanstack/react-router";
import { Trophy } from "lucide-react";
import { seoUrl } from "@/lib/seo";

const description = "Скоро будет анонсирован Freedom League. Следите за новостями основной лиги TrueDotaLeague по Dota 2.";

export const Route = createFileRoute("/freedom-league")({
  head: () => ({
    meta: [
      { title: "TDL Freedom League — скоро анонс | TrueDotaLeague" },
      { name: "description", content: description },
      { property: "og:title", content: "TDL Freedom League — скоро анонс" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      ...seoUrl("/freedom-league").meta,
    ],
    links: seoUrl("/freedom-league").links,
  }),
  component: FreedomLeague,
});

function FreedomLeague() {
  return (
    <section className="mx-auto flex min-h-[60svh] w-full max-w-4xl flex-col items-center justify-center gap-6 px-4 py-16 text-center sm:px-7">
      <Trophy className="size-14 text-primary" aria-hidden="true" />
      <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">TDL Freedom League</h1>
      <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
        Скоро будет анонсирован Freedom League
      </p>
    </section>
  );
}
