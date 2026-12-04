import { NextResponse } from "next/server";
import { encryptApiKey } from "@/lib/encryption";
import { getAuthenticatedContext } from "@/lib/server-auth";
import { fetchProviderModels, type Provider } from "@/lib/providers";

const providers: Provider[] = ["openai", "anthropic", "openrouter"];

export async function GET() {
  const context = await getAuthenticatedContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { data, error } = await context.supabase
    .from("llm_connections")
    .select("id, name, provider, key_hint, created_at")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ connections: data ?? [] });
}

export async function POST(request: Request) {
  const context = await getAuthenticatedContext();
  if (!context) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await request.json() as { name?: string; provider?: Provider; apiKey?: string };
    const name = body.name?.trim();
    const provider = body.provider;
    const apiKey = body.apiKey?.trim();
    if (!name || name.length > 48) return NextResponse.json({ error: "Give this connection a name (1–48 characters)." }, { status: 400 });
    if (!provider || !providers.includes(provider)) return NextResponse.json({ error: "Choose a supported provider." }, { status: 400 });
    if (!apiKey || apiKey.length < 8 || apiKey.length > 4096) return NextResponse.json({ error: "Enter a valid API key." }, { status: 400 });

    // Test the key before saving it. The key never leaves this server route.
    let models: string[];
    try { models = await fetchProviderModels(provider, apiKey); }
    catch (err) { return NextResponse.json({ error: err instanceof Error ? `Connection test failed: ${err.message}` : "Could not verify this API key." }, { status: 400 }); }
    if (models.length === 0) return NextResponse.json({ error: "The key worked, but the provider returned no models for this account." }, { status: 400 });

    const encrypted = encryptApiKey(apiKey);
    const { data, error } = await context.supabase.from("llm_connections").insert({
      user_id: context.user.id,
      name,
      provider,
      ...encrypted,
      key_hint: apiKey.slice(-4)
    }).select("id, name, provider, key_hint, created_at").single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ connection: data, modelCount: models.length }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save connection." }, { status: 500 });
  }
}
