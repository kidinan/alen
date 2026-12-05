# ALEN · አለን — Product brief for UI/UX design

> **Purpose of this document:** describe *what the system does and why*, so the design team can form its own
> view of layout, flows, visual style and interaction. Nothing here dictates how a screen should look.
> Where something is a **hard constraint** (safety, privacy, technical), it is marked **⚠ Constraint**.
> Everything else is open to your judgement.

---

## 1. The product in one paragraph

ALEN ("አለን", *"we are here"*) is a free mobile app that helps women in Ethiopia **prevent gender-based
violence before it happens**: it warns them about dangerous places and fake job offers, stays with them
during risky moments (a taxi ride, an uncomfortable meeting), brings help fast in an emergency, and lets
them learn from other women's experiences. A separate **admin website** lets the ALEN team moderate content,
approve volunteers and see anonymous statistics.

- **Platforms:** Android app (Flutter) for women · web admin (desktop browser) for the team.
- **Languages:** **Amharic, English, Afaan Oromo** — every screen, every message.
- **Context:** BRUH-Enat Women's Tech Innovation Hackathon 2026, Track 2 (GBV prevention). Pitch: 12 Dec 2026.

---

## 2. Who uses it

| User | Where | Who she/they are | What she needs emotionally |
|---|---|---|---|
| **Woman (main user)** | Mobile app | Any age; students, workers, job seekers, mothers; city and town. Varying literacy and phone skills. Often on a cheap Android phone, slow or expensive data. | To feel **calm, in control and not alone** — never panicked or lectured. |
| **Guardian** | Same mobile app | A woman user who volunteered and was **approved by the admin**. Gets alerts when someone nearby presses SOS. | To help safely, without being put in danger or feeling obliged. |
| **Emergency contact** | **Telegram only** (no app) | A mother, sister, friend she added. Receives alert messages. | To know immediately what happened, where, and what to do. |
| **Admin / moderator** | Website | The ALEN team. | To review things quickly and correctly, crisis items first. |

**Accounts:** the woman never creates an account. She opens the app and is signed in **anonymously** — no
email, no phone number, no real name required. (A display name is optional.) Admins log in with email +
password; there is no public sign-up.

---

## 3. Design principles we hold (the "why" behind the constraints)

1. **Safety first, even over convenience.** An attacker may be standing next to her or holding her phone.
2. **Calm, warm, trustworthy.** The current palette is plum / lavender / coral / sage on cream — "safe and
   feminine, but not too pink". Treat it as a starting point, not a rule.
3. **Usable in a hurry and under stress.** Big targets, few steps, one-handed, readable in sunlight.
4. **Low literacy friendly.** Icons + short words; don't rely on long text.
5. **Privacy by default.** Location leaves the phone only during SOS or Arrive Safe.
6. **Never blame, never lecture.** Language is supportive ("you", "we"), not instructive or alarming.
7. **Honest about limits.** If AI is unavailable, say "basic check"; never fake certainty.

---

## 4. Things that appear everywhere

- **⚠ Constraint — Quick exit** closes the app immediately (for when someone grabs or looks at her phone).
  *Current build (Dec 2026 redesign):* it moved from the header into the side drawer (bottom item, red);
  the back button / app switcher also leave. Design input welcome on making it faster again without clutter.
- **Helplines:** **7711** (free national GBV helpline) and **991** (police) are reachable from home and from
  every "help" moment. Tapping dials directly.
- **Language switch:** chosen at first launch, changeable in Settings. Amharic is the expected default for
  most users. ⚠ Amharic and Oromo text is often **longer** than English — layouts must tolerate it.
- **Connection problems:** a banner appears when the server can't be reached; tapping retries.
- **Notifications:** used for Arrive Safe prompts, danger-zone warnings and Guardian alerts. Some are
  "urgent" (should break through).

---

## 5. App flows and features

### 5.1 First launch (onboarding) — 5 steps
1. **Choose language** (Amharic / English / Afaan Oromo).
2. **Welcome** — what ALEN does, "you don't need to give your real name". Continuing signs her in anonymously.
3. **Your name (optional)** — what to call her in the app; can skip.
4. **Permissions** — why we need location ("only sent during SOS or a trip") and notifications ("so we can
   ask *Did you arrive?*"), plus a privacy note. Then the system permission dialogs.
5. **Emergency contacts** — add one or more now, or skip (home screen keeps reminding her if none).

### 5.2 Navigation and Home (redesigned Dec 2026, based on the team mockup)
- **Header:** app name "ALEN · አለን" + tagline, a **notification bell** (unread badge → list of alerts received
  on this phone), and the menu button.
- **Bottom tabs:** **Home · Contacts · Safety map** (never covering content; the phone's own back/home bar is
  kept clear on every screen).
- **Side drawer**, grouped: *Before you go out* — Job-ad check · *While you're out* — Arrive Safe, Fake call ·
  *Learn and connect* — Stories, **Guardian volunteers** ("help women near you when they press SOS") ·
  *More* — Settings, Quick exit.
- **Home:** greeting + "You're not alone. Stay safe.", status banners, **SOS**, a *safety setup* checklist
  (contact added, Telegram linked, safety PIN set), **recent stories**, and the helplines **with a description
  of when to call each** (7711 = talk/referral about violence or fear, 991 = danger right now).
Contextual banners appear at the top: *active trip (due at hh:mm)*, *no contacts yet — add one*, *offline*.
If an SOS is still active (e.g. app was closed), the app reopens straight into the SOS screen.

> Open questions for design: Is a grid the best home? Should SOS be reachable from every screen? Should
> some features be grouped (e.g. "Before you go out" vs "Right now")?

### 5.3 🆘 SOS — "I'm in danger right now"
**Flow**
1. **Press and hold ~2 seconds** to trigger (prevents pocket/accidental triggers; there is progress feedback
   and a vibration).
2. **5-second countdown** with a big **Cancel** — "Sending in 5…".
3. **Active** state: "SOS active · sharing your location". Live status:
   - *N contacts alerted* (via Telegram)
   - *N Guardians notified* (approved volunteers within ~2 km)
   - *N Guardians on the way* (when someone accepts) — the most reassuring line
   - **Call police (991)** button
   - **"I'm safe — end SOS"**
4. Location is re-sent every ~10 s while active.

**⚠ Constraints**
- **Ending SOS needs her Safety PIN** (if she set one), so an attacker can't cancel it.
- **Duress PIN:** if she is forced, she enters her *duress* PIN instead. The screen must look **exactly
  like a normal "ended" screen**, but the alert secretly stays live and contacts get a silent warning.
  ⚠ Nothing visible may reveal that the duress PIN was used.
- If location isn't available: clear error + retry.

### 5.4 🗺️ Safety map — "Where is dangerous, and when?"
**What she sees:** a map (OpenStreetMap) centred on her, with **zones** coloured safe or dangerous. Each zone
knows how many women reported it, the reasons (categories) and approved notes.

**Time of day matters.** A place can be fine at noon and dangerous at night. Filter chips:
*Now · All · Morning · Day · Evening · Night*.

**Rating a place:** long-press on the map → a sheet:
- Safe or Dangerous
- Reason — danger: *Harassment, Assault, Robbery, No lighting, Isolated, Drunk groups, Other*;
  safe: *Well lit, Busy/people around, Police nearby, Women-friendly, Safe place to wait*
- Time of day (defaults to now, Ethiopian time)
- Optional short note (checked by AI / admin before it's shown)

**⚠ Constraint — a zone only appears when ≥ 3 different women agree.** One vote per person per place per day,
votes expire after 60 days. So after rating, the honest feedback is *"Thank you — counted"*, **not** "zone
created". Design should set this expectation without discouraging her.

**Walking mode:** she switches it on while walking; the phone **vibrates + notifies** when she comes within
~120 m of a danger zone (and won't repeat until she has moved away). This check happens on her phone.

**Safe route:** pick a destination → walking route that avoids danger zones; shows distance, time and how
many zones were avoided. (May be unavailable — needs to degrade gracefully.)

### 5.5 🚕 Arrive Safe — "Make sure I got there"
*(Never call this feature "Ride" — that is a company's brand name.)*

**Start a trip:** vehicle type (*Taxi, Bajaj, Minibus, Bus, Ride-hailing, Other*), **plate number**
(e.g. `3-A12345`), destination (optional), expected minutes (*10, 15, 20, 30, 45, 60, 90*).
Requires at least one emergency contact.

**During the trip:** countdown, due time, vehicle + plate; location sent about every minute.
Actions: **I arrived**, **Extend** (+10 / +20 / +30 min), **I'm in danger** (jumps to SOS),
**Cancel trip**.

**When time is up:** the app asks *"Did you arrive?"* — **up to 3 times** (notification each time, shown as
"prompt 1/3, 2/3, 3/3"). If the 3rd goes unanswered, her contacts receive the **plate, vehicle, destination
and last known location**.

**⚠ Constraints:** "I arrived" and "Cancel" need the **Safety PIN**; the **duress PIN** works here too
(screen says "safe", contacts are silently warned). The home screen shows an active-trip banner.

### 5.6 🛡️ Job-ad check — "Is this job offer a trafficking trap?"
**Input:** paste text, type it, or pick a **screenshot** (common: ads shared on Telegram/Facebook).
**Output:**
- **Risk level:** *High risk / Be careful / Looks lower risk* (low still says "always verify").
- **Summary** in her language.
- **Warning signs found**, each with a short explanation **and the exact words quoted from the ad** as evidence
  (e.g. "No fee, we pay your flight", "send your passport photo").
- **Agency check:** if a known agency is named — *licensed* ✓ or *revoked/unlicensed* ✗.
- **Safe next steps** (e.g. verify with the Ministry of Labour, never hand over your passport).
- Shortcuts: start **Arrive Safe** (if she's going to meet them), call **7711**.
- If AI is offline: "basic check" label (rules only); screenshots can't be checked then.

**⚠ Constraint:** the ad is **not stored**. Results are guidance, not a verdict.

### 5.7 📞 Fake call — "Give me an excuse to leave"
**Set up:** caller name — presets (e.g. *Mom, Sister, Boss…*) or type one; delay — *now, 10 s, 30 s, 1 min,
2 min, 5 min*. A countdown card shows when it will ring, with cancel.

**The call:** a **real, full-screen incoming-call screen** (works on the lock screen). Answering opens an
in-call screen with a running timer and the usual buttons (they do nothing) and **End call**.

**⚠ Constraint — guidance shown on first use (and via a help button):** use it to **leave calmly** — an
uncomfortable date, a pushy man, a driver taking a strange turn. **Never use it to scare or threaten an
attacker** — that can make things more dangerous. If in real danger, use SOS.

**⚠ Constraint:** the in-call screen must be **believable to someone glancing at it** — it should not look
like an app feature or show ALEN branding.

### 5.8 💜 Stories — "Learn from other women"
**Reading:** a feed of anonymous stories in her language. Each card shows title, a snippet and
**warning-sign chips** (lessons). Opening one shows the story, **"Warning signs"** and **"What helped"** lists,
an option to **see the original** (if translated), and a "Need help?" button.

**Writing:** choose language, title (≥ 3 characters), story (≥ 40 characters). Reminder before writing:
anonymous, no names/phones/addresses (they're removed anyway), checked before publishing.

**After submitting**, one of three outcomes:
- **Published** — appears in the feed (AI approved it).
- **In review** — a human admin will check it (AI was unsure, rejected it, or the language needed a human).
- **Crisis detected** — her words suggest she is in danger now → **helpline sheet opens immediately**
  (7711, 991, SOS). ⚠ This must feel caring, not like an error.

**My stories:** her submissions with status (*published / in review / not published*) and an admin note
if rejected.

### 5.9 👥 Emergency contacts
Add name + phone. Each contact can **link Telegram**: she shares a link (`t.me/<bot>?start=<code>`) via any
messenger; the contact taps **Start** in Telegram and is linked. Status per contact: *Telegram linked ✓* or
*not linked (SMS fallback — simulated in the demo)*. Remove contact.

### 5.10 🛡 Guardian mode
States the design must cover: **Not a Guardian → Requested (pending) → Approved / Rejected / Suspended**.
- **Request:** short explanation of what Guardians do + a note on why she wants to help (≥ 10 characters).
- **Approved:** an **On duty** switch. While on, her *approximate* area (~100 m precision) is refreshed every
  ~10 minutes.
- **Alerts:** "Someone nearby needs help — about 300 m away". **Accept / Decline.**
  - ⚠ Before accepting she sees **only a rough area**; after accepting she sees the exact location, can open
    it in maps, call 991, and mark **"I've arrived"**.
  - ⚠ Copy must make clear she is **never expected to confront anyone** — showing up, calling, staying near is enough.

### 5.11 ⚙️ Settings
Language · display name · emergency contacts · **PINs** · privacy note · (testing only) server address.

**PINs screen:** Safety PIN and Duress PIN, **4–8 digits**, must be **different**; changing them requires
the current Safety PIN. ⚠ The explanation of the duress PIN is critical and must be understood — it's the
feature most likely to save her in a forced situation.

---

## 6. What contacts receive (Telegram messages)
Messages are short, in the woman's chosen language, and include a map link. Types:
- 🆘 **SOS started** — her name (or "your contact"), location link, time.
- 🚕 **Missed Arrive Safe check-ins** — plate, vehicle, destination, last location, time due.
- ⚠ **Duress** — "She ended the alert, but may have been forced. Please check on her."

There is currently **no "she is safe" follow-up message** to contacts — a good candidate for design input.

Push notifications inside the app: *"Did you arrive?"* prompts, *"Someone nearby needs help"* (Guardians),
*"A Guardian is on the way"* (to her during SOS), *"Your story was published / not published"*.

> Designers may want to propose the wording/structure of these messages too.

---

## 7. Admin website (desktop)

| Page | What the admin does |
|---|---|
| **Overview** | Counts at a glance (pending stories, pending guardians, active SOS…) and which integrations are live (AI, Telegram, routes, push). |
| **Stories** | Review queue — **crisis items first**, then "AI unsure/rejected". See the original, the AI's redacted version, reasons; **Publish / Reject** with a note. |
| **Guardians** | Requests with the applicant's note → **Approve / Reject / Suspend**. |
| **Map notes** | Notes women attached to place ratings → approve or hide. |
| **Agencies** | Licensed / revoked employment agencies used by the job-ad check (paste a list, edit status). |
| **Outbox** | Every alert sent (Telegram / simulated SMS / push), status, time — for trust and debugging. |
| **Safety stats** | Aggregated, anonymous numbers (ratings by category / time of day, SOS counts…). ⚠ **No names, no exact locations.** |

Tone: efficient, clear, calm. Admins handle distressing content — consider how to present crisis stories respectfully.

---

## 8. Hard constraints summary (⚠)

| # | Constraint | Why |
|---|---|---|
| 1 | Quick exit always reachable (now: side drawer) | Someone may grab or look at her phone |
| 2 | SOS needs a hold + 5 s cancel window | Avoid false alarms |
| 3 | Ending SOS / trips needs the Safety PIN | An attacker can't cancel her alert |
| 4 | Duress PIN result must look identical to a normal end | The attacker must not know |
| 5 | A map zone needs ≥ 3 different women | Prevents one person defaming a place or business |
| 6 | Guardians see a rough area until they accept | Protects her exact location |
| 7 | Fake-call screen must look like a real call, no branding | It has to be believable |
| 8 | Fake-call guidance: leave, don't confront | Scaring an attacker can escalate violence |
| 9 | Crisis story → helpline immediately, caring tone | She may be in danger now |
| 10 | Three languages everywhere; Amharic/Oromo text is longer | Accessibility and reach |
| 11 | Location leaves the phone only during SOS / trips | Privacy and trust |
| 12 | Job ads are not stored; stories are anonymous | Privacy |
| 13 | Never name the trip feature "Ride" | Trademark of another company |
| 14 | Admin stats are aggregate only | Privacy |

---

## 9. States every screen should consider
Loading · empty (no contacts, no stories yet, no zones nearby) · offline / server unreachable ·
permission denied (location, notifications) · AI unavailable ("basic mode") · error with retry ·
success confirmation · long translated text.

---

## 10. Open questions we'd love design input on
1. Home layout — grid of features, or task-based groups? How prominent should SOS be across the app?
2. How to explain the **duress PIN** so every woman understands it in under 20 seconds?
3. How to make "your rating was counted, a zone appears when 3 women agree" feel rewarding?
4. How to make the app look **discreet** on the phone (icon, name, notification text) without hurting trust?
5. Iconography that works for low-literacy users across three languages.
6. Onboarding length — what can move later without losing safety (e.g. contacts, PINs)?
7. The visual identity: is plum/lavender/coral/sage right for "safe, warm, not too pink"?

---

## 11. Out of scope (for the hackathon)
iPhone app · real SMS (Telegram only; SMS is simulated) · in-app chat · payments · police/system integration ·
user accounts with email or phone.
