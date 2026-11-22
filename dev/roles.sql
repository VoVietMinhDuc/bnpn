-- Tạo các role giống Supabase để migration chạy y như trên project thật.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticator') then
    create role authenticator login password 'authpass' noinherit;
  end if;
end $$;

grant anon, authenticated to authenticator;
grant usage on schema public to anon, authenticated;

-- Supabase mặc định cấp quyền rộng cho anon trên mọi bảng/hàm mới trong public.
-- Giả lập y vậy để chắc chắn migration tự thu hồi quyền đúng cách.
alter default privileges in schema public grant all on tables    to anon, authenticated;
alter default privileges in schema public grant all on functions to anon, authenticated;
alter default privileges in schema public grant all on sequences to anon, authenticated;

-- Supabase đặt statement_timeout 3s cho anon.
alter role anon set statement_timeout = '3s';
alter role authenticated set statement_timeout = '8s';
