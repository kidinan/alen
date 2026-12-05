-- ALEN application schema (Better Auth owns its own tables: "user", "session", "account", "verification").
-- Idempotent: safe to run more than once.

create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ── Profile (1:1 with Better Auth user) ────────────────────────────────────────
create table if not exists app_profile (
  user_id            text primary key,
  display_name       text,          -- the name her emergency contacts will recognise (only used in alerts)
  locale            text not null default 'am' check (locale in ('am','en','om')),
  fcm_token          text,
  safety_pin_hash    text,          -- normal PIN to confirm "I arrived"
  duress_pin_hash    text,          -- entering this one shows "safe" but alerts contacts
  guardian_status    text not null default 'none'
                     check (guardian_status in ('none','pending','approved','rejected','suspended')),
  guardian_note      text,          -- why she wants to be a guardian (admin reads it)
  -- Coarse area only (rounded to ~110 m), refreshed every ~15 min while guardian mode is on.
  guardian_area      geography(Point,4326),
  guardian_area_at   timestamptz,
  guardian_available boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists app_profile_guardian_area_idx on app_profile using gist (guardian_area);

-- ── Emergency contacts ────────────────────────────────────────────────────────
create table if not exists emergency_contact (
  id               uuid primary key default gen_random_uuid(),
  user_id          text not null,
  name             text not null,
  phone            text,
  telegram_chat_id bigint,
  link_code        text unique not null,   -- contact taps t.me/<bot>?start=<link_code>
  linked_at        timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists emergency_contact_user_idx on emergency_contact (user_id);
-- Telegram linking is verified (Dec 2026): a link works once, expires, and when the contact has a phone
-- number the Telegram account must share that same number before it is linked (stops forwarded links).
alter table emergency_contact add column if not exists link_expires_at timestamptz not null default now() + interval '14 days';
alter table emergency_contact add column if not exists telegram_pending_chat_id bigint;
alter table emergency_contact add column if not exists telegram_name text;

-- ── Arrive Safe (trip check) ──────────────────────────────────────────────────
create table if not exists trip (
  id               uuid primary key default gen_random_uuid(),
  user_id          text not null,
  plate            text not null,
  vehicle_type     text not null default 'taxi'
                   check (vehicle_type in ('taxi','bajaj','minibus','bus','ride_hail','other')),
  origin_label     text,
  destination      text,
  started_at       timestamptz not null default now(),
  due_at           timestamptz not null,
  status           text not null default 'active'
                   check (status in ('active','arrived','alerted','cancelled')),
  prompts_sent     int not null default 0,
  next_action_at   timestamptz not null,   -- when the server must act next (prompt or alert)
  last_location    geography(Point,4326),
  last_location_at timestamptz,
  duress           boolean not null default false,
  alerted_at       timestamptz,
  closed_at        timestamptz
);
create index if not exists trip_due_idx on trip (status, next_action_at);
create index if not exists trip_user_idx on trip (user_id, status);

-- ── SOS ───────────────────────────────────────────────────────────────────────
create table if not exists sos (
  id           uuid primary key default gen_random_uuid(),
  user_id      text not null,
  status       text not null default 'active' check (status in ('active','resolved','cancelled')),
  location     geography(Point,4326) not null,
  location_at  timestamptz not null default now(),
  radius_m     int not null default 2000,
  trip_id      uuid references trip(id),
  started_at   timestamptz not null default now(),
  ended_at     timestamptz
);
create index if not exists sos_status_idx on sos (status);

create table if not exists sos_response (
  sos_id      uuid not null references sos(id) on delete cascade,
  guardian_id text not null,
  status      text not null default 'notified'
              check (status in ('notified','accepted','arrived','declined')),
  updated_at  timestamptz not null default now(),
  primary key (sos_id, guardian_id)
);

-- ── Safety map: crowd reports ─────────────────────────────────────────────────
-- Reports are snapped to a ~75 m grid cell; a zone exists only when enough DIFFERENT users agree.
create table if not exists place_report (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  text not null,
  cell         text not null,                      -- grid key "lat_idx:lng_idx"
  location     geography(Point,4326) not null,      -- cell centre, never the raw GPS fix
  kind         text not null check (kind in ('danger','safe')),
  category     text not null,                      -- harassment|assault|robbery|poor_lighting|isolated|well_lit|busy|police_nearby|other
  time_band    text not null check (time_band in ('morning','day','evening','night')),
  note         text,
  note_status  text not null default 'none' check (note_status in ('none','approved','rejected','pending')),
  created_at   timestamptz not null default now()
);
create index if not exists place_report_cell_idx on place_report (cell, time_band);
create index if not exists place_report_loc_idx on place_report using gist (location);
-- One report per user per cell per time band per kind per day (stops one person flooding a cell).
create unique index if not exists place_report_one_per_day
  on place_report (reporter_id, cell, time_band, kind, ((created_at at time zone 'UTC')::date));

-- ── Licensed recruitment agencies (MoLS list, imported by admin) ─────────────
create table if not exists agency (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  licence_no  text,
  status      text not null default 'licensed' check (status in ('licensed','suspended','revoked')),
  source      text not null default 'sample',
  updated_at  timestamptz not null default now()
);
create index if not exists agency_name_idx on agency (lower(name));

-- ── Stories ───────────────────────────────────────────────────────────────────
create table if not exists story (
  id            uuid primary key default gen_random_uuid(),
  author_id     text not null,
  language      text not null check (language in ('am','en','om')),
  title         text not null,
  body          text not null,
  status        text not null default 'pending_ai'
                check (status in ('pending_ai','published','needs_review','rejected')),
  ai_decision   text,                      -- approve|reject|unsure|unavailable
  ai_reasons    jsonb not null default '[]',
  crisis        boolean not null default false,
  lesson        jsonb,                     -- {warning_signs:[], what_helped:[]} per language
  translations  jsonb not null default '{}', -- {"en":{"title":..,"body":..}, ...}
  reviewed_by   text,
  reviewed_at   timestamptz,
  review_note   text,
  created_at    timestamptz not null default now()
);
create index if not exists story_status_idx on story (status, created_at desc);

-- ── Outbox of every notification we sent (or simulated) — demo + audit ───────
create table if not exists notification_log (
  id          bigserial primary key,
  channel     text not null,   -- push|telegram|sms_simulated|console
  recipient   text not null,
  title       text,
  body        text not null,
  data        jsonb,
  ok          boolean not null,
  error       text,
  created_at  timestamptz not null default now()
);

create table if not exists audit_log (
  id         bigserial primary key,
  actor_id   text,
  action     text not null,
  target     text,
  detail     jsonb,
  created_at timestamptz not null default now()
);

-- ── Dec 2026 review: guardian vetting, tiered SOS radius, admin control of map zones ─────────────
-- Guardian application: real details an admin can verify (name, phone, area, organisation, a referee,
-- signed code of conduct). guardian_checks = what the admin actually verified before approving.
alter table app_profile add column if not exists guardian_application jsonb;
alter table app_profile add column if not exists guardian_checks jsonb not null default '{}';
alter table app_profile add column if not exists guardian_reviewed_by text;
alter table app_profile add column if not exists guardian_reviewed_at timestamptz;

-- SOS first alerts only the closest guardians; if nobody accepts in time the circle grows once.
alter table sos add column if not exists expanded_at timestamptz;

-- Admin can hide a crowd zone (false or malicious reports, a private home, a named business).
create table if not exists zone_override (
  cell        text not null,
  time_band   text not null,
  reason      text,
  hidden_by   text,
  created_at  timestamptz not null default now(),
  primary key (cell, time_band)
);

-- ── Dec 2026 (2): in-app inbox, emergency contacts who use ALEN, demo flag, rate limits ──────────
-- Every notice for a user is stored here, so the app shows it even without Firebase push (it polls).
create table if not exists app_notice (
  id         bigserial primary key,
  user_id    text not null,
  kind       text not null,          -- contact_alert | contact_request | contact_linked | sos_nearby | sos_update | story_status
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists app_notice_user_idx on app_notice (user_id, id);

-- An emergency contact can also receive her alerts inside the ALEN app. The contact enters the app code
-- from her invitation; she must approve before it counts (a forwarded code is useless).
alter table emergency_contact add column if not exists app_code text;
alter table emergency_contact add column if not exists app_user_id text;
alter table emergency_contact add column if not exists app_pending_user_id text;
alter table emergency_contact add column if not exists app_pending_name text;
update emergency_contact set app_code = upper(substr(md5(random()::text || id::text), 1, 8)) where app_code is null;
create unique index if not exists emergency_contact_app_code_idx on emergency_contact (app_code);
create index if not exists emergency_contact_app_user_idx on emergency_contact (app_user_id);

-- Demo accounts (seeded fictional guardian) never answer a real SOS unless DEMO_MODE=true.
alter table app_profile add column if not exists is_demo boolean not null default false;

-- Simple per-user / per-action rate limit (counts hits in a time window).
create table if not exists rate_hit (
  key text not null,
  at  timestamptz not null default now()
);
create index if not exists rate_hit_key_idx on rate_hit (key, at);
