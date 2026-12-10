-- 客户端事件上报限流：同一设备 1 分钟内最多 10 条，超过直接拒收
create or replace function public.client_events_rate_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare recent integer;
begin
  select count(*) into recent
    from public.client_events
   where device_id = new.device_id
     and created_at > now() - interval '1 minute';
  if recent >= 10 then
    raise exception 'client_events rate limited';
  end if;
  return new;
end;
$$;

drop trigger if exists client_events_rate_limit on public.client_events;
create trigger client_events_rate_limit
before insert on public.client_events
for each row execute function public.client_events_rate_limit();
