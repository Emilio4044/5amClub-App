-- =====================================================================
--  5amClub Cañadas · Paso 16: plan Básico.
--  Todo incluido (12 clases, pilates, eventos, video) o Básico
--  (8 clases en las 4 semanas del paquete, sin video).
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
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
