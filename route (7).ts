import { NextResponse } from "next/server";
import { decryptApiKey } from "@/lib/encryption";
import { getAuthenticatedContext } from "@/lib/server-auth";
import { createProviderReply, type ChatMessage, type Provider } from "@/lib/providers";

export async function POST(request: Request) {
  const auth = await getAuthenticatedContext();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json() as { chatId?: string; connectionId?: string; modelId?: string; content?: string };
    const chatId = body.chatId;
    const connectionId = body.connectionId;
    const modelId = body.modelId?.trim();
    const content = body.content?.trim();
    if (!chatId || !connectionId || !modelId || !content) return NextResponse.json({ error: "Choose a connection and model, then enter a message." }, { status: 400 });
    if (content.length > 12000) return NextResponse.json({ error: "Messages must be 12,000 characters or fewer." }, { status: 400 });

    const { data: chat } = await auth.supabase.from("chats").select("id, title")
      .eq("id", chatId).eq("user_id", auth.user.id).maybeSingle();
    if (!chat) return NextResponse.json({ error: "Chat not found." }, { status: 404 });
    const { data: connection } = await auth.supabase.from("llm_connections")
      .select("id, provider, encrypted_key, key_iv, key_tag")
      .eq("id", connectionId).eq("user_id", auth.user.id).maybeSingle();
    if (!connection) return NextResponse.json({ error: "Connection not found." }, { status: 404 });

    const { error: insertError } = await auth.supabase.from("messages").insert({
      chat_id: chatId, user_id: auth.user.id, role: "user", content
    });
    if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });

    const { data: history, error: historyError } = await auth.supabase.from("messages")
      .select("role, content").eq("chat_id", chatId).order("created_at", { ascending: false }).limit(60);
    if (historyError) return NextResponse.json({ error: historyError.message }, { status: 500 });

    const apiKey = decryptApiKey(connection);
    const answer = await createProviderReply(connection.provider as Provider, apiKey, modelId, ([...(history ?? [])].reverse()) as ChatMessage[]);
    const { data: assistantMessage, error: assistantError } = await auth.supabase.from("messages").insert({
      chat_id: chatId, user_id: auth.user.id, role: "assistant", content: answer
    }).select("id, role, content, created_at").single();
    if (assistantError) return NextResponse.json({ error: assistantError.message }, { status: 500 });

    const title = chat.title === "New chat" ? content.replace(/\s+/g, " ").slice(0, 48) : chat.title;
    await auth.supabase.from("chats").update({
      title: title || "New chat", connection_id: connectionId, model_id: modelId, updated_at: new Date().toISOString()
    }).eq("id", chatId).eq("user_id", auth.user.id);

    return NextResponse.json({
      userMessage: { role: "user", content },
      assistantMessage
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "The model request failed." }, { status: 502 });
  }
}
