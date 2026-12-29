-- =====================================================================
--  5amClub Cañadas · base de datos (Supabase / PostgreSQL)
--  Ejecuta este archivo completo una vez en Supabase → SQL Editor → Run.
--  Antes, cambia el correo del coach en la última sección (club_config).
-- =====================================================================

-- ---------- Configuración del club ----------
create table if not exists public.club_config (
  id int primary key default 1 check (id = 1),
  coach_email text not null,
  goal int not null default 120          -- meta de clases al mes entre todos
);

-- ---------- Perfiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  phone text,
  goal text,
  level text default 'Principiante',
  role text not null default 'pending' check (role in ('pending','member','coach','rejected')),
  color text,
  hide_rank boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- Funciones de ayuda (rol del usuario actual) ----------
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('member','coach') from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.is_coach() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'coach' from public.profiles where id = auth.uid()), false)
$$;

-- Calendario: lunes, miércoles y viernes entrenamiento (cuentan en el paquete);
-- primer sábado del mes pilates y estiramiento (no cuenta en el paquete).
create or replace function public.is_pack_class(d date) returns boolean
language sql immutable as $$ select extract(isodow from d) in (1,3,5) $$;

create or replace function public.is_class_day(d date) returns boolean
language sql immutable as $$
  select public.is_pack_class(d) or (extract(isodow from d) = 6 and extract(day from d) <= 7)
$$;

-- Último día de las 3 clases de cortesía después de terminar el paquete
create or replace function public.grace_end(pu date) returns date
language plpgsql immutable as $$
declare x date := pu; n int := 0;
begin
  if pu is null then return null; end if;
  loop
    x := x + 1;
    if public.is_pack_class(x) then n := n + 1; end if;
    exit when n >= 3;
  end loop;
  return x;
end $$;

-- ---------- Alta automática al registrarse ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare colors text[] := array['#8a6f5a','#5f7a6b','#7a6a8a','#9a7b45','#5b6f86','#86605f',
                               '#6b7f4f','#7d6b58','#5f6f6f','#8b5f73','#6e7a8c','#9a6a4a'];
begin
  insert into public.profiles (id, role, color, name)
  values (
    new.id,
    case when lower(new.email) = (select lower(coach_email) from public.club_config where id = 1)
         then 'coach' else 'pending' end,
    colors[1 + floor(random() * 12)::int],
    case when lower(new.email) = (select lower(coach_email) from public.club_config where id = 1)
         then 'Emilio' else null end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un miembro no puede cambiarse el rol a sí mismo
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() es null cuando se ejecuta desde el SQL Editor (administración)
  if auth.uid() is not null and not public.is_coach() then
    new.role := old.role;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- ---------- Pagos ----------
create table if not exists public.memberships (
  user_id uuid primary key references public.profiles on delete cascade,
  paid_until date,
  last_pay date,
  method text
);

create table if not exists public.payments (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount numeric,
  method text,
  paid_at date not null default current_date,
  paid_until date,
  created_at timestamptz not null default now()
);

-- ---------- Clases: reservas, entrenamiento, resultados ----------
create table if not exists public.bookings (
  class_date date not null,
  user_id uuid not null references public.profiles on delete cascade,
  status text not null check (status in ('booked','wait')),
  checked_in boolean,                    -- null = sin pasar lista, true = llegó, false = no llegó
  created_at timestamptz not null default now(),
  primary key (class_date, user_id)
);

create table if not exists public.wods (
  class_date date primary key,
  title text,
  type text not null default 'amrap',
  cap int,
  note text,
  items jsonb not null default '[]',
  visible_at timestamptz,               -- los miembros lo ven a partir de esta hora (null = siempre)
  updated_at timestamptz not null default now()
);

create table if not exists public.results (
  id bigint generated always as identity primary key,
  class_date date not null,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  type text not null default 'amrap',
  data jsonb not null default '{}',
  stars int check (stars between 0 and 5),
  shared boolean not null default true,
  created_at timestamptz not null default now(),
  unique (class_date, user_id)
);

-- ---------- Comunidad ----------
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  text text not null check (char_length(text) <= 500),
  img text,
  pinned boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.post_likes (
  post_id bigint not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  primary key (post_id, user_id)
);

create table if not exists public.post_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  text text not null check (char_length(text) <= 300),
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  q text not null check (char_length(q) <= 300),
  a text,
  created_at timestamptz not null default now(),
  answered_at timestamptz
);

create table if not exists public.messages (
  id bigint generated always as identity primary key,
  member_id uuid not null references public.profiles on delete cascade,   -- conversación con este miembro
  sender_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(body) <= 1000),
  created_at timestamptz not null default now()
);

-- ---------- Eventos ----------
create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null,
  date date not null,
  time text,
  place text,
  descr text,
  created_at timestamptz not null default now()
);

create table if not exists public.event_going (
  event_id bigint not null references public.events on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  primary key (event_id, user_id)
);

-- ---------- Personal: progreso y cumpleaños ----------
create table if not exists public.measurements (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  date date not null,
  w numeric, f numeric, m numeric, c numeric,
  note text
);

create table if not exists public.birthdays (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  bday date not null,
  public boolean not null default false
);

-- Cumpleaños visibles para el club: solo día y mes (nunca la edad)
create or replace function public.club_birthdays()
returns table (user_id uuid, month int, day int)
language sql stable security definer set search_path = public as $$
  select b.user_id, extract(month from b.bday)::int, extract(day from b.bday)::int
  from public.birthdays b
  where public.is_member() and (b.public or public.is_coach())
$$;

-- ---------- Reservar y cancelar (reglas del club) ----------
create or replace function public.book_class(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  n int;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Las reservas para ese día ya cerraron (22:00 del día anterior)';
  end if;
  if not public.is_coach() then
    select paid_until into pu from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para reservar esta clase';
    end if;
  end if;

  select status into st from public.bookings where class_date = d and user_id = uid;
  if st is not null then return st; end if;

  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select count(*) into n from public.bookings where class_date = d and status = 'booked';
  st := case when n < 15 then 'booked' else 'wait' end;
  insert into public.bookings (class_date, user_id, status) values (d, uid, st);
  return st;
end $$;

create or replace function public.cancel_booking(d date) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st text;
begin
  select status into st from public.bookings where class_date = d and user_id = uid;
  if st is null then return; end if;
  if st = 'booked' and now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Ya no se puede cancelar (22:00 del día anterior)';
  end if;
  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  delete from public.bookings where class_date = d and user_id = uid;
  if st = 'booked' then
    update public.bookings set status = 'booked'
    where (class_date, user_id) = (
      select class_date, user_id from public.bookings
      where class_date = d and status = 'wait' order by created_at limit 1);
  end if;
end $$;

-- =====================================================================
--  Seguridad (Row Level Security): quién puede ver y cambiar qué
-- =====================================================================
alter table public.club_config   enable row level security;
alter table public.profiles      enable row level security;
alter table public.memberships   enable row level security;
alter table public.payments      enable row level security;
alter table public.bookings      enable row level security;
alter table public.wods          enable row level security;
alter table public.results       enable row level security;
alter table public.posts         enable row level security;
alter table public.post_likes    enable row level security;
alter table public.post_comments enable row level security;
alter table public.questions     enable row level security;
alter table public.messages      enable row level security;
alter table public.events        enable row level security;
alter table public.event_going   enable row level security;
alter table public.measurements  enable row level security;
alter table public.birthdays     enable row level security;

-- Config: los miembros leen la meta; el coach la cambia
create policy cfg_read on public.club_config for select using (public.is_member());
create policy cfg_coach on public.club_config for update using (public.is_coach());

-- Perfiles
create policy prof_read on public.profiles for select
  using (id = auth.uid() or public.is_coach() or (public.is_member() and role in ('member','coach')));
create policy prof_update on public.profiles for update
  using (id = auth.uid() or public.is_coach());
create policy prof_delete on public.profiles for delete using (public.is_coach());

-- Pagos: cada quien ve el suyo, el coach todos
create policy mem_read on public.memberships for select using (user_id = auth.uid() or public.is_coach());
create policy mem_coach on public.memberships for all using (public.is_coach()) with check (public.is_coach());
create policy pay_read on public.payments for select using (user_id = auth.uid() or public.is_coach());
create policy pay_coach on public.payments for all using (public.is_coach()) with check (public.is_coach());

-- Reservas: todos los miembros ven quién viene; reservar va por book_class()
create policy bk_read on public.bookings for select using (public.is_member());
create policy bk_coach on public.bookings for all using (public.is_coach()) with check (public.is_coach());

-- Entrenamiento del día
create policy wod_read on public.wods for select using (public.is_coach() or (public.is_member() and (visible_at is null or visible_at <= now())));
create policy wod_coach on public.wods for all using (public.is_coach()) with check (public.is_coach());

-- Resultados
create policy res_read on public.results for select using (public.is_member());
create policy res_ins on public.results for insert with check (public.is_member() and user_id = auth.uid());
create policy res_upd on public.results for update using (user_id = auth.uid());
create policy res_del on public.results for delete using (user_id = auth.uid() or public.is_coach());

-- Muro
create policy post_read on public.posts for select using (public.is_member());
create policy post_ins on public.posts for insert with check (public.is_member() and user_id = auth.uid());
create policy post_upd on public.posts for update using (public.is_coach());
create policy post_del on public.posts for delete using (user_id = auth.uid() or public.is_coach());

create policy like_read on public.post_likes for select using (public.is_member());
create policy like_ins on public.post_likes for insert with check (public.is_member() and user_id = auth.uid());
create policy like_del on public.post_likes for delete using (user_id = auth.uid());

create policy cm_read on public.post_comments for select using (public.is_member());
create policy cm_ins on public.post_comments for insert with check (public.is_member() and user_id = auth.uid());
create policy cm_del on public.post_comments for delete using (user_id = auth.uid() or public.is_coach());

-- Dudas
create policy q_read on public.questions for select using (public.is_member());
create policy q_ins on public.questions for insert with check (public.is_member() and user_id = auth.uid());
create policy q_upd on public.questions for update using (public.is_coach());
create policy q_del on public.questions for delete using (user_id = auth.uid() or public.is_coach());

-- Chat privado miembro ↔ coach
create policy msg_read on public.messages for select using (member_id = auth.uid() or public.is_coach());
create policy msg_ins on public.messages for insert with check (
  sender_id = auth.uid() and ((member_id = auth.uid() and public.is_member()) or public.is_coach()));

-- Eventos
create policy ev_read on public.events for select using (public.is_member());
create policy ev_coach on public.events for all using (public.is_coach()) with check (public.is_coach());
create policy go_read on public.event_going for select using (public.is_member());
create policy go_ins on public.event_going for insert with check (public.is_member() and user_id = auth.uid());
create policy go_del on public.event_going for delete using (user_id = auth.uid());

-- Progreso: solo la persona misma
create policy meas_own on public.measurements for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Cumpleaños: la fecha completa solo la ven la persona y el coach
create policy bd_read on public.birthdays for select using (user_id = auth.uid() or public.is_coach());
create policy bd_ins on public.birthdays for insert with check (user_id = auth.uid());
create policy bd_upd on public.birthdays for update using (user_id = auth.uid());

grant execute on function public.book_class(date), public.cancel_booking(date), public.club_birthdays()
  to authenticated;

-- Permisos de tablas (los proyectos nuevos no los dan solos; RLS sigue protegiendo)
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;

-- ---------- Fotos del muro (Storage) ----------
insert into storage.buckets (id, name, public) values ('fotos', 'fotos', true)
  on conflict (id) do nothing;

create policy fotos_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.is_member()
              and (storage.foldername(name))[1] = auth.uid()::text);
create policy fotos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_coach()));

-- =====================================================================
--  👉 CAMBIA AQUÍ el correo con el que Emilio entra a la app.
--     Quien se registre con este correo será el coach automáticamente.
-- =====================================================================
insert into public.club_config (id, coach_email, goal)
values (1, 'emilio88@gmx.net', 120)
on conflict (id) do update set coach_email = excluded.coach_email;

-- Si el coach ya se había registrado antes de correr este archivo:
update public.profiles set role = 'coach', name = coalesce(name, 'Emilio')
where id in (select id from auth.users
             where lower(email) = (select lower(coach_email) from public.club_config));

-- ---------- Datos del reloj (paso 9) ----------
create table if not exists public.watch_stats (
  class_date date not null,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  hr_avg int check (hr_avg between 30 and 250),
  hr_max int check (hr_max between 30 and 250),
  kcal int check (kcal between 0 and 5000),
  minutes int check (minutes between 0 and 600),
  updated_at timestamptz not null default now(),
  primary key (class_date, user_id)
);
alter table public.watch_stats enable row level security;
drop policy if exists ws_own on public.watch_stats;
create policy ws_own on public.watch_stats for all
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member());
grant select, insert, update, delete on public.watch_stats to authenticated;

-- ---------- Coach invitado (paso 10) ----------
create table if not exists public.class_coaches (
  class_date date primary key,
  name text not null check (char_length(name) between 1 and 40),
  updated_at timestamptz not null default now()
);
alter table public.class_coaches enable row level security;
drop policy if exists cc_read on public.class_coaches;
create policy cc_read on public.class_coaches for select using (public.is_member() or public.is_coach());
drop policy if exists cc_coach on public.class_coaches;
create policy cc_coach on public.class_coaches for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.class_coaches to authenticated;

-- ---------- Workout fuera con video (paso 11) ----------
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check check (status in ('booked','wait','remote'));

create or replace function public.book_remote(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if d < (now() at time zone 'America/Mexico_City')::date then raise exception 'Esa clase ya pasó'; end if;
  if not public.is_coach() then
    select paid_until into pu from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para esta clase';
    end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select status into st from public.bookings where class_date = d and user_id = uid;
  if st = 'remote' then return st; end if;
  if st is null then
    insert into public.bookings (class_date, user_id, status) values (d, uid, 'remote');
  else
    update public.bookings set status = 'remote' where class_date = d and user_id = uid;
    if st = 'booked' then
      update public.bookings set status = 'booked'
      where (class_date, user_id) = (
        select class_date, user_id from public.bookings
        where class_date = d and status = 'wait' order by created_at limit 1);
    end if;
  end if;
  return 'remote';
end $$;

create or replace function public.cancel_booking(d date) returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); st text; ci boolean;
begin
  select status, checked_in into st, ci from public.bookings where class_date = d and user_id = uid;
  if st is null then return; end if;
  if st = 'remote' then
    if ci is true then raise exception 'Emilio ya registró tu workout'; end if;
    delete from public.bookings where class_date = d and user_id = uid;
    return;
  end if;
  if st = 'booked' and now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Ya no se puede cancelar (22:00 del día anterior)';
  end if;
  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  delete from public.bookings where class_date = d and user_id = uid;
  if st = 'booked' then
    update public.bookings set status = 'booked'
    where (class_date, user_id) = (
      select class_date, user_id from public.bookings
      where class_date = d and status = 'wait' order by created_at limit 1);
  end if;
end $$;

grant execute on function public.book_remote(date), public.cancel_booking(date) to authenticated;

-- ---------- Paso 12: datos para transferencia ----------
alter table public.club_config add column if not exists pay_clabe  text;
alter table public.club_config add column if not exists pay_bank   text;
alter table public.club_config add column if not exists pay_holder text;
alter table public.club_config add column if not exists pay_price  numeric;
alter table public.club_config drop constraint if exists club_config_pay_clabe_check;
alter table public.club_config add constraint club_config_pay_clabe_check check (pay_clabe is null or pay_clabe ~ '^[0-9]{18}$');

-- ---------- Paso 13: apodo ----------
alter table public.profiles add column if not exists nickname text;
alter table public.profiles drop constraint if exists profiles_nickname_len;
alter table public.profiles add constraint profiles_nickname_len check (nickname is null or char_length(nickname) <= 30);

-- ---------- Paso 14: instrucción de resultado ----------
alter table public.wods add column if not exists score_label text;

-- ---------- Paso 15: días especiales ----------
create or replace function public.is_pack_class(d date) returns boolean
language sql immutable as $$
  select (extract(isodow from d) in (1,3,5) and d not in (date '2026-12-25'))
      or d in (date '2026-12-22')
$$;

-- ---------- Paso 16: plan Básico ----------
alter table public.memberships add column if not exists plan text not null default 'all';
alter table public.memberships drop constraint if exists memberships_plan_check;
alter table public.memberships add constraint memberships_plan_check check (plan in ('all','basic'));

-- Reservar: el plan Básico tiene 8 clases (lun/mié/vie) en las 4 semanas que terminan en paid_until
create or replace function public.book_class(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  pl text;
  n int;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Las reservas para ese día ya cerraron (22:00 del día anterior)';
  end if;
  if not public.is_coach() then
    select paid_until, plan into pu, pl from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para reservar esta clase';
    end if;
    if pl = 'basic' and not public.is_pack_class(d) then
      raise exception 'Pilates no está incluido en el plan Básico: pídeselo a Emilio ($150)';
    end if;
    if pl = 'basic' and public.is_pack_class(d) and d <= pu then
      select count(*) into n from public.bookings
       where user_id = uid and status = 'booked' and class_date between pu - 27 and pu
         and public.is_pack_class(class_date) and class_date <> d;
      if n >= 8 then raise exception 'Ya usaste tus 8 clases del plan Básico'; end if;
    end if;
  end if;

  select status into st from public.bookings where class_date = d and user_id = uid;
  if st is not null then return st; end if;

  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select count(*) into n from public.bookings where class_date = d and status = 'booked';
  st := case when n < 15 then 'booked' else 'wait' end;
  insert into public.bookings (class_date, user_id, status) values (d, uid, st);
  return st;
end $$;

-- Workout fuera (video): solo plan Todo incluido
create or replace function public.book_remote(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  pl text;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if d < (now() at time zone 'America/Mexico_City')::date then raise exception 'Esa clase ya pasó'; end if;
  if not public.is_coach() then
    select paid_until, plan into pu, pl from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para esta clase';
    end if;
    if pl = 'basic' then raise exception 'El workout en video es parte del plan Todo incluido'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select status into st from public.bookings where class_date = d and user_id = uid;
  if st = 'remote' then return st; end if;
  if st is null then
    insert into public.bookings (class_date, user_id, status) values (d, uid, 'remote');
  else
    update public.bookings set status = 'remote' where class_date = d and user_id = uid;
    if st = 'booked' then
      update public.bookings set status = 'booked'
      where (class_date, user_id) = (
        select class_date, user_id from public.bookings
        where class_date = d and status = 'wait' order by created_at limit 1);
    end if;
  end if;
  return 'remote';
end $$;

notify pgrst, 'reload schema';

-- ===== Paso 17 =====
-- =====================================================================
--  5amClub Cañadas · Paso 17: aplausos, invitados y benchmarks.
--  · Aplausos 🔥 en los resultados de los demás
--  · Invitados: el coach agrega un invitado a una clase (ocupa lugar)
--    y anota qué miembro lo invitó (1 invitación gratis por mes)
--  · Benchmark: el coach marca un workout para repetirlo cada 4 meses
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================

-- ---------- Aplausos ----------
create table if not exists public.result_kudos (
  class_date date not null,
  owner uuid not null references public.profiles on delete cascade,      -- de quién es el resultado
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,  -- quién aplaude
  created_at timestamptz not null default now(),
  primary key (class_date, owner, user_id)
);
alter table public.result_kudos enable row level security;
drop policy if exists kudos_read on public.result_kudos;
drop policy if exists kudos_ins on public.result_kudos;
drop policy if exists kudos_del on public.result_kudos;
create policy kudos_read on public.result_kudos for select using (public.is_member());
create policy kudos_ins on public.result_kudos for insert with check (public.is_member() and user_id = auth.uid() and owner <> auth.uid());
create policy kudos_del on public.result_kudos for delete using (user_id = auth.uid());

-- ---------- Invitados ----------
create table if not exists public.guests (
  id bigint generated always as identity primary key,
  class_date date not null,
  name text not null check (char_length(name) between 1 and 60),
  invited_by uuid references public.profiles on delete set null,
  created_at timestamptz not null default now()
);
alter table public.guests enable row level security;
drop policy if exists guests_read on public.guests;
drop policy if exists guests_ins on public.guests;
drop policy if exists guests_del on public.guests;
create policy guests_read on public.guests for select using (public.is_member());
create policy guests_ins on public.guests for insert with check (public.is_coach());
create policy guests_del on public.guests for delete using (public.is_coach());

-- ---------- Benchmark ----------
alter table public.wods add column if not exists benchmark boolean not null default false;

grant select, insert, update, delete on public.result_kudos, public.guests to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Reservar: los invitados también ocupan lugar (cupo 15)
create or replace function public.book_class(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  pl text;
  n int;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Las reservas para ese día ya cerraron (22:00 del día anterior)';
  end if;
  if not public.is_coach() then
    select paid_until, plan into pu, pl from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para reservar esta clase';
    end if;
    if pl = 'basic' and not public.is_pack_class(d) then
      raise exception 'Pilates no está incluido en el plan Básico: pídeselo a Emilio ($150)';
    end if;
    if pl = 'basic' and public.is_pack_class(d) and d <= pu then
      select count(*) into n from public.bookings
       where user_id = uid and status = 'booked' and class_date between pu - 27 and pu
         and public.is_pack_class(class_date) and class_date <> d;
      if n >= 8 then raise exception 'Ya usaste tus 8 clases del plan Básico'; end if;
    end if;
  end if;

  select status into st from public.bookings where class_date = d and user_id = uid;
  if st is not null then return st; end if;

  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select count(*) into n from public.bookings where class_date = d and status = 'booked';
  n := n + (select count(*) from public.guests where class_date = d);
  st := case when n < 15 then 'booked' else 'wait' end;
  insert into public.bookings (class_date, user_id, status) values (d, uid, st);
  return st;
end $$;

notify pgrst, 'reload schema';

-- ---------- Paso 18: yoga el 9 de enero ----------
create or replace function public.is_class_day(d date) returns boolean
language sql immutable as $$
  select public.is_pack_class(d)
      or (extract(isodow from d) = 6 and extract(day from d) <= 7 and d not in (date '2027-01-02'))
      or d in (date '2027-01-09')
$$;

-- ---------- Paso 19: días solo fuera ----------
create or replace function public.is_remote_only(d date) returns boolean
language sql immutable as $$
  select d in (date '2026-12-28', date '2026-12-30', date '2027-01-01')
$$;

-- Reservar: igual que en el paso 17, más el bloqueo de los días solo fuera
create or replace function public.book_class(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  pl text;
  n int;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if public.is_remote_only(d) then
    raise exception 'Ese día no hay clase presencial: toca “📹 Lo hago fuera”';
  end if;
  if now() >= ((d - 1) + time '22:00') at time zone 'America/Mexico_City' then
    raise exception 'Las reservas para ese día ya cerraron (22:00 del día anterior)';
  end if;
  if not public.is_coach() then
    select paid_until, plan into pu, pl from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para reservar esta clase';
    end if;
    if pl = 'basic' and not public.is_pack_class(d) then
      raise exception 'Pilates no está incluido en el plan Básico: pídeselo a Emilio ($150)';
    end if;
    if pl = 'basic' and public.is_pack_class(d) and d <= pu then
      select count(*) into n from public.bookings
       where user_id = uid and status = 'booked' and class_date between pu - 27 and pu
         and public.is_pack_class(class_date) and class_date <> d;
      if n >= 8 then raise exception 'Ya usaste tus 8 clases del plan Básico'; end if;
    end if;
  end if;

  select status into st from public.bookings where class_date = d and user_id = uid;
  if st is not null then return st; end if;

  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select count(*) into n from public.bookings where class_date = d and status = 'booked';
  n := n + (select count(*) from public.guests where class_date = d);
  st := case when n < 15 then 'booked' else 'wait' end;
  insert into public.bookings (class_date, user_id, status) values (d, uid, st);
  return st;
end $$;

notify pgrst, 'reload schema';

-- ---------- Paso 20: video gratis para Básico en días solo fuera ----------
-- Video fuera: el plan Básico puede usarlo gratis en los días solo fuera
create or replace function public.book_remote(d date) returns text
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  pu date;
  pl text;
  st text;
begin
  if not public.is_member() then raise exception 'Tu cuenta aún no está activa'; end if;
  if not public.is_class_day(d) then raise exception 'Ese día no hay clase'; end if;
  if d < (now() at time zone 'America/Mexico_City')::date then raise exception 'Esa clase ya pasó'; end if;
  if not public.is_coach() then
    select paid_until, plan into pu, pl from public.memberships where user_id = uid;
    if pu is null or d > public.grace_end(pu) then
      raise exception 'Necesitas pagar tu paquete con Emilio para esta clase';
    end if;
    if pl = 'basic' and not public.is_remote_only(d) then raise exception 'El workout en video es parte del plan Todo incluido'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtext('book' || d::text));
  select status into st from public.bookings where class_date = d and user_id = uid;
  if st = 'remote' then return st; end if;
  if st is null then
    insert into public.bookings (class_date, user_id, status) values (d, uid, 'remote');
  else
    update public.bookings set status = 'remote' where class_date = d and user_id = uid;
    if st = 'booked' then
      update public.bookings set status = 'booked'
      where (class_date, user_id) = (
        select class_date, user_id from public.bookings
        where class_date = d and status = 'wait' order by created_at limit 1);
    end if;
  end if;
  return 'remote';
end $$;

-- ===== Paso 21 =====
-- =====================================================================
--  5amClub Cañadas · Paso 21: confirmar que un benchmark se repitió.
--  El recordatorio (cada 4 meses) sigue visible para el coach hasta que
--  confirma "Ya lo repetimos". Solo el coach ve y cambia estos datos.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.bench_done (
  bkey text not null,                 -- título del benchmark en minúsculas
  done_on date not null,
  created_at timestamptz not null default now(),
  primary key (bkey, done_on)
);
alter table public.bench_done enable row level security;
drop policy if exists bench_coach on public.bench_done;
create policy bench_coach on public.bench_done for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.bench_done to authenticated;
notify pgrst, 'reload schema';

-- ===== Paso 22 =====
-- =====================================================================
--  5amClub Cañadas · Paso 22: fin de año.
--  Lun 28, mar 29 y mié 30 dic 2026: clase normal presencial.
--  Vie 1 ene 2027: sin clase (el martes 29 la reemplaza).
--  Ya no hay días “solo fuera”.
--  (Debe coincidir con R.EXTRA / R.OFF / R.REMOTE_ONLY en js/rules.js.)
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create or replace function public.is_pack_class(d date) returns boolean
language sql immutable as $$
  select (extract(isodow from d) in (1,3,5) and d not in (date '2026-12-25', date '2027-01-01'))
      or d in (date '2026-12-22', date '2026-12-29')
$$;

create or replace function public.is_remote_only(d date) returns boolean
language sql immutable as $$
  select false
$$;

notify pgrst, 'reload schema';

-- ===== Paso 23 =====
-- =====================================================================
--  5amClub Cañadas · Paso 23: lugar de cada clase.
--  El coach indica dónde es la clase (y opcional un link de Google Maps).
--  "sticky" = vale también para las clases siguientes hasta otro lugar.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.class_places (
  class_date date primary key,
  place text not null check (char_length(place) between 1 and 60),
  map_url text check (map_url is null or char_length(map_url) <= 300),
  sticky boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.class_places enable row level security;
drop policy if exists cp_read on public.class_places;
create policy cp_read on public.class_places for select using (public.is_member() or public.is_coach());
drop policy if exists cp_coach on public.class_places;
create policy cp_coach on public.class_places for all using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.class_places to authenticated;
notify pgrst, 'reload schema';

-- ===== Paso 24 =====
-- =====================================================================
--  5amClub Cañadas · Paso 24: carta responsiva y declaración de salud.
--  Cada miembro la llena y firma en la app (firma con el dedo).
--  Datos de salud = sensibles: solo los ve la propia persona y el coach.
--  Una carta firmada no se puede modificar; para cambiarla se firma otra.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create table if not exists public.waivers (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  version text not null,
  data jsonb not null,
  signature text not null check (char_length(signature) < 300000),
  signed_name text not null check (char_length(signed_name) between 2 and 80),
  health_consent boolean not null check (health_consent),
  image_ok boolean not null,
  has_yes boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists waivers_user on public.waivers (user_id, created_at desc);
alter table public.waivers enable row level security;
drop policy if exists wv_read on public.waivers;
drop policy if exists wv_ins on public.waivers;
drop policy if exists wv_del on public.waivers;
create policy wv_read on public.waivers for select using (user_id = auth.uid() or public.is_coach());
create policy wv_ins on public.waivers for insert with check (user_id = auth.uid() and public.is_member());
create policy wv_del on public.waivers for delete using (public.is_coach());
grant select, insert, delete on public.waivers to authenticated;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';

-- ===== 25_ciclo_fijo.sql =====
-- =====================================================================
--  5amClub Cañadas · Paso 25: ciclo fijo para todos.
--  Ciclo actual del club: lun 21 dic 2026 – vie 15 ene 2027 (12 clases).
--  Quien pagó tarde en este ciclo quedó con fecha más larga (p. ej. 20 ene).
--  Esto deja a todos los que ya pagaron este ciclo "pagado hasta 15 ene".
--  Quien todavía no paga (pagado hasta 18 dic) NO cambia.
--  Ejecutar una vez en el SQL Editor (repetirlo no cambia nada más).
-- =====================================================================

-- 1) Vista previa: quién cambia (solo lectura)
select p.name, m.paid_until as antes, date '2027-01-15' as despues, m.last_pay
from public.memberships m join public.profiles p on p.id = m.user_id
where m.paid_until > date '2027-01-15' and m.paid_until <= date '2027-02-11'
order by p.name;

-- 2) Ajuste
update public.memberships
set paid_until = date '2027-01-15'
where paid_until > date '2027-01-15' and paid_until <= date '2027-02-11';

-- 3) Resultado: todos los miembros y su "pagado hasta"
select p.name, m.paid_until
from public.memberships m join public.profiles p on p.id = m.user_id
where p.role = 'member'
order by m.paid_until, p.name;

-- ===== 26_borrar_miembro.sql =====
-- =====================================================================
--  5amClub Cañadas · Paso 26: el coach puede eliminar a un miembro.
--  Borra la cuenta y TODOS sus datos (reservas, resultados, carta,
--  mensajes, pagos...). No se puede deshacer.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create or replace function public.coach_delete_member(target uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_coach() then raise exception 'Solo el coach puede eliminar miembros'; end if;
  if target = auth.uid() then raise exception 'No puedes eliminar tu propia cuenta'; end if;
  if exists (select 1 from public.profiles where id = target and role = 'coach') then
    raise exception 'No se puede eliminar a otro coach';
  end if;
  delete from auth.users where id = target;
  if not found then raise exception 'Usuario no encontrado'; end if;
end $$;

revoke all on function public.coach_delete_member(uuid) from public, anon;
grant execute on function public.coach_delete_member(uuid) to authenticated;
notify pgrst, 'reload schema';
