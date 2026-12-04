# Shongeachi

Shongeachi (সঙ্গে আছি, "I am with you") coordinates care in Dhaka for parents whose children live away. This repository holds the web app and its backend, in English and Bangla, backed by PostgreSQL (Neon).

The sample family, staff and records are invented. They appear only in demo mode.

## What is in it

- A public website and a family app
- Screens for the care manager, the desk and the office, and a public emergency card page
- One-time code sign in (codes emailed through Resend), seven roles and server-side rules, stored in PostgreSQL
- Reading of prescription and receipt photos with Google's Gemini API
- An English / Bangla switch

## Run it

You need [Node.js](https://nodejs.org) 24 or newer (built with 26) and a PostgreSQL database, such as a free [Neon](https://neon.tech) project.

1. Copy `prototype/.env.example` to `prototype/.env.local` and set `DATABASE_URL` to the database's connection string.
2. Then:

```
cd prototype
npm install
npm run build
npm start
```

Open http://localhost:4173. For development, use `npm run dev` (http://localhost:5173). Run the tests with `npm test`: they use an in-memory Postgres (PGlite) and never touch your database.

The server creates its tables on start (`npm run migrate` does only that). Locally, demo mode is on, and the sample family and accounts are added to an empty database. To test it, see [Testing the prototype](#testing-the-prototype).

## Deploy it

The app is one Node server (`npm start`) and one Postgres database. Any platform that runs Docker or Node works: Render, Railway, Fly.io, Google Cloud Run, or a VPS. A [`Dockerfile`](prototype/Dockerfile) is in `prototype/`.

1. **Database.** Use a separate Neon project or branch for production, never the one with sample data. Copy its pooled connection string.
2. **Mail.** Create a [Resend](https://resend.com) account, verify your sending domain and make an API key.
3. **Settings** on the platform (all listed in [`.env.example`](prototype/.env.example)):

   | Setting | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | the production connection string |
   | `PUBLIC_URL` | the site's address, such as `https://app.shongeachi.com` |
   | `APP_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
   | `RESEND_API_KEY`, `MAIL_FROM` | from Resend, such as `Shongeachi <signin@shongeachi.com>` |
   | `GEMINI_API_KEY` | optional: a **paid** key, so documents are not kept by Google |

   With `NODE_ENV=production` the server will not start if one is missing. Demo mode is off unless `DEMO_MODE=1`.
4. **Build and start.** With Docker, point the platform at `prototype/Dockerfile`. Without it: build command `npm ci && npm run build`, start command `npm start`, root directory `prototype`. Health check path: `/healthz`.
5. **First accounts.** Nobody can sign up for a role on the site. From a computer with the production `DATABASE_URL`, add the staff, starting with an administrator:

   ```
   npm run user -- add admin@shongeachi.com "Your name" admin
   npm run user -- add carer@shongeachi.com "Rumana Akter" carer "Care manager"
   npm run user -- list
   npm run user -- disable someone@example.com
   ```

   Roles: `owner`, `member`, `viewer`, `carer`, `desk`, `lead`, `admin`.

6. **Families.** The administrator adds each family in the app (**Office**, **Accounts**, **Add a family**), with the parents and the owner's email, and links care managers to it there. One care manager can serve many families; each family has one main care manager and any number of backups. The same can be done from the command line:

   ```
   npm run user -- families                                  each family with its people
   npm run user -- add sister@family.com "Mitu Chowdhury" member
   npm run user -- join sister@family.com chowdhury          a family account joins a family
   npm run user -- assign carer@shongeachi.com chowdhury main
   npm run user -- unassign carer@shongeachi.com chowdhury
   ```

   A family account sees only its own family. A care manager sees only the families they are linked to, and chooses which one to open on their Today screen. Desk, care lead and administrator work with every family, one at a time, chosen at the top of the screen.

The server runs HTTPS only through the platform (it sets the cookie `Secure`, HSTS, and refuses API calls from other sites). Run one server: sign-in rate limits are kept in its memory.

### Reading photos (optional)

Copy `prototype/.env.example` to `prototype/.env.local` and add your own key from [Google AI Studio](https://aistudio.google.com/apikey). Everything else works without it. Never commit that file.

Use the two documents in `prototype/samples/` only. On the free tier Google may keep and review what is sent, so real prescriptions or receipts must not be uploaded.

### Demo mode

Demo mode is **on by default locally** and **off in production**: anyone who can open the page can sign in as any sample person, and sign-in codes appear on screen. Set `DEMO_MODE=0` to turn it off. Locally the server listens on your own computer only.

## Testing the prototype

### Quick start

You need [Node.js](https://nodejs.org) 24 or newer (check with `node --version`). You also need `DATABASE_URL` in `prototype/.env.local` (see [Run it](#run-it)).

```bash
cd prototype
npm run setup   # installs, builds and fills the database with the sample data and test accounts
npm start
```

Open http://localhost:4173 and choose **Sign in** (top right), or go straight to http://localhost:4173/#/signin.

No `.env` file is needed. `prototype/.env.example` lists the optional settings.

### Test accounts

Sign in has **no passwords**. You type the email, and a 6-digit one-time code is made. Locally no email is sent: in demo mode the code appears on the sign-in screen, and it is also printed in the terminal running `npm start`. In production it is emailed.

| Role | Email | Password | Opens |
| --- | --- | --- | --- |
| User (family member, account owner) | `user@test.com` | none: use the code shown on screen | Family app, `/#/family` |
| Companion (care manager who visits the parents) | `companion@test.com` | none: use the code shown on screen | Care manager app, `/#/care` |

These are made-up test accounts. The other sample accounts (`nadia`, `tanvir`, `shirin`, `farhan`, `rumana`, `shahana`, `imran`, `nasrin`, `admin`, each `@example.com`) also work, and the **Demo** button (bottom right) switches between them with one click.

There are two sample families. The **Rahman family** (Nadia, Tanvir, Shirin and `user@test.com`) and the **Chowdhury family** (Farhan). Rumana is the main care manager of both, Shahana and `companion@test.com` are backups for both. Each family sees only its own records; a care manager switches between their families on the Today screen.

The accounts are added by `npm run seed`, and every time the server starts in demo mode. Running it again is safe: it adds missing accounts and never changes existing data. They are never added in production.

### What to try

**As the user (`user@test.com`)**

- *Today*: the morning call status and what needs you.
- Open **Grab bar in the bathroom** and approve it. The history then shows your approval with your name and time.
- *Care*, *Visits*, *Money*: care items through their stages, visit reports, and spending with the vendor's price and our fee kept apart.
- *More* → *Health record*, *Emergency card*, *Plan*, *Settings*.
- Switch to Bangla with the **বাংলা** button.

**As the companion (`companion@test.com`)**

- *Today*: the day's visits and how each parent likes to be treated.
- **Start visit**: answer the checklist, enter the minutes and **Save visit**. It appears under *Sync* as sent. (Tap **Online** at the top to go offline and see it queue.)
- *Care items*: mark items booked or done. *Expense*: record a cost.
- The companion cannot see family-only things: for example, http://localhost:4173/api/export answers "not allowed".

To put the sample data back after trying things, use **Demo** → **Reset demo**.

### Known limitations

- It is a prototype. All people and records are invented, and no calls, messages or payments are made.
- "User" and "companion" are names used for testing. In the app they are the *owner* (family) and *carer* (care manager) roles. There are seven roles in all.
- In demo mode the date is fixed at 4 December 2026, so the sample data always looks the same. Otherwise the app uses the real Dhaka date and time.
- The care manager app is built around one sample care manager. Any carer account, including the test companion, sees Rumana's visits, and some history still names her.
- Reading prescription and receipt photos needs your own Gemini API key in `prototype/.env.local`. Without it, that one feature is switched off.
- Staff accounts are signed out after 30 minutes idle.

## How it is built

React, TypeScript, Vite and Tailwind CSS, with a server using Node's built-in `http` and `crypto`, and PostgreSQL through `pg`. [FRONTEND_DESIGN.md](FRONTEND_DESIGN.md) describes the design, the screens, the backend, the Bangla mode and the known gaps.

The requirement documents it refers to (such as `shongeachi-srs.md`) are not part of this repository.

## What is still missing before real families use it

The backend (database, sign in, rules, audit log, deployment) is ready. The app itself is not yet ready for real families:

- **Family details are edited only at the start.** A family's parents, contacts and emergency plan are entered when the family is added; there is no screen yet to change them later, to schedule visits or to set the morning-call record. The care manager confirms the facts at the first visit, but the app has no screen to save them.
- **Staff see one family at a time.** The desk's alert queue and the care lead's medicine drafts are for the family chosen at the top of the screen, not all families together.
- **Parents are always "Amma" and "Abba"** in the screens, whatever the family calls them.
- **No calls, SMS, WhatsApp or payments.** Sign-in codes go by email only, so accounts need an email address. The morning call, alerts and payments are shown but not connected to any service.
- **Backups:** Neon keeps restore history (6 hours on the free plan, longer on paid plans). Uploaded documents are stored in the database.
- The Bangla text has not been reviewed by a native speaker.
