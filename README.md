# Urban Wash Kenya

Full-stack laundry & dry-cleaning web application built with **Next.js (App Router)**, **Tailwind CSS**, and **Supabase** (Auth, Postgres + RLS, Storage, Realtime, and RPCs).

## Features

- **Public Storefront (`/`, `/services`)**: Responsive hero, transparent KSh pricing cards, 10kg+ automatic bulk discount, and mobile bottom navigation.
- **4-Step Booking Wizard (`/booking`)**: Service & duvet size selection, pickup date/slot, Kenyan contact & address details, simulated M-Pesa STK Push / Cash on Delivery, and instant order confirmation (`UW...`).
- **Live Order Tracking (`/track`)**: Sanitized public tracking by order code (`UW12345`, `UW12344`, `UW12343`) with a 5-stage progress timeline and live updates.
- **Customer Dashboard (`/dashboard`)**: Order metrics, order detail dialog with cancellation while pending pickup, **one-click Customer Delivery Confirmation**, profile photo uploads, real-time pop-up notifications, and notification/password settings.
- **Rider Dispatch Portal (`/rider`)**: Active pickup & delivery queue, one-tap stage progression (`Picked Up` → `In Cleaning` → `Out for Delivery` → `Delivered`), COD collection tracking, Google Maps & WhatsApp shortcuts, completed run history, and live dispatch alerts.
- **Admin Operations Console (`/admin`)**:
  - **Main Admin & Granular Permissions**: Main Admins have full access across all modules and can grant/revoke individual module access (`Overview`, `Orders`, `Services`, `Users`, `Alerts`) for delegated admins in `/admin/users` (enforced via server guards, Postgres triggers, and RLS).
  - **Dispatch & Orders (`/admin/orders`)**: Kanban & table views, rider assignment, walk-in order creation, payment reconciliation, CSV export, and customer delivery confirmation status.
  - **Services & Pricing (`/admin/services`)**: Manage KSh pricing, bulk thresholds, and service visibility.
  - **Broadcast & Alerts (`/admin/notifications`)**: Send targeted notifications with ops templates and live audit log.
- **Global Real-Time Pop-Up Notifications**: Instant top-right toast alerts for Admins, Riders, and Customers whenever new orders, assignments, status updates, or delivery confirmations occur.

## Local Development

1. Install dependencies (Node `>=20.9.0`):
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure your Supabase project URL and publishable key:
   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
   ```
3. Apply all SQL migrations in `supabase/migrations/` in order to your Supabase project:
   1. `001_initial_schema.sql` — Core tables, triggers, RLS, RPCs, and Realtime publication
   2. `002_seed_services_and_demo_orders.sql` — Services catalog and demo tracking orders
   3. `003_storage_avatars.sql` — Public `avatars` storage bucket and owner-scoped RLS
   4. `004_customer_delivery_confirmation.sql` — Customer delivery confirmation column & RPC
   5. `005_complete_realtime_notifications.sql` — Role-aware triggers for Admin, Rider, and Customer alerts
   6. `006_main_admin_and_permissions.sql` — Main Admin flag, granular admin module permissions, and RLS guards
4. Bootstrap your first **Main Admin** in the Supabase SQL Editor after signing up:
   ```sql
   update public.profiles
   set role = 'admin', is_main_admin = true
   where email = 'your-admin@example.com';
   ```
5. Start the development server:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Create production build
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
- `npm test` — Run unit tests (`tests/*.test.mts`)

## Self-Hosting / Deployment Notes

- **Runtime:** Node `>=20.9.0` (Node 22 LTS recommended)
- **Build Command:** `npm ci && npm run build`
- **Start Command:** `npm run start`
- **Required Environment Variables:**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- **Supabase Auth URL Configuration**: In **Supabase Dashboard → Authentication → URL Configuration**, set:
  - **Site URL:** `https://<your-domain>`
  - **Redirect URLs:** `https://<your-domain>/auth/callback`
- *(A `render.yaml` Blueprint is also included if deploying on Render.)*
