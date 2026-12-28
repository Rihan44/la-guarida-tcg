-- La Guarida TCG. Instalar en una base Supabase nueva desde el rol de migración.
-- Las tablas no pertenecen a los esquemas expuestos por PostgREST.
begin;
create schema shop;
revoke all on schema shop from public, anon, authenticated, service_role;

create table shop.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
create table shop.settings (
  singleton boolean primary key default true check(singleton),
  threshold int not null check (threshold between 1 and 5000),
  certified_fee int not null check (certified_fee between 0 and 100000),
  version int not null default 1
);
insert into shop.settings(threshold,certified_fee) values(2,595);

create table shop.products (
  sku text primary key check(sku ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'),
  name text not null check(length(btrim(name)) between 1 and 160),
  price int not null check(price between 1 and 99999999),
  stock int not null check(stock between 0 and 10000000),
  reserved int not null default 0 check(reserved between 0 and stock),
  shipping int not null check(shipping between 0 and 100000),
  card boolean not null default false,
  game text check(length(game) between 1 and 60),
  description text check(length(description)<=1500),
  art text check(art ~ '^/(art|cartas)/[a-z0-9_-]+[.]webp$'),
  market_url text check(market_url='' or market_url ~ '^https://www[.]cardmarket[.]com/es/'),
  active boolean not null default true,
  version int not null default 1
);

create table shop.coupons (
  code text primary key check(code ~ '^[A-Z0-9_-]{2,40}$'),
  percent int not null check(percent between 1 and 100),
  "limit" int not null check("limit" between 1 and 10000000),
  uses int not null default 0 check(uses >= 0),
  reserved int not null default 0 check(reserved >= 0 and uses+reserved <= "limit"),
  expires_at timestamptz,
  active boolean not null default true,
  version int not null default 1
);

create table shop.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  request_key uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  delivery text not null check(delivery in ('pickup','ship')),
  address jsonb,
  items jsonb not null,
  subtotal int not null check(subtotal > 0),
  discount int not null check(discount between 0 and subtotal),
  shipping int not null check(shipping >= 0),
  certified boolean not null,
  coupon text references shop.coupons(code),
  total int not null check(total between 50 and 99999999 and total = subtotal + shipping - discount),
  status text not null default 'reserved' check(status in ('reserved','paid','expired','review')),
  holding boolean not null default true,
  session_id text unique,
  payment_intent text unique,
  paid_at timestamptz,
  unique(user_id,request_key),
  check((delivery='pickup' and address is null and not certified and shipping=0)
     or (delivery='ship' and address is not null)),
  check(status='review' or holding=(status='reserved'))
);
create index orders_by_customer on shop.orders(user_id,created_at desc);
create index pending_orders on shop.orders(expires_at) where status='reserved';

-- El recibo no conserva el payload completo. No se guardan datos de tarjeta.
create table shop.payment_events (
  event_id text primary key,
  order_id uuid not null references shop.orders(id),
  session_id text not null,
  kind text not null check(kind in ('paid','expired')),
  amount int,
  currency text,
  payment_intent text,
  received_at timestamptz not null default clock_timestamp()
);
create index payment_by_order on shop.payment_events(order_id);

create table shop.packages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references shop.orders(id),
  state text not null check(state in ('preparing','sent','delivered','ready','collected')),
  items jsonb not null,
  carrier text check(length(carrier) between 1 and 80),
  tracking text check(length(tracking) between 1 and 120),
  version int not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  sent_at timestamptz,
  delivered_at timestamptz,
  check(state not in ('sent','delivered') or (carrier is not null and tracking is not null))
);
create index packages_by_order on shop.packages(order_id);
create table shop.audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  action text not null,
  object_key text not null,
  before_version int not null,
  updated_at timestamptz not null default clock_timestamp()
);
alter table shop.admins enable row level security;
alter table shop.settings enable row level security;
alter table shop.products enable row level security;
alter table shop.coupons enable row level security;
alter table shop.orders enable row level security;
alter table shop.payment_events enable row level security;
alter table shop.packages enable row level security;
alter table shop.audit enable row level security;

create function public.shop_is_admin(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from shop.admins where user_id=p_user)
$$;

-- La migración del CMS reemplaza esta función. Nunca bloquea los webhooks.
create function public.maintenance_enabled() returns boolean
language sql stable security definer set search_path='' as $$ select false $$;

create function shop.store_visible(is_card boolean) returns boolean
language sql stable set search_path='' as $$ select true $$;

create function shop.lines(p_items jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare normalized jsonb;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100 then
    raise exception 'invalid_input';
  end if;
  if exists (
    select from jsonb_array_elements(p_items) x
    where jsonb_typeof(x->'sku') is distinct from 'string'
      or (x->>'sku') !~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'
      or jsonb_typeof(x->'qty') is distinct from 'number'
      or (x->>'qty') !~ '^[1-9][0-9]{0,3}$'
  ) then raise exception 'invalid_input'; end if;
  -- Agrupar SKU repetidos antes de comprobar disponibilidad (incluidos paquetes).
  select jsonb_agg(to_jsonb(l) order by sku) into normalized from (
    select x->>'sku' as sku, sum((x->>'qty')::int)::int as qty
    from jsonb_array_elements(p_items) x group by 1
  ) l;
  if (select sum(qty) from jsonb_to_recordset(normalized) as x(qty int)) > 5000 then
    raise exception 'invalid_input';
  end if;
  return normalized;
end $$;

create function shop.price_cart(lines jsonb, delivery text, coupon text, hold boolean) returns jsonb
language plpgsql set search_path='' as $$
declare
  config shop.settings;
  product shop.products;
  promo shop.coupons;
  item record;
  subtotal bigint := 0;
  discount bigint := 0;
  shipping int := 0;
  certified boolean := false;
  cards int := 0;
  priced jsonb := '[]'::jsonb;
begin
  if delivery is null or delivery not in ('pickup','ship') then raise exception 'invalid_input'; end if;
  if public.maintenance_enabled() then raise exception 'maintenance'; end if;
  if hold then select * into strict config from shop.settings for share;
  else select * into strict config from shop.settings; end if;
  -- Un solo orden de bloqueo en todas las rutas. Primero SKU por orden, después cupón.
  for item in select * from jsonb_to_recordset(lines) x(sku text,qty int) order by sku loop
    if hold then select * into product from shop.products where sku=item.sku for update;
    else select * into product from shop.products where sku=item.sku; end if;
    if product.active is not true then raise exception 'unavailable'; end if;
    if not shop.store_visible(product.card) then raise exception 'maintenance'; end if;
    if product.stock - product.reserved < item.qty then raise exception 'stock'; end if;
    if hold then
      update shop.products set reserved=reserved+item.qty, version=version+1 where sku=item.sku;
    end if;
    subtotal := subtotal + product.price::bigint * item.qty;
    if product.card then cards := cards+item.qty; end if;
    if delivery='ship' then shipping:=greatest(shipping,product.shipping); end if;
    priced := priced || jsonb_build_object('sku',item.sku,'qty',item.qty,'name',product.name,'price',product.price);
  end loop;
  if delivery='ship' and cards >= config.threshold then
    certified:=true;
    shipping:=greatest(shipping,config.certified_fee);
  end if;
  if coupon is not null then
    if hold then select * into promo from shop.coupons where code=coupon for update;
    else select * into promo from shop.coupons where code=coupon; end if;
    if promo.active is not true or promo.uses+promo.reserved>=promo."limit" or promo.expires_at<=clock_timestamp() then
      raise exception 'coupon';
    end if;
    discount:=subtotal*promo.percent/100;
    if hold then
      update shop.coupons set reserved=reserved+1, version=version+1 where code=coupon;
    end if;
  end if;
  if subtotal-discount+shipping not between 50 and 99999999 or subtotal>2147483647 then
    raise exception 'invalid_input';
  end if;
  return jsonb_build_object('items',priced,'subtotal',subtotal,'shipping',shipping,'certified',certified,
                             'discount',discount,'total',subtotal-discount+shipping);
end $$;

create function public.quote_order(p_user uuid,p_items jsonb,p_delivery text,p_coupon text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if p_user is null then raise exception 'forbidden'; end if;
  return shop.price_cart(shop.lines(p_items),p_delivery,nullif(upper(btrim(p_coupon)),''),false);
end $$;

create function shop.payment_data(o shop.orders) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('id',o.id,'status',o.status,'total',o.total,'subtotal',o.subtotal,
    'shipping',o.shipping,'discount',o.discount,'certified',o.certified,'session_id',o.session_id,
    'expires_at',o.expires_at,'created_at',o.created_at)
$$;

create function public.reserve_order(
  p_user uuid,p_key uuid,p_items jsonb,p_delivery text,p_coupon text,p_address jsonb,p_expected int
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  lines jsonb:=shop.lines(p_items);
  promo text:=nullif(upper(btrim(p_coupon)),'');
  quote jsonb;
  o shop.orders;
begin
  if p_user is null or p_key is null or p_expected is null then raise exception 'invalid_input'; end if;
  if p_delivery='pickup' and p_address is not null then raise exception 'invalid_input'; end if;
  if p_delivery='ship' and (
      jsonb_typeof(p_address) is distinct from 'object' or length(p_address::text)>3000
      or p_address->>'country' is distinct from 'ES'
      or exists(select from unnest(array['name','line1','city','province','postalCode','phone']) k
                where jsonb_typeof(p_address->k) is distinct from 'string' or btrim(p_address->>k)='')
  ) then raise exception 'invalid_input'; end if;
  -- Una transacción por usuario para la clave y la cuota, incluso con distintos procesos Nitro.
  perform pg_advisory_xact_lock(hashtextextended(p_user::text,103));
  select * into o from shop.orders where user_id=p_user and request_key=p_key for update;
  if found then
    if shop.lines(o.items)<>lines or o.coupon is distinct from promo or o.address is distinct from p_address
       or o.delivery is distinct from p_delivery or o.total<>p_expected then
      raise exception 'conflict';
    end if;
    return shop.payment_data(o);
  end if;
  if (select count(*) from shop.orders where user_id=p_user and holding)>=3 then
    raise exception 'too_many_pending';
  end if;
  quote:=shop.price_cart(lines,p_delivery,promo,true);
  if p_expected<>(quote->>'total')::int then raise exception 'conflict'; end if;
  insert into shop.orders(user_id,request_key,expires_at,delivery,address,items,subtotal,
                          discount,shipping,certified,coupon,total)
    values(p_user,p_key,date_trunc('second',clock_timestamp())+interval '45 minutes',p_delivery,p_address,
           quote->'items',(quote->>'subtotal')::int,(quote->>'discount')::int,(quote->>'shipping')::int,
           (quote->>'certified')::boolean,promo,p_expected) returning * into o;
  return shop.payment_data(o);
end $$;

create function public.resume_order(p_user uuid,p_order uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare o shop.orders;
begin
  select * into o from shop.orders where id=p_order and user_id=p_user;
  if not found then raise exception 'not_found'; end if;
  return shop.payment_data(o);
end $$;

create function public.bind_session(p_order uuid,p_session text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o shop.orders;
begin
  if coalesce(length(p_session),0) not between 1 and 255 then raise exception 'invalid_input'; end if;
  select * into o from shop.orders where id=p_order for update;
  if not found then raise exception 'not_found'; end if;
  if o.session_id is null and o.status='reserved' then
    update shop.orders set session_id=p_session where id=p_order returning * into o;
  elsif o.session_id is distinct from p_session then
    raise exception 'payment_conflict';
  end if;
  return shop.payment_data(o);
end $$;

create function public.process_payment(
  p_event text,p_order uuid,p_session text,p_kind text,p_amount int,p_currency text,p_payment_intent text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  o shop.orders;
  receipt shop.payment_events;
  item record;
  paid boolean:=p_kind='paid';
begin
  if coalesce(length(p_event),0) not between 1 and 255 or coalesce(length(p_session),0) not between 1 and 255
      or p_kind is null or p_kind not in ('paid','expired') then raise exception 'invalid_input'; end if;

  select * into o from shop.orders where id=p_order for update;
  if not found then raise exception 'not_found'; end if;
  if o.session_id is not null and o.session_id<>p_session then raise exception 'payment_conflict'; end if;
  -- Una notificación verificada puede llegar antes que la respuesta del alta en Checkout.
  if o.session_id is null then
    update shop.orders set session_id=p_session where id=p_order;
  end if;
  insert into shop.payment_events(event_id,order_id,session_id,kind,amount,currency,payment_intent)
    values(p_event,p_order,p_session,p_kind,p_amount,p_currency,p_payment_intent)
    on conflict(event_id) do nothing;
  if not found then
    select * into strict receipt from shop.payment_events where event_id=p_event;
    if (receipt.order_id,receipt.session_id,receipt.kind,receipt.amount,receipt.currency,receipt.payment_intent)
       is distinct from (p_order,p_session,p_kind,p_amount,p_currency,p_payment_intent)
       then raise exception 'payment_conflict'; end if;
    return jsonb_build_object('id',o.id,'status',o.status);
  end if;
  -- La sesión y el estado del pedido son la segunda barrera si cambia event_id.
  if o.status='paid' and paid and (o.payment_intent is distinct from p_payment_intent
     or o.total is distinct from p_amount or p_currency is distinct from 'eur') then
    raise exception 'payment_conflict';
  end if;
  if paid and (o.status='expired' or p_amount is distinct from o.total or p_currency is distinct from 'eur'
     or coalesce(length(p_payment_intent),0) not between 1 and 255) then
    -- Pago tardío o anómalo: no despachar, no descontar otra vez ni recomprar existencias.
    update shop.orders set status='review' where id=p_order returning * into o;
  elsif o.status='reserved' then
    for item in select * from jsonb_to_recordset(o.items) x(sku text,qty int) order by sku loop
      update shop.products set reserved=reserved-item.qty, stock=stock-case when paid then item.qty else 0 end,
        version=version+1 where sku=item.sku;
      if not found then raise exception 'conflict'; end if;
    end loop;
    if o.coupon is not null then
      update shop.coupons set reserved=reserved-1,uses=uses+paid::int,version=version+1 where code=o.coupon;
    end if;
    update shop.orders set status=p_kind, holding=false, paid_at=case when paid then clock_timestamp() end,
      payment_intent=case when paid then p_payment_intent end where id=p_order returning * into o;
  end if;
  return jsonb_build_object('id',o.id,'status',o.status);
end $$;

create function public.get_pending_orders(p_limit int) returns jsonb
language sql volatile security definer set search_path='' as $$
  select coalesce(jsonb_agg(x.entry),'[]'::jsonb) from (
    select shop.payment_data(o) entry
    from shop.orders o where status='reserved' and (
      (session_id is null and created_at<=now()-interval '1 minute') or expires_at<=now()
    )
    order by case when session_id is null and expires_at<=now()+interval '31 minutes' then 1 else 0 end,
             random()
    limit greatest(1,least(p_limit,100))
  ) x
$$;

create function public.list_orders(p_user uuid,p_admin boolean default false) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if p_user is null or (p_admin and not public.shop_is_admin(p_user)) then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(
    (to_jsonb(o)-array['request_key','session_id','payment_intent','holding'])
    || jsonb_build_object('packages',coalesce(
       (select jsonb_agg(to_jsonb(p) order by p.created_at) from shop.packages p where p.order_id=o.id),
       '[]'::jsonb))
    order by o.created_at desc),'[]'::jsonb)
    from shop.orders o where p_admin is true or o.user_id=p_user);
end $$;

create function public.catalog() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(to_jsonb(p) order by p.name,p.sku) from (
      select sku,name,price,stock-reserved as stock,shipping,card,game,description,art,market_url from shop.products where active and shop.store_visible(card)
    ) p),'[]'::jsonb),
    'settings',(select to_jsonb(s)-array['singleton','version'] from shop.settings s))
$$;

create function public.admin_snapshot(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.shop_is_admin(p_user) then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'products',coalesce((select jsonb_agg(to_jsonb(p) order by p.name,p.sku) from shop.products p),'[]'::jsonb),
    'settings',(select to_jsonb(s)-'singleton' from shop.settings s),
    'coupons',coalesce((select jsonb_agg(to_jsonb(c) order by c.code) from shop.coupons c),'[]'::jsonb),
    'orders',public.list_orders(p_user,true));
end $$;

create function shop.update_package(d jsonb, v int) returns uuid
language plpgsql set search_path='' as $$
declare
  o shop.orders;
  parcel shop.packages;
  parcel_id uuid:=(d->>'id')::uuid;
  next_state text:=d->>'state';
  lines jsonb:=shop.lines(d->'items');
  service text:=nullif(btrim(d->>'carrier'),'');
  code text:=nullif(btrim(d->>'tracking'),'');
begin
  -- Serializa también altas simultáneas de dos bultos distintos del mismo pedido.
  select * into o from shop.orders where id=(d->>'order_id')::uuid for update;
  if o.status is distinct from 'paid' then raise exception 'conflict'; end if;
  if next_state is null
    or o.delivery='ship' and next_state not in ('preparing','sent','delivered')
    or o.delivery='pickup' and (next_state not in ('preparing','ready','collected') or service is not null or code is not null)
    or next_state in ('sent','delivered') and (service is null or code is null) then
    raise exception 'invalid_input';
  end if;
  if v=0 then
    if next_state<>'preparing' then raise exception 'invalid_input'; end if;
    -- Un UUID de bulto estable impide duplicar un alta parcial al reintentarla.
    parcel_id:=coalesce(parcel_id,gen_random_uuid());
  else
    select * into parcel from shop.packages where id=parcel_id and order_id=o.id for update;
    if not found or parcel.version<>v or parcel.state in ('collected','delivered')
      or (parcel.state='preparing' and next_state not in ('preparing','sent','ready'))
      or (parcel.state='sent' and next_state<>'delivered')
      or (parcel.state='ready' and next_state<>'collected')
      or (parcel.state<>'preparing' and (
         parcel.items<>lines or parcel.carrier is distinct from service or parcel.tracking is distinct from code))
      then raise exception 'conflict'; end if;
  end if;
  if exists (
    with packed as (
      select l.sku,l.qty from shop.packages p cross join lateral jsonb_to_recordset(p.items) l(sku text,qty int)
      where p.order_id=o.id and p.id<>parcel_id
      union all select * from jsonb_to_recordset(lines) l(sku text,qty int)
    )
    select from packed p left join jsonb_to_recordset(o.items) x(sku text,qty int) on p.sku=x.sku
    group by p.sku,x.qty having sum(p.qty)>coalesce(x.qty,0)
  ) then raise exception 'conflict'; end if;
  if v=0 then
    insert into shop.packages(id,order_id,state,items,carrier,tracking)
      values(parcel_id,o.id,next_state,lines,service,code);
  else
    update shop.packages set state=next_state,items=lines,carrier=service,tracking=code,version=version+1,
      updated_at=clock_timestamp(),
      sent_at=case when next_state in ('ready','sent') then clock_timestamp() else sent_at end,
      delivered_at=case when next_state in ('collected','delivered') then clock_timestamp() else delivered_at end
      where id=parcel_id;
  end if;
  return parcel_id;
end $$;

create function public.admin_update(p_user uuid,p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  v int;
  k text;
  d jsonb:=p_data;
begin
  if not public.shop_is_admin(p_user) then raise exception 'forbidden'; end if;
  v:=(d->>'version')::int;
  if v is null or v<0 then raise exception 'invalid_input'; end if;
  case p_action
  when 'product' then
    k:=d->>'sku';
    if v=0 then
      insert into shop.products(sku,name,price,stock,shipping,card,active,game,description,art,market_url)
      values(k,btrim(d->>'name'),(d->>'price')::int,(d->>'stock')::int,(d->>'shipping')::int,
             (d->>'card')::boolean,(d->>'active')::boolean,d->>'game',d->>'description',d->>'art',d->>'market_url');
    else
      update shop.products set name=btrim(d->>'name'),price=(d->>'price')::int,stock=(d->>'stock')::int,
        shipping=(d->>'shipping')::int,card=(d->>'card')::boolean,active=(d->>'active')::boolean,
        game=coalesce(d->>'game',game),description=coalesce(d->>'description',description),
        art=coalesce(d->>'art',art),market_url=coalesce(d->>'market_url',market_url),
        version=version+1 where sku=k and version=v and reserved<=(d->>'stock')::int;
      if not found then raise exception 'conflict'; end if;
    end if;
  when 'coupon' then
    k:=upper(btrim(d->>'code'));
    if v=0 then
      insert into shop.coupons(code,percent,"limit",active,expires_at)
      values(k,(d->>'percent')::int,(d->>'limit')::int,(d->>'active')::boolean,(d->>'expires_at')::timestamptz);
    else
      update shop.coupons set percent=(d->>'percent')::int,"limit"=(d->>'limit')::int,
        expires_at=(d->>'expires_at')::timestamptz,active=(d->>'active')::boolean,version=version+1
        where code=k and version=v and uses+reserved<=(d->>'limit')::int;
      if not found then raise exception 'conflict'; end if;
    end if;
  when 'settings' then
    k:='shipping';
    update shop.settings set threshold=(d->>'threshold')::int,certified_fee=(d->>'certified_fee')::int,
      version=version+1 where version=v;
    if not found then raise exception 'conflict'; end if;
  when 'package' then k:=shop.update_package(d,v)::text;
  else raise exception 'invalid_input';
  end case;
  insert into shop.audit(actor,action,object_key,before_version) values(p_user,p_action,k,v);
  return jsonb_build_object('ok',true,'key',k);
exception
  when unique_violation then raise exception 'conflict';
  when check_violation or not_null_violation or data_exception then raise exception 'invalid_input';
end $$;

-- Limitar exclusivamente estas firmas sin alterar otros permisos del proyecto.
revoke all on all tables in schema shop from public, anon, authenticated, service_role;
revoke all on all functions in schema shop from public, anon, authenticated, service_role;
do $$
declare signature text;
begin
  foreach signature in array array[
    'shop_is_admin(uuid)','maintenance_enabled()','quote_order(uuid,jsonb,text,text)',
    'reserve_order(uuid,uuid,jsonb,text,text,jsonb,integer)','bind_session(uuid,text)','resume_order(uuid,uuid)',
    'process_payment(text,uuid,text,text,integer,text,text)','get_pending_orders(integer)',
    'list_orders(uuid,boolean)','catalog()','admin_snapshot(uuid)','admin_update(uuid,text,jsonb)'
  ] loop
    execute 'revoke all on function public.'||signature||' from public,anon,authenticated';
    execute 'grant execute on function public.'||signature||' to service_role';
  end loop;
end $$;
commit;
