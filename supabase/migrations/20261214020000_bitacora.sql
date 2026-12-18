-- Nexum · Bitácora de auditoría
--
-- Registra quién cambió qué y cuándo en los datos administrativos. Lo hacen triggers de la base de datos, así que
-- queda registrado sin importar por dónde se hizo el cambio (la app, otra función, el panel de Supabase).
-- Solo guarda las columnas indicadas para cada tabla (nunca contenidos largos, contactos, llaves ni archivos).
-- Nadie puede editar ni borrar la bitácora: no hay permisos de escritura; solo la administración la lee.

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid references auth.users (id) on delete set null,
  actor_name text,
  actor_role text,
  action text not null check (action in ('insert', 'update', 'delete')),
  table_name text not null,
  row_id text,
  label text,
  changes jsonb not null default '{}'::jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, at desc);
create index audit_log_table_idx on public.audit_log (table_name, at desc);

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;

alter table public.audit_log enable row level security;

create policy "audit_log: lectura admin" on public.audit_log
  for select to authenticated using ((select private.is_admin()));

-- Trigger genérico. Argumentos: (1) columnas a registrar, separadas por coma; (2) columnas que forman la etiqueta.
-- - insert: guarda los valores nuevos; delete: los anteriores; update: solo lo que cambió, como {"de": …, "a": …}.
-- - Un update que no cambia ninguna columna registrada no deja huella.
-- - `unit_id` se guarda como el nombre de la unidad (Torre 1 · 101), no como uuid.
create function private.audit_row() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  tracked text[] := string_to_array(tg_argv[0], ',');
  labels text[] := string_to_array(tg_argv[1], ',');
  o jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  n jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
  base jsonb := coalesce(n, o);
  changes jsonb := '{}'::jsonb;
  col text;
  lbl text := '';
  ov jsonb;
  nv jsonb;
  uid uuid := (select auth.uid());
  aname text;
  arole text;
begin
  foreach col in array tracked loop
    ov := o -> col;
    nv := n -> col;
    if col = 'unit_id' then
      ov := to_jsonb((select btrim(u.tower || ' ' || u.number) from public.units u where u.id = (o ->> col)::uuid));
      nv := to_jsonb((select btrim(u.tower || ' ' || u.number) from public.units u where u.id = (n ->> col)::uuid));
    end if;
    if tg_op = 'INSERT' then
      if nv is not null and nv <> 'null'::jsonb then changes := changes || jsonb_build_object(col, nv); end if;
    elsif tg_op = 'DELETE' then
      if ov is not null and ov <> 'null'::jsonb then changes := changes || jsonb_build_object(col, ov); end if;
    elsif (o -> col) is distinct from (n -> col) then
      changes := changes || jsonb_build_object(col, jsonb_build_object('de', ov, 'a', nv));
    end if;
  end loop;

  if tg_op = 'UPDATE' and changes = '{}'::jsonb then return null; end if;

  foreach col in array labels loop
    lbl := lbl || coalesce(base ->> col, '') || ' ';
  end loop;

  if uid is not null then
    select p.full_name, p.role into aname, arole from public.profiles p where p.id = uid;
  end if;

  insert into public.audit_log (actor_id, actor_name, actor_role, action, table_name, row_id, label, changes)
  values (uid, aname, arole, lower(tg_op), tg_table_name, base ->> 'id', left(btrim(lbl), 200), changes);
  return null;
end;
$$;

revoke all on function private.audit_row() from public, anon, authenticated;

-- Tablas auditadas (columnas registradas · columnas de la etiqueta).
create trigger audit after insert or update or delete on public.units
  for each row execute function private.audit_row('tower,number,floor', 'tower,number');
create trigger audit after update or delete on public.profiles
  for each row execute function private.audit_row('role,unit_id', 'full_name');
create trigger audit after insert or update or delete on public.invitations
  for each row execute function private.audit_row('role,unit_id,label,expires_at,max_uses,revoked_at', 'label');
create trigger audit after insert or update or delete on public.amenities
  for each row execute function private.audit_row('name,capacity,deposit_cop,open_time,close_time,max_hours,active', 'name');
create trigger audit after insert or update or delete on public.announcements
  for each row execute function private.audit_row('title,audience,tower,pinned,draft,published_at', 'title');
create trigger audit after insert or update or delete on public.assemblies
  for each row execute function private.audit_row('title,kind,scheduled_at,location,status', 'title');
create trigger audit after insert or update or delete on public.polls
  for each row execute function private.audit_row('question,mode,status,closes_at', 'question');
create trigger audit after insert or update or delete on public.directory_entries
  for each row execute function private.audit_row('name,category,phone,schedule', 'name');
create trigger audit after insert or update or delete on public.vehicles
  for each row execute function private.audit_row('plate,kind,active,unit_id', 'plate');
create trigger audit after update or delete on public.support_tickets
  for each row execute function private.audit_row('status', 'subject');
