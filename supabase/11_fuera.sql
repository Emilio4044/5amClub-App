-- =====================================================================
--  5amClub Cañadas · Paso 11: hacer el workout fuera (con video).
--  El miembro reserva "fuera": no ocupa lugar en la clase (cupo de 15),
--  manda su video a Emilio y Emilio marca "Llegó" como siempre:
--  mismos puntos y la racha sigue.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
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
