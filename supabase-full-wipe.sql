-- 회피의 달인 · 전체 초기화 (2026-12-01, Google 로그인 정식 시작)
-- Supabase SQL Editor에 통째로 붙여넣고 Run.
-- 지우는 것: 모든 랭킹(점수·내공·닉네임), 모든 클라우드 저장, 모든 계정(아이디 계정 + 테스트로 만든 Google 계정)
-- 되돌릴 수 없어요.

delete from public.saves;
delete from public.players;
do $$ begin
  if to_regclass('public.season_scores') is not null then execute 'delete from public.season_scores'; end if;
end $$;
delete from auth.users;

-- 확인: 셋 다 0이면 완료
select (select count(*) from public.players) as 랭킹,
       (select count(*) from public.saves)   as 저장,
       (select count(*) from auth.users)     as 계정;
