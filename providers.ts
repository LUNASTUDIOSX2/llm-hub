export type Provider = "openai" | "anthropic" | "openrouter";
export type ChatMessage = { role: "user" | "assistant"; content: string };

async function readProviderError(response: Response) {
  const body = await response.text();
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string };
    return parsed.error?.message || parsed.message || `Provider request failed (${response.status}).`;
  } catch {
    return `Provider request failed (${response.status}).`;
  }
}

export async function fetchProviderModels(provider: Provider, apiKey: string): Promise<string[]> {
  let url = "";
  let headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };

  if (provider === "openai") url = "https://api.openai.com/v1/models";
  if (provider === "openrouter") url = "https://openrouter.ai/api/v1/models";
  if (provider === "anthropic") {
    url = "https://api.anthropic.com/v1/models?limit=100";
    headers = { "x-api-key": apiKey, "anthropic-version": "2023-06-01" };
  }

  const response = await fetch(url, { headers, cache: "no-store" });
  if (!response.ok) throw new Error(await readProviderError(response));
  const payload = await response.json() as { data?: Array<{ id?: string }>; models?: Array<{ id?: string }> };
  const rows = payload.data ?? payload.models ?? [];
  const models = rows.map((row) => row.id).filter((id): id is string => typeof id === "string" && id.length > 0);
  return [...new Set(models)].sort((a, b) => a.localeCompare(b));
}

export async function createProviderReply(
  provider: Provider,
  apiKey: string,
  model: string,
  messages: ChatMessage[]
): Promise<string> {
  if (provider === "anthropic") {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model,
        max_tokens: 2048,
        messages: messages.map(({ role, content }) => ({ role, content }))
      }),
      cache: "no-store"
    });
    if (!response.ok) throw new Error(await readProviderError(response));
    const payload = await response.json() as { content?: Array<{ type?: string; text?: string }> };
    return (payload.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("").trim();
  }

  const url = provider === "openrouter"
    ? "https://openrouter.ai/api/v1/chat/completions"
    : "https://api.openai.com/v1/chat/completions";

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      ...(provider === "openrouter" ? { "X-Title": "LLM Hub" } : {})
    },
    body: JSON.stringify({ model, messages }),
    cache: "no-store"
  });
  if (!response.ok) throw new Error(await readProviderError(response));
  const payload = await response.json() as { choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }> };
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) return content.map((part) => part.text ?? "").join("").trim();
  return "The provider returned an empty response.";
}
