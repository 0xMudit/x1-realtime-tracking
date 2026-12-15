-- Run as the server database owner. No guest access to tables or RPCs.
create schema if not exists x1_convoy;
revoke all on schema x1_convoy from public;
create table if not exists x1_convoy.rooms (
  id text primary key,
  expires timestamptz not null,
  state jsonb not null
);
create index if not exists convoy_expiry on x1_convoy.rooms(expires);
alter table x1_convoy.rooms enable row level security;
revoke all on x1_convoy.rooms from public;
