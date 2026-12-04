import { NextResponse } from "next/server";
import { decryptApiKey } from "@/lib/encryption";
import { getAuthenticatedContext } from "@/lib/server-auth";
import { fetchProviderModels, type Provider } from "@/lib/providers";

export async function GET(request: Request) {
  const auth = await getAuthenticatedContext();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("connectionId");
  if (!id) return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
  const { data, error } = await auth.supabase.from("llm_connections")
    .select("id, provider, encrypted_key, key_iv, key_tag").eq("id", id).eq("user_id", auth.user.id).single();
  if (error || !data) return NextResponse.json({ error: "Connection not found." }, { status: 404 });
  try {
    const apiKey = decryptApiKey(data);
    const models = await fetchProviderModels(data.provider as Provider, apiKey);
    return NextResponse.json({ models });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not load models." }, { status: 502 });
  }
}
