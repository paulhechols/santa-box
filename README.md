# Santa Box

Organizers sign in with Google and share an exchange invitation. Gift Givers join and submit a wishlist in their browser without an account. When the organizer draws names, each guest’s private link opens their assigned recipient’s wishlist. New Gift Givers provide an email address to receive that link after the draw when delivery is enabled.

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
2. Apply the checked-in migrations with the Supabase CLI against the linked project. This requires Supabase CLI authentication, project access, and database credentials if prompted.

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
| `ASSIGNMENT_EMAIL_ENABLED` | `false` until Resend is configured |
| `RESEND_API_KEY` | Resend sending key, stored as a server secret |
| `ASSIGNMENT_EMAIL_FROM` | For example, `Santa Box <gifts@mail.santabox.io>` |
| `ASSIGNMENT_EMAIL_TEST_TO` | An address you control during the production smoke test |
| `CRON_SECRET` | A randomly generated server secret of at least 16 characters |

After redeploying, sign in as organizer A and create an exchange. Sign in as organizer B in a different browser profile and verify that A’s exchange is absent. Open A’s invitation while signed out and join twice with different wishlists. Draw as A and check each private guest link against the expected wishlist. Confirm that A sees only guest counts and aggregate assignment email statuses after the draw.

[Vercel project settings](https://vercel.com/docs/project-configuration/project-settings)

## 4. Assignment email setup

1. Add `mail.santabox.io` as a sending domain in Resend. Add the exact DNS records it displays at GoDaddy and wait for verification. Leave open and click tracking off for private wishlist links.
2. Create a sending-only Resend API key for that domain and set the production email variables above. Set `ASSIGNMENT_EMAIL_ENABLED=true` with `ASSIGNMENT_EMAIL_TEST_TO` set to your inbox and redeploy.
3. Create a fresh exchange. Join with the controlled email address for one Gift Giver and a different test address for the other, then draw while the inbox restriction is set. Verify exactly one message arrives, its private link opens the correct wishlist while signed out, and the organizer only sees aggregate `Accepted by email provider` status. Provider acceptance does not confirm inbox delivery.
4. Remove `ASSIGNMENT_EMAIL_TEST_TO` and redeploy to enable sending to additional addresses. An existing exchange still works through its private links. Gift Givers who joined before email was introduced have no email address on file and receive no assignment email.

The app starts processing email immediately after a draw. Vercel also calls `GET /api/email/process` at 15:00 UTC daily with `Authorization: Bearer <CRON_SECRET>` to drain backlog. Use a scheduler with a shorter interval if the app needs quicker retries. Rate-limited emails return to the queue. Requests with uncertain provider outcomes are marked unknown instead of being resent automatically.

Wishlist updates use a separate worker. Configure a scheduler to call `POST /api/email/wishlist-updates` every minute with `Authorization: Bearer <WISHLIST_EMAIL_CRON_SECRET>`. Use a dedicated server secret and store the scheduler's copy in its secret store. An assigned Gift Giver becomes eligible for one notification 15 minutes after the latest meaningful save.

[Resend domain setup](https://resend.com/docs/dashboard/domains/introduction) · [SMS follow-up](https://github.com/paulhechols/santa-box/issues/9)

## Organizer accounts, invitations, and exchange management

Email and password use the same Supabase organizer accounts and owner IDs as Google sign-in. Gift Givers still use the invitation link without creating an account.

Before releasing email signup to production:

1. In Supabase Authentication, enable the Email provider, new user signup, and **Confirm email**. Configure custom SMTP for Auth emails (Resend can use the existing verified sending domain). This is separate from the app's Resend API configuration.
2. In the **Confirm signup** template, link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`. In the **Reset password** template, link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. Add the exact `/auth/confirm` URL to the Supabase redirect allowlist for each environment where password reset is enabled. Keep the existing Google callback.
3. Apply `20261206174000_organizer_tools.sql` and `20261206180500_rename_exchange.sql` before deploying. Test a new email account, confirmation, sign-in, password reset, and an existing Google organizer. Send a single invitation to a controlled address, then delete a disposable test exchange and confirm that its join and private links no longer work.

Invitation emails reuse the transactional email configuration. While a test inbox restriction is present, it applies to invitations as well. Organizers can send one invitation per address per open exchange, with up to 20 send attempts per organizer per hour. The shareable invitation link is still available. Only the owner can rename or permanently delete an exchange. Renaming preserves all existing links. Deletion removes the exchange, including its Gift Givers, assignments, and queued delivery records.

[Supabase password authentication](https://supabase.com/docs/guides/auth/passwords) · [Supabase custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)

## Site feedback

The footer links to the public feedback form. Set `FEEDBACK_TO_EMAIL` to the inbox designated for Santa Box in Vercel Production. The form uses the existing `RESEND_API_KEY` and `ASSIGNMENT_EMAIL_FROM`. Feedback always goes to the configured inbox. An optional visitor email becomes the reply-to address. The origin screen is reduced to a route name before sending, so invitation and wishlist tokens are excluded.

Use a controlled inbox in a preview environment to test delivery. No database migration is required.

## Editable wishlists, draw review, and follow-up email

Apply the four `20261207000*` migrations in order before deploying this branch. They add settings and queues and keep existing invitations, private tokens, and assignments. A draw checks every unresolved name against the current roster under the same lock used by submissions. A Gift Giver’s private link edits their own wishlist, including after names are drawn.

For optional AI name suggestions, set `OPENAI_API_KEY` on the server. The suggestion action sends the submitted name and the other eligible roster names from that exchange. A suggestion never writes an exclusion. Reviewers can confirm, skip, or resolve any match manually without an API key.

Opt into daily updates and scheduled reminders in each exchange’s settings after saving its time zone. Emails become due at 9 a.m. local time and are sent on the next authorized call to `GET /api/email/process`. The existing Vercel schedule runs daily at 15:00 UTC. For near-local-time delivery across zones, configure an hourly authenticated scheduler with the existing bearer `CRON_SECRET` or use a Vercel plan that allows hourly cron. Only invitations with a recorded provider acceptance after this release can be listed as pending or reminded. The previous reservation records could not distinguish accepted from uncertain sends. Each invite can be reminded once, and assignment resends keep the existing test-inbox allowlist and require ten minutes between requests.
