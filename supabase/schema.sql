-- DawaBol medicine database. Run in the Supabase SQL editor, then run seed.sql.
create table if not exists public.medicines (
  id text primary key,
  brand text not null,
  aliases text[] not null default '{}',
  salt text not null,
  strength text,
  category text not null,
  use jsonb not null,
  food_timing text not null,
  food_timing_text jsonb not null,
  drowsy boolean not null default false,
  common_side_effects jsonb not null,
  warning jsonb not null,
  default_reminder jsonb not null,
  updated_at timestamptz default now()
);

create index if not exists medicines_brand_lower_idx
  on public.medicines (lower(brand));

alter table public.medicines enable row level security;

drop policy if exists "anon can read medicines" on public.medicines;
create policy "anon can read medicines"
  on public.medicines
  for select
  to anon
  using (true);
