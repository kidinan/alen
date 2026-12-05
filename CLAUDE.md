# ALEN (አለን — "we are here") — project memory

Hackathon: **BRUH-Enat Women's Tech Innovation Hackathon 2026**, Track 2 *Preventing GBV & raising awareness*.
Day 1 sprint Sat 5 Dec 2026 (Capstone ALX Tech Hub, Lideta) · final pitch Sat 12 Dec 2026.
Team/app name: **ALEN**. Android package id: **`et.alen.app`**. First admin email: set as ADMIN_EMAIL in .env.local (not committed).
Rules: all demo data must be fictional. Whether pre-written code is allowed is **unconfirmed** — ask organizers; never disguise when code was written.

Organizer expectation for Track 2 (from the UN Women pre-training deck): *"An interactive educational platform or
AI-assisted multilingual tool promoting preventive education and community awareness"* + tools that *identify risks
and support early intervention*. Pitch framing: **Stories = awareness core**, map + scam checker = early risk
detection, SOS / Arrive Safe / fake call = supporting safety features.
Sourced stats (UN Women deck): 55% of women and 39% of men (15–49) think wife-beating is justified for ≥1 reason;
10% of internet-using children 10–17 experienced serious online sexual exploitation; 28% of women in SSA experienced
online violence. Helplines: 7711 (GBV), EWLA (legal aid), 991 (police).

## Final feature list (decided by the team)
1. **SOS + nearby Guardians** — she presses SOS; opted-in, **admin-verified** Guardians near her get a push and can
   go help. Guardians share only a coarse area (~110 m, every ~15 min); her exact location is shared only during an
   active SOS. Guardians told to go in pairs / call 991, never confront. SOS also alerts her emergency contacts.
2. **Safety map** — users rate places/roads as *danger* or *safe* (category + time band). Reports snap to ~75 m cells;
   a zone appears only when ≥3 **different** users agree (configurable), fades after 60 days, depends on time band.
   Alerts on entering danger zones (geofence on the phone) + **safe route** (OpenRouteService avoid_polygons).
3. **Job-ad scam checker** — rules first (works offline of AI), then Gemini; text or screenshot; MoLS licensed-agency lookup.
4. **Arrive Safe** (ride check; "Ride" is a company name so don't call it that) — plate + vehicle + expected
   arrival time. At due time asks "arrived safely?" **3 times**, then sends plate + last location + destination to
   emergency contacts. She can **extend** time if late. Countdown runs **on the server** (works if phone dies).
   Optional safety PIN + **duress PIN** (shows "safe", alerts silently). One tap escalates trip to SOS.
5. **Fake incoming call** — native full-screen call UI (flutter_callkit_incoming), caller name preset or on the spot,
   delay timer, interactive answer screen that does nothing. **Must show a one-time guidance** that it is for leaving
   calmly and can escalate danger if used to scare an aggressive attacker. Android-first.
6. **Stories** — women share experiences / how they got out. Gemini moderates: approve / reject / unsure; **rejected
   and unsure go to the admin review queue** (covers language gaps). AI flags identifying details, crisis
   ("in danger now" → show SOS/7711, don't just post), adds a lesson (warning signs, what helped), auto-translates.
   Anonymous by default. AI checks "appropriate & on topic", it cannot verify truth.
All features in **Amharic, English, Afaan Oromo** (translations need native-speaker review).

## Stack (decided)
- **Mobile:** Flutter (Android first), `mobile/`. flutter_map + OSM, geolocator, flutter_local_notifications (v23,
  named-param API), FCM (optional), flutter_callkit_incoming (sealed CallEvent API), flutter_secure_storage, provider.
  i18n is our own map in `lib/i18n.dart` with `tr('key', {'n': 1})` (not ARB). Android files come from
  `flutter create` + `python3 tool/setup_android.py`.
- **Backend + admin website:** Next.js (TypeScript) in `backend/`, deploy on **Vercel**. Admin pages under `/admin`.
- **Auth:** Better Auth (email+password for admins, anonymous for app users, bearer plugin for Flutter, admin plugin roles).
- **DB/storage:** Postgres + PostGIS (local Docker `alen-db` on 127.0.0.1:25432 user/pass/db `alen`; Supabase in prod).
- **AI:** Gemini (`GEMINI_MODEL`, default gemini-3.5-flash-lite; tries 3.5-flash, flash-lite-latest, flash-latest; gemini-2.5-flash is retired for new keys). ⚠️ Free tier may train on inputs → use paid tier for stories
  or strip personal details. Everything must work without keys (rules-only AI, notifications logged to `notification_log`).
- **Push:** Firebase Cloud Messaging. **Contacts:** Telegram bot (free); SMS simulated.
- **Timers:** `/api/cron/tick` every minute (Supabase pg_cron+pg_net or cron-job.org; Vercel Hobby cron is daily only).
- Secrets in `.env.local` (chmod 600, gitignored) — never print or commit them.

## Design
Calm, safe, feminine but **not too pink**: plum primary `#6D3B7B`, lavender surface `#EFE7F5`, coral accent `#E7836C`,
sage "safe" `#5E9C76`, danger red `#C8453B` (only for danger), cream background `#FBF7F4`, ink text `#2A2233`.
Rounded corners, soft shadows, big touch targets, quick-exit button on every screen.

## Docs
- `README.md` — run steps, keys checklist, deploy, demo script.
- `PROPOSAL.md` — reviewer-facing proposal (updated to the final features, 5 Dec).
- Source decks: `~/Downloads/Telegram Desktop/GBV_Innovation Solution Hackaton_Pre training (1).pptx`,
  `Gender Based Violence- Bruh Enat Hackaton (1).pptx`.

## Status (5 Dec 2026, early morning)
- Backend + admin: done; `npm run smoke` passes 52/52 against the local server.
- Mobile: all screens written (onboarding, home, SOS, map, Arrive Safe, contacts, job check, fake call, stories,
  settings + PINs, guardian). Flutter 3.50.1 / Dart 3.14: `flutter analyze` = 0 errors, 0 warnings (only deprecation
  infos: material.dart → material_ui, RichAttributionWidget, FCM getToken). `android/` generated + patched.
  Not yet run on a device: Android SDK not installed yet (Android Studio first-launch wizard pending).
- Keys (Gemini, Telegram, ORS, Firebase) to be added by the team to `.env.local`.
- am/om strings still need native-speaker review.
