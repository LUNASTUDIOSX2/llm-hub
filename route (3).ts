import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/server-auth";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuthenticatedContext();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const { data: chat, error: chatError } = await auth.supabase.from("chats")
    .select("id, title, connection_id, model_id, updated_at").eq("id", id).eq("user_id", auth.user.id).single();
  if (chatError || !chat) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
  const { data: messages, error } = await auth.supabase.from("messages")
    .select("id, role, content, created_at").eq("chat_id", id).order("created_at", { ascending: true });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ chat, messages: messages ?? [] });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuthenticatedContext();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await context.params;
  const body = await request.json() as { connectionId?: string | null; modelId?: string | null };
  if (body.connectionId) {
    const { data } = await auth.supabase.from("llm_connections").select("id")
      .eq("id", body.connectionId).eq("user_id", auth.user.id).maybeSingle();
    if (!data) return NextResponse.json({ error: "Connection not found." }, { status: 404 });
  }
  const { data, error } = await auth.supabase.from("chats").update({
    connection_id: body.connectionId ?? null,
    model_id: body.modelId ?? null,
    updated_at: new Date().toISOString()
  }).eq("id", id).eq("user_id", auth.user.id).select("id, connection_id, model_id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ chat: data });
}
