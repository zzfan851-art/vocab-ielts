-- Vocab IELTS v0.8 cloud state schema
-- Run in Supabase Dashboard -> SQL Editor.
-- Browser clients may use ONLY the anon/publishable key; never service_role.

create table if not exists public.user_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_state_payload_is_object check (jsonb_typeof(payload) = 'object')
);

alter table public.user_state enable row level security;

drop policy if exists "Users can read their own Vocab IELTS state" on public.user_state;
create policy "Users can read their own Vocab IELTS state"
  on public.user_state for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can insert their own Vocab IELTS state" on public.user_state;
create policy "Users can insert their own Vocab IELTS state"
  on public.user_state for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can update their own Vocab IELTS state" on public.user_state;
create policy "Users can update their own Vocab IELTS state"
  on public.user_state for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant select, insert, update on public.user_state to authenticated;
