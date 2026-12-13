-- =====================================================================
--  5amClub Cañadas · Paso 18: sábado extra de yoga.
--  Sábado 9 ene 2027 = yoga (además del pilates del primer sábado).
--  No cuenta en el paquete ni en la racha; en el plan Básico es extra.
--  (Debe coincidir con R.YOGA en js/rules.js.)
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
create or replace function public.is_class_day(d date) returns boolean
language sql immutable as $$
  select public.is_pack_class(d)
      or (extract(isodow from d) = 6 and extract(day from d) <= 7)
      or d in (date '2027-01-09')
$$;
