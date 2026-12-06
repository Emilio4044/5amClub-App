-- =====================================================================
--  5amClub Cañadas · Paso 7: el coach puede anotar el cumpleaños de un miembro.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
drop policy if exists bd_coach on public.birthdays;
create policy bd_coach on public.birthdays for all
  using (public.is_coach()) with check (public.is_coach());
grant select, insert, update, delete on public.birthdays to authenticated;
