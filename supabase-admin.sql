-- 회피의 달인 · 관리자 (점검 중에도 들어갈 수 있는 계정)
-- 명단은 서버에만 있고 아무도 읽을 수 없다. 게임은 "내가 관리자인가?"만 물어볼 수 있다.
create table if not exists public.admins (email text primary key);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.am_i_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.am_i_admin() from public, anon;
grant execute on function public.am_i_admin() to authenticated;

-- 관리자 이메일 넣기 (여기 한 줄만 고쳐서 쓰면 된다)
insert into public.admins (email) values ('여기에_이메일') on conflict do nothing;

select * from public.admins;
