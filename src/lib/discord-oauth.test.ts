import { afterEach, describe, expect, it, vi } from "vitest";
import { discordTokenError } from "./discord-oauth";
import { exchangeDiscordCode } from "./discord.server";

const config = { clientId: "test-client", clientSecret: "test-only", redirectUri: "https://example.com/callback" };
afterEach(() => vi.restoreAllMocks());

describe("Discord token exchange", () => {
  it("recognises the reported HTTP 400 rate limit instead of blaming the code", () => {
    expect(discordTokenError(400, {
      error: "invalid_request",
      error_description: "You are being rate limited for requesting too many tokens. Please try again later.",
    })).toBe("rate_limited");
  });
  it("recognises HTTP 429 even without JSON", () => {
    expect(discordTokenError(429, null)).toBe("rate_limited");
  });
  it("only blames an expired code for invalid_grant", () => {
    expect(discordTokenError(400, { error: "invalid_grant" })).toBe("invalid_code");
    expect(discordTokenError(401, { error: "invalid_client" })).toBe("oauth_config");
    expect(discordTokenError(503, null)).toBe("discord_unavailable");
  });
  it("does not retry a rate-limited one-use code", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      error: "invalid_request", error_description: "You are being rate limited for requesting too many tokens.",
    }), { status: 400 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await exchangeDiscordCode(config, "test-code")).toEqual({ error: "rate_limited" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("accepts a successful token exchange", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ access_token: "test-token" })));
    expect(await exchangeDiscordCode(config, "test-code")).toEqual({ accessToken: "test-token" });
  });
  it("handles network failure without incorrectly claiming the code was used", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("network"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await exchangeDiscordCode(config, "test-code")).toEqual({ error: "discord_unavailable" });
  });
});