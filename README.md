# OjaKart

OjaKart is a mobile-first local shopping discovery website for Nigerian shoppers and neighbourhood businesses. It is built with React, TypeScript, Vite and Supabase.

## Run the site

1. Install Node.js 20 or newer.
2. Run `npm install` from this folder.
3. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from your Supabase project.
4. Run `npm run dev` and open the local address Vite prints.

Without Supabase credentials, the site uses an explicitly labelled preview catalogue. It does not process payments or publish sample data.

## Supabase setup

1. Create a Supabase project and enable email/password sign-in. Set the local and production Auth site/redirect URLs.
2. Run [`supabase/schema.sql`](supabase/schema.sql) in Supabase SQL Editor. It creates or upgrades the OjaKart tables, RLS rules, PostGIS search, storage bucket, subscription plans and admin membership table. The current pilot amounts are ₦5,000/month (Starter, 50 active listings) and ₦15,000/month (Growth, 250 active listings); edit the plan seed before launch if you choose different prices or limits.
3. Add the first administrator by creating/signing up an account, then run the commented `insert into public.admin_users ...` statement at the bottom of the schema with that account's `auth.users.id`. Do not expose this table to public users.
4. Install Supabase CLI, link this project, and deploy the functions in `supabase/functions`: `track-contact`, `start-subscription`, `verify-subscription`, `paystack-webhook`, `moderate-shop`, and `cancel-subscription`.
5. Set Edge Function secrets (never put these in a `VITE_` browser variable):
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `PAYSTACK_SECRET_KEY` (use the Paystack test key during testing)
   - `PAYSTACK_WEBHOOK_SECRET` (optional while only using Paystack's legacy `x-paystack-signature`; required for the timestamped `Paystack-Signature` format)
   - `APP_URL` (the full deployed OjaKart URL, for example `https://ojakart.com`)
   - `CONTACT_HASH_SALT` (for the contact tracking function)
6. In the Paystack dashboard, set the webhook URL to `https://<project-ref>.supabase.co/functions/v1/paystack-webhook` and subscribe to `charge.success`, `invoice.payment_failed`, `subscription.create`, `subscription.disable`, and `subscription.not_renew`. Use Paystack test mode first, complete a real test checkout, and verify the subscription row and webhook delivery before switching to live keys. Paystack recurring subscriptions currently require a payment card.
7. Have each merchant add the shop's correct location. Shoppers can explicitly choose **Use my location**; PostGIS then returns published products inside a 25 km radius ordered by straight-line distance. No shopper coordinates are stored. Shops without coordinates won't appear in GPS radius results.

Shop moderation is restricted to `admin_users`. The admin review screen becomes visible after an administrator signs in; approvals publish the shop and set its verified badge, while rejections keep it hidden. Owners cannot set the review status or verified badge themselves.

## Included

- Responsive shopper storefront, product search, categories, saved items and product details.
- Merchant accounts, shop/product management, stock controls, image uploads and contact counts.
- Paystack recurring checkout, transaction verification and signed webhook billing updates.
- Admin shop review queue, approval/rejection, and database-enforced product limits.
- Consent-based shopper geolocation and PostGIS distance ranking using merchant-provided coordinates.
- Supabase schema, RLS policies, storage and Edge Functions.

This is deployment-ready source, but it is not connected to a live Supabase or Paystack account. Payment credentials, deployment, webhook registration, and first-admin membership must be configured by the account owner. Paid plan amounts are pilot defaults and should be confirmed before public billing. OjaKart does not promise a Google ranking. In-app privacy and terms are draft copy and need local legal review before launch.
