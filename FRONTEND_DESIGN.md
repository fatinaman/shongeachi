# Shongeachi prototype: how the frontend is made

This describes the code in [`prototype/`](prototype/). It is a prototype with a working backend, in English and Bangla, and every person, number and record in it is invented. What you do is saved in a database on your own computer. The one thing sent elsewhere is a photo you give to the prescription or receipt reader, which goes to Google's Gemini service (section 10).

## 1. Open it

It needs its server. Double-clicking `dist/index.html` no longer works, because the data lives on the server.

**From source** (needs Node.js; built here with Node 26.13 and npm 11.20):

```powershell
cd prototype
```

```powershell
npm install
```

```powershell
npm run dev
```

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:5173 |
| `npm run build` | Type check, then rebuild `dist/index.html` |
| `npm start` | Serve the built page and the API at http://localhost:4173 (run `npm run build` first) |
| `npm run preview` | The same, through Vite |
| `npm test` | Tests of permissions, care item states, money rules, medicines, documents, card codes, sign-in and the audit log (in-memory Postgres) |
| `npm run seed` | Create the tables and add the sample family and accounts (demo databases only) |
| `npm run migrate` | Create or update the tables only |
| `npm run user -- add/list/disable/enable` | Manage real accounts |
| `npm run user -- families/join/assign/unassign` | Link family accounts and care managers to families |

### Demo controls

The button with the slider icon (labelled "Demo" on wide screens) is **not part of the product**. It lets you:

- switch between the family app, care manager app, desk, office, website and emergency page;
- set Amma's morning call to **She called**, **Not yet**, **No call** or **Phone service down**;
- **Reset demo**.

Choosing a view signs you in as that sample person. Changes are stored in the Postgres database (`DATABASE_URL`) until you choose **Reset demo**. With `DEMO_MODE=0` the demo button, shortcuts and on-screen sign-in links and codes are all off.

**Language.** The **বাংলা / English** button in each header switches every screen. The logo stays in English.

**Signing in without the shortcut.** Use `nadia`, `tanvir`, `shirin`, `rumana`, `imran`, `nasrin` or `admin` at `example.com`. No message is sent: the six-digit code appears on screen in demo mode, and in the server window.

### A five-minute walk

1. Family app, **Today**: approve the December medicines.
2. Demo, **Care manager app**: Care items, mark the vendor paid, booked, then done with a note of proof.
3. Family app again: the item now asks you to confirm it was done, and the spend is in **Money**.
4. Demo, **No call**: see the family alert, then close the case from the **Desk** console.
5. **Office**, Medicine drafts: confirm Losartan, then look at Amma's health record and emergency card.
6. **Health record**, Read a prescription: choose `prototype/samples/sample-prescription.png`, send it to the nurse, then check and confirm it in **Office**.
7. **Care manager app**, Expense: pick December medicines and choose `prototype/samples/sample-receipt.png` as the receipt photo, save, then open the receipt in **Money**.

## 2. What it covers

| Surface | Who uses it | Designed for | Address |
|---|---|---|---|
| Public website | Someone looking for help | Phone and desktop | `#/` |
| Family app | Adult children abroad | Phone first, full desktop layout | `#/family` |
| Care manager app | Staff in the home | Phone, offline | `#/care` |
| Desk console | Person handling alerts | Desktop, works on phone | `#/desk` |
| Office | Administrator and care lead | Desktop, works on phone | `#/office` |
| Emergency page | Neighbour or doctor who scans the card | Phone | `#/e/<code>` |
| Parents' screen | The parents themselves | Phone | `#/parents` |

Sources, in order of authority: `shongeachi-srs.md`, `shongeachi-v2.md` and the plans in `shongeachi-plan.md`. `shongeachi-app-design.md` was treated as superseded, the PDF as the original proposal, and `jhamelas.md` as a critique. These documents are not part of this repository.

## 3. Design decisions

The method follows Anthropic's `frontend-design` skill. It was not switched on as a skill in the session, so its instruction file was read from the plugin folder and followed: ground the design in the subject, plan colour, type and layout before coding, put the boldness in one place, and then check the plan against generic defaults.

### Subject and audience

Shongeachi (সঙ্গে আছি, "I am with you") coordinates care for parents in Dhaka. The paying customer is a son or daughter abroad, usually on a phone, often at an odd hour. They want to know three things quickly: is my parent all right, does anything need me, and can I believe what I am told.

### Where the look comes from

The palette, the two typefaces and the wordmark follow a sample frontend supplied with the project (not part of this repository). Two things differ from the sample, both on request: its sunlight photograph is replaced by moving cream marble, and the wordmark is heavier.

### Colour

| Token | Hex | Used for |
|---|---|---|
| `plum` | `#49405b` | Brand, headings in the logo, selected navigation, dark panels |
| `ink` | `#2e2540` | Body text and headings |
| `mauve` | `#54475c` | Secondary text |
| `amber` | `#d98b4e` | The main button, the logo dot, anything waiting for your decision |
| `white`, `cream` | `#fffdf8`, `#fff8ec` | Cards and sheets |
| `sand`, `line` | `#efe4d2`, `#e8d6bc` | Soft fills and borders |
| `leaf` | `#4a6334` | Fine and done. **Added**: the sample has no green |
| `rose` | `#7a2c20` | Late, missed, allergy |

Each has a tint or deep step where needed (all in [`styles.css`](prototype/src/styles.css)). Tailwind's default palette is switched off (`--color-*: initial`), so a colour outside the list does not compile into a class.

### Type

| Role | Face |
|---|---|
| Headings | **Cormorant Garamond** 600 (`display` utility) |
| Words a person said | Cormorant Garamond 500 italic (`font-voice`) |
| Wordmark | Cormorant Garamond 700 |
| Everything else | **Source Sans 3** (variable) |
| Bangla | **Anek Bangla**, Bengali characters only, since the other two have none |

Cormorant looks small for its point size, so `font-size-adjust` draws it larger, and the large sizes have looser line spacing to match. Headings are balanced across lines, and "am"/"pm" never wraps away from its time. The base size is 17px. Amounts and times use tabular figures (`tnum`). All fonts are bundled.

### Logo

`shongeachı` in bold Cormorant, written with a dotless ı, and an amber dot placed over its stem ([`Logo.tsx`](prototype/src/components/Logo.tsx)). Screen readers hear "Shongeachi". The favicon is the ı and its dot on a plum square.

### Background: moving cream marble

[`MarbleBackground.tsx`](prototype/src/components/MarbleBackground.tsx) is a small WebGL shader. It draws pale clouding, soft taupe veins and fine gold hairlines, and bends them slowly over time. There is no image file.

- **Readable first.** The stone uses four pale colours only, and text contrast was measured against the darkest of them (section 12). Most text also sits on a card.
- **Cheap.** 60% resolution, capped at 20 frames a second; the browser stops it while the tab is hidden.
- **Still when asked.** With the device's "reduce motion" setting it draws one frame and stops.
- **Fallback.** Without WebGL the page is flat cream. It is not printed.

To tune it, change `DRIFT` (speed), `VEIN_SIZE_PX` (size of the pattern) or the four colours at the top of the shader.

### Shape and layout

Cards are cream-white on the marble. On desktop the family sidebar sits directly on the stone and the main column is a translucent cream sheet. Amber buttons carry ink text; the next visit is a plum card.

Corner radius shows what a thing is: paper items such as the card and receipts are crisp (`0.25rem`), controls are softer (`0.625rem`), panels softest (`1.125rem`).

```
Desktop (1024px and wider)           Phone
┌──────┬──────────────┬───────┐      ┌───────────────┐
│ side │ main column  │ right │      │ header        │
│ nav  │ status,      │ next  │      │ status        │
│      │ needs you,   │ visit,│      │ needs you     │
│      │ day, report  │ people│      │ day, report…  │
└──────┴──────────────┴───────┘      │ five tabs     │
                                     └───────────────┘
```

### The one signature element: the day line

[`DayLine.tsx`](prototype/src/components/DayLine.tsx) draws one Dhaka day with the same hours in your city underneath.

- Each hour is shaded by local night, twilight or daylight.
- What happened, or is due, sits on the Dhaka strip.
- One "now" line crosses both strips, because it is the same instant.
- A dashed line marks where your date changes.
- A green band marks a good time to call.
- Screen readers get the same information as a sentence and a list.

It exists because the real difficulty for this customer is distance in time as much as in space. The rest of the interface is deliberately quiet around it.

### Rules the interface follows

1. **Say what we know and when.** "Unknown" and "not watched" are states of their own. A broken phone service never looks like a missed call.
2. **A named person on everything.** Every item has one owner; every approval records who and when.
3. **Proof you can open.** Receipts, notes of proof, history.
4. **Two homes, two clocks.** Times are shown in Dhaka time, with yours where it matters.
5. **Withheld is shown as withheld.** If a parent keeps something private, you see that something was held back.

### Avoiding the generic look

Left out on purpose: stock photos of smiling elders, a hero made of big statistics, heart icons, the usual teal healthcare palette, gradient blobs, rows of identical feature cards, small all-capitals labels above headings, arrows on buttons, and fade-in animations on scroll. Numbers appear on lists only where there is a real order. Copy is plain sentence case, and an action keeps the same name from button to confirmation.

### Where the design is weakest

This is my own critique, not user feedback.

- The marble moves by itself and there is **no on-screen pause button** (one was tried and removed on request); only the device's reduce-motion setting stops it. WCAG 2.2 (2.2.2) expects a pause control for moving content like this, so decide this again before real use.
- The serif headings are wide. On a small phone some wrap to two lines, and the "without scrolling" home screen (UI-03) passes with only 19px to spare.
- Family screens are mostly white panels in a column. It is calm and readable, but one screen can look much like another.
- There are no real photographs. The pill box and receipts are drawn stand-ins, so "proof" feels weaker than it would live.
- The day line is dense on a 360px phone. It should be tried with real users.
- The desk and office screens are plain working tables and had less design attention than the family app.

## 4. Technology

| Part | Choice |
|---|---|
| UI | React 19 with TypeScript (strict) |
| Build | Vite 8 |
| Styling | **Tailwind CSS 4** via `@tailwindcss/vite`; tokens in CSS with `@theme` |
| Routing | react-router 8, `HashRouter` |
| Server | Node's own `http` and `crypto`; PostgreSQL (Supabase) through `pg`; PGlite for the tests |
| Bangla | A small translating JSX runtime and a dictionary (section 9b) |
| Icons | lucide-react |
| QR code | qrcode |
| Fonts | `@fontsource-variable/source-sans-3`, `@fontsource/cormorant-garamond`, `@fontsource-variable/anek-bangla` |
| Background | One hand-written WebGL shader, no library |
| Single file | vite-plugin-singlefile |

There is no component library. Components are written for this project.

## 5. Where things are

```
prototype/
  index.html            page shell and favicon
  vite.config.ts        build settings
  server/               the backend (section 9)
  samples/              two invented documents to try it with
  src/
    main.tsx            fonts, styles, start
    App.tsx             all routes, page titles, focus on navigation
    styles.css          Tailwind import, design tokens, base and print rules
    components/
      ui.tsx            buttons, status, panels, headers, fields, dialog, toast
      care.tsx          item rows, progress track, quote, receipt, history, voice note
      DayLine.tsx       the two-city day
      EmergencyCard.tsx printed card and QR code
      Logo.tsx          wordmark with the amber dot
      MarbleBackground.tsx  moving cream marble
      PrescriptionReader.tsx  upload and review
      DraftCheck.tsx    the nurse's check
      DemoPanel.tsx     prototype controls only
    layouts/            FamilyLayout, PublicLayout, StaffShell
    pages/
      public/           Landing, Join, SignIn, EmergencyPage
      family/           Today, Care, Visits, Money, Health, CheckIn, CardPage,
                        PlanPage, Settings, More, morning (shared status)
      staff/            CareApp, strings (English and Bangla), Desk, Office
    state/store.tsx     the screens' copy of what the server sent
    data/               types, shared rules, sample data (seed), plans and prices
    i18n/               Bangla: the JSX runtime, the translator and the dictionaries
    lib/                format (times, dates, money), readDocument
  dist/index.html       the built prototype
```

## 6. How Tailwind is used

- **Tokens first.** Colours, fonts, type scale, radii and the one shadow are declared in `@theme`, which creates classes such as `bg-cream`, `text-plum`, `font-voice`, `rounded-panel`.
- **Utilities in the markup.** There are no per-component CSS files.
- **Two custom utilities:** `display` (headings) and `tnum` (tabular figures).
- **Handwritten CSS** is limited to base rules (body, focus ring, dialog backdrop), reduced motion and printing.
- **Repeated styles** live in components, for example `buttonClass()` and `inputClass`, instead of long copied class lists.
- **Mobile first.** Unprefixed classes are the phone; `sm:`, `md:` and `lg:` add to it.

## 7. Shared components

| Component | Notes |
|---|---|
| `Button`, `ButtonLink` | Variants: primary, secondary, quiet, danger, on dark |
| `Status`, `ToneDot` | Seven tones: ok, action, late, wait, unknown, off, private. Always an icon and words |
| `Panel`, `PanelHeader`, `PageHeader` | Page structure; the page header owns the `h1` and back link |
| `Field`, `Segmented`, `Switch` | Real `label`, radio and checkbox elements underneath |
| `Dialog` | Native `<dialog>`; a bottom sheet on phones, centred on wider screens |
| `Toast` | One polite live region for confirmations |
| `ItemRow`, `StateTrack`, `Quote` | A care item in a list, its progress, and its price split into vendor cost and our fee |
| `NotEmergency` | The "not emergency or medical monitoring" line |

## 8. Screens

### Public

| Route | Contents |
|---|---|
| `#/` | Headline with the day line (choose your city), what you pay for, what parents do and the card, plans (table on tablet and up, one plan at a time on phones), limits, questions, closing call to book |
| `#/book` | Book care in four steps: plan (with what each includes and adds), you, your parents (conditions, mobility, memory, help needed, special care, phone use), the service (visit length, extra hours, first visit). `#/join` opens it |
| `#/apply` | Apply to be a companion: ID, personal and work details, two references, an interview time |
| `#/signin` | Sign in for every role: password (then an emailed code for owners and staff) or a one-time email link |
| `#/signin/link/<token>` | Where an emailed sign-in link opens |
| `#/family/account`, `#/account` | Your name, username and password (care managers: `#/care/profile`) |
| `#/e/<code>` | Bilingual emergency page with call buttons; a replaced or guessed code shows only the desk number |
| `#/parents` | The parents' own screen, Bangla first with English under it. The family's 6-digit code opens it once and the phone stays signed in for 180 days of use. Then only big buttons that dial: 999, the ambulance, the helpline, the care manager, family, the neighbour, the government health line (16263), and the next visit said the way people say it ("দুপুর ২টা"). 999 and the helpline work without the code. The code opens nothing else; 5 tries a minute and 20 wrong codes an hour per address. The owner makes a new code on the family profile, which signs out every phone using the old one |

### Family app

| Route | Contents |
|---|---|
| `#/family` | Before the office confirms a booking: the booking and what happens next. Before the first visit: the first visit and what starts after it. Then: morning status or alert, "Needs you", day line, last visit, next visit, people, hours used |
| `#/family/care`, `#/family/care/:id` | Needs you, Under way, Closed; ask for help; approve or decline; progress, proof, history |
| `#/family/visits`, `#/family/visits/:id` | Upcoming, reports (the care lead's line, the checklist and the voice note, once approved), missed visit |
| `#/family/money` | Waiting and approved amounts, monthly statement, receipts, a spending limit for each parent |
| `#/family/health`, `#/family/health/summary/:elder` | Allergies, conditions, medicines, questions, documents; printable one-page summary |
| `#/family/checkin` | Month calendar, follow-up order, deadline and days, pauses |
| `#/family/card` | Printable card, replace it, who opened the page |
| `#/family/plan` | Billing cycle, change, pause, cancel, invoices, extras |
| `#/family/settings` | Members, staff checks, parents' consent, channels, complaints, export, deletion |
| `#/family/profile` | Both parents (contact, conditions, allergies, care needs, medicines), the care team with their tags and checks, the plan, the home, contacts and emergency plan. The owner edits phone numbers, how each parent is, special care and contacts; health records stay with the care lead |
| `#/family/more` | Phone menu for the pages not in the tab bar |

### Staff

| Route | Contents |
|---|---|
| `#/care` | On duty: share my location with the office. Today's visits and how each family likes things done |
| `#/care/visit` | Seven-area checklist, private flag, serious concern, photo consent, a voice note of up to 2 minutes after consent |
| `#/care/items`, `#/care/expense`, `#/care/sync` | Send a price, move items on with proof, record spending, offline queue. Items and spending are grouped by family: each family's name, parents and area head its items, and Expense asks for the family first |
| `#/care/profile` | Their tags and load, their families, everything the office keeps about them (personal and work), a request to change their phone number, and their name, username and password |
| `#/desk` | Alert queue, follow-up record, close with an outcome, call log |
| `#/office` | Overview (what is waiting, companions' load, this month's voice notes and spending), accounts (each family's parents, contacts, emergency plan, plan and fee, care managers), bookings (confirm with a care manager and first visit, or decline), voice notes and receipts for every family, companions (a map of those on duty, phone numbers they asked to change, applications, checks, approval, tags, load, and each one's record to edit), plans, medicine drafts to confirm, visit reports to approve (care lead), invoices, audit log. The overview also flags emergency facts to re-check |

## 9. Backend and behaviour

| File | What it does |
|---|---|
| [`server/api.ts`](prototype/server/api.ts) | The HTTP API, sessions, sign-in, the public card page |
| [`server/actions.ts`](prototype/server/actions.ts) | Every change: who may make it and the rules it must pass |
| [`server/state.ts`](prototype/server/state.ts) | What each role may see of the open family; the rest is never sent |
| [`server/db.ts`](prototype/server/db.ts) | Postgres connection, transactions, families and who may open them, the two sample families |
| [`server/migrations.ts`](prototype/server/migrations.ts) | The tables, as numbered steps applied on start |
| [`server/config.ts`](prototype/server/config.ts) | Settings from the environment; production refuses to start without the required ones |
| [`server/mail.ts`](prototype/server/mail.ts) | Emails sign-in links, codes and notices through Brevo |
| [`server/passwords.ts`](prototype/server/passwords.ts) | Password hashing (scrypt) and the rules for a new password |
| [`server/users.ts`](prototype/server/users.ts) | `npm run user`: accounts, and linking them to families |
| [`server/index.ts`](prototype/server/index.ts) | `npm start`. [`plugin.ts`](prototype/server/plugin.ts) mounts the same API inside Vite |
| [`state/store.tsx`](prototype/src/state/store.tsx) | Asks the server for every change, and looks again every 15 seconds |

The browser keeps only your city, your language, and the care manager's offline switch and queue.

**Roles:** owner, member, viewer, care manager, desk, care lead, administrator. The server checks the role on every request.

**Signing out.** Families use **Sign out** in More (and the sidebar on wide screens). The care manager, desk and office headers have a **Sign out** button ([`SignOutButton.tsx`](prototype/src/components/SignOutButton.tsx)), since staff often share phones. It ends the session on the server and opens the sign-in page. If the care manager has records saved offline that are not yet sent, it asks first: signing out deletes them from the phone, so the next person cannot send them under their own name.

**Protection.** Sign-in cookies are HttpOnly and SameSite=Strict (staff are signed out after 30 minutes idle, families after 7 days); codes last 10 minutes and allow 5 tries; the emergency card code is a 128-bit-plus secret that changes when the card is replaced; the audit log and item history cannot be edited; money is stored in whole paisa; the server listens on this computer only.

**Care item states.** Only these changes are accepted:

```
proposed  → approved | refused
approved  → paid | arranged | overdue
paid      → arranged | overdue
arranged  → done | overdue          ("done" needs a note of proof)
done      → verified
overdue   → arranged | cancelled
```

**Money**

- A quote within that parent's limit is approved automatically; above it, you are asked.
- A line enters the ledger when money is spent, not when it is approved.
- A care manager cannot record a spend above both the limit and the approved amount, except as an urgent advance of up to ৳5,000.

**Morning call.** The demo clock follows the chosen situation. "Phone service down" raises no alarm.

**Offline.** Visit records and expenses saved offline wait in a queue with an ID made on the phone. The server counts each ID once, so sending twice is safe. A note marked private is not sent.

**Serious concern.** A sent visit record with this ticked appears in the desk queue.

**Medicines.** A drafted medicine joins the list only after the named care lead confirms it.

**Time.** The sample day is Friday 4 December 2026. Dhaka is UTC+6; other cities use the browser's time zone data.

### Families

Every record belongs to one family (`family_id` on each table, migration 2). Who may open which family:

| Account | Families |
|---|---|
| Owner, member, viewer | The families they are members of (`family_members`) |
| Care manager | The families they are linked to (`carer_assignments`), as main or backup; at most one main per family |
| Desk, care lead, administrator | Every family |

The session remembers the open family (`sessions.family_id`); `POST /api/family/select` opens another, if the person may. Every action works on the open family only, so an id from another family is simply not found; `POST /api/actions/<name>?family=<id>` works on another family the person may open, without changing the open one. The family's names, parents, contacts and emergency plan come from `families.profile`; its main and backup care managers come from the links, so changing them in the office changes what the family sees. Emergency card codes include the family and are looked up by their hash in `cards`.

The care manager's Today lists their families; the others open one with **Open this family**. Desk, office and a family member of several families get a **Family** picker in the header (`FamilySwitcher`). A companion's state carries `work`: every family they serve, with its parents, limits and open care items, so **Care items** shows them all, one section per family, and **Expense** picks the family before the item. Changes to an item of a family that is not open go with `?family=`, so the open family stays open. Records saved offline remember their family and are sent to it the same way, whichever family is open when the phone is back online.

### Companions: applying, checks and tags

Anyone can apply at `#/apply` ([`Apply.tsx`](prototype/src/pages/public/Apply.tsx)). They give their national ID number, date of birth, contact details, address and area, languages, education, years of care work, skills, two references and an emergency contact, and choose an interview time: three a day over the next ten working days (Sunday to Thursday), one applicant to a time. They get a reference (`AP-1003`) and an email.

In the office, **Companions** ([`CompanionAdmin.tsx`](prototype/src/components/CompanionAdmin.tsx)) lists applications. The administrator can move an interview, tick the four checks (ID seen, both references called, police clearance received, interview passed) with notes, and approve or decline with a reason. The server refuses approval until all four checks are saved ([`recruitment.ts`](prototype/server/recruitment.ts)). Approval makes a care manager account with the applicant's record and a tag, and emails them how to sign in.

Tags ([`companions.ts`](prototype/src/data/companions.ts)): **Novice** (under a year of care work), **Experienced** (one to five years), **Senior Companion** (five or more), suggested from the years given and set by the office; **Specialised care** for seniors and those trained in nursing, dementia or bedridden care; and the years with Shongeachi, counted from the day they joined. They show in the office's companion list, on the companion's own profile and to the families they serve.

### Booking care

A son or daughter books at `#/book` ([`Book.tsx`](prototype/src/pages/public/Book.tsx)). Sending it makes their owner account (signed in at once) and a booking `BK-2001` ([`booking.ts`](prototype/server/booking.ts)); they get an email. Until the office decides, their family page shows the booking and the three steps ahead ([`BookingStatus.tsx`](prototype/src/pages/family/BookingStatus.tsx)).

A parent needs a **specialised companion** after a stroke, with Parkinson's, in a wheelchair or mostly in bed, or with diagnosed mild dementia; the family can also ask for one. Mild dementia needs a named person who decides for the parent; advanced dementia is refused (SRS BR-12). Visits can be the usual two hours, half a day (up to 4 hours) or a full day (up to 8), with extra hours a month.

In the office, **Bookings** ([`BookingAdmin.tsx`](prototype/src/components/BookingAdmin.tsx)) shows everything the family wrote. The administrator chooses the care manager (sorted by who can take it, then the same area, then the lightest load), an optional backup, the first visit and a note, and confirms. That makes the family from the booking, links the owner, assigns the care managers, books the first visit and emails the family. Or they decline with a reason, which is emailed.

**Capacity.** A main care manager looks after about 5 to 6 parents and never more than 10 (`checkCapacity`); the server refuses a confirmation or an assignment past 10, or a non-specialised companion for a booking that needs one. The load bar in the office shows where each stands.

### Voice notes and receipts

The care manager records a voice note at the end of a visit, after the parents agree (up to 2 minutes, [`recorder.ts`](prototype/src/lib/recorder.ts)), and the receipt photo is kept with an expense. Both travel inside the record they belong to (`visit.save`, `expense.add`), so they wait in the offline queue with it and are stored once even if sent twice ([`media.ts`](prototype/server/media.ts), table `media`, migration 6). Only audio and image or PDF types are kept, up to 3 MB for a voice note and 6 MB for a photo.

`GET /api/media/<id>` gives the file to someone who may open that family and that kind: voice notes to the family, its care managers, the desk, care lead and office; receipts to the family's owner and members, its care managers, the desk and the office. Anyone else gets "not found". Every opening goes in the audit log. `?download` sends it as a file.

The family plays voice notes on *Visits* and sees the receipt photo on *Money*. The office's **Voice notes and receipts** tab ([`RecordsAdmin.tsx`](prototype/src/components/RecordsAdmin.tsx)) lists every family's, filtered by family, to play, view or download, and downloads the receipts as a spreadsheet.

### Where companions are

A companion turns on **On duty: share my location with the office** in their app ([`CareApp.tsx`](prototype/src/pages/staff/CareApp.tsx)). While the app is open the phone sends its position every 3 minutes (`POST /api/location`), rounded to about 10 metres; only the latest is kept, in `locations` (migration 7). Turning it off deletes it. If the browser refuses location, sharing stops and the app says why.

Only the administrator sees the map, at the top of *Office* → *Companions* ([`CompanionMap.tsx`](prototype/src/components/CompanionMap.tsx)): OpenStreetMap tiles through Leaflet, each companion as a named dot (grey when nothing has come for 15 minutes) with their tag, load and when they were last seen, and each family's area as an amber dot. The list under the map says the same in words. With the capacity bars in the companion list, it is how the office places a new family with someone nearby who has room.

### Profiles

**The family's** ([`Profile.tsx`](prototype/src/pages/family/Profile.tsx), *More* → *Family profile*) gathers what was spread over the booking, the health record and the plan: both parents, the care team, the plan and fee, the home and the emergency plan. Each care manager shows with their tags (level, years with Shongeachi, specialised care), what was checked and what they are trained in, filled from their record in `profile()` ([`db.ts`](prototype/server/db.ts)). The owner keeps contact and care details current with `profile.update`: the parents' phones, moving about, memory, help needed and special care, their own phone, the other family contact, the neighbour and a landmark. Conditions, allergies and medicines are not on that form: they are health records the care lead confirms (FR-44), so the page says to ask the care manager. Members and viewers read the page; only the owner edits it, and each save is in the audit log.

**The companion's** ([`CareProfile.tsx`](prototype/src/pages/staff/CareProfile.tsx)) shows everything the office keeps about them, the families they serve and their load. They change their own name and username (the account panel). A new phone number they ask for (`phone.request`, one open request at a time, a Bangladeshi mobile number and a reason); the administrator changes it or declines it with a reason (`phone.approve`, `phone.decline`, [`requests.ts`](prototype/server/requests.ts), table `staff_requests`, migration 8), and the companion is emailed either way. The rest (level, area, availability, skills, checks) only the administrator changes, with **Edit record** in the companion list (`carer.update`); each change names the fields in the audit log. The national ID shows only its last four digits.

## 9b. Bangla

Every element is built through [`i18n/`](prototype/src/i18n/) (set in `vite.config.ts`). In Bangla, words and the `placeholder`, `title`, `alt` and `aria-label` attributes are swapped at the moment of display, so sample data and history stored in English are translated too. Dates, times, money and digits follow Bangla forms.

- **To change or add a line:** edit a `bn-*.ts` file, one `English | বাংলা` per line. `{a}`, `{b}` stand for names, numbers and dates.
- **To find gaps:** switch to Bangla, walk the screens, then type `__missing` in the browser console.
- **Not translated on purpose:** the logo; the emergency page and printed card, which already show both languages; medicine names; and anything you type.
- Elements with `translate="no"` keep their words, for example the sign-in code.

## 10. Reading prescriptions and receipts

| Piece | File |
|---|---|
| Server: holds the key, calls Gemini | [`server/documents.ts`](prototype/server/documents.ts), behind `POST /api/read-document` (signed-in family or care manager only) |
| Browser: shrinks the photo, checks the answer | [`lib/readDocument.ts`](prototype/src/lib/readDocument.ts) |
| Family upload and review | [`PrescriptionReader.tsx`](prototype/src/components/PrescriptionReader.tsx) |
| Nurse's check in Office | [`DraftCheck.tsx`](prototype/src/components/DraftCheck.tsx) |
| Receipt reading | Expense screen in [`CareApp.tsx`](prototype/src/pages/staff/CareApp.tsx) |

**Setup.** The key is in `prototype/.env.local` as `GEMINI_API_KEY` (see `.env.example`). It is read by the server only and is not in the built page. Do not share or commit that file.

**Model.** `gemini-3.6-flash` (`GEMINI_MODEL`), falling back to `gemini-3.5-flash-lite` when it is busy or out of free quota.

**Prescription.** Upload, then the software lists medicines (with the dosing line as written) and instructions. The family removes anything wrong and sends it on. The nurse sees the page beside editable fields. Only on confirmation do the medicines reach the list, summary and emergency card, and the instructions become care items awaiting a price. Corrections are kept in the audit log.

**Handwriting.** Printed prescriptions read well; doctors' handwriting often does not, and drug names that look alike are easy to confuse. The feature stays for both, with the limit said plainly. Before upload the family is told printed pages read best. The model reports whether the medicines are printed, handwritten or a printed form filled in by hand; for handwriting it is told to mark every medicine as hard to read unless each letter is plain and never to choose between two possible names. A handwritten page then shows a warning on the review screen, and the draft reaches the nurse marked **Handwritten prescription**, to be read from the page rather than the draft. Nothing read by software is used before the nurse confirms it, printed or not.

**Receipt.** The amount, vendor, number, date and lines are filled in for the care manager to check. The spending limit rules still apply. The family sees the lines in Money. If the lines do not add up to the amount paid, the difference is shown as its own line. If reading fails, the amount is typed by hand.

**Safeguards.**
- The model is told to transcribe, not guess, and to treat text on the page as content, not instructions. The browser checks every field it returns.
- A name on the paper that does not match the parent is flagged.
- Common penicillin names are flagged for a parent with that allergy, and the nurse needs a second tick to confirm one. This is a short word list, **not** an interaction or allergy check.
- The endpoint needs a sign-in, answers only this computer's own page, and logs no document content.

**Not for real documents.** Google's terms for the free tier say it may use what you send to improve its products, that people may review it, and not to send personal or sensitive data. They also bar use in clinical practice, require paid services for apps offered to users in the EEA, Switzerland or the UK, and require users to be 18 or over. NFR-20 (providers barred from training on the data) is **not met**. Before real use: a paid plan, legal review of these terms, and consent.

## 11. Responsive behaviour

| Width | What changes |
|---|---|
| Below 640px | Demo button moves into the header; dialogs are bottom sheets; buttons and forms stack; staff **Sign out** shows only its icon |
| Below 420px | Care manager's Online/Offline button shows only its icon (its colour still shows the state), so the name fits |
| Below 768px | Tables become stacked entries (money, office); plans show one at a time |
| Below 1024px | Family app uses a header (with the demo button) and five bottom tabs; the right column joins the single column |
| 1024px and up | Family sidebar; two-column pages; website section links in the header |

Some phone layouts reorder content, not only shrink it. A care item reads as description, price, progress, history, so you know what it is before you see the amount. The visits page shows upcoming visits before past reports.

All 28 addresses were checked for sideways scrolling at 360, 768, 1024 and 1280px, with no overflow found.

## 12. Accessibility

- Status is never colour alone: icon and words.
- Visible focus ring everywhere (plum, amber on dark backgrounds).
- On navigation the page title updates and focus moves to the heading.
- Real form controls with labels; native dialog for focus handling and Escape.
- Most touch targets are at least 40px high; the smallest segmented choices are 36px.
- Reduced motion is respected, including by the marble background (there is no pause button, see section 3). The family app has a "Skip to content" link.
- The page's `lang` follows the chosen language, and Bangla text on English screens is marked `lang="bn"`.

Contrast of the main pairs:

| Pair | Ratio |
|---|---|
| Ink on white | 14.2 : 1 |
| Secondary text on white | 8.5 : 1 |
| Ink on amber button | 5.3 : 1 |
| Cream on plum | 9.2 : 1 |
| Light amber on plum | 5.9 : 1 |
| Green on green tint | 5.5 : 1 |
| Amber ink on amber tint | 7.2 : 1 |
| Rose on rose tint | 7.3 : 1 |
| Input border on white | 4.1 : 1 |
| Ink on the darkest marble | 9.2 : 1 |
| Secondary text on the darkest marble | 5.5 : 1 |

Every visible text element on all 28 addresses, in their starting state, was also measured at the four widths above against the darkest marble colour; none fell below 4.5 : 1 (3 : 1 for large text). Green would reach only 4.3 : 1 on bare marble, so keep green text on cards.

This is not a full WCAG 2.2 AA audit. No screen reader was run, and the public and staff pages have no skip link.

## 13. Requirements traceability

IDs are from `shongeachi-srs.md`. "Shown" means you can see and click it with sample data. It does not mean a working service.

| Requirement | Where | Status |
|---|---|---|
| UI-01 responsive from 360px | All screens | Shown |
| UI-02 staff screens in Bangla and English | All screens | Shown; not reviewed by a native speaker |
| UI-03 home shows status, alerts, overdue and approvals without scrolling | Family Today | **Normal day only**, checked at 360×780. During a missed call the alert fills the screen and the rest is below it, on purpose |
| UI-04 emergency page, bilingual, call buttons | `#/e/…` | Shown |
| UI-05 card type at least 14pt, pictures | Emergency card | Shown on screen (small version label excepted); not test-printed |
| UI-06 never colour alone | `Status` | Shown |
| FR-01 family account | Book a visit | **Working**: booking makes the owner's account with a password. The email is proven by the emailed code at each later password sign-in, or by a sign-in link; it is not checked at the moment of booking |
| FR-02 invite members with roles | Settings | Shown |
| FR-04 to 07 consent and privacy | Settings, visit report, visit form | Shown |
| FR-09 second sign-in factor | Sign in | **Yes** for password sign in: owners and staff type a code emailed to them. A one-time email link counts as one factor (the email account) |
| FR-10 to 13 care items, states, one owner, limit | Care, store | Shown |
| FR-14 automatic overdue | Care, [`overdue.ts`](prototype/server/overdue.ts) | **Working**: an approved, paid or arranged item past its date is marked overdue (checked at most every 10 minutes), with a history line, and the owner and members are emailed |
| FR-15, 16 evidence and verification | Care items, care detail | Shown |
| FR-18 refusal shown | Care items | Shown |
| FR-19, 25 deadline, days, pauses | Morning call | Shown |
| FR-22 to 24 escalation, record, close | Today, Desk | Shown, simulated timing |
| FR-26 telephony down means unknown | Demo: Phone service down | Shown |
| FR-28 level 1 silence not monitored | Today, Morning call | Shown |
| FR-29 neighbour only if they agreed | Family profile, Morning call, Desk | **Working**: the day the neighbour agreed is kept; without it the neighbour step is left out of the follow-up. A new neighbour has to agree again |
| FR-30 to 34 emergency profile, card, QR, view log, revoke | Card, emergency page | Shown |
| FR-35 re-confirm every 90 days and after a medicine change | Office overview and accounts | **Working**: families are flagged two weeks before the date, when never confirmed, or when a confirmed medicine changed since; **Checked with the family today** sets the next date. Shown to the office, not sent as a message |
| FR-37 limit per parent | Money | Shown |
| FR-38 to 42 quote, approval record, receipts, advances, ledger | Care, Money, Expense | Shown |
| FR-44 upload documents | Health | Working: filed documents are stored and opened with sign-in |
| FR-45 to 49 medicines, drafts, confirmation, summary, questions | Health, Office | Working in the demo with real reading; no stop date on short courses |
| FR-50 visits with primary and backup | Visits | Sample schedule, no scheduling screen |
| FR-51 to 53 visit form, offline, serious concern | Care manager app, Desk | Shown |
| FR-54 approved report to family | Care manager app, Office → Visit reports, family Visits | **Working**: a saved visit waits for the care lead, who adds a line for the family and approves it; the family then sees it with the checklist and voice note. Notes the parents kept private are never sent |
| FR-55 to 57 requests, hours, missed visit | Care, Today, Visits | Shown |
| FR-58 to 60 plans, invoices, changes | Plan and billing, Office | Shown; bereavement is described in text |
| FR-61, 62 grace period, manual payment | Office | Sample rows only |
| FR-63, 65 channels, complaints | Settings | Shown |
| FR-64 retry failed notifications | [`mail.ts`](prototype/server/mail.ts) | **Partly**: an email that fails is tried three times. There is no second channel (SMS, WhatsApp) to fall back to yet |
| FR-66 audit record | Office | Working: append-only, shown to the administrator |
| FR-67, 68 export, deletion request | Settings | Sample export file; request button |
| BR-01, 03 to 05, 08 to 10 billing and money rules | Plan, Money, Expense | Shown |
| BR-02, 06, 07, 11, 12 hours, bereavement, failed payment, no PINs or cards, dementia | Today, Plan, Office, Care manager app, website | Described in text only |
| NFR-21 not emergency monitoring | `NotEmergency` | Shown |

**Now built:** FR-03 elder registration and the owner's account (office, Add a family, or booking), FR-08 access limited to assigned families.

**Not in the prototype:** inviting members by email (FR-02 records the invitation only), FR-17 generating recurring items, FR-20 and FR-21 real call handling, FR-27 keypad check-in, FR-36 drills, FR-43 split invoices, a second channel for failed notifications (FR-64), and a scheduling screen for visits after the first (FR-50: the office sets the first visit when it confirms a booking).

### How the parts connect (Fixes.md, section 10)

Each link below is exercised by a server test in [`api.test.ts`](prototype/server/api.test.ts) and was walked in the browser:

- **Sign-in through Supabase Auth.** When `SUPABASE_URL` and both keys are set (`server/supabaseAuth.ts`), Supabase keeps the passwords and makes, emails and checks the sign-in codes and links; the app keeps roles, families and its own session cookie, so every permission check is unchanged. Each account is linked to its Supabase user (`users.auth_id`) the first time it is needed. A password set before the move is checked once here and then handed to Supabase, so nobody has to reset. The emailed code is only accepted after the password step (a 10-minute marker in `login_codes`). Sample accounts in demo mode get their code and link on screen (Supabase's admin *generate link*, nothing emailed); any other account is emailed by Supabase. A link that comes back through Supabase's own page (`#access_token=…`) is taken out of the address before the router starts and sent to `/api/auth/supabase`. Only the server holds the keys. Without them, the earlier built-in passwords, codes and links still work (the tests use both).
- **Sign-in and profiles.** One account table for every role; the family's profile page and the companion's profile read the same records the office edits. A companion's phone number changes only through the office, and families see the new number at once.
- **Booking, family and parents.** A booking makes the owner's account, then on confirmation the family with both parents, the plan and billing cycle chosen, the main and backup care managers and the first visit.
- **Recruitment, assignment and capacity.** An approved applicant becomes a companion with a level tag; the office assigns them only within 10 parents and, for specialised needs, only if trained; the map and the load bars use the same links.
- **Plans and service.** The plan chosen when booking is the family's plan; *Plan and billing* and the family profile show it; changes follow the plan rules.
- **Visits to reports.** The companion's visit (offline-safe) goes to the care lead, then to the family as a report; a serious concern reaches the desk.
- **Prescriptions.** Software reads a page (warning about handwriting); only the care lead's confirmation makes medicines active, and that confirmation flags the emergency facts for re-checking.
- **Monitoring.** The office overview counts what is waiting: bookings, applications, phone changes, emergency facts, overdue items on each family's page, and the audit log records every change.

## 14. Before this could be real

- **Families are added, not yet edited.** The office adds a family with its parents and owner, and links care managers to it (one care manager can serve many families; each family has one main and any number of backups). There is no screen yet to change a family's parents, contacts, visits or emergency plan afterwards. Staff work with one family at a time. No calls, SMS or payments happen; sign-in codes go by email.
- **Short courses never end.** A 7-day medicine stays on the list after confirmation until someone removes it, and there is no screen to remove it.
- **Reading was tried on two typed sample pages only.** Real handwriting, Bangla, creased or dim photos and PDFs have not been tried.
- **Demo mode is on by default locally**, so anyone using this computer can sign in as anyone. It is off in production unless `DEMO_MODE=1`.
- **The sample family travels with the page.** The Rahman family's details are still bundled in the file as the starting state before sign-in; after sign-in every screen uses the open family's profile from the server (`applyProfile` in `data/seed.ts`). Remove the bundled sample before real use.
- **The QR code points to `shongeachi.example`**, a placeholder. Use "Open the emergency page" to view it.
- **Slow connections.** The single file is about 1.2 MB (about 0.64 MB compressed), most of it fonts. It would **not** meet NFR-01 (5 seconds at 400 kbps). A real build should serve files separately, split the code and subset the fonts.
- **Offline is simulated** by the Online/Offline button. There is no service worker or encrypted local storage. Only visit records and expenses queue.
- **Bangla needs review by a native speaker.** It was written by software. Rarely seen messages may still appear in English.
- **No audio or visit photos.** The voice note player is silent; visit images are drawings.
- **Prices are provisional**, as in the source documents. The exchange rate (৳125 to US$1) is fixed.
- **The "good time to call" is fixed** at 6 to 8 pm Dhaka time.
- **The marble was not seen at full frame rate.** The test browser allowed one frame a second, so smoothness, battery use and low-end phones still need checking.
- **Not tested** on real phones, in Safari or Firefox, with a printer, or with real users.

## 15. How it was checked

I used the prototype as the customer in a desktop browser, with screen sizes emulated, and walked through the family, care manager, desk, office and emergency flows. `npm run build` passes its type check and `npm test` passes 11 tests. After the backend was added, sign-in, approval, offline sending, the desk, the nurse's check, the emergency page and both readers were run again in the browser, and the screens were walked in Bangla looking for untranslated text. The tables of widths and contrast above were measured on the English screens before these changes.

Problems found that way and fixed include:

- the visit report scrolled sideways on a phone;
- the family home said the same thing twice during a missed call;
- a care manager could record a spend larger than the approved amount;
- expenses saved offline showed up for the family at once;
- a serious concern from a visit never reached the desk;
- the spending limit was per family, though the requirements say per parent;
- the price was shown before the item was explained on phones;
- the floating demo button covered content on phones;
- the emergency card header and the main website buttons broke mid-phrase;
- after the change of typefaces, heading lines crowded each other and times broke before "am".

The next useful test is with real people: a few families abroad on their own phones, and one neighbour trying to find an allergy on the printed card (NFR-24).

### Customer QA round

A second pass walked the prototype as a visitor, as Nadia, then as the care manager, desk, care lead and a neighbour with the card. Fixed:

| Severity | Found | Now |
|---|---|---|
| Serious | Sending a help request with the date cleared turned the app blank, and it stayed blank | The date is checked; a tab already affected opens again |
| Medium | Clearing a spending limit saved it as ৳0 without warning; only multiples of ৳500 were accepted | An empty or negative amount is refused; any amount is accepted |
| Medium | Staff had a visit to the parents today that the family app did not show | Today's 2 pm visit appears, and shows as done once the record is sent |
| Medium | The care manager's home still said "Start visit" after the visit was saved | It shows Done with a link to Sync |
| Medium | After the desk closed a missed call, the calendar still said "following up" | It records the outcome |
| Medium | A paused plan could not be cancelled | Cancel stays available |
| Minor | The cursor did not move to the sign-in code box | It does |
| Minor | "0 flexible hours", a courier-style receipt note on every item, a vague closed-alert heading, a stray "min" label, a message that blended into the dark footer | Reworded or restyled |

Noticed and left as it is:

- On a phone, "Confirm it was done" sits below the price and progress, so it takes some scrolling.
- Phone call buttons only show a message; nothing is dialled.
- The map uses OpenStreetMap's own tile servers, which are for light use. A live service with many office users should use a paid tile provider.
- A phone sends its position only while the app is open; browsers stop it in the background. A native app would be needed for sharing with the screen off.
- A booking is for two parents in the same home. A family caring for one parent, or parents in two homes, books through the desk for now.

### Phone numbers

`components/Tel.tsx`. On a phone or tablet (a coarse pointer) every number shown is a `tel:` link; on a computer it is plain text, since a computer usually can't make the call. Buttons whose only job is to call (the emergency page, *Reach a person*, the morning-call alert, the parents' screen) always dial; *Reach a person* opens WhatsApp chats with `wa.me` links. A number inside a line of text, like the family's ambulance service, is found and made tappable (`WithTel`). Sample numbers are random and made up.
