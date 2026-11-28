-- Urban Wash Migration 004: Customer Delivery Confirmation
-- Adds customer_confirmed_at to public.orders and a secure RPC allowing
-- customers expecting delivery (out_for_delivery or delivered) to confirm receipt.

alter table public.orders
  add column if not exists customer_confirmed_at timestamptz;

create or replace function public.track_order_by_code(p_order_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_code text;
  v_result jsonb;
begin
  v_code := upper(trim(coalesce(p_order_code, '')));
  if v_code = '' then
    return null;
  end if;

  select jsonb_build_object(
    'order_code', o.order_code,
    'status', o.status,
    'pickup_date', o.pickup_date,
    'pickup_time_slot', o.pickup_time_slot,
    'total_amount', o.total_amount,
    'payment_method', o.payment_method,
    'payment_status', o.payment_status,
    'placed_at', o.placed_at,
    'picked_up_at', o.picked_up_at,
    'in_cleaning_at', o.in_cleaning_at,
    'out_for_delivery_at', o.out_for_delivery_at,
    'delivered_at', o.delivered_at,
    'customer_confirmed_at', o.customer_confirmed_at,
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'service_name', oi.service_name,
            'variant_label', oi.variant_label,
            'quantity', oi.quantity,
            'unit_label', oi.unit_label,
            'line_total', oi.line_total
          )
          order by oi.id asc
        )
        from public.order_items oi
        where oi.order_id = o.id
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from public.orders o
  where upper(o.order_code) = v_code
  limit 1;

  return v_result;
end;
$$;

create or replace function public.confirm_order_delivery(p_order_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_order public.orders%rowtype;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select *
  into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.user_id is distinct from v_user_id then
    raise exception 'You can only confirm delivery for your own orders';
  end if;

  if v_order.status not in ('out_for_delivery', 'delivered') then
    raise exception 'Delivery can only be confirmed once your order is out for delivery or delivered';
  end if;

  if v_order.customer_confirmed_at is null then
    update public.orders
    set customer_confirmed_at = now(),
        status = 'delivered'
    where id = v_order.id
    returning * into v_order;

    -- Notify all admins that the customer confirmed receipt
    insert into public.notifications (user_id, order_id, title, message, channel)
    select
      p.id,
      v_order.id,
      'Customer Confirmed Delivery — ' || v_order.order_code,
      v_order.customer_name || ' confirmed that order ' || v_order.order_code || ' has arrived.',
      'in_app'
    from public.profiles p
    where p.role = 'admin';

    -- Notify assigned rider (if assigned and not already an admin)
    if v_order.rider_id is not null then
      insert into public.notifications (user_id, order_id, title, message, channel)
      select
        p.id,
        v_order.id,
        'Delivery Confirmed by Customer — ' || v_order.order_code,
        v_order.customer_name || ' confirmed receipt of order ' || v_order.order_code || '.',
        'in_app'
      from public.profiles p
      where p.id = v_order.rider_id
        and p.role <> 'admin';
    end if;
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'order_code', v_order.order_code,
    'status', v_order.status,
    'delivered_at', v_order.delivered_at,
    'customer_confirmed_at', v_order.customer_confirmed_at
  );
end;
$$;

revoke all on function public.confirm_order_delivery(bigint) from public, anon;
grant execute on function public.confirm_order_delivery(bigint) to authenticated;
