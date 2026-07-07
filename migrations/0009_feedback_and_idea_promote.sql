-- Feature requests, product reviews, idea promote task link
-- Idempotent: safe to run more than once.

do $$ begin
  create type feature_request_status as enum ('open', 'reviewing', 'done');
exception when duplicate_object then null; end $$;

create table if not exists feature_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  title       text not null,
  description text,
  status      feature_request_status not null default 'open',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create index if not exists feature_requests_user_created_idx
  on feature_requests (user_id, created_at desc);

drop trigger if exists set_feature_requests_updated_at on feature_requests;
create trigger set_feature_requests_updated_at
  before update on feature_requests
  for each row execute function set_updated_at();

alter table feature_requests enable row level security;
drop policy if exists "Users manage own feature_requests" on feature_requests;
create policy "Users manage own feature_requests"
  on feature_requests for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists product_reviews (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,
  rating     smallint not null check (rating >= 1 and rating <= 5),
  comment    text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (user_id)
);

drop trigger if exists set_product_reviews_updated_at on product_reviews;
create trigger set_product_reviews_updated_at
  before update on product_reviews
  for each row execute function set_updated_at();

alter table product_reviews enable row level security;
drop policy if exists "Users manage own product_reviews" on product_reviews;
create policy "Users manage own product_reviews"
  on product_reviews for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table ideas
  add column if not exists promoted_task_id uuid references tasks(id) on delete set null;
