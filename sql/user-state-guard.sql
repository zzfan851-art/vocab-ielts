-- Apply only after all supported writers send x-vocab-base.
begin;
create or replace function public.vocab_require_base_version()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  base text := nullif(current_setting('request.headers', true),'')::jsonb ->> 'x-vocab-base';
begin
  if current_user in ('authenticated','anon') then
    if base is null or base = '' then
      raise exception 'VOCAB_UPGRADE_REQUIRED' using errcode='P0001';
    end if;
    if tg_op='INSERT' then
      if base <> 'new' then raise exception 'VOCAB_VERSION_CONFLICT' using errcode='40001'; end if;
    else
      if base='new' then raise exception 'VOCAB_VERSION_CONFLICT' using errcode='40001'; end if;
      if old.updated_at is distinct from base::timestamptz then
        raise exception 'VOCAB_VERSION_CONFLICT' using errcode='40001';
      end if;
      if tg_op='DELETE' then return old; end if;
    end if;
    new.updated_at := clock_timestamp();
    if tg_op='UPDATE' and new.updated_at<=old.updated_at then
      new.updated_at := old.updated_at + interval '1 microsecond';
    end if;
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
create or replace trigger vocab_require_base_version
before insert or update or delete on public.user_state
for each row execute function public.vocab_require_base_version();
commit;
