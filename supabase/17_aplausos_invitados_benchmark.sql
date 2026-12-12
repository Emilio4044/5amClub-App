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
