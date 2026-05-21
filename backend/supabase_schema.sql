-- ============================================================
-- VitalLens — Supabase schema
-- Run this in: Supabase Dashboard → SQL Editor → New query
-- ============================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ── conversations ────────────────────────────────────────────
-- One row per chat session. Title is auto-generated from the
-- first message by the backend.
create table if not exists conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'New conversation',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Index for fast per-user queries
create index on conversations(user_id, updated_at desc);

-- ── messages ─────────────────────────────────────────────────
-- One row per chat bubble. `components` stores the rendered
-- catalog component calls as JSONB so they reload on revisit.
create table if not exists messages (
  id               uuid primary key default gen_random_uuid(),
  conversation_id  uuid not null references conversations(id) on delete cascade,
  role             text not null check (role in ('user', 'assistant')),
  content          text not null default '',
  components       jsonb not null default '[]',
  created_at       timestamptz not null default now()
);

create index on messages(conversation_id, created_at asc);

-- ── user_memory ───────────────────────────────────────────────
-- One row per user. The agent reads this at the start of every
-- turn and writes back an updated profile at the end.
-- health_profile is a flexible JSONB object — no fixed schema
-- so the agent can evolve what it tracks over time.
create table if not exists user_memory (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  health_profile jsonb not null default '{}',
  updated_at     timestamptz not null default now()
);

-- ── Row Level Security ────────────────────────────────────────
-- CRITICAL: without RLS, any authenticated user could read all rows.
-- With RLS, the database itself enforces user isolation.

alter table conversations  enable row level security;
alter table messages       enable row level security;
alter table user_memory    enable row level security;

-- conversations: users can only see/edit their own
create policy "conversations: own rows only"
  on conversations for all
  using  (user_id = auth.uid())
  with check (user_id = auth.uid());

-- messages: users can only see messages in their own conversations
create policy "messages: own conversations only"
  on messages for all
  using  (
    conversation_id in (
      select id from conversations where user_id = auth.uid()
    )
  )
  with check (
    conversation_id in (
      select id from conversations where user_id = auth.uid()
    )
  );

-- user_memory: strict — only your own row
create policy "user_memory: own row only"
  on user_memory for all
  using  (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ── Helper: auto-update updated_at on conversations ──────────
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger conversations_updated_at
  before update on conversations
  for each row execute function update_updated_at();

create trigger user_memory_updated_at
  before update on user_memory
  for each row execute function update_updated_at();

-- 1. Create a public profiles table that references auth.users
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  full_name   text,
  avatar_url  text,
  provider    text,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- Enable Row Level Security (RLS) for data privacy
alter table public.profiles enable row level security;

-- Define access policies
create policy "Profiles are viewable by anyone" 
  on public.profiles for select 
  using (true);

create policy "Users can update their own profile" 
  on public.profiles for update 
  using (auth.uid() = id);

-- 2. Create a trigger function that runs whenever a new user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url, provider)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'full_name', 
      new.raw_user_meta_data->>'name', 
      ''
    ),
    coalesce(new.raw_user_meta_data->>'avatar_url', ''),
    new.app_metadata->>'provider'
  );
  return new;
end;
$$ language plpgsql security definer;

-- 3. Bind the trigger to auth.users
create or replace trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
