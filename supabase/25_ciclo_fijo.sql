-- =====================================================================
--  5amClub Cañadas · Paso 25: ciclo fijo para todos.
--  Ciclo actual del club: lun 21 dic 2026 – vie 15 ene 2027 (12 clases).
--  Quien pagó tarde en este ciclo quedó con fecha más larga (p. ej. 20 ene).
--  Esto deja a todos los que ya pagaron este ciclo "pagado hasta 15 ene".
--  Quien todavía no paga (pagado hasta 18 dic) NO cambia.
--  Ejecutar una vez en el SQL Editor (repetirlo no cambia nada más).
-- =====================================================================

-- 1) Vista previa: quién cambia (solo lectura)
select p.name, m.paid_until as antes, date '2027-01-15' as despues, m.last_pay
from public.memberships m join public.profiles p on p.id = m.user_id
where m.paid_until > date '2027-01-15' and m.paid_until <= date '2027-02-11'
order by p.name;

-- 2) Ajuste
update public.memberships
set paid_until = date '2027-01-15'
where paid_until > date '2027-01-15' and paid_until <= date '2027-02-11';

-- 3) Resultado: todos los miembros y su "pagado hasta"
select p.name, m.paid_until
from public.memberships m join public.profiles p on p.id = m.user_id
where p.role = 'member'
order by m.paid_until, p.name;
