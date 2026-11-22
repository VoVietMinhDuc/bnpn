-- =============================================================================
-- ĐO ĐỎ "ĐỌ" NHÁP – schema + RPC
--
-- Nguyên tắc:
--   * Client (anon) KHÔNG đọc/ghi trực tiếp bảng nào. Mọi thứ đi qua RPC
--     security definer bên dưới.
--   * Đáp án nằm trong answer_keys, không bao giờ trả về client.
--   * Đồng hồ chuẩn = now() của DB.
--   * submit_answer chỉ khóa (FOR UPDATE) đúng 1 dòng của người chơi đó,
--     không cập nhật dòng dùng chung nào => không tranh chấp khóa giữa người chơi.
--   * Không dùng Realtime / Postgres Changes.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Bảng
-- ---------------------------------------------------------------------------

-- Chỉ có 1 lượt thi (singleton id = 1).
create table public.games (
  id          smallint primary key default 1 check (id = 1),
  status      text not null default 'lobby' check (status in ('lobby', 'running', 'ended')),
  started_at  timestamptz,
  ended_at    timestamptz,
  updated_at  timestamptz not null default now()
);
insert into public.games (id) values (1);

-- Cấu hình bí mật (hash host key).
create table public.app_config (
  key   text primary key,
  value text not null
);

-- Nội dung đề công khai (KHÔNG chứa đáp án): game1, game2, game3, messages.
create table public.content (
  key  text primary key,
  data jsonb not null
);

-- Đáp án. stage 1: correct = 'tap' (segment là lỗi CV). stage 2: 'chuan'|'nhieu'.
-- stage 3: id phương án đúng.
create table public.answer_keys (
  item_id text primary key,
  stage   smallint not null check (stage between 1 and 3),
  correct text not null
);
create index answer_keys_stage_idx on public.answer_keys (stage);

create table public.players (
  id              uuid primary key default gen_random_uuid(),
  token           uuid not null unique default gen_random_uuid(),
  name            text not null,
  school          text not null,
  contact         text not null,
  contact_norm    text not null unique,
  stage           smallint not null default 1,  -- 1..3, 4 = đã về đích
  correct_count   int not null default 0,
  wrong_count     int not null default 0,
  last_correct_at timestamptz,
  finished_at     timestamptz,
  joined_at       timestamptz not null default now()
);

create table public.player_progress (
  player_id uuid not null references public.players (id) on delete cascade,
  item_id   text not null references public.answer_keys (item_id) on delete cascade,
  solved_at timestamptz not null default now(),
  primary key (player_id, item_id)
);

-- Log mọi lần chấm + chống chấm trùng khi client gửi lại (request_id).
create table public.attempts (
  request_id uuid primary key,
  player_id  uuid not null references public.players (id) on delete cascade,
  item_id    text not null,
  choice     text,
  is_correct boolean not null,
  result     jsonb not null,
  created_at timestamptz not null default now()
);
create index attempts_player_idx on public.attempts (player_id);

-- Mốc cho feed trên màn hình Host ("X vừa sang Game 3", "X vừa về đích").
create table public.game_events (
  id         bigserial primary key,
  player_id  uuid not null references public.players (id) on delete cascade,
  kind       text not null check (kind in ('stage', 'finish')),
  stage      smallint,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Khóa truy cập trực tiếp: RLS bật, không có policy, thu hồi mọi quyền.
-- ---------------------------------------------------------------------------
alter table public.games           enable row level security;
alter table public.app_config      enable row level security;
alter table public.content         enable row level security;
alter table public.answer_keys     enable row level security;
alter table public.players         enable row level security;
alter table public.player_progress enable row level security;
alter table public.attempts        enable row level security;
alter table public.game_events     enable row level security;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helper nội bộ (không cấp quyền cho anon)
-- ---------------------------------------------------------------------------

create function public._ms(p_from timestamptz, p_to timestamptz)
returns bigint
language sql immutable
as $$
  select case when p_from is null or p_to is null then null
              else round(extract(epoch from (p_to - p_from)) * 1000)::bigint end
$$;

create function public._check_host(p_key text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from app_config
    where key = 'host_key_sha256'
      and value = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
  )
$$;

-- Bảng xếp hạng. Luật:
--   1. Người đã về đích trước, theo rank_ms = thời gian về đích + wrong_count * 10s.
--   2. Người chưa về đích: correct_count giảm dần, rồi rank_ms =
--      thời điểm đạt mốc hiện tại + wrong_count * 10s.
create function public._leaderboard()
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
set search_path = public
as $$
  with g as (select started_at from games where id = 1),
  s as (
    select p.id, p.name, p.school, p.contact, p.stage, p.correct_count, p.wrong_count,
           p.finished_at is not null as finished,
           _ms(g.started_at, coalesce(p.finished_at, p.last_correct_at)) as elapsed_ms,
           p.wrong_count::bigint * 10000 as penalty_ms,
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

create function public._game_json()
returns json
language sql stable security definer
set search_path = public
as $$
  select json_build_object(
    'status', status,
    'started_at', started_at,
    'ended_at', ended_at
  ) from games where id = 1
$$;

-- ---------------------------------------------------------------------------
-- RPC người chơi
-- ---------------------------------------------------------------------------

-- Vào phòng. Nhập lại cùng SĐT/MSSV => trả lại token cũ (đổi máy / xóa trình duyệt).
create function public.join_game(p_name text, p_school text, p_contact text)
returns json
language plpgsql security definer
set search_path = public
as $$
declare
  v_name    text := btrim(coalesce(p_name, ''));
  v_school  text := btrim(coalesce(p_school, ''));
  v_contact text := btrim(coalesce(p_contact, ''));
  v_norm    text;
  v_token   uuid;
  v_resumed boolean;
begin
  v_norm := lower(regexp_replace(v_contact, '[\s.\-]', '', 'g'));

  if length(v_name) not between 1 and 60
     or length(v_school) not between 1 and 60
     or length(v_norm) not between 3 and 30 then
    return json_build_object('ok', false, 'code', 'invalid_input');
  end if;

  if exists (select 1 from games where id = 1 and status = 'ended') then
    return json_build_object('ok', false, 'code', 'ended');
  end if;

  insert into players (name, school, contact, contact_norm)
  values (v_name, v_school, v_contact, v_norm)
  on conflict (contact_norm) do update
    set name = excluded.name, school = excluded.school
  returning token, (xmax <> 0) into v_token, v_resumed;

  return json_build_object('ok', true, 'token', v_token, 'resumed', v_resumed);
end
$$;

-- Trạng thái của tôi: dùng để poll ở lobby và khôi phục sau F5/rớt mạng.
create function public.get_my_state(p_token uuid)
returns json
language plpgsql stable security definer
set search_path = public
as $$
declare
  v_p players%rowtype;
begin
  select * into v_p from players where token = p_token;
  if not found then
    return json_build_object('ok', false, 'code', 'invalid_token');
  end if;

  return json_build_object(
    'ok', true,
    'server_now', now(),
    'game', _game_json(),
    'player', json_build_object(
      'name', v_p.name,
      'school', v_p.school,
      'stage', v_p.stage,
      'correct_count', v_p.correct_count,
      'wrong_count', v_p.wrong_count,
      'finished_at', v_p.finished_at
    ),
    'solved', coalesce(
      (select json_agg(item_id) from player_progress where player_id = v_p.id), '[]'::json)
  );
end
$$;

-- Đề thi (không kèm đáp án). Chỉ trả khi Host đã bấm Bắt đầu (kể cả trong 5 giây
-- đếm ngược) để không ai đọc trước đề ở lobby.
create function public.get_content(p_token uuid)
returns json
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not exists (select 1 from players where token = p_token) then
    return json_build_object('ok', false, 'code', 'invalid_token');
  end if;
  if exists (select 1 from games where id = 1 and started_at is null) then
    return json_build_object('ok', false, 'code', 'not_started');
  end if;

  return json_build_object(
    'ok', true,
    'content', (select json_object_agg(key, data) from content)
  );
end
$$;

-- Chấm 1 lần chọn.
--   Game 1: p_item_id = id segment được chạm (hoặc 'blank'), p_choice = 'tap'.
--   Game 2: p_item_id = id thẻ, p_choice = 'chuan' | 'nhieu'.
--   Game 3: p_item_id = id tình huống, p_choice = id phương án.
-- Sai => wrong_count + 1 (phạt 10s), không khóa.
create function public.submit_answer(
  p_token uuid, p_item_id text, p_choice text, p_request_id uuid)
returns json
language plpgsql security definer
set search_path = public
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
    'penalty_ms', v_p.wrong_count::bigint * 10000
  );

  insert into attempts (request_id, player_id, item_id, choice, is_correct, result)
  values (p_request_id, v_p.id, p_item_id, p_choice, v_correct, v_result);

  return v_result::json;
end
$$;

-- ---------------------------------------------------------------------------
-- RPC Host (xác thực bằng host key)
-- ---------------------------------------------------------------------------

-- Bắt đầu: started_at = now() + đếm ngược (mặc định 5s, khớp lúc MC đếm).
-- Gọi lại khi đã bắt đầu => không đổi gì (an toàn khi bấm 2 lần).
create function public.start_game(p_key text, p_countdown_sec int default 5)
returns json
language plpgsql security definer
set search_path = public
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;

  update games
  set status = 'running',
      started_at = now() + make_interval(secs => greatest(0, least(coalesce(p_countdown_sec, 5), 30))),
      updated_at = now()
  where id = 1 and status = 'lobby';

  return json_build_object('ok', true, 'server_now', now(), 'game', _game_json());
end
$$;

create function public.end_game(p_key text)
returns json
language plpgsql security definer
set search_path = public
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;

  update games
  set status = 'ended', ended_at = now(), updated_at = now()
  where id = 1 and status = 'running';

  return json_build_object('ok', true, 'server_now', now(), 'game', _game_json());
end
$$;

-- Dùng khi diễn tập: xóa toàn bộ người chơi và đưa game về lobby.
-- Bắt buộc p_confirm = 'RESET' để tránh bấm nhầm.
create function public.reset_game(p_key text, p_confirm text)
returns json
language plpgsql security definer
set search_path = public
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;
  if p_confirm is distinct from 'RESET' then
    return json_build_object('ok', false, 'code', 'confirm_required');
  end if;

  delete from game_events where true;
  delete from attempts where true;
  delete from player_progress where true;
  delete from players where true;
  update games
  set status = 'lobby', started_at = null, ended_at = null, updated_at = now()
  where id = 1;

  return json_build_object('ok', true, 'game', _game_json());
end
$$;

-- Toàn bộ dữ liệu màn hình Host trong 1 lần gọi (poll mỗi 1 giây).
create function public.get_host_dashboard(p_key text, p_since_event bigint default 0)
returns json
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;

  return json_build_object(
    'ok', true,
    'server_now', now(),
    'game', _game_json(),
    'total_players', (select count(*) from players),
    'by_school', coalesce(
      (select json_object_agg(school, n)
       from (select school, count(*) as n from players group by school) s), '{}'::json),
    'by_stage', coalesce(
      (select json_object_agg(stage, n)
       from (select stage, count(*) as n from players group by stage) s), '{}'::json),
    'top', coalesce(
      (select json_agg(json_build_object(
                'rank', l.rank, 'name', l.name, 'school', l.school, 'stage', l.stage,
                'correct_count', l.correct_count, 'wrong_count', l.wrong_count,
                'finished', l.finished, 'elapsed_ms', l.elapsed_ms,
                'penalty_ms', l.penalty_ms, 'rank_ms', l.rank_ms) order by l.rank)
       from (select * from _leaderboard() limit 10) l), '[]'::json),
    'recent_joins', coalesce(
      (select json_agg(json_build_object('name', j.name, 'school', j.school) order by j.joined_at desc)
       from (select name, school, joined_at from players order by joined_at desc limit 8) j),
      '[]'::json),
    'events', coalesce(
      (select json_agg(json_build_object(
                'id', e.id, 'kind', e.kind, 'stage', e.stage, 'name', e.name,
                'school', e.school, 'at', e.created_at) order by e.id)
       from (select ge.id, ge.kind, ge.stage, p.name, p.school, ge.created_at
             from game_events ge join players p on p.id = ge.player_id
             where ge.id > coalesce(p_since_event, 0)
             order by ge.id desc limit 30) e), '[]'::json)
  );
end
$$;

-- Bảng xếp hạng đầy đủ (công bố Top 3 + xuất CSV). Có SĐT/MSSV để BTC đối chiếu khi trao giải.
create function public.get_final_results(p_key text)
returns json
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not _check_host(p_key) then
    return json_build_object('ok', false, 'code', 'unauthorized');
  end if;

  return json_build_object(
    'ok', true,
    'server_now', now(),
    'game', _game_json(),
    'results', coalesce((select json_agg(row_to_json(l) order by l.rank) from _leaderboard() l),
                        '[]'::json)
  );
end
$$;

-- ---------------------------------------------------------------------------
-- Quyền gọi hàm: helper nội bộ khóa hoàn toàn, chỉ RPC công khai được gọi.
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.join_game(text, text, text)               to anon, authenticated;
grant execute on function public.get_my_state(uuid)                        to anon, authenticated;
grant execute on function public.get_content(uuid)                         to anon, authenticated;
grant execute on function public.submit_answer(uuid, text, text, uuid)     to anon, authenticated;
grant execute on function public.start_game(text, int)                     to anon, authenticated;
grant execute on function public.end_game(text)                            to anon, authenticated;
grant execute on function public.reset_game(text, text)                    to anon, authenticated;
grant execute on function public.get_host_dashboard(text, bigint)          to anon, authenticated;
grant execute on function public.get_final_results(text)                   to anon, authenticated;
