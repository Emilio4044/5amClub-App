-- =====================================================================
--  5amClub Cañadas · Paso 19: días solo fuera.
--  Lun 28 dic, mié 30 dic 2026 y vie 1 ene 2027: no hay clase presencial,
--  solo “📹 Lo hago fuera” (workout + video). No se puede reservar lugar.
--  (Debe coincidir con R.REMOTE_ONLY en js/rules.js.)
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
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
