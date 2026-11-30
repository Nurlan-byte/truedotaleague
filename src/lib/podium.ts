import { PLACE_POINTS } from "@/lib/tournament";

/** Кубки публикуют только три призовых места, даже если в старых данных есть другие строки. */
export function topThreePlacements<T extends { place: number }>(placements: T[]): T[] {
  return placements
    .filter((placement) => placement.place >= 1 && placement.place <= 3)
    .sort((a, b) => a.place - b.place)
    .slice(0, 3);
}

export function podiumPoints(place: number): number {
  return place >= 1 && place <= 3 ? (PLACE_POINTS[place] ?? 0) : 0;
}

export function isCompletePodium(ids: readonly (string | null)[]): ids is readonly [string, string, string] {
  return ids.length === 3 && ids.every((id) => !!id) && new Set(ids).size === 3;
}
