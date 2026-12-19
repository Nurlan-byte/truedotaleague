import type { TournamentStatus } from "@/lib/league";

export function canAdminRegister(status: TournamentStatus, accepted: number, limit: number, closesAt: string | null, now = Date.now()) {
  return status === "registration_open" && accepted < limit && !!closesAt && Date.parse(closesAt) > now;
}

export type RegistrationMember = { nickname: string; profile_id: string | null; position: number; competitive_rating: number | null };
export type RegistrationTeam = { id: string; name: string; tag: string; members: RegistrationMember[] };