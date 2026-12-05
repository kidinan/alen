# ALEN · አለን — "we are here"

GBV prevention app for the BRUH-Enat Women's Tech Innovation Hackathon 2026 (Track 2).
One **Flutter app** for women + one **web admin** (Next.js), in **Amharic, English and Afaan Oromo**.

| Feature | What it does |
|---|---|
| 🆘 SOS | Hold 2 s → 5 s cancel window → emergency contacts alerted (Telegram/SMS) + approved Guardians within 2 km notified. Guardians see a rough area until they accept. Ending needs the safety PIN; the duress PIN "ends" it on screen but keeps it live and warns contacts. |
| 🗺️ Safety map | Long-press to rate a place safe/dangerous by time of day. A zone appears only when ≥3 different women agree (one vote per person per place per day, expires after 60 days). Walking mode warns on the phone when entering a danger zone. Safe route avoids danger zones (OpenRouteService). |
| 🚕 Arrive Safe | Plate + vehicle + minutes. When time is up the app asks 3 times; on the 3rd unanswered prompt her contacts get the plate, destination and last location. She can extend. Arriving/cancelling needs the safety PIN (duress PIN = silent alert). |
| 🛡️ Job-ad check | Paste text or a screenshot. Rules (en/am/om) + Gemini → risk level, warning signs with evidence, licensed-agency lookup, safe next steps. Ad is not stored. Works without AI (basic mode). |
| 📞 Fake call | Real full-screen incoming-call UI after a chosen delay, caller name preset or typed. Shows guidance first: use it to *leave*, never to scare an attacker. |
| 💜 Stories | Anonymous stories. AI checks scope/genuineness, redacts names/phones, adds "warning signs / what helped" and translations. Anything rejected, unsure, or showing crisis → admin review (covers language gaps). Crisis → helpline sheet immediately. |
| 🧭 Admin web | Story queue (crisis first), Guardian approvals, map-note review, agency licence list, notification outbox, aggregate safety stats (no names/locations). |

Navigation: header (ALEN + notification bell + menu), bottom tabs Home · Contacts · Safety map, tools in the side drawer (incl. Quick exit). Helplines: **7711** (GBV, free), **991** (police), with a description on Home.

---

## 1. Run it locally

Prerequisites: Docker, Node 22, Flutter (snap is fine), Android phone or emulator.

```bash
cd ~/bruh-enat-hackathon
docker compose up -d                 # Postgres + PostGIS on 127.0.0.1:25432
cd backend
npm install
npm run setup                        # secrets, auth tables, schema, admin user, demo data (idempotent)
npm run dev                          # http://localhost:3100  (admin: /admin/login)
npm run cron                         # second terminal: ticks Arrive Safe every 20 s
npm run smoke                        # optional: 52 end-to-end checks against the running server
```

Admin login = `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env.local` (setup generated the password).

### Mobile app

One-time Android SDK setup: open **Android Studio** (`android-studio`), let the first-launch wizard install the
SDK, then in a terminal run `flutter doctor --android-licenses` (accept all) and `flutter doctor`.
On the phone: Settings → About → tap *Build number* 7× → Developer options → USB debugging on.

The `android/` folder is already generated and patched. To regenerate it from scratch:
`flutter create --org et.alen --project-name alen --platforms android . && python3 tool/setup_android.py`
(restore `pubspec.yaml` afterwards if `flutter create` touched it).

```bash
cd ~/bruh-enat-hackathon/mobile
flutter pub get
flutter analyze                                                         # 0 errors expected (deprecation infos only)
flutter run --dart-define=API_URL=http://10.0.2.2:3100                  # emulator
flutter run --dart-define=API_URL=http://<your-laptop-LAN-IP>:3100      # real phone on the same Wi-Fi
```

The server address can also be changed inside the app: **Settings → Server address (for testing)**.

> If `flutter --version` fails with a tar/extract error (two first-run downloads ran at the same time on 5 Dec):
> `rm -rf ~/snap/flutter/common/* && flutter --version`

---

## 2. Keys checklist (all free) → put them in `.env.local`, never in chat or git

Everything works without keys (logged/simulated); each key switches a real integration on.
Restart `npm run dev` after editing. The admin Overview page shows which integrations are live.

| Key | Where to get it | What it enables |
|---|---|---|
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey | AI scam check (incl. screenshots), story moderation + translation, map-note check |
| `GEMINI_MODEL` (optional) | default `gemini-3.5-flash-lite` | falls back to other current Flash models automatically |
| `TELEGRAM_BOT_TOKEN` | Telegram → @BotFather → `/newbot` | real alerts to emergency contacts |
| `TELEGRAM_BOT_USERNAME` | the bot's username without `@` | the "share Telegram link" button for contacts |
| `ORS_API_KEY` | https://openrouteservice.org/dev/#/signup | safe route on the map |
| `FIREBASE_SERVICE_ACCOUNT` (optional) | Firebase console → Project settings → Service accounts → Generate key; paste the JSON **on one line** in single quotes | push notifications when the app is closed |
| `APP_URL` | your public URL (Vercel) | links inside alerts, Telegram webhook |

### Telegram webhook (needs a public HTTPS URL — Vercel, or a tunnel like `cloudflared tunnel --url http://localhost:3100`)

```bash
source .env.local
curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook&secret_token=$TELEGRAM_WEBHOOK_SECRET"
```

A contact links by opening the `t.me/<bot>?start=<code>` link the app shares and pressing **Start**.
Without a linked Telegram the alert is recorded as `sms_simulated` (see admin → Outbox).

### Firebase push (optional — local notifications already cover Arrive Safe prompts)

```bash
dart pub global activate flutterfire_cli
cd mobile && flutterfire configure --project=<your-firebase-project> --platforms=android
```

Then set `FIREBASE_SERVICE_ACCOUNT` on the server.

---

## 3. Deploy (free)

1. **Database:** Supabase (free) → enable the `postgis` extension → copy the connection string (pooler, port 6543) into `DATABASE_URL`.
2. **Backend + admin:** Vercel → import `backend/` as the root directory → add every `.env.local` variable (except `ADMIN_PASSWORD` after setup) → deploy.
   Run setup once against Supabase from your laptop: `DATABASE_URL=<supabase-url> npm run setup`.
3. **Scheduler:** Vercel Hobby crons only run daily, so use **cron-job.org** (free): every 1 minute,
   `POST https://<app>.vercel.app/api/cron/tick` with header `x-cron-secret: <CRON_SHARED_SECRET>`.
   For production set `TRIP_PROMPT_INTERVAL_SEC=180` (dev uses 30 for fast demos).
4. **App:** `flutter build apk --release --dart-define=API_URL=https://<app>.vercel.app` → share the APK.

---

## 4. Demo script (3 minutes, two phones)

1. **Onboarding** in Amharic → add a contact (judge's Telegram linked beforehand).
2. **Arrive Safe**: plate `3-A12345`, 10 min → (demo interval 30 s) prompts 1/3, 2/3, 3/3 → judge's Telegram receives the plate + location.
3. **Duress PIN**: start a trip, "arrive" with the duress PIN → screen says safe, contact gets the silent warning.
4. **SOS** on phone A → phone B (a demo Guardian) sees "about 300 m away", accepts → exact location appears.
5. **Map**: show the Lideta demo zones, switch time band to *night*, walking mode alert, safe route around a zone.
6. **Job-ad check**: paste the "Dubai housemaid, no fee, send passport" ad → High risk + revoked "Fast Gulf Jobs (DEMO)" agency.
7. **Fake call**: 10 s → lock screen → call rings → answer → in-call screen.
8. **Stories**: read one with warning-sign chips in Afaan Oromo; submit a crisis-worded story → helpline sheet; admin queue shows it first.

Demo data is fictional (agencies marked DEMO, invented places/stories).

---

## 5. Before the pitch

- [ ] Native speakers review every Amharic and Afaan Oromo string (`mobile/lib/i18n.dart`, `backend/src/lib/messages.ts`, `backend/src/lib/scam-rules.ts`).
- [ ] Replace the demo agency list with the real MoLS licensed list (admin → Agencies → paste).
- [ ] Check the pre-sprint code rule with the organizers.

## Layout

```
backend/   Next.js 15 API + admin (Better Auth, Postgres/PostGIS, Gemini, Telegram, FCM, ORS)
  db/001_app.sql        schema (idempotent)
  src/lib/              domain logic (sos, trips, places, scam, stories, moderation, notify)
  src/app/api/          REST routes used by the app
  src/app/admin/        admin web
  scripts/              setup, demo data, local cron, smoke test
mobile/    Flutter app (lib/screens/*, lib/i18n.dart, tool/setup_android.py)
```
