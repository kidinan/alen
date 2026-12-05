// Server-side message texts (push notifications, contact alerts) in the three app languages.
// Draft translations — review with native speakers before the pitch.

export type Locale = "am" | "en" | "om";

export function asLocale(v: unknown): Locale {
  return v === "en" || v === "om" ? v : "am";
}

type Vars = Record<string, string | number>;
type Entry = Record<Locale, string>;

const M = {
  trip_prompt_title: {
    en: "Did you arrive safely?",
    am: "በሰላም ደረስሽ?",
    om: "Nagaan geesseettaa?",
  },
  trip_prompt_body: {
    en: "Tap to confirm, or extend the time if you are running late. ({n}/{max})",
    am: "ለማረጋገጥ ይጫኑ፣ ከዘገየሽ ሰዓቱን አራዝሚ። ({n}/{max})",
    om: "Mirkaneessuuf tuqi, yoo turte yeroo dheereffadhu. ({n}/{max})",
  },
  trip_alert_contact: {
    en: "⚠️ ALEN safety alert: {name} did not confirm she arrived safely.\nVehicle: {vehicle} plate {plate}\nGoing to: {destination}\nTrip started: {started}\nLast known location: {location}\nPlease call her now. If you cannot reach her, call police 991.",
    am: "⚠️ የአለን የደህንነት ማስጠንቀቂያ፦ {name} በሰላም መድረሷን አላረጋገጠችም።\nተሽከርካሪ፦ {vehicle} ታርጋ {plate}\nመድረሻ፦ {destination}\nጉዞ የጀመረችው፦ {started}\nየመጨረሻ ቦታ፦ {location}\nእባክዎ አሁኑኑ ይደውሉላት። ካላገኟት ለፖሊስ 991 ይደውሉ።",
    om: "⚠️ Akeekkachiisa nageenyaa ALEN: {name} nagaan gahuu ishee hin mirkaneessine.\nKonkolaataa: {vehicle} lakkoofsa {plate}\nKan deemtu: {destination}\nImalli kan jalqabe: {started}\nBakka dhumaa: {location}\nAmma bilbilaafii. Yoo hin arganne poolisii 991 bilbilaa.",
  },
  sos_contact: {
    en: "🆘 ALEN SOS from {name}. She pressed the emergency button.\nLocation: {location}\nCall her now, or police 991.",
    am: "🆘 የአለን የአደጋ ጥሪ ከ{name}። የአደጋ ቁልፉን ተጫንታለች።\nቦታ፦ {location}\nአሁኑኑ ይደውሉላት ወይም ለፖሊስ 991።",
    om: "🆘 SOS ALEN {name} irraa. Furtuu balaa tuqxeetti.\nBakka: {location}\nAmma bilbilaafii, ykn poolisii 991.",
  },
  sos_duress_contact: {
    en: "⚠️ ALEN: {name} cancelled her SOS with her secret duress PIN — she may be forced. Her SOS is still active. Call her carefully or call police 991.",
    am: "⚠️ አለን፦ {name} የአደጋ ጥሪዋን በሚስጥራዊ የማስገደጃ ፒን ሰርዛለች — ተገዳ ሊሆን ይችላል። የአደጋ ጥሪዋ አሁንም ንቁ ነው። በጥንቃቄ ይደውሉላት ወይም ለፖሊስ 991 ይደውሉ።",
    om: "⚠️ ALEN: {name} SOS ishee PIN dhoksaa dirqisiisaatiin haqxe — dirqamtee ta'uu danda'a. SOS-n ishee ammallee hojii irra jira. Of eeggannoon bilbilaafii ykn poolisii 991 bilbilaa.",
  },
  sos_guardian_title: {
    en: "A woman near you needs help",
    am: "በአቅራቢያሽ ያለች ሴት እርዳታ ትፈልጋለች",
    om: "Dubartiin si bira jirtu gargaarsa barbaaddi",
  },
  sos_guardian_body: {
    en: "About {distance} away. Go with someone, call 991 first, never confront.",
    am: "በግምት {distance} ርቀት። ከሰው ጋር ሂጂ፣ መጀመሪያ 991 ደውዪ፣ አትጋፈጪ።",
    om: "Gara {distance} fagaatti. Nama wajjin deemi, dursa 991 bilbili, hin mormin.",
  },
  // SMS to a guardian: no location and no name in the SMS — she opens the app to see the area.
  sos_guardian_sms: {
    en: "ALEN Guardian: a woman about {distance} from you pressed SOS. Open ALEN > Guardian volunteers to see where. Go with someone, call 991 first, never confront.",
    am: "አለን ጠባቂ፦ ከአንቺ በግምት {distance} ርቀት ላይ ያለች ሴት የአደጋ ጥሪ ተጭናለች። ቦታውን ለማየት አለን > በጎ ፈቃደኛ ጠባቂዎች ክፈቺ። ከሰው ጋር ሂጂ፣ መጀመሪያ 991 ደውዪ፣ አትጋፈጪ።",
    om: "Eegduu ALEN: dubartiin si irraa gara {distance} fagaattu SOS tuqxe. Bakka ishee arguuf ALEN > Eegdota fedhiin tajaajilan bani. Nama wajjin deemi, dursa 991 bilbili, hin mormin.",
  },
  sos_helper_coming: {
    en: "A guardian is on the way. Stay where it is safest.",
    am: "አንድ ጠባቂ እየመጣች ነው። በጣም ደህና በሆነው ቦታ ቆዪ።",
    om: "Eegduun tokko dhufaa jirti. Bakka nageenya qabu turi.",
  },
  story_published: {
    en: "Your story was published. Thank you for helping other women.",
    am: "ታሪክሽ ታትሟል። ሌሎች ሴቶችን ስለረዳሽ እናመሰግናለን።",
    om: "Seenaan kee maxxanfameera. Dubartoota biroo gargaaruu keessaniif galatoomaa.",
  },
  story_rejected: {
    en: "Your story was not published. You can edit and try again.",
    am: "ታሪክሽ አልታተመም። አስተካክለሽ እንደገና መሞከር ትችያለሽ።",
    om: "Seenaan kee hin maxxanfamne. Sirreessitee irra deebi'uu dandeessa.",
  },
  contact_app_title: {
    en: "⚠️ {name} may need help",
    am: "⚠️ {name} እርዳታ ሊያስፈልጋት ይችላል",
    om: "⚠️ {name} gargaarsa barbaaduu dandeessi",
  },
  contact_request_title: {
    en: "Someone wants to be your emergency contact",
    am: "አንድ ሰው የአደጋ ጊዜ ተጠሪሽ መሆን ይፈልጋል",
    om: "Namni tokko quunnamtii yeroo balaa kee ta'uu barbaada",
  },
  contact_request_body: {
    en: "\"{who}\" entered the app code you sent to {contact}. Open Contacts to approve — only if it is really them.",
    am: "\"{who}\" ለ{contact} የላክሽውን የመተግበሪያ ኮድ አስገብተዋል። ለማጽደቅ ተጠሪዎችን ክፈቺ — እውነት እነሱ ከሆኑ ብቻ።",
    om: "\"{who}\" koodii appii {contact}f ergite galchaniiru. Raggaasuuf Quunnamtii bani — dhugumaan isaan yoo ta'an qofa.",
  },
  contact_linked_title: {
    en: "You are now an emergency contact",
    am: "አሁን የአደጋ ጊዜ ተጠሪ ነሽ",
    om: "Amma quunnamtii yeroo balaa taateetta",
  },
  contact_linked_body: {
    en: "{name} approved you. If she presses SOS or does not arrive safely, you will be alerted here.",
    am: "{name} አጽድቃሻለች። የአደጋ ጥሪ ብትጫን ወይም በሰላም ካልደረሰች እዚህ ይነገርሻል።",
    om: "{name} si raggaasite. Yoo SOS tuqxe ykn nagaan hin geenye, asitti siif himama.",
  },
  someone: { en: "An ALEN user", am: "የአለን ተጠቃሚ", om: "Fayyadamtuu ALEN" },
  unknown: { en: "not shared", am: "አልተገለጸም", om: "hin ibsamne" },
} satisfies Record<string, Entry>;

export type MsgKey = keyof typeof M;

export function t(key: MsgKey, locale: Locale, vars: Vars = {}): string {
  let s: string = M[key][locale] ?? M[key].en;
  for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

export function fmtTime(d: Date) {
  // EAT clock time for contacts reading the alert
  return d.toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" });
}

export function fmtDistance(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}
