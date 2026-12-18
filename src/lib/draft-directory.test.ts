import { describe, expect, it, vi, afterEach } from "vitest";
import { addDraftMembers, searchDraftMembers, type DraftMember } from "./draft-directory";
import { draftMember, fetchDraftMemberPage, memberRating } from "./draft-discord.server";

const nexus: DraftMember = { id: "site:nexus", name: "Team Nexus", nick: "nexus.player", rating: 3500, registered: true };
const guest: DraftMember = { id: "discord:guest", name: "Гость", nick: "guest", rating: null, registered: false };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe("draft directory", () => {
  it("searches display names and Discord usernames without case sensitivity", () => {
    expect(searchDraftMembers([nexus, guest], "  NEXUS.player ")).toEqual([nexus]);
    expect(searchDraftMembers([nexus, guest], "гОсТь")).toEqual([guest]);
    expect(searchDraftMembers([nexus, guest], "missing")).toEqual([]);
  });
  it("adds people without website accounts or a rating", () => {
    expect(addDraftMembers([], [], [guest])).toEqual([{ id: guest.id, name: guest.name, nick: guest.nick, rating: undefined }]);
  });
  it("never duplicates players or captains, including repeated bulk additions", () => {
    const players = addDraftMembers([], [{ id: nexus.id }], [nexus, guest, guest]);
    expect(players.map((p) => p.id)).toEqual([guest.id]);
    expect(addDraftMembers(players, [{ id: nexus.id }], [nexus, guest])).toEqual(players);
  });
  it("reads highest Competitive Rating from assigned roles only", () => {
    const member = { user: { id: "1", username: "guest" }, roles: ["r1", "r2"] };
    expect(memberRating(member, [{ id: "r1", name: "Competitive Rating 3500" }, { id: "r2", name: "Competitive Rating: 4000" }, { id: "other", name: "Competitive Rating 9000" }])).toBe(4000);
    expect(memberRating({ ...member, roles: [] }, [{ id: "r1", name: "Competitive Rating 3500" }])).toBeNull();
  });
  it("uses website identity for registered people and opaque IDs for others", async () => {
    const member = { user: { id: "12345", username: "guest", global_name: "Guest" }, nick: "Гость", roles: [] };
    expect((await draftMember(member, [], "profile")).id).toBe("site:profile");
    const result = await draftMember(member, []);
    expect(result.id).toMatch(/^discord:[a-f0-9]{64}$/);
    expect(result.name).toBe("Гость");
    expect(result.nick).toBe("guest");
    expect(result.registered).toBe(false);
  });
  it("continues pagination even when Discord returns a short page", async () => {
    vi.stubEnv("DISCORD_BOT_TOKEN", "test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ user: { id: "12345", username: "guest" }, roles: [] }]))).mockResolvedValueOnce(new Response("[]")));
    expect((await fetchDraftMemberPage()).next).toBe("12345");
  });
  it("excludes bots without losing the page cursor", async () => {
    vi.stubEnv("DISCORD_BOT_TOKEN", "test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify([{ user: { id: "999", username: "bot", bot: true }, roles: [] }]))).mockResolvedValueOnce(new Response("[]")));
    const page = await fetchDraftMemberPage();
    expect(page.members).toEqual([]);
    expect(page.next).toBe("999");
  });
  it("explains missing member-list access instead of pretending the list is empty", async () => {
    vi.stubEnv("DISCORD_BOT_TOKEN", "test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 403 })));
    await expect(fetchDraftMemberPage()).rejects.toThrow("Server Members Intent");
  });
});