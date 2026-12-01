-- 회피의 달인 · 점검 스위치 표 (한 번만 실행. 여러 번 해도 괜찮다)
create table if not exists public.app_config (
  id int primary key default 1 check (id = 1),
  maintenance boolean not null default false,
  message text,
  until timestamptz
);
insert into public.app_config (id) values (1) on conflict (id) do nothing;
alter table public.app_config enable row level security;
drop policy if exists "config: read" on public.app_config;
create policy "config: read" on public.app_config for select to anon, authenticated using (true);
revoke insert, update, delete on public.app_config from anon, authenticated;
grant select on public.app_config to anon, authenticated;

-- 지금 바로 점검 시작 (끝낼 때는 아래 '점검 끝' 줄만 따로 실행)
update public.app_config set maintenance = true, message = '서버를 새로 단장하고 있어요.
Google 로그인으로 새롭게 시작합니다!', until = null where id = 1;

-- 점검 끝:
-- update public.app_config set maintenance = false where id = 1;

select * from public.app_config;
