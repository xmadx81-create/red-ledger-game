-- 시험용 데이터베이스에 Supabase의 이용자 표, 역할, 기본 권한을 흉내 낸다. 실제 Supabase에서는 실행하지 않는다.
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
