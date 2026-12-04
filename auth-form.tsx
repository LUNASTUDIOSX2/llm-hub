"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/app"); router.refresh();
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        if (data.session) { router.replace("/app"); router.refresh(); }
        else setNotice("Check your email for the confirmation link, then sign in.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally { setBusy(false); }
  }

  return (
    <main className="auth-page">
      <div className="auth-glow" />
      <Link href="/" className="brand auth-brand"><span className="brand-mark">L</span> LLM Hub</Link>
      <section className="auth-card">
        <div className="eyebrow">YOUR PERSONAL AI WORKSPACE</div>
        <h1>{mode === "login" ? "Welcome back" : "Create your workspace"}</h1>
        <p className="muted">{mode === "login" ? "Sign in to continue to your AI connections and chats." : "Create an account to bring your AI providers together."}</p>
        <form onSubmit={submit} className="auth-form">
          <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" /></label>
          <label>Password<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>
          {error && <div className="notice error">{error}</div>}{notice && <div className="notice success">{notice}</div>}
          <button className="button primary full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}</button>
        </form>
        <div className="auth-switch">{mode === "login" ? "New to LLM Hub?" : "Already have an account?"} <Link href={mode === "login" ? "/register" : "/login"}>{mode === "login" ? "Create an account" : "Sign in"}</Link></div>
      </section>
      <p className="auth-foot">Your keys stay encrypted on the server. Your provider usage is billed by the provider.</p>
    </main>
  );
}
