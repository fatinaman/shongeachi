# Shongeachi

Shongeachi (সঙ্গে আছি, "I am with you") coordinates care in Dhaka for parents whose children live away. This repository holds the web app and its backend, in English and Bangla, backed by PostgreSQL (Supabase).

The sample family, staff and records are invented. They appear only in demo mode.

## What is in it

- A public website and a family app
- Screens for the care manager, the desk and the office, and a public emergency card page
- Sign in with a password or a one-time email link (email through Brevo), a second step by emailed code for owners and staff, seven roles and server-side rules, stored in PostgreSQL
- Reading of prescription and receipt photos with Google's Gemini API
- An English / Bangla switch

## Run it

You need [Node.js](https://nodejs.org) 24 or newer (built with 26) and a PostgreSQL database, such as a free [Supabase](https://supabase.com) project.

1. Copy `.env.example` to `.env.local` and set `DATABASE_URL` to the database's connection string.
2. Then:

```
npm install
npm run build
npm start
```

Open http://localhost:4173. For development, use `npm run dev` (http://localhost:5173). Run the tests with `npm test`: they use an in-memory Postgres (PGlite) and never touch your database.

The server creates its tables on start (`npm run migrate` does only that). Locally, demo mode is on, and the sample family and accounts are added to an empty database. To test it, see [Testing](#testing).

## Deploy it

The app is one Node server (`npm start`) and one Postgres database. Any platform that runs Docker or Node works: Render, Railway, Fly.io, Google Cloud Run, or a VPS. A [`Dockerfile`](Dockerfile) is in ``.

1. **Database.** Use a separate Supabase project for production, never the one with sample data. Copy its *Session pooler* connection string (Connect → Session pooler): the direct `db.<ref>.supabase.co` address works over IPv6 only. Supabase signs its certificates with its own root, which the app trusts for supabase.com addresses (`server/supabase-ca.pem`), so the connection is fully checked. A password with `@`, `:` or `/` must be URL-encoded in the string (`@` is `%40`).
2. **Mail.** Create a [Brevo](https://www.brevo.com) account, add and verify your sender (Senders, domains and dedicated IPs), then make an API key (SMTP & API, API keys).
3. **Settings** on the platform (all listed in [`.env.example`](.env.example)):

   | Setting | Value |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | the production connection string |
   | `PUBLIC_URL` | the site's address, such as `https://app.shongeachi.com` |
   | `APP_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"` |
   | `BREVO_API_KEY`, `MAIL_FROM` | from Brevo; the sender, such as `Shongeachi <signin@shongeachi.com>` |
   | `GEMINI_API_KEY` | optional: a **paid** key, so documents are not kept by Google |

   With `NODE_ENV=production` the server will not start if one is missing. Demo mode is off unless `DEMO_MODE=1`.
4. **Build and start.** With Docker, point the platform at `Dockerfile`. Without it: build command `npm ci && npm run build`, start command `npm start`. Health check path: `/healthz`.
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

Copy `.env.example` to `.env.local` and add your own key from [Google AI Studio](https://aistudio.google.com/apikey). Everything else works without it. Never commit that file.

Use the two documents in `samples/` only. On the free tier Google may keep and review what is sent, so real prescriptions or receipts must not be uploaded.

### Demo mode

Demo mode is **on by default locally** and **off in production**: anyone who can open the page can sign in as any sample person, and sign-in links and codes appear on screen. Set `DEMO_MODE=0` to turn it off. Locally the server listens on your own computer only.

## Testing

### Quick start

You need [Node.js](https://nodejs.org) 24 or newer (check with `node --version`). You also need `DATABASE_URL` in `.env.local` (see [Run it](#run-it)).

```bash
npm run setup   # installs, builds and fills the database with the sample data and test accounts
npm start
```

Open http://localhost:4173 and choose **Sign in** (top right), or go straight to http://localhost:4173/#/signin.

No `.env` file is needed. `.env.example` lists the optional settings.

### Test accounts

There are two ways to sign in, both on http://localhost:4173/#/signin:

- **Password.** Type the email (or username) and password. Family owners and staff then type a 6-digit code that is emailed to them (the second step the SRS asks for, FR-09). Family members and viewers go straight in.
- **Email me a link.** Type the email (or username) and a one-time sign-in link is emailed. It works once, for 15 minutes. Use it also when you forget your password: once in, choose a new one under *Your account*.

**Supabase Auth.** With `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` set in `.env.local`, Supabase checks the passwords and makes and emails the codes and links (its code may be 6 to 10 digits; this project sends 8). Roles and families stay in the app's own tables. For the sample and test accounts, in demo mode, the code and link are shown on the sign-in screen instead of emailed; any other account gets a real email from Supabase. Existing passwords move to Supabase the first time each person signs in. In the Supabase dashboard:

- *Authentication → Emails → SMTP Settings*: set your own sender (Brevo works). Supabase's built-in sender only sends a few emails an hour and only to your team's addresses.
- *Authentication → Emails → Templates → Magic Link*: include the code and our link, for example `Your Shongeachi code: {{ .Token }}` and `{{ .SiteURL }}/#/signin/link/{{ .TokenHash }}`.
- *Authentication → URL Configuration*: set *Site URL* to where the app runs (http://localhost:5173 locally), and add it under *Redirect URLs*.
- *Authentication → Sign In / Providers*: turn off *Allow new users to sign up*. Accounts are made by the app, never by visitors.

Without the Supabase settings the app keeps its own passwords, codes and links. Then, until `BREVO_API_KEY` and `MAIL_FROM` are set, no email is sent: in demo mode the code and the link appear on the sign-in screen, and they are also printed in the terminal running the server.

Every sample and test account has the password **`Shongeachi@2026`**.

| Role | Email | Username | Password | Opens |
| --- | --- | --- | --- | --- |
| User (family member, account owner) | `user@test.com` | `testuser` | `Shongeachi@2026`, then the code shown on screen | Family app, `/#/family` |
| Companion (care manager who visits the parents) | `companion@test.com` | `testcompanion` | `Shongeachi@2026`, then the code shown on screen | Care manager app, `/#/care` |
| Administrator | `admin@example.com` | `admin` | `Shongeachi@2026`, then the code shown on screen | Office, `/#/office` |

These are made-up test accounts. The other sample accounts (`nadia`, `tanvir`, `shirin`, `farhan`, `rumana`, `shahana`, `imran`, `nasrin`, each `@example.com`, with their first name as username) also work, and the **Demo** button (bottom right) switches between them with one click.

Everyone can change their own name, username and password: *More* → *Your account* in the family app, the name at the top of the care manager app, and the name in the header of the desk and office screens.

**Parents' screen.** Parents don't use an email or password. On their phone they open `/#/parents` and type their family's 6-digit code once; the phone then stays open on big buttons that call 999, the ambulance, the Shongeachi helpline, their care manager, family and the neighbour. Sample codes: **482 913** (Rahman family) and **715 264** (Chowdhury family). The family sees its code on *More* → *Family profile*, where the owner can make a new one; that signs out every phone using the old code. 999 and the helpline can be called without the code.

On a phone or tablet every phone number in the app is a link that starts the call; on a computer it stays plain text. The sample numbers are made up. **Ask … on WhatsApp** on a visit report or an overdue care item opens a WhatsApp chat with the care manager.

**Trying it on a phone.** Run `npm run dev:phone` and open the address it prints under *Network* (for example `http://192.168.0.12:5173`) on a phone on the same Wi-Fi. The server accepts requests from private network addresses (10.x, 172.16–31.x, 192.168.x) as well as localhost and `PUBLIC_URL`; any other address gets "Not allowed."

There are two sample families. The **Rahman family** (Nadia, Tanvir, Shirin and `user@test.com`) and the **Chowdhury family** (Farhan). Rumana is the main care manager of both, Shahana and `companion@test.com` are backups for both. Each family sees only its own records; a care manager switches between their families on the Today screen.

The accounts are added by `npm run seed`, and every time the server starts in demo mode. Running it again is safe: it adds missing accounts, gives the sample password to any that has none, and never changes other data. They are never added in production.

### What to try

**As the user (`user@test.com`)**

- *Today*: the morning call status and what needs you.
- Open **Grab bar in the bathroom** and approve it. The history then shows your approval with your name and time.
- *Care*, *Visits*, *Money*: care items through their stages, visit reports, and spending with the vendor's price and our fee kept apart.
- *More* → *Family profile*: both parents, the care team with their tags, the plan and contacts. **Edit details** to change phone numbers, how each parent is and who else to call.
- *More* → *Health record*, *Emergency card*, *Plan*, *Settings*.
- Switch to Bangla with the **বাংলা** button.

**As the companion (`companion@test.com`)**

- *Today*: the day's visits and how each parent likes to be treated.
- **Start visit**: answer the checklist, enter the minutes and **Save visit**. It appears under *Sync* as sent. (The badge at the top follows the phone's connection. In demo mode, tap **Online** to go offline by hand and see it queue.)
- *Care items*: every family you serve, each under its own heading; mark items booked or done. *Expense*: choose the family, then the item, and record a cost.
- Tap your name at the top for your profile: what the office keeps about you. Change your name or username yourself; for a new phone number, **Ask the office to change it**.
- The companion cannot see family-only things: for example, http://localhost:4173/api/export answers "not allowed".

**As a son or daughter booking care** (no account needed)

- Open http://localhost:4173/#/book (or **Book a visit** at the top), choose a plan, then fill in you, your parents and the service. Choose a password; you are signed in when you send it.
- Your family page shows the booking while it waits. As the administrator, open *Office* → *Bookings*, open it, choose the care manager and the first visit, and **Confirm the booking**. Sign in again as the family: the page now shows the first visit.

**As the care lead (Nasrin)**

- *Office* → *Visit reports*: a visit the companion saved waits here. Read the checklist, write a line for the family and **Approve and send to the family**. The family then sees it under *Visits*.
- *Medicine drafts*: check prescriptions read by software against the page. A handwritten one is marked.

**As the administrator (`admin`)**

- *Office* opens on *Overview*: bookings and applications waiting, families without a main care manager, how full each companion is, and this month's voice notes and spending. Each box opens its section.
- *Accounts*: open **Parents, home and emergency plan** under a family to see everything about them.
- *Companions*: **Phone numbers to change** lists what companions asked for; **Change the number** or **Decline** with a reason. **Edit record** under a companion changes their level, area, skills and checks.
- *Companions*: the map of companions on duty, with families' areas. (As the companion, *Today* → **On duty: share my location**; the browser asks for your location.)
- *Voice notes and receipts*: play voice notes from visits and view or download receipt photos for any family, or download the receipts as a spreadsheet. (Record one as the companion first: **Start visit**, tick *They agreed to be recorded*, **Record**. The browser asks for the microphone.)

**As someone applying to be a companion** (no account needed)

- Open http://localhost:4173/#/apply (also in the footer, *Become a companion*), fill in the form and choose an interview time.
- Then, as the administrator, open *Office* → *Companions*: open the application, tick the four checks, **Save checks and notes**, choose the tag and **Approve**. The new companion can sign in with *Email me a link*.

To put the sample data back after trying things, use **Demo** → **Reset demo**.

### Known limitations

- In demo mode all people and records are invented. The app takes no payments.
- "User" and "companion" are names used for testing. In the app they are the *owner* (family) and *carer* (care manager) roles. There are seven roles in all.
- In demo mode the date is fixed at 4 December 2026, so the sample data always looks the same. Otherwise the app uses the real Dhaka date and time.
- The care manager app is built around one sample care manager. Any carer account, including the test companion, sees Rumana's visits, and some history still names her.
- Reading prescription and receipt photos needs your own Gemini API key in `.env.local`. Without it, that one feature is switched off.
- Staff accounts are signed out after 30 minutes idle.

## How it is built

React, TypeScript, Vite and Tailwind CSS, with a server using Node's built-in `http` and `crypto`, and PostgreSQL through `pg`. [FRONTEND_DESIGN.md](FRONTEND_DESIGN.md) describes the design, the screens, the backend, the Bangla mode and the known gaps.

The requirement documents it refers to (such as `shongeachi-srs.md`) are not part of this repository.

## What is still missing before real families use it

The backend (database, sign in, rules, audit log, deployment) is ready. The app itself is not yet ready for real families:

- **Family details are edited only at the start.** A family's parents, contacts and emergency plan are entered when the family is added; there is no screen yet to change them later, to schedule visits or to set the morning-call record. The care manager confirms the facts at the first visit, but the app has no screen to save them.
- **Staff see one family at a time.** The desk's alert queue and the care lead's medicine drafts are for the family chosen at the top of the screen, not all families together.
- **Parents are always "Amma" and "Abba"** in the screens, whatever the family calls them.
- **No calls, SMS, WhatsApp or payments.** Sign-in links and codes go by email only, so accounts need an email address. The morning call, alerts and payments are shown but not connected to any service.
- **Backups:** Supabase takes daily backups on paid plans; the free plan has none, so export the database yourself (`pg_dump`) if the data matters. Uploaded documents are stored in the database.
- The Bangla text has not been reviewed by a native speaker.
