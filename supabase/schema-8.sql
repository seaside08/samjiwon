-- 삼중일기 8차: 오늘 탭 아침 브리핑 (Claude가 아침에 써 넣는 글)
-- brief = { "note": "Claude가 구어체로 쓰는 방향 제안 2~3문장", "todo": ["제안 할 일", ...] }  (todo는 앱에서 눌러야 할 일로 들어감)
-- Supabase > SQL Editor 에 붙여 넣고 Run 한 번.

alter table public.days add column if not exists brief jsonb;
