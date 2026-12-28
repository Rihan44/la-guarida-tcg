begin;
create table shop.site(
 singleton boolean primary key default true check(singleton),
 maintenance boolean not null default false,
 version integer not null default 1,
 pages jsonb not null default '[]',
 activities jsonb not null default '[]'
);
insert into shop.site(pages) values ('[
 {"slug":"tienda","kind":"fixed","title":"Tienda","enabled":true,"body":"","photos":[]},
 {"slug":"cartas","kind":"fixed","title":"Cartas","enabled":true,"body":"","photos":[]},
 {"slug":"eventos","kind":"fixed","title":"Eventos","enabled":true,"body":"","photos":[]},
 {"slug":"sorteos","kind":"fixed","title":"Sorteos","enabled":true,"body":"","photos":[]},
 {"slug":"salon","kind":"gallery","title":"Hall of Fame","enabled":false,"body":"","photos":[]},
 {"slug":"buzon","kind":"inbox","title":"Buzón de sugerencias","enabled":false,"body":"","photos":[]}
]');
create table shop.players(
 id uuid primary key references auth.users on delete cascade,
 name text not null unique check(length(name) between 2 and 40),
 -- Elección de prueba, sin efecto en precios ni en permisos.
 plan text not null default 'Aventurero' check(plan in ('Aventurero','Guardián')),
 points integer not null default 0 check(points>=0),
 version integer not null default 1
);
create table shop.entries(
 player uuid references shop.players on delete cascade,
 activity text not null,
 primary key(player,activity)
);
create index entries_by_event on shop.entries(activity);
create table shop.letters(
 id uuid primary key default gen_random_uuid(),
 author uuid references auth.users on delete set null,
 created_at timestamptz not null default now(),
 body text not null check(length(body) between 4 and 1200)
);
alter table shop.players enable row level security;
alter table shop.entries enable row level security;
alter table shop.site enable row level security;
alter table shop.letters enable row level security;
revoke all on shop.players,shop.entries,shop.site,shop.letters from public,anon,authenticated,service_role;

create or replace function public.maintenance_enabled() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select maintenance from shop.site where singleton),true)
$$;

create or replace function shop.store_visible(is_card boolean) returns boolean language sql stable set search_path='' as $$
 select exists (select from shop.site s cross join lateral jsonb_array_elements(s.pages) j
 where not s.maintenance and j->>'slug'=(case when is_card then 'cartas' else 'tienda' end) and (j->>'enabled')::boolean)
$$;

-- Serializar un cierre de la tienda con las reservas nuevas. Los cobros ya iniciados conservan su circuito.
create function shop.check_open() returns trigger language plpgsql set search_path='' as $$
declare s shop.site;
begin
 select * into strict s from shop.site where singleton for share;
 if s.maintenance or exists (
   select from jsonb_to_recordset(new.items) i(sku text) join shop.products p using(sku)
   where not exists(select from jsonb_array_elements(s.pages) j where j->>'slug'=(case when p.card then 'cartas' else 'tienda' end) and (j->>'enabled')::boolean)
 ) then raise exception 'maintenance'; end if;
 return new;
end $$;
create trigger checkout_open before insert on shop.orders for each row execute function shop.check_open();
revoke all on function shop.check_open() from public,anon,authenticated,service_role;

create function public.read_site(p_user uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare staff boolean:=public.shop_is_admin(p_user); s shop.site; result jsonb;
begin
 select * into strict s from shop.site;
 result:=to_jsonb(s)-'singleton';
 if not staff then
  result:=result||jsonb_build_object('pages',coalesce((select jsonb_agg(p) from jsonb_array_elements(s.pages) p where (p->>'enabled')::boolean and not s.maintenance),'[]'::jsonb),
    'activities',coalesce((select jsonb_agg(a) from jsonb_array_elements(s.activities) a where not s.maintenance and exists(
     select from jsonb_array_elements(s.pages) p where p->>'slug'=case when a->>'kind'='event' then 'eventos' else 'sorteos' end and (p->>'enabled')::boolean)),'[]'::jsonb));
 end if;
 return jsonb_build_object('site',result,'community',jsonb_build_object(
   'admin',staff,'me',(select to_jsonb(p) from shop.players p where p.id=p_user),
   'members',case when staff then coalesce((select jsonb_agg(p order by name) from shop.players p),'[]'::jsonb) else '[]'::jsonb end,
   'inbox',case when staff then coalesce((select jsonb_agg(to_jsonb(l)-'author' order by created_at desc) from shop.letters l),'[]'::jsonb) else '[]'::jsonb end,
   'joined',coalesce((select jsonb_agg(activity) from shop.entries where player=p_user and exists(select from jsonb_array_elements(result->'activities') a where a->>'id'=activity)),'[]'::jsonb),
   'counts',coalesce((select jsonb_object_agg(activity,n) from (select activity,count(*) n from shop.entries where exists(select from jsonb_array_elements(result->'activities') a where a->>'id'=activity) group by activity) e),'{}'::jsonb)
 ));
end $$;

create function public.write_site(p_user uuid,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare s shop.site; a jsonb; k text:=p_data->>'id'; chosen text; edited jsonb;
begin
 if p_user is null then raise exception 'forbidden'; end if;
 if p_action in ('save','points','draw','remove-letter') and not public.shop_is_admin(p_user) then raise exception 'forbidden'; end if;
 select * into strict s from shop.site where singleton for update;
 if s.maintenance and p_action not in ('save','points','draw','remove-letter') then raise exception 'maintenance'; end if;
 case p_action
 when 'save' then
   if s.version is distinct from (p_data->>'version')::integer then raise exception 'conflict'; end if;
   if exists(select from jsonb_array_elements(s.activities) prev where not exists(select from jsonb_array_elements(p_data->'activities') a2
      where a2->>'id'=prev->>'id' and a2->>'kind'=prev->>'kind' and (a2->>'winner') is not distinct from (prev->>'winner')
      and (a2->>'stock')::int >= (select count(*) from shop.entries where activity=prev->>'id')))
   or exists(select from jsonb_array_elements(p_data->'activities') a2 where a2->>'winner' is not null and not exists(
      select from jsonb_array_elements(s.activities) prev where prev->>'id'=a2->>'id' and prev->>'winner'=a2->>'winner'))
   then raise exception 'conflict'; end if;
   update shop.site set pages=p_data->'pages',activities=p_data->'activities',maintenance=(p_data->>'maintenance')::boolean,version=version+1;
 when 'register' then
   insert into shop.players(id,name) values(p_user,p_data->>'name');
 when 'plan' then
   update shop.players set plan=p_data->>'plan',version=version+1 where id=p_user and version=(p_data->>'version')::int;
   if not found then raise exception 'conflict'; end if;
 when 'points' then
   update shop.players set points=points+(p_data->>'amount')::int,version=version+1 where id=k::uuid and version=(p_data->>'version')::int;
   if not found then raise exception 'conflict'; end if;
 when 'letter' then
   if not exists(select from jsonb_array_elements(s.pages) p where p->>'kind'='inbox' and (p->>'enabled')::boolean) then raise exception 'forbidden'; end if;
   if exists(select from shop.letters where author=p_user and created_at>now()-interval '1 minute') then raise exception 'too_many_pending'; end if;
   insert into shop.letters(author,body) values(p_user,p_data->>'body');
 when 'remove-letter' then
   delete from shop.letters where id=k::uuid;
 when 'enter','leave','draw' then
   select e into a from jsonb_array_elements(s.activities) e where e->>'id'=k;
   if a is null or a->>'winner' is not null then raise exception 'conflict'; end if;
   if p_action='draw' then
     if a->>'kind'<>'draw' or (a->>'date')::timestamp at time zone 'Europe/Madrid'>clock_timestamp() then raise exception 'conflict'; end if;
     select p.name into chosen from shop.players p join shop.entries e on e.player=p.id where activity=k order by random() limit 1;
     if chosen is null then raise exception 'conflict'; end if;
     select jsonb_agg(case when x->>'id'=k then x||jsonb_build_object('winner',chosen) else x end) into edited from jsonb_array_elements(s.activities) x;
     update shop.site set activities=edited,version=version+1;
   else
     if (a->>'date')::timestamp at time zone 'Europe/Madrid'<=clock_timestamp()
       or not exists(select from jsonb_array_elements(s.pages) p where (p->>'enabled')::boolean and p->>'slug'=case when a->>'kind'='event' then 'eventos' else 'sorteos' end)
       or not exists(select from shop.players where id=p_user) then raise exception 'forbidden'; end if;
     if p_action='leave' then delete from shop.entries where player=p_user and activity=k;
     else
       if (select count(*) from shop.entries where activity=k)>=(a->>'stock')::int then raise exception 'conflict'; end if;
       insert into shop.entries values (p_user,k);
     end if;
   end if;
 else raise exception 'invalid_input';
 end case;
 if p_action in ('save','points','draw','remove-letter') then
   insert into shop.audit(actor,action,object_key,before_version) values(p_user,p_action,coalesce(k,'site'),coalesce((p_data->>'version')::integer,s.version));
 end if;
 return jsonb_build_object('ok',true);
exception when unique_violation or check_violation then raise exception 'conflict';
end $$;
revoke all on function public.read_site(uuid),public.write_site(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.read_site(uuid),public.write_site(uuid,text,jsonb) to service_role;
commit;
