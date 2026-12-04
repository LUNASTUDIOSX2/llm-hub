"use client";

import { FormEvent, KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

type Connection = { id: string; name: string; provider: "openai" | "anthropic" | "openrouter"; key_hint: string; created_at: string };
type Chat = { id: string; title: string; connection_id: string | null; model_id: string | null; updated_at: string };
type Message = { id?: string; role: "user" | "assistant"; content: string; created_at?: string };
const providerNames = { openai: "OpenAI", anthropic: "Anthropic", openrouter: "OpenRouter" };

export default function AppShell({ email }: { email: string }) {
  const router = useRouter();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChat, setActiveChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [connectionId, setConnectionId] = useState("");
  const [modelId, setModelId] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [modelsBusy, setModelsBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [connectionName, setConnectionName] = useState("");
  const [provider, setProvider] = useState<Connection["provider"]>("openai");
  const [apiKey, setApiKey] = useState("");
  const [savingConnection, setSavingConnection] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeError, setNoticeError] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeConnection = useMemo(() => connections.find((item) => item.id === connectionId), [connections, connectionId]);

  const announce = (message: string, isError = false) => { setNotice(message); setNoticeError(isError); };

  const loadConnections = useCallback(async () => {
    const response = await fetch("/api/connections", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load connections.");
    setConnections(data.connections ?? []);
    return (data.connections ?? []) as Connection[];
  }, []);

  const loadChats = useCallback(async () => {
    const response = await fetch("/api/chats", { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load chats.");
    setChats(data.chats ?? []);
    return (data.chats ?? []) as Chat[];
  }, []);

  const openChat = useCallback(async (chat: Chat) => {
    setActiveChat(chat); setConnectionId(chat.connection_id ?? ""); setModelId(chat.model_id ?? ""); setSidebarOpen(false);
    const response = await fetch(`/api/chats/${chat.id}`, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) { announce(data.error || "Could not open chat.", true); return; }
    setActiveChat(data.chat); setConnectionId(data.chat.connection_id ?? ""); setModelId(data.chat.model_id ?? ""); setMessages(data.messages ?? []);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [loadedConnections, loadedChats] = await Promise.all([loadConnections(), loadChats()]);
        if (!alive) return;
        if (loadedChats.length) await openChat(loadedChats[0]);
        else {
          const response = await fetch("/api/chats", { method: "POST" });
          const data = await response.json();
          if (!response.ok) throw new Error(data.error || "Could not create a chat.");
          if (!alive) return;
          setChats([data.chat]); setActiveChat(data.chat); setMessages([]);
        }
        if (loadedConnections.length) setConnectionId((current) => current || "");
      } catch (err) { announce(err instanceof Error ? err.message : "Could not start workspace.", true); }
      finally { if (alive) setInitializing(false); }
    })();
    return () => { alive = false; };
  }, [loadConnections, loadChats, openChat]);

  useEffect(() => {
    if (!connectionId) { setModels([]); setModelId(""); return; }
    let alive = true;
    setModelsBusy(true);
    fetch(`/api/models?connectionId=${encodeURIComponent(connectionId)}`, { cache: "no-store" })
      .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || "Could not load models."); return data.models as string[]; })
      .then((items) => { if (alive) { setModels(items); setModelId((current) => items.includes(current) ? current : (activeChat?.connection_id === connectionId && activeChat.model_id ? activeChat.model_id : items[0] ?? "")); } })
      .catch((err) => { if (alive) { setModels([]); announce(err instanceof Error ? err.message : "Could not load models.", true); } })
      .finally(() => { if (alive) setModelsBusy(false); });
    return () => { alive = false; };
  }, [connectionId, activeChat?.connection_id, activeChat?.model_id]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, sending]);

  async function newChat() {
    const response = await fetch("/api/chats", { method: "POST" });
    const data = await response.json();
    if (!response.ok) { announce(data.error || "Could not create chat.", true); return; }
    setChats((current) => [data.chat, ...current]); setActiveChat(data.chat); setMessages([]); setConnectionId(""); setModelId(""); setSidebarOpen(false);
  }

  async function sendMessage(event?: FormEvent) {
    event?.preventDefault();
    const content = draft.trim();
    if (!content || sending) return;
    if (!connectionId || !modelId) { announce("Choose a connection and model before sending.", true); return; }
    let chat = activeChat;
    if (!chat) {
      const createResponse = await fetch("/api/chats", { method: "POST" });
      const created = await createResponse.json();
      if (!createResponse.ok) { announce(created.error || "Could not create chat.", true); return; }
      chat = created.chat; setActiveChat(chat); setChats((current) => [chat!, ...current]);
    }
    setSending(true); setDraft(""); announce("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ chatId: chat.id, connectionId, modelId, content })
      });
      const data = await response.json();
      if (!response.ok) {
        const historyResponse = await fetch(`/api/chats/${chat.id}`, { cache: "no-store" });
        const historyData = await historyResponse.json();
        if (historyResponse.ok) setMessages(historyData.messages ?? []);
        throw new Error(data.error || "The request failed.");
      }
      setMessages((current) => [...current, { role: "user", content }, data.assistantMessage]);
      const updatedChat = { ...chat, title: chat.title === "New chat" ? content.slice(0, 48) : chat.title, connection_id: connectionId, model_id: modelId, updated_at: new Date().toISOString() };
      setActiveChat(updatedChat); setChats((current) => [updatedChat, ...current.filter((item) => item.id !== updatedChat.id)]);
    } catch (err) { announce(err instanceof Error ? err.message : "Something went wrong.", true); }
    finally { setSending(false); }
  }

  function handleComposerKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void sendMessage(); }
  }

  async function addConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSavingConnection(true); announce("");
    try {
      const response = await fetch("/api/connections", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: connectionName, provider, apiKey })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add connection.");
      setConnectionName(""); setApiKey("");
      await loadConnections(); setConnectionId(data.connection.id); setSettingsOpen(false);
      announce(`Connection saved. ${data.modelCount} models found.`);
    } catch (err) { announce(err instanceof Error ? err.message : "Could not add connection.", true); }
    finally { setSavingConnection(false); }
  }

  async function deleteConnection(id: string) {
    if (!window.confirm("Delete this connection? Chats that used it will keep their messages, but the key will be removed.")) return;
    const response = await fetch(`/api/connections/${id}`, { method: "DELETE" });
    const data = await response.json();
    if (!response.ok) { announce(data.error || "Could not delete connection.", true); return; }
    setConnections((current) => current.filter((item) => item.id !== id));
    if (connectionId === id) { setConnectionId(""); setModelId(""); }
    announce("Connection deleted.");
  }

  async function signOut() {
    const supabase = createClient(); await supabase.auth.signOut(); router.replace("/login"); router.refresh();
  }

  return (
    <main className="workspace">
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <div className="sidebar-top"><a className="brand" href="/app"><span className="brand-mark">L</span> LLM Hub</a><button className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar">×</button></div>
        <button className="button new-chat" onClick={newChat}><span>＋</span> New chat</button>
        <div className="side-label">WORKSPACE</div>
        <div className="chat-list">
          {chats.map((chat) => <button key={chat.id} className={`chat-link ${activeChat?.id === chat.id ? "active" : ""}`} onClick={() => void openChat(chat)}><span className="chat-link-icon">◌</span><span className="chat-link-title">{chat.title}</span></button>)}
          {!chats.length && <p className="side-empty">Your conversations will appear here.</p>}
        </div>
        <div className="sidebar-bottom">
          <button className="side-action" onClick={() => setSettingsOpen(true)}><span>⌘</span> LLM connections <span className="side-count">{connections.length}</span></button>
          <div className="account-row"><div className="avatar">{email.slice(0, 1).toUpperCase()}</div><div className="account-email">{email}</div><button className="icon-button" onClick={signOut} title="Sign out" aria-label="Sign out">↗</button></div>
        </div>
      </aside>
      {sidebarOpen && <button className="mobile-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <section className="main-panel">
        <header className="topbar"><div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu">☰</button><span className="breadcrumb">Workspace <span>/</span> {activeChat?.title ?? "New chat"}</span></div><button className="topbar-settings" onClick={() => setSettingsOpen(true)}> <span>＋</span> Add connection</button></header>
        <div className="conversation-area">
          {initializing ? <div className="empty-state"><div className="loading-orb" /><h2>Opening your workspace</h2><p>Getting your chats and connections ready.</p></div> : messages.length === 0 ? (
            <div className="empty-state"><div className="hero-orb"><span>✳</span></div><div className="eyebrow">ONE PLACE FOR ALL YOUR AI</div><h1>What are we thinking about?</h1><p>Pick a connection, choose a model, and start a conversation.</p><div className="suggestion-row"><button onClick={() => setDraft("Help me plan a small software project.")}>Plan a project <span>↗</span></button><button onClick={() => setDraft("Explain a difficult concept in simple terms.")}>Learn something <span>↗</span></button><button onClick={() => setDraft("Review this code and suggest improvements.")}>Review code <span>↗</span></button></div></div>
          ) : (
            <div className="messages">{messages.map((message, index) => <article className={`message ${message.role}`} key={message.id ?? `${message.role}-${index}`}><div className="message-avatar">{message.role === "user" ? "Y" : "✳"}</div><div className="message-body"><div className="message-author">{message.role === "user" ? "You" : "Assistant"}</div><div className="message-content">{message.content}</div></div></article>)}{sending && <article className="message assistant"><div className="message-avatar">✳</div><div className="message-body"><div className="message-author">Assistant</div><div className="typing"><i /><i /><i /></div></div></article>}<div ref={bottomRef} /></div>
          )}
        </div>
        <div className="composer-wrap">
          <div className="model-bar">
            <label className="model-picker"><span className="picker-dot" /><span className="picker-label">Connection</span><select value={connectionId} onChange={(e) => { setConnectionId(e.target.value); setModelId(""); }}><option value="">Choose connection</option>{connections.map((item) => <option key={item.id} value={item.id}>{item.name} · {providerNames[item.provider]}</option>)}</select></label>
            <label className="model-picker model-picker-secondary"><span className="picker-label">Model</span><select value={modelId} disabled={!connectionId || modelsBusy || !models.length} onChange={(e) => setModelId(e.target.value)}><option value="">{modelsBusy ? "Loading models…" : models.length ? "Choose model" : "No models"}</option>{models.map((model) => <option key={model} value={model}>{model}</option>)}</select></label>
            {activeConnection && <span className="provider-tag">{providerNames[activeConnection.provider]}</span>}
          </div>
          <form className="composer" onSubmit={sendMessage}><textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={handleComposerKey} placeholder={connections.length ? "Message your AI… (Enter to send, Shift + Enter for a new line)" : "Add an LLM connection to start chatting…"} rows={2} disabled={!connections.length || sending} /><div className="composer-bottom"><span className="composer-hint">AI responses can be inaccurate. Check important information.</span><button className="send-button" disabled={!draft.trim() || sending || !connectionId || !modelId} aria-label="Send message">{sending ? "…" : "↑"}</button></div></form>
          {notice && <div className={`toast ${noticeError ? "toast-error" : ""}`} role="status">{notice}<button onClick={() => setNotice("")}>×</button></div>}
        </div>
      </section>

      {settingsOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSettingsOpen(false); }}><section className="settings-modal"><div className="modal-header"><div><div className="eyebrow">SETTINGS</div><h2>LLM connections</h2><p className="muted">Connect your own provider accounts. Keys are encrypted before being stored.</p></div><button className="icon-button" onClick={() => setSettingsOpen(false)} aria-label="Close settings">×</button></div>
        <div className="connection-list">{connections.map((item) => <div className="connection-card" key={item.id}><div className="connection-symbol">{item.provider === "openai" ? "◎" : item.provider === "anthropic" ? "A" : "↗"}</div><div className="connection-meta"><strong>{item.name}</strong><span>{providerNames[item.provider]} · API key ending in {item.key_hint}</span></div><button className="danger-link" onClick={() => void deleteConnection(item.id)}>Remove</button></div>)}{!connections.length && <div className="no-connections">No connections yet. Add your first provider below.</div>}</div>
        <div className="form-divider"><span>ADD A CONNECTION</span></div>
        <form className="connection-form" onSubmit={addConnection}><label>Connection name<input required maxLength={48} value={connectionName} onChange={(e) => setConnectionName(e.target.value)} placeholder="e.g. My OpenAI" /></label><label>Provider<select value={provider} onChange={(e) => setProvider(e.target.value as Connection["provider"])}><option value="openai">OpenAI</option><option value="anthropic">Anthropic</option><option value="openrouter">OpenRouter</option></select></label><label>API key<input required type="password" autoComplete="new-password" value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder="Paste your provider API key" /></label><p className="security-note"><span>⌑</span> Your API key is sent only to this app's server, tested with the provider, and encrypted before database storage.</p><button className="button primary full" disabled={savingConnection}>{savingConnection ? "Testing and saving…" : "Test & save connection"}</button></form>
      </section></div>}
    </main>
  );
}
