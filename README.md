# Shongeachi

Shongeachi (সঙ্গে আছি, "I am with you") coordinates care in Dhaka for parents whose children live away. This repository holds a prototype with a working backend, in English and Bangla.

All people, numbers and records in it are invented. It is not ready for real use.

## What is in it

- A public website and a family app
- Screens for the care manager, the desk and the office, and a public emergency card page
- One-time code sign in, seven roles and server-side rules, stored in SQLite
- Reading of prescription and receipt photos with Google's Gemini API
- An English / Bangla switch

## Run it

You need [Node.js](https://nodejs.org) 24 or newer (built with 26).

```
cd prototype
npm install
npm run build
npm start
```

Open http://localhost:4173. For development, use `npm run dev` (http://localhost:5173). Run the tests with `npm test`.

The database is created with sample data on first start, in `prototype/server/data/`. To test it, see [Testing the prototype](#testing-the-prototype).

### Reading photos (optional)

Copy `prototype/.env.example` to `prototype/.env.local` and add your own key from [Google AI Studio](https://aistudio.google.com/apikey). Everything else works without it. Never commit that file.

Use the two documents in `prototype/samples/` only. On the free tier Google may keep and review what is sent, so real prescriptions or receipts must not be uploaded.

### Demo mode

Demo mode is **on by default**: anyone who can open the page can sign in as any sample person, and sign-in codes appear on screen. Set `DEMO_MODE=0` to turn it off. The server listens on your own computer only.

## Testing the prototype

### Quick start

You need [Node.js](https://nodejs.org) 24 or newer (check with `node --version`). Nothing else: the database is SQLite, built into Node.

```bash
cd prototype
npm run setup   # installs, builds and creates the database with test accounts
npm start
```

Open http://localhost:4173 and choose **Sign in** (top right), or go straight to http://localhost:4173/#/signin.

No `.env` file is needed. `prototype/.env.example` lists the optional settings.

### Test accounts

Sign in has **no passwords**. You type the email, and a 6-digit one-time code is made. No email is sent: in demo mode (on by default) the code appears on the sign-in screen, and it is also printed in the terminal running `npm start`.

| Role | Email | Password | Opens |
| --- | --- | --- | --- |
| User (family member, account owner) | `user@test.com` | none: use the code shown on screen | Family app, `/#/family` |
| Companion (care manager who visits the parents) | `companion@test.com` | none: use the code shown on screen | Care manager app, `/#/care` |

These are made-up test accounts. The other sample accounts (`nadia`, `tanvir`, `shirin`, `rumana`, `imran`, `nasrin`, `admin`, each `@example.com`) also work, and the **Demo** button (bottom right) switches between them with one click.

The accounts are added by `npm run seed`, and again every time the server starts. Running it again is safe: it adds missing accounts and never changes existing data.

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

To put the sample data back after trying things, use **Demo** → **Reset demo**, or delete `prototype/server/data/` and start again.

### Known limitations

- It is a prototype. All people and records are invented, and no calls, messages or payments are made.
- "User" and "companion" are names used for testing. In the app they are the *owner* (family) and *carer* (care manager) roles. There are seven roles in all.
- The date in the app is fixed at 4 December 2026, so the sample data always looks the same.
- The care manager app is built around one sample care manager. Any carer account, including the test companion, sees Rumana's visits, and some history still names her.
- Reading prescription and receipt photos needs your own Gemini API key in `prototype/.env.local`. Without it, that one feature is switched off.
- Staff accounts are signed out after 30 minutes idle.
- The server listens on `localhost` only.

## How it is built

React, TypeScript, Vite and Tailwind CSS, with a server using Node's built-in `http`, `sqlite` and `crypto`. [FRONTEND_DESIGN.md](FRONTEND_DESIGN.md) describes the design, the screens, the backend, the Bangla mode and the known gaps.

The requirement documents it refers to (such as `shongeachi-srs.md`) are not part of this repository.

## Before any real use

It has no deployment, HTTPS, backups or encryption at rest, and sends no calls, messages or payments. Some sample health details are bundled in the page itself. The Bangla text has not been reviewed by a native speaker.
