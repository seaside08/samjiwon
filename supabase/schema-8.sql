-- 삼중일기 8차: 오늘 탭 아침 브리핑 (Claude가 아침에 써 넣는 글)
-- brief = { "<project_id>": ["단계", ...], "idea": "잡힌 프로젝트가 없는 날의 제안 글" }
-- Supabase > SQL Editor 에 붙여 넣고 Run 한 번.

alter table public.days add column if not exists brief jsonb;
