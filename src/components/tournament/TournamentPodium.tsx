import { Link } from "@tanstack/react-router";
import { Medal, Trophy } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { topThreePlacements } from "@/lib/podium";

type Placement = {
  id: string;
  team_id: string;
  team_name: string;
  place: number;
  points: number;
};

type Participant = {
  team_id: string;
  logo_url: string | null;
};

const placeStyles: Record<number, { card: string; icon: string }> = {
  1: { card: "border-accent/40 bg-accent/10", icon: "text-accent" },
  2: { card: "border-primary/30 bg-primary/5", icon: "text-primary" },
  3: { card: "border-win/30 bg-win/5", icon: "text-win" },
};

export function TournamentPodium({ placements, participants }: { placements: Placement[]; participants: Participant[] }) {
  const podium = topThreePlacements(placements);

  if (podium.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-center">
        <Trophy className="mx-auto size-7 text-muted-foreground" />
        <p className="mt-3 font-semibold text-foreground">Призёры ещё не объявлены</p>
        <p className="mt-1 text-sm text-muted-foreground">Здесь появятся команды, занявшие 1, 2 и 3 место.</p>
      </div>
    );
  }

  return (
    <ol className="grid gap-3 sm:grid-cols-3">
      {podium.map((placement) => {
        const participant = participants.find((team) => team.team_id === placement.team_id);
        const style = placeStyles[placement.place] ?? placeStyles[3]!;
        return (
          <li key={placement.id}>
            <Link
              to="/teams/$teamId"
              params={{ teamId: placement.team_id }}
              className={`flex h-full min-w-0 flex-col rounded-2xl border p-4 transition-shadow hover:shadow-md ${style.card}`}
              aria-label={`${placement.place} место — ${placement.team_name}`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className={`flex items-center gap-2 text-sm font-extrabold ${style.icon}`}>
                  {placement.place === 1 ? <Trophy className="size-5" /> : <Medal className="size-5" />}
                  {placement.place} место
                </span>
                <span className="text-xs font-bold text-foreground">+{placement.points} TDL</span>
              </div>
              <div className="mt-4 flex min-w-0 items-center gap-3">
                <TeamLogo name={placement.team_name} logo={participant?.logo_url ?? undefined} size="lg" />
                <span className="min-w-0 break-words text-lg font-extrabold leading-tight text-foreground">{placement.team_name}</span>
              </div>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
