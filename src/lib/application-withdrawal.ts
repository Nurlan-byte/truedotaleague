/** UI availability only; withdraw_application enforces permissions and bracket checks. */
export function canWithdrawApplication(applicationStatus: string, tournamentStatus: string) {
  return ["pending", "accepted"].includes(applicationStatus)
    && ["announced", "registration_open", "registration_closed"].includes(tournamentStatus);
}