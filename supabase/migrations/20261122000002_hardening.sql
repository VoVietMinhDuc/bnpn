-- =============================================================================
-- Gia cố theo supabase-postgres-best-practices:
--   1. Index cho cột khóa ngoại chưa có index (join + ON DELETE CASCADE).
--   2. Chuyển helper nội bộ sang schema `private` (không lộ qua Data API).
-- =============================================================================

-- 1. Index khóa ngoại -----------------------------------------------------------
create index if not exists player_progress_item_idx on public.player_progress (item_id);
create index if not exists game_events_player_idx   on public.game_events (player_id);

-- 2. Helper sang schema private --------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter function public._ms(timestamptz, timestamptz) set schema private;
alter function public._check_host(text)             set schema private;
alter function public._leaderboard()                set schema private;
alter function public._game_json()                  set schema private;

-- Hàm gọi helper không ghi tên schema => cần thấy cả public lẫn private.
alter function private._leaderboard()                              set search_path = public, private;
alter function public.get_my_state(uuid)                           set search_path = public, private;
alter function public.submit_answer(uuid, text, text, uuid)        set search_path = public, private;
alter function public.start_game(text, int)                        set search_path = public, private;
alter function public.end_game(text)                               set search_path = public, private;
alter function public.reset_game(text, text)                       set search_path = public, private;
alter function public.get_host_dashboard(text, bigint)             set search_path = public, private;
alter function public.get_final_results(text)                      set search_path = public, private;

-- Helper vẫn khóa hoàn toàn với client.
revoke execute on all functions in schema private from public, anon, authenticated;
