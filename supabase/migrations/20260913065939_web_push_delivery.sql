-- Подписки и токены доступны только серверу, не пользователям Data API.
create table public.web_push_subscriptions (
 id text primary key,
 owner text not null,
 kind text not null check (kind in ('anixart', 'site')),
 user_id uuid references auth.users(id) on delete cascade,
 token_encrypted text,
 subscription jsonb not null,
 seen jsonb not null default '[]',
 last_checked_at timestamptz not null default now(),
 expires_at timestamptz not null,
 check ((kind = 'site' and user_id is not null and token_encrypted is null)
     or (kind = 'anixart' and user_id is null and token_encrypted is not null))
);
alter table public.web_push_subscriptions enable row level security;
revoke all on public.web_push_subscriptions from anon, authenticated;
grant all on public.web_push_subscriptions to service_role;
create index web_push_subscriptions_checked on public.web_push_subscriptions(last_checked_at);

create table public.web_push_episode_marks (
 user_id uuid primary key references auth.users(id) on delete cascade,
 marks jsonb not null default '{}',
 cursor_id bigint not null default 0
);
alter table public.web_push_episode_marks enable row level security;
revoke all on public.web_push_episode_marks from anon, authenticated;
grant all on public.web_push_episode_marks to service_role;

-- Клиентская сверка серий и серверная доставка создают одно событие.
alter table public.notifications add column event_key text;
create unique index notifications_episode_event on public.notifications(user_id, event_key)
 where event_key is not null;

create table public.web_push_dispatch_lock (
 id boolean primary key default true check (id),
 locked_until timestamptz not null default '-infinity'
);
insert into public.web_push_dispatch_lock(id) values (true);
alter table public.web_push_dispatch_lock enable row level security;
revoke all on public.web_push_dispatch_lock from anon, authenticated;
grant all on public.web_push_dispatch_lock to service_role;
create function public.claim_web_push_dispatch() returns boolean
language sql security invoker set search_path = '' as $$
 with claimed as (
  update public.web_push_dispatch_lock set locked_until = now() + interval '150 seconds'
  where id and locked_until < now() returning id
 ) select exists(select 1 from claimed);
$$;
revoke all on function public.claim_web_push_dispatch() from public, anon, authenticated;
grant execute on function public.claim_web_push_dispatch() to service_role;
