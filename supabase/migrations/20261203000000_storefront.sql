create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name, email)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  coalesce(email, '')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;

create policy "Users can read their own profile"
  on public.profiles for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users can update their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

grant select, update on public.profiles to authenticated;

create table public.wishlist_items (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.wishlist_items enable row level security;

create policy "Users can read their own wishlist"
  on public.wishlist_items for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add to their own wishlist"
  on public.wishlist_items for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own wishlist"
  on public.wishlist_items for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can remove from their own wishlist"
  on public.wishlist_items for delete to authenticated
  using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.wishlist_items to authenticated;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique
    default ('CH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id uuid not null references public.profiles (id) on delete cascade,
  email text not null,
  full_name text not null,
  address text not null,
  city text not null,
  state text not null,
  postal_code text not null,
  status text not null default 'demo' check (status = 'demo'),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  shipping numeric(10, 2) not null check (shipping >= 0),
  total numeric(10, 2) not null check (total = subtotal + shipping),
  created_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id text not null,
  product_name text not null,
  category text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity > 0),
  unique (order_id, product_id)
);

create index orders_user_created_at_idx
  on public.orders (user_id, created_at desc);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

create policy "Users can read their own orders"
  on public.orders for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own orders"
  on public.orders for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can read their own order items"
  on public.order_items for select to authenticated
  using (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = (select auth.uid())
    )
  );

create policy "Users can create items for their own orders"
  on public.order_items for insert to authenticated
  with check (
    exists (
      select 1
      from public.orders
      where orders.id = order_items.order_id
        and orders.user_id = (select auth.uid())
    )
  );

grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;
revoke insert on public.orders, public.order_items from authenticated;

create function public.create_demo_order(
  p_email text,
  p_full_name text,
  p_address text,
  p_city text,
  p_state text,
  p_postal_code text,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_order_id uuid;
  item jsonb;
  item_quantity integer;
  item_price numeric(10, 2);
  order_subtotal numeric(10, 2) := 0;
  order_shipping numeric(10, 2);
begin
  if auth.uid() is null then
    raise exception 'Sign in is required to save an order.';
  end if;

  if p_items is null
    or jsonb_typeof(p_items) is distinct from 'array'
    or jsonb_array_length(p_items) = 0
  then
    raise exception 'An order must contain at least one item.';
  end if;

  for item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(item ->> 'product_id', '') = ''
      or coalesce(item ->> 'product_name', '') = ''
      or coalesce(item ->> 'category', '') = ''
      or coalesce(item ->> 'quantity', '') !~ '^[1-9][0-9]{0,3}$'
      or coalesce(item ->> 'unit_price', '') !~ '^[0-9]+([.][0-9]{1,2})?$'
    then
      raise exception 'An order item is invalid.';
    end if;

    item_quantity := (item ->> 'quantity')::integer;
    item_price := (item ->> 'unit_price')::numeric(10, 2);
    order_subtotal := order_subtotal + item_price * item_quantity;
  end loop;

  order_shipping := case when order_subtotal >= 100 then 0 else 8.95 end;

  insert into public.orders (
    user_id, email, full_name, address, city, state, postal_code,
    subtotal, shipping, total
  )
  values (
    (select auth.uid()), p_email, p_full_name, p_address, p_city,
    p_state, p_postal_code, order_subtotal, order_shipping,
    order_subtotal + order_shipping
  )
  returning id into new_order_id;

  insert into public.order_items (
    order_id, product_id, product_name, category, unit_price, quantity
  )
  select
    new_order_id,
    order_item.value ->> 'product_id',
    order_item.value ->> 'product_name',
    order_item.value ->> 'category',
    (order_item.value ->> 'unit_price')::numeric(10, 2),
    (order_item.value ->> 'quantity')::integer
  from jsonb_array_elements(p_items) as order_item(value);

  return new_order_id;
end;
$$;

revoke all on function public.create_demo_order(text, text, text, text, text, text, jsonb) from public, anon;
grant execute on function public.create_demo_order(text, text, text, text, text, text, jsonb) to authenticated;
