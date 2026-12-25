# Finreminder

Tracks subscriptions, shows what they cost, and sends a phone notification before each payment.

React + Vite in `src/`, Hono on Cloudflare Workers in `worker/`, date logic in `shared/`, database in `migrations/`.

## Run on your computer

```bash
npm install
npm run setup      # creates .dev.vars with your password and keys
npm run db:local   # creates the local database
npm run dev        # http://localhost:8787
```

Your password is the `APP_PASSWORD` line in `.dev.vars`. You can change it (12 characters or more). Never share or commit this file.

`npm test` runs the tests, `npm run typecheck` checks the types.

## Put it online (free)

You need a free account at https://dash.cloudflare.com/sign-up.

1. `npx wrangler login`
2. `npx wrangler d1 create finreminder`. If it offers to edit the configuration for you, say no.
3. Copy the `database_id` it prints into the existing `d1_databases` entry in `wrangler.jsonc`:
   `{ "binding": "DB", "database_name": "finreminder", "database_id": "...", "migrations_dir": "migrations" }`
4. `npm run db:remote`
5. `npm run deploy`. The first time, it asks you to pick a workers.dev name, then prints the app's address.
6. `npm run secrets:remote` uploads the password and keys from `.dev.vars`. Nobody can sign in before this step.

Adding the `database_id` starts a new local database, so run `npm run db:local` again before `npm run dev`.

To update later, run `npm run deploy` (and `npm run db:remote` first if there are new files in `migrations/`).

## Set up the iPhone

1. Open the address in Safari, tap Share, then Add to Home Screen.
2. Open Finreminder from the new icon and sign in.
3. Tap Notifications, Turn on notifications, then Send a test.

## Reminders

Sent at 08:00 UTC (09:00 in Poland in winter, 10:00 in summer). A second run at 16:00 UTC retries anything that failed.
You get one when the reminder window opens and another the day before if you haven't answered. If you chose to cancel, it reminds you daily until you confirm it's done.

Don't regenerate the VAPID keys once notifications are on: every device would have to turn them on again.
