-- =====================================================================
--  5amClub Cañadas · Paso 2: el coach puede poner una contraseña nueva
--  a un miembro que la olvidó. Ejecutar una vez en el SQL Editor.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

create or replace function public.coach_set_password(target uuid, new_password text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_coach() then raise exception 'Solo el coach puede cambiar contraseñas'; end if;
  if char_length(new_password) < 6 then raise exception 'Mínimo 6 caracteres'; end if;
  if exists (select 1 from public.profiles where id = target and role = 'coach') and target <> auth.uid() then
    raise exception 'No se puede cambiar la contraseña de otro coach';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = target;
  if not found then raise exception 'Usuario no encontrado'; end if;
end $$;

revoke all on function public.coach_set_password(uuid, text) from public, anon;
grant execute on function public.coach_set_password(uuid, text) to authenticated;
