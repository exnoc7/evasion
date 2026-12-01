-- 회피의 달인 · 한 계정 한 기기 (같은 계정으로 새로 접속하면 예전 기기는 튕긴다). 여러 번 실행해도 괜찮다.
create table if not exists public.sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  sid text not null,
  updated_at timestamptz not null default now()
);
alter table public.sessions enable row level security;
revoke all on public.sessions from anon, authenticated;

-- 이 기기가 지금 이 계정의 주인이라고 등록
create or replace function public.claim_session(p_sid text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return false; end if;
  insert into sessions (user_id, sid, updated_at) values (auth.uid(), p_sid, now())
    on conflict (user_id) do update set sid = excluded.sid, updated_at = now();
  return true;
end $$;

-- 아직 이 기기가 주인인지 확인
create or replace function public.session_ok(p_sid text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select sid = p_sid from sessions where user_id = auth.uid()), true);
$$;

revoke all on function public.claim_session(text) from public, anon;
revoke all on function public.session_ok(text) from public, anon;
grant execute on function public.claim_session(text) to authenticated;
grant execute on function public.session_ok(text) to authenticated;

select 'ok' as 세션_준비;
