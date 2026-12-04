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

The database is created with sample data on first start, in `prototype/server/data/`.

### Reading photos (optional)

Copy `prototype/.env.example` to `prototype/.env.local` and add your own key from [Google AI Studio](https://aistudio.google.com/apikey). Everything else works without it. Never commit that file.

Use the two documents in `prototype/samples/` only. On the free tier Google may keep and review what is sent, so real prescriptions or receipts must not be uploaded.

### Demo mode

Demo mode is **on by default**: anyone who can open the page can sign in as any sample person, and sign-in codes appear on screen. Set `DEMO_MODE=0` to turn it off. The server listens on your own computer only.

## How it is built

React, TypeScript, Vite and Tailwind CSS, with a server using Node's built-in `http`, `sqlite` and `crypto`. [FRONTEND_DESIGN.md](FRONTEND_DESIGN.md) describes the design, the screens, the backend, the Bangla mode and the known gaps.

The requirement documents it refers to (such as `shongeachi-srs.md`) are not part of this repository.

## Before any real use

It has no deployment, HTTPS, backups or encryption at rest, and sends no calls, messages or payments. Some sample health details are bundled in the page itself. The Bangla text has not been reviewed by a native speaker.
