-- =====================================================================
--  5amClub Cañadas · Paso 20: video gratis para el plan Básico en los
--  días solo fuera (28 dic, 30 dic 2026 y 1 ene 2027, ver paso 19).
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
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

notify pgrst, 'reload schema';
