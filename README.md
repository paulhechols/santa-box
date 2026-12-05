# Santa Box

Organizers sign in with Google and share an exchange invitation. Guests join and submit a wishlist in their browser without an account. When the organizer draws names, each guest’s private link opens their assigned recipient’s wishlist. Guests who opt in also receive that link by SMS once live delivery is enabled.

## Local development

Use Node.js 24 and npm.

```sh
npm ci
cp .env.example .env.local
npm run dev
npm test
npm run build
```

Open `http://localhost:3000`. The build and landing page work with empty credentials. For local Google sign-in and exchange testing, use the Supabase values below or a separate development project and register the corresponding callback URLs. `npm test` applies the migration to disposable Postgres and checks owner isolation with two organizer identities, guest links, and the delivery queue.

## 1. Supabase

1. Open project `yvxvcfneookpgjdsoduf` in the Square 205 organization. Its URL is `https://yvxvcfneookpgjdsoduf.supabase.co`.
2. Apply the checked-in migration with the Supabase CLI against the linked project. This requires Supabase CLI authentication, project access, and database credentials if prompted.

   ```sh
   npx supabase login
   npx supabase link --project-ref yvxvcfneookpgjdsoduf
   npx supabase db push
   ```

3. In **Authentication → URL Configuration**, set **Site URL** to `https://santabox.io`. Add `https://santabox.io/auth/callback` and `http://localhost:3000/auth/callback` to **Redirect URLs**. Keep the Data API enabled with `public` exposed. The `santa_box` schema should stay outside the exposed schemas.
4. In **Settings → API Keys**, get the publishable key for `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and a secret key for `SUPABASE_SECRET_KEY`. The app uses the secret only on the server. Browser roles have no direct access to the exchange tables or RPCs. The organizer’s verified Google user ID scopes every organizer operation.

[Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

## 2. Google OAuth

1. In Google Cloud project `santa-box-516820`, open **Google Auth Platform**. Set up branding, the support and developer contact emails, and an **External** audience for organizers using personal Google accounts. Add `openid`, `email`, and `profile` if the scopes are requested in **Data Access**. Add both organizer accounts as test users while the app is in Testing, then publish the consent app when ready for general organizer access.
2. In **Clients**, create an OAuth client of type **Web application**. Set the authorized redirect URI to `https://yvxvcfneookpgjdsoduf.supabase.co/auth/v1/callback`. The server-side PKCE flow does not require an authorized JavaScript origin. The local and production app callbacks from step 1 belong in Supabase’s allowlist.
3. In Supabase **Authentication → Sign In / Providers → Google**, enable Google and save the Google **Client ID** and **Client Secret** there.

[Google sign-in setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## 3. Vercel

Use the existing `santa-box` Vercel project linked to `paulhechols/santa-box`, with production branch **main** and root directory `.`. The checked-in `vercel.json` selects the **Next.js** framework even if the project was originally configured for a static site. Set Node.js to **24.x**, install command `npm ci`, and build command `npm run build`. Clear any output directory override so Vercel can use the Next.js default. In **Domains**, assign `santabox.io` and apply the DNS records Vercel displays for that domain.

Add these **Production** variables before redeploying. Use `.env.local` for development, with `APP_URL=http://localhost:3000`. Configured previews need their own `APP_URL` and exact Supabase callback allowlist entry. Use a separate Supabase project for preview test data.

| Variable | Production value |
| --- | --- |
| `APP_URL` | `https://santabox.io` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://yvxvcfneookpgjdsoduf.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Supabase server secret key |
| `SMS_PROVIDER` | `test` until the controlled delivery test |
| `SMS_SENDER_APPROVED` | `false` until provider approval |
| `SMS_DELIVERY_VERIFIED` | `false` until the controlled test passes |
| `CRON_SECRET` | A randomly generated server secret of at least 16 characters |

After redeploying, sign in as organizer A and create an exchange. Sign in as organizer B in a different browser profile and verify that A’s exchange is absent. Open A’s invitation while signed out and join twice with different wishlists. Draw as A and check each private guest link against the expected wishlist. Confirm that A sees only guest counts and aggregate SMS delivery statuses after the draw.

[Vercel project settings](https://vercel.com/docs/project-configuration/project-settings)

## 4. SMS setup and release gate

- **Development.** Set `SMS_PROVIDER=test` and opt in with a fictional number such as `+12025550123` (any number in `+12025550100`–`+12025550199`). The result is **Simulated** and makes no provider request. Other opt-in numbers stay queued while test mode is active. Check the actual wishlist from the private link returned by the join flow.
- **Dialpad.** Obtain SMS API access and an approved messaging campaign and sender. Set `DIALPAD_API_KEY`, `DIALPAD_FROM_NUMBER` to the approved E.164 number, and `DIALPAD_WEBHOOK_SECRET`. Register `https://santabox.io/api/sms/dialpad` as a signed webhook using that exact secret and subscribe to outbound SMS status updates (`status=true`). Keep message content export disabled. Select `SMS_PROVIDER=dialpad`.
- **Telnyx fallback.** Configure a messaging profile with an approved SMS-capable number and any required campaign registration. Set `TELNYX_API_KEY`, `TELNYX_FROM_NUMBER` to that E.164 number, and `SMS_PROVIDER=telnyx`. The worker polls Telnyx for final status. Provider choice is explicit so a timeout never triggers a duplicate text through the fallback.
- **Controlled delivery test.** After sender approval, set `SMS_SENDER_APPROVED=true`, keep `SMS_DELIVERY_VERIFIED=false`, and set `SMS_SMOKE_TEST_TO` to a consenting tester’s E.164 number. Only that number can receive a real text in this mode. Draw a new test exchange, confirm the handset receives exactly one SMS, open the link in a signed-out browser and confirm it opens the assigned recipient’s wishlist, and verify that the organizer sees **Delivered**. Confirm that a guest who did not opt in receives no text. Then remove `SMS_SMOKE_TEST_TO`, set `SMS_DELIVERY_VERIFIED=true`, and redeploy. Repeat the controlled test before enabling a different sender or provider.
- **Background delivery.** The app starts processing the queue after the draw. The checked-in Vercel schedule calls `GET /api/sms/process` daily at `15:00 UTC` to process remaining messages and check Telnyx status. For faster processing, use `* * * * *` on a Vercel plan that supports minute-level schedules, or configure a scheduler to call the same endpoint with `Authorization: Bearer <CRON_SECRET>`. A provider timeout or interrupted request can leave a message marked **Delivery unknown**. Check the provider record before taking any action that could send it again.

[Dialpad send API](https://developers.dialpad.com/reference/smssend) · [Dialpad delivery events](https://developers.dialpad.com/docs/sms-events) · [Telnyx messages API](https://developers.telnyx.com/api-reference/messages/send-a-message) · [Vercel cron limits](https://vercel.com/docs/cron-jobs/usage-and-pricing)
