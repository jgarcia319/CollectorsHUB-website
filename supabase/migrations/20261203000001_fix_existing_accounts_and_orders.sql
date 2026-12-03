insert into public.profiles (id, full_name, email)
select
  id,
  coalesce(raw_user_meta_data ->> 'full_name', ''),
  coalesce(email, '')
from auth.users
on conflict (id) do nothing;

create or replace function public.create_demo_order(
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
