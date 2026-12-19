-- A área pessoal só é consultada sob demanda. Não entra no snapshot operacional.
begin;
create table pomar_private.annual_plans (
 owner_id uuid not null references auth.users(id),
 year integer not null check(year between 2027 and 2100),
 revision integer not null check(revision > 0),
 document jsonb not null,
 last_command uuid not null,
 updated_at timestamptz not null default now(),
 primary key(owner_id,year),
 check(jsonb_typeof(document)='object' and document->'schema'='1'::jsonb and document->'year'=to_jsonb(year)),
 check(octet_length(document::text)<=524288)
);
alter table pomar_private.annual_plans enable row level security;
alter table pomar_private.annual_plans force row level security;
revoke all on pomar_private.annual_plans from public,anon,authenticated;
grant select on pomar_private.annual_plans to authenticated;
create policy owner_read_annual_plan on pomar_private.annual_plans for select to authenticated
 using(owner_id=(select auth.uid()) and (select pomar_private.is_owner()));

create function public.pomar_annual_plan(p_year integer) returns jsonb
language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if not pomar_private.is_owner() then raise exception using errcode='42501',message='POMAR_ACCESS';end if;
 if p_year is null or p_year not between 2027 and 2100 then raise exception using errcode='22023',message='POMAR_BAD_COMMAND';end if;
 select jsonb_build_object('revision',revision,'plan',document) into result from pomar_private.annual_plans where owner_id=auth.uid() and year=p_year;
 return result;
end $$;

-- Documentos são tipados na API; o banco protege a forma, o tamanho, o dono e a versão.
create function pomar_private.save_annual_plan(p_year integer,p_expected integer,p_command uuid,p_document jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); existing pomar_private.annual_plans; result jsonb;
begin
 if uid is null or not pomar_private.is_owner() then raise exception using errcode='42501',message='POMAR_ACCESS';end if;
 if p_year is null or p_year not between 2027 and 2100 or p_expected is null or p_expected not between 0 and 2147483646 or p_command is null
 or jsonb_typeof(p_document) is distinct from 'object' or p_document->'schema' is distinct from '1'::jsonb or p_document->'year' is distinct from to_jsonb(p_year)
 or jsonb_typeof(p_document->'goals') is distinct from 'array' or jsonb_typeof(p_document->'reviews') is distinct from 'array'
 or jsonb_typeof(p_document->'vision') is distinct from 'string' or jsonb_typeof(p_document->'scripture') is distinct from 'string' or jsonb_typeof(p_document->'prayer') is distinct from 'string'
 or octet_length(p_document::text)>524288 then raise exception using errcode='22023',message='POMAR_BAD_COMMAND';end if;
 if jsonb_array_length(p_document->'goals')>120 or jsonb_array_length(p_document->'reviews')>54 then raise exception using errcode='22023',message='POMAR_BAD_COMMAND';end if;
 -- Serializa a primeira gravação e posteriores do mesmo plano.
 perform pg_advisory_xact_lock(hashtextextended(uid::text||':'||p_year::text,0));
 select * into existing from pomar_private.annual_plans where owner_id=uid and year=p_year for update;
 if found then
  if existing.last_command=p_command then
   if existing.document is distinct from p_document or existing.revision<>p_expected+1 then raise exception using errcode='22023',message='POMAR_KEY_REUSED';end if;
   return jsonb_build_object('revision',existing.revision,'plan',existing.document);
  end if;
  if existing.revision<>p_expected then raise exception using errcode='40001',message='POMAR_CONFLICT';end if;
  update pomar_private.annual_plans set document=p_document,revision=revision+1,last_command=p_command,updated_at=now() where owner_id=uid and year=p_year returning jsonb_build_object('revision',revision,'plan',document) into result;
 else
  if p_expected<>0 then raise exception using errcode='40001',message='POMAR_CONFLICT';end if;
  insert into pomar_private.annual_plans(owner_id,year,revision,document,last_command) values(uid,p_year,1,p_document,p_command) returning jsonb_build_object('revision',revision,'plan',document) into result;
 end if;
 return result;
end $$;
create function public.pomar_save_annual_plan(p_year integer,p_expected integer,p_command uuid,p_document jsonb) returns jsonb
language sql security invoker set search_path='' as $$select pomar_private.save_annual_plan(p_year,p_expected,p_command,p_document);$$;
revoke all on function public.pomar_annual_plan(integer),public.pomar_save_annual_plan(integer,integer,uuid,jsonb),pomar_private.save_annual_plan(integer,integer,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.pomar_annual_plan(integer),public.pomar_save_annual_plan(integer,integer,uuid,jsonb),pomar_private.save_annual_plan(integer,integer,uuid,jsonb) to authenticated;
commit;
