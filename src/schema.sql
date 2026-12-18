create extension if not exists pg_trgm;

create table if not exists pages (
  id serial primary key,
  url text unique not null,
  host text not null,
  title text not null default '',
  description text not null default '',
  body text not null default '',
  inbound int not null default 0,
  crawled_at timestamptz not null default now(),
  search tsvector generated always as (
    setweight(to_tsvector('english', title), 'A') ||
    setweight(to_tsvector('english', description), 'B') ||
    setweight(to_tsvector('english', body), 'C')
  ) stored
);
alter table pages add column if not exists rank real not null default 0;
alter table pages add column if not exists content_hash text;
alter table pages add column if not exists etag text;
alter table pages add column if not exists last_modified text;
create index if not exists pages_hash_idx on pages (content_hash);
create index if not exists pages_crawled_idx on pages (crawled_at);
create index if not exists pages_title_idx on pages using gin (to_tsvector('english', title));
create index if not exists pages_url_trgm_idx on pages using gin (url gin_trgm_ops);
create index if not exists pages_search_idx on pages using gin (search);

create table if not exists images (
  id serial primary key,
  page_id int not null references pages(id) on delete cascade,
  src text unique not null,
  alt text not null
);
create index if not exists images_alt_idx on images using gin (to_tsvector('english', alt));

create table if not exists links (
  from_url text not null,
  to_url text not null,
  primary key (from_url, to_url)
);
create index if not exists links_to_idx on links (to_url);

create table if not exists queue (
  url text primary key,
  depth int not null default 0,
  status text not null default 'pending'
);
alter table queue add column if not exists rand real not null default random();
create index if not exists queue_pick_idx on queue (status, depth, rand);

create table if not exists words (word text primary key, hits int not null);
create index if not exists words_trgm_idx on words using gin (word gin_trgm_ops);

create table if not exists searches (query text primary key, hits int not null default 1);
create index if not exists searches_trgm_idx on searches using gin (query gin_trgm_ops);
