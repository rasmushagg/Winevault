-- WineVault – databas för etapp 2
-- Kör hela filen en gång i Supabase: SQL Editor › New query › klistra in › Run.
-- Filen går att köra om: den skapar bara det som saknas.

create extension if not exists pgcrypto;

-- =========================================================
-- Profiler, hushåll och medlemskap
-- =========================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null default '',
  is_app_admin boolean not null default false,
  must_change_pw boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','member','reader')),
  can_layout boolean not null default false,
  primary key (household_id, user_id)
);

-- =========================================================
-- Förvaring: plats › sektion › ställ
-- =========================================================
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  edit_lock_user uuid,
  edit_lock_until timestamptz,
  unique (id, household_id)
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  place_id uuid not null,
  name text not null,
  wall text not null default 'right' check (wall in ('left','back','right','free')),
  sort int not null default 0,
  unique (id, household_id),
  foreign key (place_id, household_id) references public.places(id, household_id) on delete cascade
);

create table if not exists public.racks (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  section_id uuid not null,
  name text not null default '',
  kind text not null default 'grid' check (kind in ('grid','free')),
  x int not null default 3 check (x between 1 and 20),
  y int not null default 3 check (y between 1 and 20),
  cap int not null default 6 check (cap between 1 and 200),
  sort int not null default 0,
  unique (id, household_id),
  foreign key (section_id, household_id) references public.sections(id, household_id) on delete cascade
);

-- =========================================================
-- Viner, flaskor, historik
-- =========================================================
create table if not exists public.wines (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ean text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, household_id)
);
create index if not exists wines_ean on public.wines (household_id, ean);

create table if not exists public.bottles (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  wine_id uuid not null,
  rack_id uuid references public.racks(id) on delete set null,
  r int,
  c int,
  updated_at timestamptz not null default now(),
  foreign key (wine_id, household_id) references public.wines(id, household_id) on delete cascade
);
-- En plats i ett rutnät rymmer en flaska. Den som sparar först får platsen.
create unique index if not exists bottles_slot on public.bottles (rack_id, r, c) where rack_id is not null and r is not null;

create table if not exists public.history (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  wine_id uuid not null,
  date date not null default current_date,
  ratings jsonb not null default '{}'::jsonb,
  occasion text not null default '',
  food text not null default '',
  note text not null default '',
  price numeric,
  snooze boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  foreign key (wine_id, household_id) references public.wines(id, household_id) on delete cascade
);

create table if not exists public.buy_again (
  household_id uuid not null,
  wine_id uuid not null,
  primary key (household_id, wine_id),
  foreign key (wine_id, household_id) references public.wines(id, household_id) on delete cascade
);

create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null default '{}'::jsonb
);

-- Gemensam vindata från Systembolaget (etapp 3), delas mellan alla hushåll.
create table if not exists public.wine_cache (
  ean text primary key,
  artnr text,
  data jsonb not null,
  fetched_at timestamptz not null default now()
);

-- =========================================================
-- Hjälpfunktioner för åtkomst
-- =========================================================
create or replace function public.is_app_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_app_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where household_id = h and user_id = auth.uid())
$$;

create or replace function public.can_write(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where household_id = h and user_id = auth.uid() and role in ('owner','member'))
$$;

create or replace function public.can_layout(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.memberships where household_id = h and user_id = auth.uid() and (role = 'owner' or (role = 'member' and can_layout)))
$$;

create or replace function public.shares_household(other uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships a join public.memberships b on a.household_id = b.household_id
    where a.user_id = auth.uid() and b.user_id = other)
$$;

-- Ny användare i Authentication › Users ger automatiskt en profil.
-- Användarnamnet tas från e-postens första del (anna@winevault.app → anna).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, display_name)
  values (new.id,
          lower(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1))),
          coalesce(new.raw_user_meta_data->>'display_name', initcap(split_part(new.email, '@', 1))))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bara appens admin får ändra admin-flaggan.
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- SQL Editor / server
  if new.is_app_admin is distinct from old.is_app_admin and not public.is_app_admin() then
    raise exception 'not_allowed';
  end if;
  if new.username is distinct from old.username and not public.is_app_admin() then
    raise exception 'not_allowed';
  end if;
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- Flaskor: håll dig inom stället och dess kapacitet.
create or replace function public.check_bottle_slot() returns trigger
language plpgsql security definer set search_path = public as $$
declare rk public.racks; n int;
begin
  new.updated_at := now();
  if new.rack_id is null then new.r := null; new.c := null; return new; end if;
  select * into rk from public.racks where id = new.rack_id;
  if rk.household_id <> new.household_id then raise exception 'wrong_household'; end if;
  if rk.kind = 'free' then
    new.r := null; new.c := null;
    select count(*) into n from public.bottles where rack_id = new.rack_id and id <> new.id;
    if n >= rk.cap then raise exception 'rack_full'; end if;
  else
    if new.r is null or new.c is null or new.r < 0 or new.c < 0 or new.r >= rk.y or new.c >= rk.x then
      raise exception 'slot_outside';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists check_bottle_slot on public.bottles;
create trigger check_bottle_slot before insert or update on public.bottles
  for each row execute function public.check_bottle_slot();

-- Redigeringsläge: en person åt gången per förvaringsplats (lås i 2 minuter, förnyas).
create or replace function public.acquire_edit_lock(p uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  update public.places set edit_lock_user = auth.uid(), edit_lock_until = now() + interval '2 minutes'
   where id = p and public.can_layout(household_id)
     and (edit_lock_user is null or edit_lock_user = auth.uid() or edit_lock_until < now())
  returning true into ok;
  return coalesce(ok, false);
end $$;

create or replace function public.release_edit_lock(p uuid) returns void
language sql security definer set search_path = public as $$
  update public.places set edit_lock_user = null, edit_lock_until = null where id = p and edit_lock_user = auth.uid()
$$;

-- =========================================================
-- Åtkomstregler (RLS)
-- =========================================================
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.memberships enable row level security;
alter table public.places enable row level security;
alter table public.sections enable row level security;
alter table public.racks enable row level security;
alter table public.wines enable row level security;
alter table public.bottles enable row level security;
alter table public.history enable row level security;
alter table public.buy_again enable row level security;
alter table public.user_settings enable row level security;
alter table public.wine_cache enable row level security;

do $$
declare t text;
begin
  -- ta bort gamla regler så att filen kan köras om
  for t in select policyname || ' on public.' || tablename from pg_policies where schemaname = 'public' and policyname like 'wv_%' loop
    execute 'drop policy ' || t;
  end loop;
end $$;

-- profiler
create policy wv_profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_household(id) or public.is_app_admin());
create policy wv_profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_app_admin()) with check (id = auth.uid() or public.is_app_admin());

-- hushåll och medlemskap: bara appens admin skapar och ändrar
create policy wv_households_read on public.households for select to authenticated
  using (public.is_member(id) or public.is_app_admin());
create policy wv_households_admin on public.households for all to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());
create policy wv_memberships_read on public.memberships for select to authenticated
  using (public.is_member(household_id) or public.is_app_admin());
create policy wv_memberships_admin on public.memberships for all to authenticated
  using (public.is_app_admin()) with check (public.is_app_admin());

-- förvaringen: alla medlemmar läser, ägare (och medlem med layouträtt) ändrar
create policy wv_places_read on public.places for select to authenticated using (public.is_member(household_id));
create policy wv_places_write on public.places for all to authenticated using (public.can_layout(household_id)) with check (public.can_layout(household_id));
create policy wv_sections_read on public.sections for select to authenticated using (public.is_member(household_id));
create policy wv_sections_write on public.sections for all to authenticated using (public.can_layout(household_id)) with check (public.can_layout(household_id));
create policy wv_racks_read on public.racks for select to authenticated using (public.is_member(household_id));
create policy wv_racks_write on public.racks for all to authenticated using (public.can_layout(household_id)) with check (public.can_layout(household_id));

-- viner, flaskor, historik: alla medlemmar läser, ägare och medlemmar skriver
create policy wv_wines_read on public.wines for select to authenticated using (public.is_member(household_id));
create policy wv_wines_write on public.wines for all to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id));
create policy wv_bottles_read on public.bottles for select to authenticated using (public.is_member(household_id));
create policy wv_bottles_write on public.bottles for all to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id));
create policy wv_history_read on public.history for select to authenticated using (public.is_member(household_id));
create policy wv_history_write on public.history for all to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id));
create policy wv_buy_read on public.buy_again for select to authenticated using (public.is_member(household_id));
create policy wv_buy_write on public.buy_again for all to authenticated using (public.can_write(household_id)) with check (public.can_write(household_id));

-- egna inställningar
create policy wv_settings_own on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- gemensam vincache
create policy wv_cache_read on public.wine_cache for select to authenticated using (true);
create policy wv_cache_write on public.wine_cache for insert to authenticated with check (true);
create policy wv_cache_update on public.wine_cache for update to authenticated using (true) with check (true);

-- =========================================================
-- Etikettbilder: privat lagring, en mapp per hushåll
-- =========================================================
insert into storage.buckets (id, name, public) values ('labels', 'labels', false)
  on conflict (id) do nothing;

drop policy if exists wv_labels_read on storage.objects;
drop policy if exists wv_labels_write on storage.objects;
drop policy if exists wv_labels_update on storage.objects;
drop policy if exists wv_labels_delete on storage.objects;
create policy wv_labels_read on storage.objects for select to authenticated
  using (bucket_id = 'labels' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy wv_labels_write on storage.objects for insert to authenticated
  with check (bucket_id = 'labels' and public.can_write(((storage.foldername(name))[1])::uuid));
create policy wv_labels_update on storage.objects for update to authenticated
  using (bucket_id = 'labels' and public.can_write(((storage.foldername(name))[1])::uuid));
create policy wv_labels_delete on storage.objects for delete to authenticated
  using (bucket_id = 'labels' and public.can_write(((storage.foldername(name))[1])::uuid));

-- =========================================================
-- Realtid: ändringar syns direkt i andra mobiler
-- =========================================================
do $$
declare t text;
begin
  foreach t in array array['places','sections','racks','wines','bottles','history','buy_again','memberships'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- =========================================================
-- Rättigheter för inloggade användare (raderna ovan bestämmer vad var och en får se)
-- =========================================================
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant execute on all functions in schema public to service_role;

-- =========================================================
-- Gör dig själv till admin (kör efter att du skapat ditt konto)
-- Byt 'rasmus' mot ditt användarnamn:
-- update public.profiles set is_app_admin = true, must_change_pw = false where username = 'rasmus';
-- =========================================================

-- Etapp 3.6: gemensam ordlista för etikettläsningen, delas mellan alla användare.
-- Bara serverfunktionen läser och skriver (inga regler för appen direkt).
create table if not exists public.ocr_dict (
  word text primary key,
  fix text,
  updated_at timestamptz not null default now()
);
alter table public.ocr_dict enable row level security;
grant all on public.ocr_dict to service_role;

-- Håll projektet vaket: anropas var tredje dag av GitHub (.github/workflows/keepalive.yml).
create or replace function public.keepalive() returns timestamptz
language sql stable as $$ select now() $$;
grant execute on function public.keepalive() to anon, authenticated;

-- =========================================================
-- Säkerhetskopior i molnet: en kopia per hushåll och dag, sparas i 30 dagar.
-- =========================================================
create table if not exists public.backups (
  household_id uuid not null references public.households(id) on delete cascade,
  day date not null,
  hash text,
  counts jsonb,
  made_by text,
  data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (household_id, day)
);
alter table public.backups enable row level security;
grant select, insert, update on public.backups to authenticated;
drop policy if exists wv_backups_read on public.backups;
create policy wv_backups_read on public.backups for select to authenticated using (public.is_member(household_id));
drop policy if exists wv_backups_insert on public.backups;
create policy wv_backups_insert on public.backups for insert to authenticated with check (public.is_member(household_id));
drop policy if exists wv_backups_update on public.backups;
create policy wv_backups_update on public.backups for update to authenticated using (public.is_member(household_id)) with check (public.is_member(household_id));
create or replace function public.backups_prune() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.backups where household_id = new.household_id and day < new.day - 30;
  return new;
end $$;
drop trigger if exists backups_prune on public.backups;
create trigger backups_prune after insert on public.backups
  for each row execute function public.backups_prune();
