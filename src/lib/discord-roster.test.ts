import { describe, expect, it, vi } from "vitest";
import { rosterPayload, writeRosterMessage } from "./discord-roster";

describe("one Discord roster per tournament", () => {
  it("edits the same message when another team is accepted", async () => {
    const request = vi.fn<typeof fetch>().mockImplementation(async () => new Response(JSON.stringify({ id: "123" })));
    const first = rosterPayload("Rising Cup #1", "cup", [{ id: "a", name: "Aura", players: [] }]);
    await writeRosterMessage("https://discord.test/webhook", "123", first, request);
    await writeRosterMessage("https://discord.test/webhook", "123", rosterPayload("Rising Cup #1", "cup", [{ id: "a", name: "Aura", players: [] }, { id: "b", name: "AliAqs", players: [] }]), request);
    expect(request.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ["https://discord.test/webhook/messages/123", "PATCH"], ["https://discord.test/webhook/messages/123", "PATCH"],
    ]);
  });
  it("keeps the remaining teams when one withdraws", () => {
    const result = rosterPayload("Rising Cup #1", "cup", [{ id: "b", name: "AliAqs", players: [{ name: "Captain", rating: 3500, captain: true, position: 0 }] }]);
    expect(result.payload.embeds[0]?.description).toContain("AliAqs");
    expect(result.payload.embeds[0]?.description).not.toContain("Aura");
  });
  it("removes the withdrawn roster and role mention by editing the existing message", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ id: "123" })));
    await writeRosterMessage("https://discord.test/webhook", "123", rosterPayload("Cup", "cup", [
      { id: "remaining", name: "Remaining", roleId: "456", players: [] },
    ]), request);
    const [url, options] = request.mock.calls[0]!;
    expect(url).toBe("https://discord.test/webhook/messages/123");
    expect(options?.method).toBe("PATCH");
    const body = JSON.parse(String(options?.body));
    expect(body.content).toBe("<@&456>");
    expect(body.embeds[0].description).toContain("Remaining");
    expect(body.embeds[0].footer.text).toContain("Команд: 1");
  });
  it("recreates only a message deleted in Discord", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response("", { status: 404 })).mockResolvedValueOnce(new Response(JSON.stringify({ id: "456" })));
    expect(await writeRosterMessage("https://discord.test/webhook", "123", rosterPayload("Cup", "cup", []), request)).toBe("456");
    expect(request.mock.calls[1]?.[1]?.method).toBe("POST");
  });
  it("preserves all rosters in an attachment when Discord's single-message limit is exceeded", () => {
    const teams = Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, name: `Team ${i}`, players: Array.from({ length: 7 }, (_, position) => ({ name: "Long player nickname", rating: 4000, captain: position === 0, position })) }));
    const result = rosterPayload("Cup", "cup", teams);
    expect(result.fullList).toContain("Team 39");
    expect(result.payload.attachments).toHaveLength(1);
  });
  it("escapes Markdown in names so a nickname cannot change the following teams' layout", () => {
    const result = rosterPayload("Rising Cup #1", "cup", [
      { id: "a", name: "Team AliAqs", players: [{ name: "Chillin`", rating: 5750, captain: false, position: 0 }] },
      { id: "b", name: "МЫ ВАС ЧПОКНЕМ", players: [{ name: "Hicario", rating: 5000, captain: true, position: 0 }] },
      { id: "c", name: "Anti Alibek", players: [{ name: "Sula_Joker", rating: 1500, captain: false, position: 0 }] },
    ]);
    const description = result.payload.embeds[0]?.description ?? "";
    expect(description).toContain("Chillin\\` `5750 CR`");
    expect(description).toContain("🏅 ***МЫ ВАС ЧПОКНЕМ*** `5000 CR · предварительно`");
    expect(description).toContain("🏅 ***Anti Alibek*** `1500 CR · предварительно`");
    expect(description).toContain("Sula\\_Joker `1500 CR`");
  });
  it("publishes an incomplete team without dropping Kingslayer while waiting for CR", () => {
    const description = rosterPayload("Cup", "cup", [{ id: "arena", name: "Arena", players: [
      { name: "kingslayer", rating: null, captain: false, position: 2 },
      { name: "Captain", rating: 4000, captain: true, position: 0 },
      { name: "Reserve", rating: 3000, captain: false, position: 5 },
    ] }]).payload.embeds[0]?.description;
    expect(description).toContain("Неполный состав (2/5)");
    expect(description).toContain("kingslayer ⏳ Ждём CR");
    expect(description).toContain("4000 CR · предварительно");
    expect(description).not.toContain("7000 CR");
    expect(description).toContain("Reserve `3000 CR` (замена)");
  });
  it("does not mark a complete roster with all CR as incomplete or waiting", () => {
    const description = rosterPayload("Cup", "cup", [{ id: "full", name: "Full", players: Array.from({ length: 5 }, (_, position) => ({ name: `Player ${position}`, rating: 4000, captain: position === 0, position })) }]).payload.embeds[0]?.description;
    expect(description).toContain("20000 CR");
    expect(description).not.toContain("Неполный состав");
    expect(description).not.toContain("Ждём CR");
    expect(description).not.toContain("предварительно");
  });
});