// FICTIONAL demo data (hackathon rule: no real survivor data). Safe to run repeatedly.
import { q } from "../src/lib/db";
import { auth } from "../src/lib/auth";
import { cellOf, type TimeBand } from "../src/lib/geo";

const DEMO_TAG = "demo";

async function demoUser(email: string, name: string) {
  const ctx = await auth.$context;
  const found = await q<{ id: string }>(`select id from "user" where email = $1`, [email]);
  if (found.length) return found[0].id;
  const u = await ctx.internalAdapter.createUser({ email, name, emailVerified: true, isAnonymous: true }, { method: "admin" });
  return u.id;
}

type Seed = { lat: number; lng: number; kind: "danger" | "safe"; category: string; band: TimeBand; reporters: number; note?: string };

// Around Lideta / Mexico / Piassa — all invented for the demo.
const PLACES: Seed[] = [
  { lat: 9.0128, lng: 38.7349, kind: "danger", category: "harassment", band: "night", reporters: 4, note: "Men gather by the closed shops after 8pm" },
  { lat: 9.0136, lng: 38.7365, kind: "danger", category: "poor_lighting", band: "night", reporters: 3, note: "No street lights on this stretch" },
  { lat: 9.0098, lng: 38.7402, kind: "danger", category: "isolated", band: "evening", reporters: 3 },
  { lat: 9.0331, lng: 38.7520, kind: "danger", category: "robbery", band: "night", reporters: 5, note: "Phone snatching near the taxi stop" },
  { lat: 9.0112, lng: 38.7381, kind: "safe", category: "well_lit", band: "night", reporters: 4, note: "Bright, shops open late" },
  { lat: 9.0150, lng: 38.7420, kind: "safe", category: "busy", band: "evening", reporters: 3 },
  { lat: 9.0105, lng: 38.7377, kind: "safe", category: "safe_haven", band: "day", reporters: 3, note: "Cafe staff will let you wait inside" },
  // below threshold on purpose: shows that 1–2 reports are NOT enough to mark a place
  { lat: 9.0170, lng: 38.7330, kind: "danger", category: "other", band: "night", reporters: 2 },
];

const STORIES = [
  {
    language: "en" as const,
    title: "He started by checking my phone",
    body: "At first I thought it was love. He read my messages, then told me which friends I could see. When he took my salary 'to save it for us', my sister told me these were warning signs. I called the 7711 line and talked to a counsellor. Today I live on my own and I keep my own money. If he checks your phone and controls your money, please talk to someone early.",
    lesson: {
      en: { warning_signs: ["Checking her phone", "Choosing her friends", "Taking her salary"], what_helped: ["Her sister noticed", "Calling 7711", "Talking to a counsellor"] },
      am: { warning_signs: ["ስልኳን መፈተሽ", "ጓደኞቿን መምረጥ", "ደመወዟን መውሰድ"], what_helped: ["እህቷ አስተዋለች", "ወደ 7711 መደወል", "ከአማካሪ ጋር መነጋገር"] },
      om: { warning_signs: ["Bilbila ishee sakatta'uu", "Hiriyoota ishee filachuu", "Mindaa ishee fudhachuu"], what_helped: ["Obboleettiin ishee hubatte", "7711 bilbiluu", "Gorsaa wajjin haasa'uu"] },
    },
  },
  {
    language: "am" as const,
    title: "የውጭ ሀገር የሥራ ማስታወቂያው ውሸት ነበር",
    body: "በቴሌግራም 'ነፃ ቪዛ፣ ደመወዝ 800 ዶላር፣ ፎቶ ላኪ' የሚል ማስታወቂያ አየሁ። ፎቶና ፓስፖርቴን ከመላኬ በፊት ጓደኛዬ ኤጀንሲው ፈቃድ እንዳለው እንዳረጋግጥ ነገረችኝ። ፈቃድ አልነበረውም። አሁን በሕጋዊ መንገድ እየተማርኩ ነው። ማንኛውንም የሥራ ማስታወቂያ ከመቀበልሽ በፊት አረጋግጪ።",
    lesson: {
      en: { warning_signs: ["'Free visa'", "Very high salary", "Asked for a photo and passport"], what_helped: ["A friend advised checking the licence", "Not sending documents"] },
      am: { warning_signs: ["'ነፃ ቪዛ'", "በጣም ከፍተኛ ደመወዝ", "ፎቶና ፓስፖርት መጠየቅ"], what_helped: ["ጓደኛዋ ፈቃዱን እንድታረጋግጥ መከረቻት", "ሰነድ አለመላክ"] },
      om: { warning_signs: ["'Viizaa bilisaa'", "Mindaa baay'ee olaanaa", "Suuraa fi paaspoortii gaafachuu"], what_helped: ["Hiriyaan ishee hayyama akka mirkaneessitu gorsite", "Sanada erguu dhiisuu"] },
    },
  },
  {
    language: "om" as const,
    title: "Karaa manaatti nagaan deebi'uu",
    body: "Galgala hojii booda karaa dukkanaa'aa irra deemuun na sodaachisa ture. Amma hiriyoota koo wajjin deemna, bilbila koo irratti yeroo gahuu koo nama amanu nan beeksisa. Bakka ifa qabu fi namni baay'ate filadhu.",
    lesson: {
      en: { warning_signs: ["Dark, empty road after work"], what_helped: ["Walking with friends", "Telling someone her arrival time", "Choosing lit, busy streets"] },
      am: { warning_signs: ["ከሥራ በኋላ ጨለማና ባዶ መንገድ"], what_helped: ["ከጓደኞች ጋር መሄድ", "የመድረሻ ሰዓቷን ለሰው መንገር", "ብርሃን ያለበትና ሰው የሚበዛበት መንገድ መምረጥ"] },
      om: { warning_signs: ["Hojii booda karaa dukkanaa'aa fi duwwaa"], what_helped: ["Hiriyoota wajjin deemuu", "Yeroo gahuu ishee nama beeksisuu", "Daandii ifa fi namaan guutame filachuu"] },
    },
  },
];

export async function seedDemo() {
  // agencies (fictional — replace with the real MoLS list via the admin page)
  const agencies = [
    ["Selam Overseas Employment Agency (DEMO)", "MOLS-DEMO-0001", "licensed"],
    ["Abay Foreign Employment PLC (DEMO)", "MOLS-DEMO-0002", "licensed"],
    ["Fast Gulf Jobs (DEMO)", "MOLS-DEMO-0099", "revoked"],
  ];
  for (const [name, lic, status] of agencies) {
    await q(
      `insert into agency (name, licence_no, status, source)
       select $1, $2, $3, $4 where not exists (select 1 from agency where name = $1)`,
      [name, lic, status, DEMO_TAG],
    );
  }

  // map reports from fictional reporters
  await q("delete from place_report where reporter_id like 'demo-reporter-%'");
  for (const p of PLACES) {
    const cell = cellOf(p);
    for (let i = 0; i < p.reporters; i++) {
      await q(
        `insert into place_report (reporter_id, cell, location, kind, category, time_band, note, note_status, created_at)
         values ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8, $9, now() - make_interval(days => $10))`,
        [`demo-reporter-${i + 1}`, cell.key, cell.center.lng, cell.center.lat, p.kind, p.category, p.band,
         i === 0 && p.note ? p.note : null, i === 0 && p.note ? "approved" : "none", i * 3],
      );
    }
  }

  // stories
  const author = await demoUser("demo-author@anon.alen.invalid", "Demo author");
  for (const s of STORIES) {
    await q(
      `insert into story (author_id, language, title, body, status, ai_decision, lesson)
       select $1, $2, $3, $4, 'published', 'demo', $5 where not exists (select 1 from story where title = $3)`,
      [author, s.language, s.title, s.body, JSON.stringify(s.lesson)],
    );
  }

  // approved guardian near the venue (Lideta)
  const g = await demoUser("demo-guardian@anon.alen.invalid", "Demo guardian");
  await q(
    `insert into app_profile (user_id, display_name, guardian_status, guardian_available, guardian_area, guardian_area_at, guardian_note,
                              guardian_application, guardian_checks, is_demo)
     values ($1, 'Demo guardian', 'approved', true, ST_SetSRID(ST_MakePoint(38.738, 9.011), 4326)::geography, now() + interval '30 days', 'Demo data',
             $2, $3, true)
     on conflict (user_id) do update set guardian_status = 'approved', guardian_available = true,
       guardian_area = excluded.guardian_area, guardian_area_at = excluded.guardian_area_at,
       guardian_application = excluded.guardian_application, guardian_checks = excluded.guardian_checks, is_demo = true`,
    // no phone number on purpose: with a real SMS provider a made-up number could belong to a real person
    [g, JSON.stringify({ fullName: "Demo Guardian (fictional)", phone: "", area: "Lideta", organisation: "Demo women's association",
      referenceName: "Demo Referee (fictional)", referencePhone: "", agreedAt: new Date().toISOString() }),
     JSON.stringify({ phone_called: true, id_seen: true, reference_called: true, briefed: true, note: "Fictional demo guardian" })],
  );
  console.log(`✓ demo data: ${agencies.length} agencies, ${PLACES.length} places, ${STORIES.length} stories, 1 guardian (all fictional)`);
}
