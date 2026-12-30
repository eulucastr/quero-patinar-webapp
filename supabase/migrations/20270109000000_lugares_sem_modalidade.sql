-- Quero Patinar: nos lugares, as modalidades passam a ser opcionais (um lugar pode não ter nenhuma marcada).
-- Perfis e eventos continuam exigindo pelo menos uma.
-- Como aplicar: rode depois de 20270108000000_atributos_dos_lugares.sql, colando no SQL Editor (uma única vez).

begin;

alter table public.spots drop constraint spots_modalities_check;
alter table public.spots alter column modalities set default '{}';

commit;
