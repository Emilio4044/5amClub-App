-- =====================================================================
--  5amClub Cañadas · Paso 12: datos para transferencia.
--  Emilio guarda su CLABE (y banco, titular, precio) en "Pagos".
--  Los miembros la ven en su Perfil y en "Hoy" cuando les toca pagar,
--  con un botón para mandar el comprobante por WhatsApp.
--  Ejecutar una vez en el SQL Editor (se puede repetir sin problema).
-- =====================================================================
alter table public.club_config add column if not exists pay_clabe  text;
alter table public.club_config add column if not exists pay_bank   text;
alter table public.club_config add column if not exists pay_holder text;
alter table public.club_config add column if not exists pay_price  numeric;
alter table public.club_config drop constraint if exists club_config_pay_clabe_check;
alter table public.club_config add constraint club_config_pay_clabe_check check (pay_clabe is null or pay_clabe ~ '^[0-9]{18}$');
