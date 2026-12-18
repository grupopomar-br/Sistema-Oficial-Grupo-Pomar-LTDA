-- Reversão MANUAL, somente se for necessário restaurar a política anterior.
-- Não remove os planos pessoais nem seus registros.
begin;
create or replace function pomar_private.owner_identity_valid() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce(auth.uid() is not null and auth.jwt()->>'aal'='aal2'
 and exists(select 1 from pomar_private.owner_registry where active and owner_id=auth.uid())
 and exists(select 1 from auth.sessions where user_id=auth.uid() and id::text=auth.jwt()->>'session_id' and (not_after is null or not_after>now()) and created_at>=now()-interval '8 hours' and created_at<=now()+interval '30 seconds'),false);
$$;
create or replace function pomar_private.is_owner() returns boolean
language sql stable security definer set search_path='' as $$
 select pomar_private.owner_identity_valid() and exists(select 1 from pomar_private.session_guard
  where owner_id=auth.uid() and session_id::text=auth.jwt()->>'session_id' and locked_at is null
  and last_activity_at>now()-interval '60 minutes');
$$;
create or replace function public.pomar_touch_session() returns text
language plpgsql security definer set search_path='' as $$
declare sid uuid; guard pomar_private.session_guard;
begin
 if not pomar_private.owner_identity_valid() then return 'denied'; end if;
 sid:=(auth.jwt()->>'session_id')::uuid;
 select * into guard from pomar_private.session_guard where session_id=sid for update;
 if not found then
  if not pomar_private.recent_mfa() then return 'needs_mfa'; end if;
  insert into pomar_private.session_guard(session_id,owner_id) values(sid,auth.uid()) on conflict do nothing;
  select * into guard from pomar_private.session_guard where session_id=sid for update;
 end if;
 if guard.owner_id<>auth.uid() or guard.locked_at is not null or guard.last_activity_at<=now()-interval '60 minutes' then return 'denied'; end if;
 update pomar_private.session_guard set last_activity_at=now() where session_id=sid;
 return 'granted';
end $$;
drop function if exists public.pomar_touch_session_v3();
commit;
