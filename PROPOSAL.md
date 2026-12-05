# ALEN · አለን — Technical & Product Proposal

> **Event:** BRUH-Enat Women's Tech Innovation Hackathon 2026, Track 2: *Preventing GBV and raising awareness*
> **Dates:** sprint Sat 5 Dec 2026 · final pitch Sat 12 Dec 2026
> **Team / product:** ALEN — "አለን", *we are here*
> **Status:** final scope (replaces the earlier draft with the map / scam / timer / journal / child-marriage set)
> **Constraint:** free tiers only. All demo data is fictional.

---

## 0. How to review this document

1. **Safety design (§5):** does any feature create a new risk for the women it serves?
2. **Architecture and free-tier choices (§6–§7):** hidden limits or single points of failure?
3. **Open questions:** §9.

| Judging criterion | Weight |
|---|---|
| Safety, privacy, do-no-harm | **30** |
| Impact and relevance | 25 |
| Feasibility and inclusion | 25 |
| Innovation and technical execution | 20 |

---

## 1. Summary

One **Flutter mobile app** for women and girls, plus a **web admin**, in **Amharic, English and Afaan Oromo**.
Six tools act at the moment *before* harm happens — and when it does happen, make sure someone comes:

| # | Feature | One line |
|---|---|---|
| 1 | 🆘 **SOS + Guardians** | One hold → her contacts are alerted and verified women nearby (Guardians) are asked to help. |
| 2 | 🗺️ **Safety map** | Women rate places safe/dangerous; agreement creates zones; alerts on entry; safe routes around them. |
| 3 | 🚕 **Arrive Safe** | Plate + arrival time; if she doesn't confirm after 3 prompts, her contacts get the plate and location. |
| 4 | 🛡️ **Job-ad check** | Paste or screenshot an ad → warning signs of trafficking/fraud, licensed-agency check, safe steps. |
| 5 | 📞 **Fake call** | A realistic incoming call on a timer — a calm reason to leave. |
| 6 | 💜 **Stories** | Women share what happened and how they got out; AI screens, humans decide; lessons extracted. |

---

## 2. Design principles

1. **Prevention first, response guaranteed.** Every tool targets the minutes before harm; SOS and Arrive Safe make sure silence is noticed.
2. **The app must not become the danger.** Quick exit on every screen; safety PIN so nobody else can cancel an alert; duress PIN that *looks* like cancelling but alerts.
3. **Collect less.** Anonymous accounts (no phone/email). Location leaves the phone only during SOS or an active Arrive Safe trip. Map alerts are computed on the phone.
4. **AI only where safe, never alone.** AI never publishes a rejected story, never decides a crisis, never reads private data. A human reviews anything uncertain.
5. **Works when things fail.** No AI key → rules-based checks and human review. No push → local notifications. Phone dead or taken → the server still fires the Arrive Safe alert.
6. **Three languages everywhere,** including alerts sent to contacts (in her chosen language).

---

## 3. Features: problem → solution

> ⚠️ Every statistic used in the pitch must come from a citable source (EDHS, UN Women, IOM, ILO, MoLS). See CLAUDE.md for the sourced list.

### 3.1 🆘 SOS + Guardians
**Problem:** in an attack, calling and explaining is slow; nearby people don't know she needs help.
**Solution:** hold the SOS button 2 s → 5 s cancel window → server alerts:
- her **emergency contacts** (Telegram, SMS fallback) with a maps link;
- **Guardians** — admin-approved volunteer women who are "on duty" within 2 km — via push: "about 300 m away". They see a **rough area (~110 m)** until they press *I'm going*, then the exact location. It disappears when the SOS ends.
Location updates every 10 s. Ending requires the **safety PIN**; the **duress PIN** closes the screen but keeps the SOS live and warns contacts that she may be forced.
**Guardian rules shown everywhere:** go with someone, call 991 first, never confront.

### 3.2 🗺️ Safety map
**Problem:** the same streets, stations and paths are dangerous again and again; knowledge is word-of-mouth.
**Solution:** long-press → safe or dangerous → category (harassment, assault, robbery, poor lighting, isolated, drunk groups / well lit, busy, police nearby, women-friendly, safe haven) → time of day → optional note.
- Reports snap to a ~75 m grid. A zone shows only when **≥3 different women agree** and they outnumber the opposite view. One vote per person per place per time band per day. Reports expire after 60 days.
- Map filters by **time band** (morning/day/evening/night, Addis time) — a market is safe at noon and not at 22:00.
- **Walking mode:** the phone compares its own position with downloaded zones and vibrates/notifies on entry. Her position is not uploaded.
- **Safe route:** OpenRouteService walking directions that avoid danger polygons.
- Notes are AI-checked for names/phones/targeting; only approved notes are shown.

### 3.3 🚕 Arrive Safe
**Problem:** assaults in taxis, bajajs and ride-hail cars, and in meetings with strangers; delay makes them deadly. (Named "Arrive Safe" — "Ride" is a company name.)
**Solution:** vehicle type, plate, optional destination, minutes. At the due time the app asks "Did you arrive safely?" — **3 prompts** (3 min apart in production), both as local notifications and server push. On the 3rd unanswered prompt the **server** sends her contacts the plate, vehicle, destination, start time and last location. She can **extend** (+10/20/30) if traffic is slow — prompts reset. Arrived/cancel need the safety PIN; the duress PIN looks like success but alerts.
Plates are shared **only with her own contacts** — no public "bad driver" list (defamation and abuse risk).

### 3.4 🛡️ Job-ad check
**Problem:** fake job ads (often on Telegram) lure women into trafficking and exploitation; agencies are hard to verify.
**Solution:** paste text or a screenshot →
- deterministic **rules in en/am/om** (no-fee abroad, "girls only", send photo/passport, unrealistic pay, urgency…);
- **Gemini** adds what rules miss, must quote evidence for each flag;
- **licensed-agency lookup** (admin-maintained list; revoked/unknown agencies are flagged);
- 🔴/🟡/🟢 result, warning signs with quotes, safe next steps, link to set Arrive Safe for the interview.
The ad is **not stored**. Without an AI key it runs rules-only and says so.

### 3.5 📞 Fake call
**Problem:** she needs a believable reason to leave an uncomfortable situation.
**Solution:** pick a caller (Mom, Sister, Boss… or type one) and a delay (now … 5 min). The phone shows its **native full-screen incoming call**, even on the lock screen; answering opens an in-call screen with a running timer. Nothing is dialled.
**Shown before first use:** use it to *leave* calmly; don't use it to scare someone who is already violent — that can raise the danger; in danger use SOS / 991.

### 3.6 💜 Stories
**Problem:** survivors' knowledge of warning signs and ways out rarely reaches the next woman; open forums attract abuse, identifying details and off-topic posts.
**Solution:** anonymous submission in any of the three languages →
- phone numbers redacted, crisis words checked by rules;
- Gemini: approve / reject / unsure, crisis detection, identifying details removed;
- **approve → published** with extracted *warning signs* and *what helped* plus translations into all three languages;
- **reject or unsure → admin review** (not auto-rejected — this protects women writing in a language or style the model handles poorly);
- **crisis → never auto-published**, admin queue puts it first, and the writer immediately sees 7711 / 991.

### 3.7 🧭 Admin web
Story queue (crisis first), Guardian approval/suspension, map-note review, agency licence list (add/paste/status), notification outbox, overview with integration status. Safety statistics are aggregate only — **no names or locations**.

---

## 4. AI design (Gemini)

| Use | Input | Output (fixed JSON schema) | If AI is unavailable |
|---|---|---|---|
| Job-ad check | public ad text / screenshot | risk, flags with quoted evidence, agency name, summary ×3 languages | rules-only "basic check"; screenshots ask for text |
| Story moderation | anonymous story | decision, crisis, identifying details, redacted text, reasons | goes to human review |
| Story enrichment | published story | warning signs + what helped ×3, translations ×3 | published without them |
| Map note check | short note | allow / redact / reject | stored as pending for admin |

Model: `gemini-3.5-flash-lite` (configurable), automatic fallback through newer Flash models, timeouts, never throws to the user.
**Free-tier data terms** allow Google to use inputs; acceptable because we send only public ad text and anonymous, already-redacted text — never contacts, locations or account data. Production: paid tier or another provider behind the same interface.

---

## 5. Safety, privacy & do-no-harm (30%)

### 5.1 "The abuser has her phone"
| Risk | Mitigation |
|---|---|
| He forces her to cancel a trip or SOS | Safety PIN required; **duress PIN** shows success but alerts contacts. |
| He sees the app open | **Quick exit ✕** on every screen closes the app immediately. |
| He tracks her via the map | Walking-mode checks run on the phone; her position is not uploaded. |
| He reads her stories | Stories are anonymous; no names, phone numbers or account link shown. |

### 5.2 "Someone abuses the platform"
| Risk | Mitigation |
|---|---|
| False or malicious map reports | ≥3 distinct reporters, must outnumber the opposite view, one vote/day, 60-day expiry, notes moderated, public places only. |
| A fake Guardian stalking women | Admin approval; rough area only until she accepts; exact location removed when SOS ends; suspension; audit log. |
| Story used to name/shame someone | Identifying details removed by AI, phones redacted by rules, human review of anything uncertain. |
| Fake calls used to provoke | Mandatory guidance before first use. |

### 5.3 Data inventory
| Data | Where | Notes |
|---|---|---|
| Anonymous account + display name + language | server | no phone/email required |
| Emergency contacts (name, phone, Telegram link) | server | max 5 |
| Trips (plate, destination, last location) | server | only while active / for the alert |
| SOS location | server | exact location visible to accepted Guardians only while active |
| Guardian area | server | rounded ~110 m, refreshed while on duty |
| Map reports | server | snapped to a ~75 m grid, expire after 60 days |
| Job ads | **not stored** | |
| Stories | server | anonymous, redacted |
| PINs | server | scrypt hashes only |

### 5.4 Always visible
7711 (free GBV helpline), 991 (police); EWLA for legal aid on information screens.

### 5.5 Content review
Native speakers review all Amharic/Afaan Oromo text; a counsellor or gender expert reviews guidance texts before the pitch.

---

## 6. Architecture

```
 Flutter app (Android)                          Admin (browser)
   SOS · map · Arrive Safe · job check ·          stories · guardians · notes ·
   fake call · stories · guardian mode            agencies · outbox
        │  HTTPS + Bearer (anonymous session)          │ cookie session (admin role)
        ▼                                               ▼
 ┌──────────────────────── Next.js 15 on Vercel ─────────────────────────┐
 │ /api/*  (Better Auth: anonymous + bearer + admin)                      │
 │ sos · trips · places · scam-check · stories · contacts · me · meta     │
 │ /api/cron/tick  ← cron-job.org every minute (Arrive Safe countdown)    │
 │ /api/telegram/webhook  ← contacts link with /start <code>              │
 └──┬──────────────┬──────────────┬──────────────┬──────────────┬────────┘
    ▼              ▼              ▼              ▼              ▼
 Postgres +     Gemini API     Telegram Bot   Firebase FCM   OpenRouteService
 PostGIS        (AI)           (contacts)     (push, opt.)   (safe route)
 (Supabase)
 Map tiles: OpenStreetMap
```

### 6.1 Key decisions
| Decision | Choice | Why |
|---|---|---|
| App | **Flutter** (Android first) | Background location, local notifications, native incoming-call screen, lock-screen prompts — not possible in a web app. |
| Admin + API | **Next.js** route handlers | One deploy for API and admin; free on Vercel. |
| Auth | **Better Auth** — anonymous for women, email/password + admin role for staff | No phone number needed; staff accounts are created, not self-registered. |
| Database | **Postgres + PostGIS** (Docker locally, Supabase in production) | Distance queries for Guardians, grid cells and zones. |
| Arrive Safe timing | **Server-side tick** (`FOR UPDATE SKIP LOCKED`) + local notifications | Fires even if her phone is off or taken; local prompts work without push. |
| Contact alerts | **Telegram Bot** (SMS simulated) | Free, widely used; SMS gateway is a production cost. |
| Maps | **flutter_map + OpenStreetMap**, ORS for routing | Free, no billing setup. |
| AI | **Gemini** behind one helper with schema-validated JSON and fallbacks | Free tier, reads screenshots, good Amharic. |

### 6.2 Known limitations
- Walking-mode alerts run while the map is open (no background geofencing yet).
- SMS is simulated; real SMS/USSD needs a gateway agreement.
- Vercel Hobby crons are daily only → an external minute scheduler (cron-job.org) is required.

---

## 7. Deployment (all free)

| Component | Service | Watch out for |
|---|---|---|
| API + admin | Vercel Hobby | non-commercial use; function timeouts |
| Database | Supabase Free (PostGIS enabled) | pauses after 7 days idle — open it before 12 Dec |
| Scheduler | cron-job.org (1 min) | sends `x-cron-secret` |
| AI | Gemini free tier | rate limits; data terms (§4) |
| Alerts | Telegram Bot API | needs public HTTPS webhook |
| Push | Firebase Cloud Messaging (optional) | `google-services.json` via flutterfire |
| Maps / routing | OSM tiles, OpenRouteService free key | tile usage policy; ORS daily quota |
| App distribution | APK shared by link | — |

Secrets live only in `.env.local` / Vercel environment variables (see README §2).

---

## 8. Risks

| Risk | Mitigation |
|---|---|
| Live demo network fails | Test on mobile data; recorded backup video; everything degrades gracefully. |
| AI quota hit during demo | Rules fallback, human review path; demo ads pre-tested. |
| Translation quality | Native-speaker review of every string before the pitch. |
| Guardian concept questioned (safety of helpers) | Admin vetting, never-confront rules, 991 first, rough location until accepted. |
| Too few users for map thresholds | Demo data seeds agreeing reports; threshold configurable (`ZONE_MIN_REPORTERS`). |

---

## 9. Open questions for the reviewer

1. Guardian radius (2 km) and freshness (60 min) — right for Addis?
2. Should SOS also notify Guardians when she has no contacts, or require contacts first?
3. Is 3 prompts × 3 minutes the right Arrive Safe grace period?
4. Who maintains the licensed-agency list after the hackathon (MoLS feed?)
5. Who staffs story review and Guardian vetting in a pilot (partner NGO?)

---

## 10. Pitch outline (3 minutes)

1. **Hook (20s):** "አለን — we are here." One woman's evening: a job interview, a taxi home, a dark street.
2. **Problem (30s):** two or three sourced numbers + one real quote.
3. **Live demo (90s):** job-ad check flags a fake agency → Arrive Safe with a plate → no answer → judge's Telegram gets the plate and location → SOS on phone A, Guardian on phone B accepts → map warns of a night-time zone.
4. **Safety design (30s):** duress PIN, rough location until accept, nothing published without review, what we chose *not* to build.
5. **Next (10s):** partners (MoLS, UN Women, women's associations), SMS/USSD, background geofencing.
