-- 회피의 달인 랭킹 초기화 (2026-12-01 정규 시즌 시작에도 사용)
-- Supabase SQL Editor에 통째로 붙여넣고 Run.
-- 모든 사람의 최고 기록을 '점수 없음'(0)으로 되돌린다. 랭킹 이름은 그대로 남는다.
update public.players
   set best = 0, best_time = 0, best_skill = null, best_passive = null, updated_at = now();

-- 확인: 0이 나오면 초기화 완료
select count(*) as 남은_기록 from public.players where best > 0;
