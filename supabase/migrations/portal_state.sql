create table public.chewy_portal_state (
 id integer primary key check(id=1),
 version bigint not null default 0,
 payload jsonb not null default '{}'::jsonb
);
alter table public.chewy_portal_state enable row level security;
revoke all on public.chewy_portal_state from anon, authenticated, public;
grant select,insert,update on public.chewy_portal_state to service_role;
insert into public.chewy_portal_state(id,payload) values (1,'{"items":[],"reviews":[],"history":[],"shipped":[],"refunds":[],"credits":[],"sets":[],"nextId":1,"nextReviewId":1,"rules":"","fees":{"margin":6,"JPY":7,"CNY":0.30,"percent":1.5},"rates":{}}');

