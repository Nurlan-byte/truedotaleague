<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Official league writes (tournaments, roles, matches, applications, structure, import) go only through SECURITY DEFINER RPCs that check permissions and write audit_log; UI hiding is cosmetic. Why: one enforced, audited path.
- Tournament images are stored as compressed data URLs in image_url because the workspace blocks public storage buckets. Why: public read without a bucket.
- Profiles are readable only through column-level SELECT grants on public fields; Discord identity columns stay ungranted and are read via get_my_discord_identity. Why: public pages need nicknames/ratings without leaking Discord IDs; new profile columns must be granted explicitly.
- Double Elimination brackets are built client-side (buildDoubleBracket) and linked in the DB via next_match_id + loser_next_match_id; propagate_match_winner moves both winner and loser. Why: one propagation path for all playoff formats.
- Home page sections live in src/routes/index.tsx + src/components/home/; division of a tournament is derived from its title via src/lib/divisions.ts. Why: no division column, avoid schema change.
- Cup filters share the title classifier with legacy tournament titles; the main league links to its dedicated season page. Why: updated navigation must preserve existing event URLs and results without database rewrites.
- Complete tournament deletion uses a version-checked admin RPC followed by Discord cleanup via the tournament ID; retained failed post records allow retry, while teams, profiles and audit history survive. Why: enforce authorization atomically and distinguish external cleanup failures from successful deletion.
- Profile verification photos are stored as compressed data URLs in profile_photos and written only via admin/moderator RPCs (add_profile_photo/delete_profile_photo). Why: no public buckets; players cannot edit their own verification.
- Freedom seasons reuse tournaments, applications, participants and group-stage matches; the dedicated calendar RPC validates complete round-robin pairs, and league tables derive only from completed Bo2 matches. Why: preserve registration, staff permissions, history and audited writes without parallel league data.
- BracketView uses compact browser-safe geometry, a scoped reference palette and official winner/loser links for one upper/lower/final canvas; staff score dialogs write through set_match_score. Why: match the bracket reference without changing league rules or site theme.
- Discord tournament rosters rebuild from accepted applications into one durable message; a database lease serializes edits and tracked legacy cards are consolidated. Why: prevent duplicate posts and preserve other teams on withdrawal; oversized lists attach the complete roster in the same message.
- Team membership guards exclude archived owners; manage_team permits owner exit by transferring ownership or dissolving the last-member team. Why: historical tournament references must not trap players or block another team's archival.
- Discord tournament roles are reconciled server-side from accepted applications against a grants ledger (discord_role_grants); Discord failures are returned as a result, never thrown. Roles are shared per cup, so removal skips players still granted the same role by another tournament and the bot never deletes a cup role. Why: idempotent add/remove on accept, withdrawal and deletion without blocking the audited decision.
- Discord team roles use a separate server-only mapping, grants ledger and per-team lease; only accepted teams receive roles, roster messages include native role mentions without pings, and membership changes reconcile the current roster. Why: prevent duplicate roles and stale members without altering cup roles or official league permissions.
- The draft Discord directory is paged and staff-only; unregistered members become draft entries with opaque IDs, never website accounts. Why: include the whole guild without exposing Discord identities publicly or changing account data.
- Daily Cup Draft state lives in the database; every change goes through staff-only SECURITY DEFINER RPCs that bump one signal row, and screens refetch on that row's realtime update. Why: one lock-protected pick path and a single cheap subscription for viewers; private player fields stay behind a staff RPC.
- Daily Cup Draft tables have no client read policies; viewers read through the daily_public_* SECURITY DEFINER functions that return only public columns, and only daily_sync stays directly readable for realtime. Why: public pages need the draft without exposing account IDs, Discord names or notes.
- The Daily Cup player list is mirrored to Discord by a staff-only server function that rebuilds the whole list from the database and edits the same stored webhook messages under a lease; clients trigger it after each player change. Why: one durable list message, no duplicates on concurrent edits.
- Daily Cup players and draft entries store every playable position in `positions`; `pos` remains a first-position mirror for older clients, with staff RPCs keeping both in sync. Why: multiple roles without breaking the published app during rollout.

- Daily Draft uses ordered captain_players and additive team_key fields with no fixed team-count limit; labels use A–Z, AA and onwards in both SQL and the client; legacy A/B fields stay as mirrors and public versioned RPCs project canonical values. Picks ignore team_size and end only when the common pool is empty. Why: multi-team picks, arbitrary pool sizes and history without breaking the deployed two-team client.
