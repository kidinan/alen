// Rule-based job-ad checker. Runs before (and without) AI, so the feature still works offline
// of Gemini. Amharic and Afaan Oromo keywords are a first draft: have a native speaker review them.

export type Risk = "high" | "caution" | "low";

export type Flag = {
  code: string;
  weight: number;
  evidence: string; // the matched text, quoted back to the user
};

type Rule = {
  code: string;
  weight: number;
  patterns: RegExp[];
};

const RULES: Rule[] = [
  {
    code: "free_travel_or_no_fee",
    weight: 2,
    patterns: [
      /\b(free (visa|ticket|travel|flight)|no (fee|payment|cost)|without (fee|payment))\b/i,
      /(ነፃ|ነጻ)\s*(ቪዛ|ትኬት|ጉዞ)|ያለ\s*ክፍያ|ምንም\s*ክፍያ/,
      /\b(bilisaan|kaffaltii\s+malee)\b/i,
    ],
  },
  {
    code: "abroad_domestic_work",
    weight: 2,
    patterns: [
      /\b(dubai|saudi|riyadh|jeddah|kuwait|qatar|doha|lebanon|beirut|oman|jordan|bahrain|uae|arab)\b/i,
      /(ዱባይ|ሳዑዲ|ሳውዲ|ኩዌት|ኳታር|ሊባኖስ|ቤሩት|ኦማን|ዮርዳኖስ|ባህሬን|አረብ)/,
      /\b(biyya\s+arabaa|arabaa|dubaay)\b/i,
    ],
  },
  {
    code: "asks_for_photo",
    weight: 3,
    patterns: [
      /\b(send|share|attach)\b.{0,25}\b(photo|picture|pic|selfie|image)s?\b/i,
      /\b(full[- ]body|recent) (photo|picture)\b/i,
      /(ፎቶ|ምስል).{0,15}(ላኪ|ይላኩ|ላኩ|አያይዙ)/,
      /\bsuuraa\b.{0,20}\b(ergaa|ergi|ergaa)\b/i,
    ],
  },
  {
    code: "targets_young_women",
    weight: 2,
    patterns: [
      /\b(girls? only|women only|ladies only|females? only|beautiful|attractive|good[- ]looking|pretty)\b/i,
      /\b(age|aged)\s*(1[6-9]|2[0-5])\s*(-|to|–)\s*(2[0-9]|30)\b/i,
      /(ሴቶች\s*ብቻ|ቆንጆ|ውብ|ቁመና)/,
      /\b(dubartoota\s+qofa|shamarran\s+qofa|bareedduu)\b/i,
    ],
  },
  {
    code: "asks_for_documents",
    weight: 2,
    patterns: [
      /\b(send|bring|submit|give)\b.{0,25}\b(passport|id card|kebele id|documents?)\b/i,
      /(ፓስፖርት|መታወቂያ).{0,20}(ላኪ|ይላኩ|አምጪ|አስረክቢ)/,
      /\b(paaspoortii|waraqaa\s+eenyummaa)\b/i,
    ],
  },
  {
    code: "upfront_payment",
    weight: 3,
    patterns: [
      /\b(registration|processing|application|medical|training|booking)\s+fee\b/i,
      /\b(pay|deposit|send money|transfer)\b.{0,30}\b(birr|etb|usd|\$|telebirr|cbe ?birr)\b/i,
      /(የምዝገባ|የማመልከቻ)\s*ክፍያ|ብር\s*(ይክፈሉ|ክፈይ|ያስገቡ)|ቴሌብር/,
      /\b(kaffaltii\s+galmee|maallaqa\s+ergi)\b/i,
    ],
  },
  {
    code: "urgency_pressure",
    weight: 1,
    patterns: [
      /\b(urgent(ly)?|hurry|limited (places|slots)|leave (in|within) \d+ (days?|weeks?)|travel (in|within) \d+)\b/i,
      /(አስቸኳይ|በፍጥነት|ቦታ\s*ውስን)/,
      /\b(ariifachiisaa|dafaa)\b/i,
    ],
  },
  {
    code: "risky_job_type",
    weight: 2,
    patterns: [
      /\b(massage|night ?club|bar (lady|girl|waitress)|hostess|entertain(er|ment)|escort|companion)\b/i,
      /(ማሳጅ|የምሽት\s*ክበብ|ባር|አስተናጋጅ)/,
    ],
  },
  {
    code: "no_experience_high_pay",
    weight: 1,
    patterns: [/\bno (experience|education|skills?) (needed|required)\b/i, /(ልምድ\s*አያስፈልግም)/],
  },
  {
    code: "private_contact_only",
    weight: 1,
    patterns: [
      /\b(whats ?app|telegram|imo|inbox|dm)\b.{0,20}\b(only|me)\b/i,
      /\b(call|contact)\b.{0,15}(\+?251|09)\d{8}\b/i,
    ],
  },
];

// Salary that is far above normal for unskilled work is a classic lure.
const BIRR_AMOUNT = /(\d{1,3}(?:[,\s]\d{3})+|\d{4,7})\s*(?:birr|etb|ብር)/gi;
const USD_AMOUNT = /(?:\$|usd\s*|ዶላር\s*)(\d{3,5})|(\d{3,5})\s*(?:usd|dollars?|ዶላር)/gi;

function unrealisticPay(text: string): Flag | null {
  for (const m of text.matchAll(BIRR_AMOUNT)) {
    const n = Number(m[1].replace(/[,\s]/g, ""));
    if (n >= 40000) return { code: "unrealistic_pay", weight: 2, evidence: m[0] };
  }
  for (const m of text.matchAll(USD_AMOUNT)) {
    const n = Number(m[1] ?? m[2]);
    if (n >= 600) return { code: "unrealistic_pay", weight: 2, evidence: m[0] };
  }
  return null;
}

export function runRules(text: string): Flag[] {
  const flags: Flag[] = [];
  for (const rule of RULES) {
    for (const p of rule.patterns) {
      const m = text.match(p);
      if (m) {
        flags.push({ code: rule.code, weight: rule.weight, evidence: m[0].trim() });
        break;
      }
    }
  }
  const pay = unrealisticPay(text);
  if (pay) flags.push(pay);
  return flags;
}

export function riskFromScore(score: number): Risk {
  if (score >= 5) return "high";
  if (score >= 2) return "caution";
  return "low";
}

export function scoreFlags(flags: Flag[]): number {
  return flags.reduce((s, f) => s + f.weight, 0);
}

/** Plain-language explanation of every rule code, in the three app languages. */
export const FLAG_TEXT: Record<string, { en: string; am: string; om: string }> = {
  free_travel_or_no_fee: {
    en: "Promises free travel, visa or 'no fee'. Traffickers often use this to make you feel you owe them later.",
    am: "ነፃ ጉዞ፣ ቪዛ ወይም 'ምንም ክፍያ የለም' ይላል። አዘዋዋሪዎች በኋላ ዕዳ እንዳለብሽ ለማድረግ ይጠቀሙበታል።",
    om: "Imala, viizaa ykn 'kaffaltii malee' jedha. Daldaltoonni namaa booda akka isaan liqeessitu siif godhuuf itti fayyadamu.",
  },
  abroad_domestic_work: {
    en: "Work abroad (often domestic work in the Middle East). Only go through an agency licensed by the Ministry of Labour and Skills.",
    am: "የውጭ ሀገር ሥራ (ብዙ ጊዜ በመካከለኛው ምሥራቅ የቤት ሥራ)። በሥራና ክህሎት ሚኒስቴር ፈቃድ ባለው ኤጀንሲ ብቻ ሂጂ።",
    om: "Hojii biyya alaa (yeroo baay'ee hojii manaa Baha Giddugaleessaa). Ejensii Ministeera Hojii fi Ogummaan hayyame qofaan deemi.",
  },
  asks_for_photo: {
    en: "Asks for your photo. A real employer does not need your picture to offer a job.",
    am: "ፎቶሽን ይጠይቃል። እውነተኛ ቀጣሪ ሥራ ለመስጠት ፎቶሽ አያስፈልገውም።",
    om: "Suuraa kee gaafata. Hojjechiisaan dhugaa hojii siif kennuuf suuraa kee hin barbaachisu.",
  },
  targets_young_women: {
    en: "Targets young or 'beautiful' women. Job ads should be about skills, not looks or age.",
    am: "ወጣት ወይም 'ቆንጆ' ሴቶችን ብቻ ይፈልጋል። የሥራ ማስታወቂያ ስለ ክህሎት እንጂ ስለ መልክ ወይም ዕድሜ መሆን የለበትም።",
    om: "Dubartoota dargaggoo ykn 'bareedduu' qofa barbaada. Beeksisni hojii waa'ee ogummaa malee bifaa ykn umurii ta'uu hin qabu.",
  },
  asks_for_documents: {
    en: "Asks you to hand over your passport or ID. Never give original documents before a verified contract.",
    am: "ፓስፖርትሽን ወይም መታወቂያሽን ይጠይቃል። የተረጋገጠ ውል ከመፈረምሽ በፊት ዋናውን ሰነድ በፍጹም አትስጪ።",
    om: "Paaspoortii ykn waraqaa eenyummaa kee gaafata. Waliigaltee mirkanaa'e dura sanada jalqabaa hin kenniin.",
  },
  upfront_payment: {
    en: "Asks you to pay money first. Legal agencies do not charge workers registration fees through Telebirr or transfers.",
    am: "መጀመሪያ ገንዘብ እንድትከፍዪ ይጠይቃል። ሕጋዊ ኤጀንሲዎች በቴሌብር ወይም በዝውውር የምዝገባ ክፍያ አይጠይቁም።",
    om: "Dursee maallaqa akka kaffaltu gaafata. Ejensiiwwan seera qabeessi kaffaltii galmee Telebirr ykn dabarsaan hin gaafatan.",
  },
  urgency_pressure: {
    en: "Pressures you to decide quickly. Scammers rush you so you don't check.",
    am: "በፍጥነት እንድትወስኚ ያስገድዳል። አጭበርባሪዎች እንዳታረጋግጪ ያቻኩላሉ።",
    om: "Ariitiidhaan akka murteessitu si dhiibba. Gowwoomsitoonni akka hin mirkaneessine si ariifachiisu.",
  },
  risky_job_type: {
    en: "Job type (massage, bar, 'hostess', entertainment) often used to hide sexual exploitation.",
    am: "የሥራ ዓይነቱ (ማሳጅ፣ ባር፣ 'አስተናጋጅ'፣ መዝናኛ) ብዙ ጊዜ ወሲባዊ ብዝበዛን ለመደበቅ ይጠቅማል።",
    om: "Gosti hojii (massaajii, baarii, keessummeessituu, bashannana) yeroo baay'ee saalqunnamtii dirqisiisaa dhoksuuf fayyada.",
  },
  no_experience_high_pay: {
    en: "High pay with no experience needed — too good to be true.",
    am: "ልምድ ሳያስፈልግ ከፍተኛ ደመወዝ — ለማመን የሚከብድ ነው።",
    om: "Muuxannoo malee mindaa olaanaa — dhugaa ta'uuf baay'ee gaarii dha.",
  },
  private_contact_only: {
    en: "Only a private phone/WhatsApp/Telegram contact — no company name or office address.",
    am: "የግል ስልክ/ዋትስአፕ/ቴሌግራም ብቻ — የድርጅት ስም ወይም የቢሮ አድራሻ የለም።",
    om: "Bilbila dhuunfaa/WhatsApp/Telegram qofa — maqaa dhaabbataa ykn teessoo waajjiraa hin qabu.",
  },
  unrealistic_pay: {
    en: "Salary far above what this kind of job normally pays.",
    am: "ደመወዙ ለዚህ ዓይነት ሥራ ከተለመደው እጅግ ከፍ ያለ ነው።",
    om: "Mindaan hojii akkasii kanaaf idilee ol baay'ee dha.",
  },
  irregular_route: {
    en: "Talks about travelling by land or sea, through other countries, or 'without waiting for papers'. These routes are where many women are trafficked or hurt.",
    am: "በየብስ ወይም በባሕር፣ በሌሎች አገሮች በኩል ወይም 'ወረቀት ሳትጠብቂ' ስለመሄድ ይናገራል። ብዙ ሴቶች የሚዘዋወሩት ወይም የሚጎዱት በእነዚህ መንገዶች ነው።",
    om: "Lafaan ykn galaanaan, biyyoota biroo keessa ykn 'waraqaa osoo hin eegin' deemuu dubbata. Karaawwan kanneen irratti dubartoonni hedduun daldalamu ykn miidhamu.",
  },
  wrong_visa: {
    en: "Offers a tourist or visit visa for a job. Working on the wrong visa leaves you without protection abroad.",
    am: "ለሥራ የቱሪስት ወይም የጉብኝት ቪዛ ያቀርባል። በተሳሳተ ቪዛ መሥራት በውጭ አገር ያለ ጥበቃ ያስቀርሻል።",
    om: "Hojiif viizaa turistii ykn daawwannaa dhiyeessa. Viizaa dogoggoraan hojjechuun biyya alaatti eegumsa malee si hambisa.",
  },
  private_meeting: {
    en: "Asks you to meet alone at a hotel, private house or at night for the 'interview'. Real employers meet in an office.",
    am: "ለ'ቃለ መጠይቅ' ብቻሽን በሆቴል፣ በግል ቤት ወይም በሌሊት እንድትገናኚ ይጠይቃል። እውነተኛ አሠሪዎች በቢሮ ይገናኛሉ።",
    om: "'Af-gaaffiif' kophaa hoteela, mana dhuunfaa ykn halkan akka walitti dhuftu gaafata. Hojjechiisoonni dhugaa waajjira keessatti wal argu.",
  },
  other: {
    en: "Another warning sign — read the quoted words carefully and ask someone you trust.",
    am: "ሌላ የማስጠንቀቂያ ምልክት — የተጠቀሱትን ቃላት በጥንቃቄ አንብቢና የምታምኝውን ሰው ጠይቂ።",
    om: "Mallattoo akeekkachiisaa biraa — jechoota caqafaman of eeggannoon dubbisii nama amantu gaafadhu.",
  },
  agency_not_licensed: {
    en: "The agency named is not on our licensed list (or its licence is suspended).",
    am: "የተጠቀሰው ኤጀንሲ በፈቃድ ዝርዝራችን ውስጥ የለም (ወይም ፈቃዱ ታግዷል)።",
    om: "Ejensiin maqaan dhahame tarree hayyamamoo keessa hin jiru (ykn hayyamni isaa dhaabbateera).",
  },
};

export const SAFE_STEPS = {
  en: [
    "Check the agency's licence with the Ministry of Labour and Skills before paying or travelling.",
    "Never send your photo, passport or money to someone you only know online.",
    "Ask for a written contract: salary, hours, days off, employer address.",
    "Tell someone you trust before any interview — use ALEN's Arrive Safe timer.",
  ],
  am: [
    "ከመክፈልሽ ወይም ከመጓዝሽ በፊት የኤጀንሲውን ፈቃድ በሥራና ክህሎት ሚኒስቴር አረጋግጪ።",
    "በኢንተርኔት ብቻ ለምታውቂው ሰው ፎቶ፣ ፓስፖርት ወይም ገንዘብ በፍጹም አትላኪ።",
    "የጽሑፍ ውል ጠይቂ፦ ደመወዝ፣ የሥራ ሰዓት፣ የእረፍት ቀናት፣ የቀጣሪ አድራሻ።",
    "ከማንኛውም ቃለ መጠይቅ በፊት ለምታምኚው ሰው ንገሪ — የአለን 'በሰላም ደረስኩ' ሰዓት ቆጣሪን ተጠቀሚ።",
  ],
  om: [
    "Osoo hin kaffalin ykn hin deemin dura hayyama ejensichaa Ministeera Hojii fi Ogummaatti mirkaneessi.",
    "Nama interneetiin qofa beektuuf suuraa, paaspoortii ykn maallaqa gonkumaa hin ergiin.",
    "Waliigaltee barreeffamaa gaafadhu: mindaa, sa'aatii hojii, guyyoota boqonnaa, teessoo hojjechiisaa.",
    "Gaaffii fi deebii kamiyyuu dura nama amantu beeksisi — sa'aatii 'Nagaan Gahe' ALEN fayyadami.",
  ],
};
