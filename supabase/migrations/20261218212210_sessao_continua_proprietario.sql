-- Preferência expressa do proprietário: login por senha, sem relógio de inatividade
-- ou limite absoluto da Central. A sessão do Auth, revogação e MFA financeiro permanecem.
begin;
create or replace function pomar_private.owner_identity_valid() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid() is not null and auth.jwt()->>'aal' in ('aal1','aal2')
 and exists(select 1 from pomar_private.owner_registry where active and owner_id=auth.uid())
 and exists(select 1 from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now()) and created_at<=now()+interval '30 seconds'),false);
$$;
create or replace function pomar_private.is_owner() returns boolean
language sql stable security definer set search_path='' as $$
 select pomar_private.owner_identity_valid() and exists(select 1 from pomar_private.session_guard
 where owner_id=auth.uid() and session_id::text=auth.jwt()->>'session_id' and locked_at is null);
$$;
-- Mantém o comportamento de resposta das RPCs anteriores; a nova aplicação usa v3.
create or replace function public.pomar_touch_session() returns text
language plpgsql security definer set search_path='' as $$
declare sid uuid; guard pomar_private.session_guard;
begin
 if not pomar_private.owner_identity_valid() then return 'denied';end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 insert into pomar_private.session_guard(session_id,owner_id) values(sid,auth.uid()) on conflict do nothing;
 select * into guard from pomar_private.session_guard where session_id=sid for update;
 if not found or guard.owner_id<>auth.uid() or guard.locked_at is not null then return 'denied';end if;
 -- A data serve ao histórico da sessão, nunca para deslogar por inatividade.
 update pomar_private.session_guard set last_activity_at=now() where session_id=sid and last_activity_at<now()-interval '1 minute';
 return 'granted';
end $$;
create function public.pomar_touch_session_v3() returns jsonb
language sql security invoker set search_path='' as $$
 select jsonb_build_object('status',public.pomar_touch_session(), 'policy',jsonb_build_object('idleTimeoutMs',null,'sensitiveMfaSeconds',1800));
$$;
revoke all on function public.pomar_touch_session_v3() from public,anon,authenticated;
grant execute on function public.pomar_touch_session_v3() to authenticated;
commit;
