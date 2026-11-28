-- Urban Wash Migration 005: Complete Real-Time Notifications for Admins, Riders & Customers
-- Ensures admins are alerted on new bookings, rider progress, and cancellations,
-- and riders are alerted on assignments, ready-for-delivery updates, and cancellations.

create or replace function private.notify_on_order_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_message text;
  v_actor_id uuid;
begin
  v_actor_id := auth.uid();

  if tg_op = 'INSERT' then
    -- Skip demo seed rows
    if coalesce(new.is_demo, false) then
      return new;
    end if;

    -- 1. Notify customer
    if new.user_id is not null then
      insert into public.notifications (user_id, order_id, title, message, channel)
      values (
        new.user_id,
        new.id,
        'Booking Confirmed — ' || new.order_code,
        'Your pickup is scheduled for ' || to_char(new.pickup_date, 'Mon DD, YYYY') || ' (' || new.pickup_time_slot || ').',
        'in_app'
      );
    end if;

    -- 2. Notify all admins of new incoming order
    insert into public.notifications (user_id, order_id, title, message, channel)
    select
      p.id,
      new.id,
      'New Order Received — ' || new.order_code,
      new.customer_name || ' booked a pickup at ' || new.pickup_address || ' (' || to_char(new.pickup_date, 'Mon DD') || ', KSh ' || to_char(new.total_amount, 'FM999,999,990') || ').',
      'in_app'
    from public.profiles p
    where p.role = 'admin'
      and p.id is distinct from v_actor_id;

    -- 3. Notify pre-assigned rider if set on insert
    if new.rider_id is not null then
      insert into public.notifications (user_id, order_id, title, message, channel)
      values (
        new.rider_id,
        new.id,
        'New Rider Assignment — ' || new.order_code,
        'Assigned pickup/delivery at ' || new.pickup_address || ' (' || to_char(new.pickup_date, 'Mon DD') || ').',
        'in_app'
      );
    end if;

    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- 1. Notify customer on status change
    if new.status is distinct from old.status and new.user_id is not null then
      case new.status
        when 'picked_up' then
          v_title := 'Order Picked Up — ' || new.order_code;
          v_message := 'Our rider has collected your laundry and is heading to the Urban Wash facility.';
        when 'in_cleaning' then
          v_title := 'Now In Cleaning — ' || new.order_code;
          v_message := 'Your clothes are being washed and cared for with gentle eco-detergents.';
        when 'out_for_delivery' then
          v_title := 'Out for Delivery — ' || new.order_code;
          v_message := 'Fresh and folded! Your order is on its way to ' || new.pickup_address || '.';
        when 'delivered' then
          v_title := 'Delivered — ' || new.order_code;
          v_message := 'Your laundry has been delivered. Thank you for choosing Urban Wash!';
        when 'cancelled' then
          v_title := 'Order Cancelled — ' || new.order_code;
          v_message := 'Order ' || new.order_code || ' has been cancelled.';
        else
          v_title := 'Order Updated — ' || new.order_code;
          v_message := 'Order status changed to ' || replace(new.status, '_', ' ') || '.';
      end case;

      insert into public.notifications (user_id, order_id, title, message, channel)
      values (new.user_id, new.id, v_title, v_message, 'in_app');
    end if;

    -- 2. Notify rider when newly assigned
    if new.rider_id is not null and new.rider_id is distinct from old.rider_id then
      insert into public.notifications (user_id, order_id, title, message, channel)
      values (
        new.rider_id,
        new.id,
        'New Rider Assignment — ' || new.order_code,
        'Assigned pickup/delivery at ' || new.pickup_address || ' (' || to_char(new.pickup_date, 'Mon DD') || ').',
        'in_app'
      );
    -- 3. Notify already-assigned rider when order becomes ready for delivery or cancelled
    elsif new.rider_id is not null
      and new.status is distinct from old.status
      and new.rider_id is distinct from v_actor_id then
      if new.status = 'out_for_delivery' then
        insert into public.notifications (user_id, order_id, title, message, channel)
        values (
          new.rider_id,
          new.id,
          'Ready for Delivery — ' || new.order_code,
          'Order ' || new.order_code || ' is washed and ready for doorstep delivery to ' || new.pickup_address || '.',
          'in_app'
        );
      elsif new.status = 'cancelled' then
        insert into public.notifications (user_id, order_id, title, message, channel)
        values (
          new.rider_id,
          new.id,
          'Assigned Order Cancelled — ' || new.order_code,
          'Order ' || new.order_code || ' at ' || new.pickup_address || ' has been cancelled.',
          'in_app'
        );
      end if;
    end if;

    -- 4. Notify admins when rider/customer changes status (skip actor to avoid self-spam)
    if new.status is distinct from old.status
      and new.status in ('picked_up', 'out_for_delivery', 'delivered', 'cancelled') then
      case new.status
        when 'picked_up' then
          v_title := 'Pickup Collected — ' || new.order_code;
          v_message := 'Order ' || new.order_code || ' (' || new.customer_name || ') has been picked up.';
        when 'out_for_delivery' then
          v_title := 'Out for Delivery — ' || new.order_code;
          v_message := 'Order ' || new.order_code || ' is now out for delivery to ' || new.pickup_address || '.';
        when 'delivered' then
          v_title := 'Order Delivered — ' || new.order_code;
          v_message := 'Order ' || new.order_code || ' for ' || new.customer_name || ' has been marked delivered.';
        when 'cancelled' then
          v_title := 'Order Cancelled — ' || new.order_code;
          v_message := new.customer_name || '''s order ' || new.order_code || ' was cancelled.';
      end case;

      insert into public.notifications (user_id, order_id, title, message, channel)
      select
        p.id,
        new.id,
        v_title,
        v_message,
        'in_app'
      from public.profiles p
      where p.role = 'admin'
        and p.id is distinct from v_actor_id;
    end if;
  end if;

  return new;
end;
$$;
