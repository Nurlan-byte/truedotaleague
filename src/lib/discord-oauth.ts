export type DiscordTokenError = "rate_limited" | "invalid_code" | "oauth_config" | "discord_unavailable";

/** Discord can report its token rate limit as HTTP 400, not just 429. */
export function discordTokenError(status: number, body: unknown): DiscordTokenError {
  const data = body && typeof body === "object" ? body as Record<string, unknown> : {};
  const description = typeof data["error_description"] === "string" ? data["error_description"] : "";
  if (status === 429 || /rate.?limit|too many tokens/i.test(description)) return "rate_limited";
  if (data["error"] === "invalid_grant") return "invalid_code";
  if (data["error"] === "invalid_client") return "oauth_config";
  return "discord_unavailable";
}