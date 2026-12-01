-- 회피의 달인 계정 저장 (로그인하면 진행 상황을 서버에 저장하고, 다시 깔아도 이어하기)
-- Supabase SQL Editor에 통째로 붙여넣고 Run. 여러 번 실행해도 괜찮다.
--
-- 꼭 함께 할 설정: Authentication → Sign In / Providers → Email 에서 "Confirm email"을 끈다.
-- (아이디로 가입하므로 실제 이메일이 없다. 켜져 있으면 가입해도 로그인이 안 된다)

create table if not exists public.saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  device uuid,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

-- 자기 저장본만 읽고 쓸 수 있다
drop policy if exists "saves: read own" on public.saves;
drop policy if exists "saves: insert own" on public.saves;
drop policy if exists "saves: update own" on public.saves;
create policy "saves: read own" on public.saves for select to authenticated using (auth.uid() = user_id);
create policy "saves: insert own" on public.saves for insert to authenticated with check (auth.uid() = user_id);
create policy "saves: update own" on public.saves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

revoke all on public.saves from anon;
grant select, insert, update on public.saves to authenticated;

-- 확인: 가입한 사람 수
select count(*) as 저장된_계정 from public.saves;
