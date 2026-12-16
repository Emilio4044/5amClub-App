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
