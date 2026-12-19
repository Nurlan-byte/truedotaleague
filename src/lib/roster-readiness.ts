type Member = { position: number; competitive_rating: number | null };

/** Only occupied main slots count; missing CR is not replaced with MMR. */
export function rosterReadiness(members: Member[]) {
  const mainCount = new Set(members.filter(m => m.position >= 0 && m.position < 5).map(m => m.position)).size;
  const incomplete = mainCount < 5;
  const waitingCR = members.some(m => m.competitive_rating === null);
  return { mainCount, incomplete, waitingCR, needsConfirmation: incomplete || waitingCR };
}

export function canConfirmRosterRegistration(members: Member[], allowIncomplete: boolean) {
  return !rosterReadiness(members).needsConfirmation || allowIncomplete;
}