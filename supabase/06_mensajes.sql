-- =====================================================================
--  5amClub Cañadas · Paso 6: mensajes leídos / no leídos.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
alter table public.messages add column if not exists read_at timestamptz;

-- Marca como leídos los mensajes que la otra persona te mandó en esa conversación
create or replace function public.mark_messages_read(conv uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (public.is_coach() or conv = auth.uid()) then raise exception 'Sin permiso'; end if;
  update public.messages set read_at = now()
   where member_id = conv and sender_id <> auth.uid() and read_at is null;
end $$;

revoke all on function public.mark_messages_read(uuid) from public, anon;
grant execute on function public.mark_messages_read(uuid) to authenticated;
