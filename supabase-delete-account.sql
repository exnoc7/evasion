-- 회피의 달인 · 계정 삭제 (설정 → 계정 삭제 버튼이 부르는 함수). 여러 번 실행해도 괜찮다.
-- 지우는 것: 내 Google 계정 연결, 클라우드 저장본, 랭킹에 올라간 내 기록(닉네임·점수·내공)
create or replace function public.delete_my_account()
returns boolean language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); dev text;
begin
  if uid is null then raise exception 'not logged in'; end if;
  select data ->> 'dev' into dev from public.saves where user_id = uid;
  if dev ~* '^[0-9a-f-]{36}$' then delete from public.players where device = dev::uuid; end if;
  delete from public.saves where user_id = uid;
  delete from auth.users where id = uid;
  return true;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

select 'ok' as 계정삭제_준비;
