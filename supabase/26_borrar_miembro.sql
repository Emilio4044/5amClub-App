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
