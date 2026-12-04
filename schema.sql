-- Run this once in Supabase Dashboard -> SQL Editor.
-- API keys are encrypted by the Next.js server before these columns are written.

create table if not exists public.llm_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 48),
  provider text not null check (provider in ('openai', 'anthropic', 'openrouter')),
  encrypted_key text not null,
  key_iv text not null,
  key_tag text not null,
  key_hint text not null check (char_length(key_hint) = 4),
  created_at timestamptz not null default now()
);

create table if not exists public.chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New chat',
  connection_id uuid references public.llm_connections(id) on delete set null,
  model_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.chats(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) <= 20000),
  created_at timestamptz not null default now()
);

create index if not exists llm_connections_user_created_idx on public.llm_connections(user_id, created_at desc);
create index if not exists chats_user_updated_idx on public.chats(user_id, updated_at desc);
create index if not exists messages_chat_created_idx on public.messages(chat_id, created_at asc);

alter table public.llm_connections enable row level security;
alter table public.chats enable row level security;
alter table public.messages enable row level security;

-- Users can only access rows belonging to their account.
drop policy if exists "Users manage their own connections" on public.llm_connections;
create policy "Users manage their own connections" on public.llm_connections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage their own chats" on public.chats;
create policy "Users manage their own chats" on public.chats
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users manage messages in their own chats" on public.messages;
create policy "Users manage messages in their own chats" on public.messages
  for all using (
    auth.uid() = user_id and exists (
      select 1 from public.chats where chats.id = messages.chat_id and chats.user_id = auth.uid()
    )
  ) with check (
    auth.uid() = user_id and exists (
      select 1 from public.chats where chats.id = messages.chat_id and chats.user_id = auth.uid()
    )
  );
