-- Quero Patinar: quem criou é avisado quando a moderação apaga o pico, o grupo ou o evento.
-- Como aplicar: rode depois de 20261231000000_superadmin_e_exclusao.sql, colando no SQL Editor (uma única vez).

begin;

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('rejected', 'edited', 'deleted', 'group_event', 'nearby_event'));

-- Algo apagado: os avisos sobre ele saem; se foi a moderação (e não quem criou), quem criou recebe um aviso.
create or replace function public.delete_subject_notifications() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := to_jsonb(old);
begin
  delete from public.notifications where subject_id = old.id;

  if old.created_by is not null and public.is_admin() and (select auth.uid()) is distinct from old.created_by then
    insert into public.notifications (user_id, type, subject_kind, subject_id, subject_name, starts_at)
    values (
      old.created_by,
      'deleted',
      case tg_table_name when 'spots' then 'spot' when 'groups' then 'group' else 'event' end,
      old.id,
      coalesce(v_old ->> 'name', v_old ->> 'title'),
      (v_old ->> 'starts_at')::timestamptz
    );
  end if;

  return old;
end;
$$;

commit;
