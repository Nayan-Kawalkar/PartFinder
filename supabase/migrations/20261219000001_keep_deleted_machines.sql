-- A deleted machine is hidden instead of removed, so its old requests keep the machine's name (F3, J4).
begin;

alter table public.machines add column archived boolean not null default false;

-- The same as before, except that a hidden machine cannot be changed.
create or replace function public.save_machine(p_factory uuid, p_id uuid, p jsonb, p_parts text[])
returns uuid language plpgsql set search_path = '' as $$
declare
  v_id uuid := p_id;
begin
  if v_id is null then
    insert into public.machines (factory_id, name, model, location)
    values (p_factory, p ->> 'name', p ->> 'model', p ->> 'location')
    returning id into v_id;
  else
    update public.machines set name = p ->> 'name', model = p ->> 'model', location = p ->> 'location'
    where id = v_id and factory_id = p_factory and not archived;
    if not found then
      return null;
    end if;
    delete from public.machine_parts where machine_id = v_id;
  end if;
  insert into public.machine_parts (machine_id, part_id, position)
  select v_id, x.part, x.n - 1 from unnest(p_parts) with ordinality as x(part, n);
  return v_id;
end;
$$;

revoke execute on function public.save_machine from public, anon, authenticated;
grant execute on function public.save_machine to service_role;

commit;
