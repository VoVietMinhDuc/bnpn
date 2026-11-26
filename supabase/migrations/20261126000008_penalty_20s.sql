-- =============================================================================
-- Tăng phạt mỗi lần chọn sai từ 10s lên 20s (cả 3 game).
-- Lý do: chơi thử cho thấy nhấn bừa (spam) rẻ hơn đọc kỹ khi chỉ phạt 10s.
-- Mức phạt gom về MỘT chỗ: private.penalty_ms(). Đổi lần sau chỉ cần sửa hàm này.
-- Hai hàm dùng mức phạt được định nghĩa lại y hệt bản cũ, chỉ thay hằng số 10000.
-- ⚠️ Chạy SAU 001 và 002 (002 đã chuyển _leaderboard sang schema private).
-- Chạy lại nhiều lần vẫn an toàn (create or replace, giữ nguyên quyền đã cấp).
-- =============================================================================

create or replace function private.penalty_ms()
returns bigint language sql immutable as $$ select 20000::bigint $$;
revoke execute on function private.penalty_ms() from public, anon, authenticated;

-- Bảng xếp hạng. Luật:
--   1. Người đã về đích trước, theo rank_ms = thời gian về đích + wrong_count * penalty_ms().
--   2. Người chưa về đích: correct_count giảm dần, rồi rank_ms =
--      thời điểm đạt mốc hiện tại + wrong_count * penalty_ms().
create or replace function private._leaderboard()
returns table (
  rank          bigint,
  player_id     uuid,
  name          text,
  school        text,
  contact       text,
  stage         smallint,
  correct_count int,
  wrong_count   int,
  finished      boolean,
  elapsed_ms    bigint,
  penalty_ms    bigint,
  rank_ms       bigint
)
language sql stable security definer
set search_path = public, private
as $$
  with g as (select started_at from games where id = 1),
  s as (
    select p.id, p.name, p.school, p.contact, p.stage, p.correct_count, p.wrong_count,
           p.finished_at is not null as finished,
           _ms(g.started_at, coalesce(p.finished_at, p.last_correct_at)) as elapsed_ms,
           p.wrong_count::bigint * private.penalty_ms() as penalty_ms,
           p.joined_at
    from players p cross join g
  )
  select row_number() over w, s.id, s.name, s.school, s.contact, s.stage, s.correct_count,
         s.wrong_count, s.finished, s.elapsed_ms, s.penalty_ms,
         s.elapsed_ms + s.penalty_ms
  from s
  window w as (order by s.finished desc, s.correct_count desc,
                        (s.elapsed_ms + s.penalty_ms) asc nulls last, s.joined_at asc)
  order by 1
$$;
revoke execute on function private._leaderboard() from public, anon, authenticated;

-- Chấm 1 lần chọn.
--   Game 1: p_item_id = id segment được chạm (hoặc 'blank'), p_choice = 'tap'.
--   Game 2: p_item_id = id thẻ, p_choice = 'chuan' | 'nhieu'.
--   Game 3: p_item_id = id tình huống, p_choice = id phương án.
-- Sai => wrong_count + 1 (phạt penalty_ms() = 20s), không khóa.
create or replace function public.submit_answer(
  p_token uuid, p_item_id text, p_choice text, p_request_id uuid)
returns json
language plpgsql security definer
set search_path = public, private
as $$
declare
  v_p        players%rowtype;
  v_g        games%rowtype;
  v_key      answer_keys%rowtype;
  v_prev     jsonb;
  v_correct  boolean;
  v_required int;
  v_solved   int;
  v_advanced boolean := false;
  v_result   jsonb;
begin
  if p_token is null or p_request_id is null or p_item_id is null then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;

  -- Khóa đúng dòng của người chơi này: các request của cùng 1 người xếp hàng,
  -- người chơi khác không bị ảnh hưởng.
  select * into v_p from players where token = p_token for update;
  if not found then
    return json_build_object('ok', false, 'code', 'invalid_token');
  end if;

  -- Gửi lại (mạng rớt) => trả nguyên kết quả cũ, không chấm lần 2.
  select result into v_prev from attempts
  where request_id = p_request_id and player_id = v_p.id;
  if found then
    return v_prev::json;
  end if;

  select * into v_g from games where id = 1;
  if v_g.started_at is null or now() < v_g.started_at then
    return json_build_object('ok', false, 'code', 'not_started',
                             'server_now', now(), 'started_at', v_g.started_at);
  end if;
  if v_g.ended_at is not null then
    return json_build_object('ok', false, 'code', 'ended');
  end if;
  if v_p.finished_at is not null then
    return json_build_object('ok', false, 'code', 'finished');
  end if;

  select * into v_key from answer_keys where item_id = p_item_id;
  if not found then
    if v_p.stage = 1 then
      v_correct := false;  -- chạm vào chỗ không phải lỗi trên CV
    else
      return json_build_object('ok', false, 'code', 'invalid_item');
    end if;
  elsif v_key.stage <> v_p.stage then
    return json_build_object('ok', false, 'code', 'wrong_stage', 'stage', v_p.stage);
  elsif exists (select 1 from player_progress
                where player_id = v_p.id and item_id = p_item_id) then
    return json_build_object('ok', true, 'status', 'already_solved',
                             'stage', v_p.stage, 'correct_count', v_p.correct_count,
                             'wrong_count', v_p.wrong_count);
  else
    v_correct := (v_key.correct = coalesce(p_choice, ''));
  end if;

  if v_correct then
    insert into player_progress (player_id, item_id) values (v_p.id, p_item_id);
    v_p.correct_count   := v_p.correct_count + 1;
    v_p.last_correct_at := now();

    select count(*) into v_required from answer_keys where stage = v_p.stage;
    select count(*) into v_solved
    from player_progress pp join answer_keys k using (item_id)
    where pp.player_id = v_p.id and k.stage = v_p.stage;

    if v_solved >= v_required then
      v_p.stage  := v_p.stage + 1;
      v_advanced := true;
      if v_p.stage > 3 then
        v_p.finished_at := now();
        insert into game_events (player_id, kind, stage) values (v_p.id, 'finish', null);
      else
        insert into game_events (player_id, kind, stage) values (v_p.id, 'stage', v_p.stage);
      end if;
    end if;
  else
    v_p.wrong_count := v_p.wrong_count + 1;
  end if;

  update players
  set stage = v_p.stage,
      correct_count = v_p.correct_count,
      wrong_count = v_p.wrong_count,
      last_correct_at = v_p.last_correct_at,
      finished_at = v_p.finished_at
  where id = v_p.id;

  v_result := jsonb_build_object(
    'ok', true,
    'status', case when v_correct then 'correct' else 'wrong' end,
    'stage', v_p.stage,
    'correct_count', v_p.correct_count,
    'wrong_count', v_p.wrong_count,
    'stage_completed', v_advanced,
    'finished', v_p.finished_at is not null,
    'finish_ms', _ms(v_g.started_at, v_p.finished_at),
    'penalty_ms', v_p.wrong_count::bigint * private.penalty_ms()
  );

  insert into attempts (request_id, player_id, item_id, choice, is_correct, result)
  values (p_request_id, v_p.id, p_item_id, p_choice, v_correct, v_result);

  return v_result::json;
end
$$;
