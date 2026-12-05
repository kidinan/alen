#!/usr/bin/env python3
"""Fills the BRUH-Enat slide template with ALEN's pitch content -> pitch/ALEN-pitch.pptx (fully editable).

Run from the repo root:  python3 pitch/build_deck.py
Only the template's own text is replaced (same boxes, fonts and colours), the cover gets the ALEN logo,
and every slide gets speaker notes. Text is kept within each box's size; edit wording here and re-run,
or edit the .pptx directly in PowerPoint / Google Slides.
Items in [square brackets] are for the team to fill in (registration code, members, links).
"""
import re
import shutil
import sys
import zipfile
from pathlib import Path
from xml.dom import minidom
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = Path.home() / "Downloads/Telegram Desktop/Bruh Enat Slide Template.pptx"
OUT = ROOT / "pitch/ALEN-pitch.pptx"
WORK = ROOT / "pitch/work/build"
LOGO = ROOT / "brand/alen-logo-1024.png"

# (old template text, new text) in the order they appear on the slide. Repeated old texts are matched in order.
SLIDES = {
    1: [
        ("[Project name]", "ALEN · አለን"),
        ("One sentence: what we built and who it protects",
         "A free safety app in Amharic, Afaan Oromo and English that gets help to women fast and warns them before danger."),
        ("Team name and registration code (BE-2026-TEAM-XXXX)", "Team ALEN · BE-2026-TEAM-9979"),
        ("Your track and the challenge you picked", "Track 2 · Preventing GBV and raising awareness"),
        ("Name and role for each member", "[Add each member's name and role]"),
    ],
    2: [
        ("The problem and who it is for", "Danger is hard to see, and help comes late"),
        ("Who is affected", "Who is at risk"),
        ("Who is at risk or shut out today, and what stops them from getting safe, timely help? Add one real example, anonymised, with no personal details.",
         "Women and girls walking home at night, riding taxis or bajajs, or answering “work abroad” job ads, with no fast way to get help."),
        ("Your main user (a survivor, community member, helpline worker, service provider) and the situation she is in when she uses it.",
         "A young woman in Addis with an Android phone: on her way home, in a ride she is unsure about, or about to accept a job that sounds too good."),
        ("One fact or number that shows the scale of the problem. Say where it comes from.",
         "55% of women and 39% of men aged 15–49 think wife-beating is justified for at least one reason (UN Women, BRUH-Enat pre-training)."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("A specific user and a specific problem", "Street harassment and unsafe rides"),
        ("A clear link to the theme: Her Safety, Our Innovation", "Fake job ads that lead to trafficking"),
        ("Evidence that the problem is real", "Violence is normalised, so women stay silent"),
        ("Check each point is visible on this slide before you submit.", "Illustrative user. No real survivor data."),
    ],
    3: [
        ("What our solution does", "What ALEN does for her"),
        ("Paste one real screenshot of your MVP here", "[Paste a screenshot of the ALEN home screen]"),
        ("A working screen, not a mockup", "First turn off Settings → “Hide ALEN in recent apps”"),
        ("Main thing it does 1", "SOS to people nearby"),
        ("One line: what the user does and what she gets.", "Hold 2 s: nearby vetted guardians and family get her location."),
        ("Main thing it does 2", "Arrive Safe ride check"),
        ("One line: what the user does and what she gets.", "Plate + arrival time. No answer after 3 checks alerts family."),
        ("Main thing it does 3", "Know before you go"),
        ("One line: what the user does and what she gets.", "Safety map, safe routes and an AI check for fake job ads."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("A real, working screenshot", "Fake incoming call to leave calmly"),
        ("The core value is clear at a glance", "Survivor stories, AI-checked and human-reviewed"),
        ("Simple enough for a first-time user", "Amharic, Afaan Oromo and English"),
        ("Check each point is visible on this slide before you submit.", "Android app + admin website, live."),
    ],
    4: [
        ("https://...", "alen-eight.vercel.app/download"),
        ("GitHub or GitLab link", "github.com/kidinan/alen"),
        ("2 to 3 min, unlisted link", "[add video link]"),
        ("Your stack and any AI model used, how data flows, and how a helpline, NGO app or clinic system could plug it in.",
         "Flutter Android app → Next.js API on Vercel → Postgres/PostGIS. Gemini checks job ads and stories; Telegram, SMS and push reach family."),
        ("Each feature that works end to end in the live link.",
         "SOS + guardians, Arrive Safe with duress PIN, safety map, job-ad check, fake call, stories, admin."),
        ("Works only in part. State the known limit.",
         "Android only (no iOS yet); SMS simulated until a provider is paid; Amharic/Oromo need native review."),
        ("Planned but not built. Being honest earns trust.",
         "iPhone app, account recovery, USSD for basic phones, 7711 link-up."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("A live link that opens and works", "Server timers alert family even if her phone dies"),
        ("An honest split of what works and what does not", "Rules-first checks work even when AI is down"),
        ("A realistic way to plug into existing services", "78 automated end-to-end checks pass"),
        ("Check each point is visible on this slide before you submit.", "All demo data is fictional."),
    ],
    5: [
        ("Confirm every record is synthetic or fictional and say how you made it. No real survivor disclosures.",
         "All records are fictional, created by our seed script and labelled “(demo)”. No real survivor stories or cases were used."),
        ("How could this be misused or put a user at risk, for example if a partner sees the app? What did you do about it?",
         "Duress PIN shows “safe” but alerts family. App lock keeps SOS usable. Hidden from recent apps. Guardians are ID-checked."),
        ("What is stored, who can see it, and how it is protected. Does the app leave a trace on the phone?",
         "No phone or email for her account. Guardians see a ~110 m area until they accept. Old locations auto-delete after 30 days."),
        ("Where AI is used, where a human stays in control, and what it gets wrong. State known limits plainly.",
         "AI only advises: risky job ads are explained with quotes; stories it rejects or doubts go to a human. Amharic/Oromo accuracy needs review."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("Synthetic data only, stated clearly", "Fictional demo data only"),
        ("Misuse and safety risks thought through", "Designed for when an abuser holds her phone"),
        ("A human stays in control of any AI", "Humans approve guardians and stories"),
        ("Check each point is visible on this slide before you submit.", "No real survivor data used."),
    ],
    6: [
        ("Keyboard and screen reader tested? Contrast, text size, simple language. Say what you tested.",
         "Large buttons, high contrast, plain words, hold-to-SOS. Screen reader (TalkBack) test planned, not done yet."),
        ("Amharic and any other languages you support. Text, voice or both.",
         "Every screen in Amharic, Afaan Oromo and English. Text only for now; native-speaker review needed."),
        ("Works on a basic phone, a slow network, or by SMS or voice? Say what you tested.",
         "Light on data. Family need no app: Telegram or SMS. The Arrive Safe timer runs on our server."),
        ("Who tested the MVP (women, advocates, GBV practitioners, using no real case data), one piece of feedback they gave, and what you changed because of it.",
         "Our team tested on their own phones with fictional data. One found a forwarded Telegram invite let a stranger get alerts, so invites are now single-use and confirmed by phone number. Testers wanted a calmer home screen, so tools moved to a side menu."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("Keyboard or screen reader testing shown", "Three languages on every screen"),
        ("Local language and low-data use considered", "Family reached without the app"),
        ("Feedback from real users acted on", "Tester feedback changed the design"),
        ("Check each point is visible on this slide before you submit.", "Tested by our team, no real case data."),
    ],
    7: [
        ("What you will build or fix first to get from MVP to a pilot-ready product.",
         "Native review of Amharic and Oromo, TalkBack test, real SMS, account recovery code."),
        ("Who you would pilot with and where: a service, an NGO, a community.",
         "Pilot in Lideta with a women’s association that vets guardians, linked to 7711."),
        ("What scale looks like: more users, regions or languages.",
         "More cities, Tigrinya and Af-Somali, iPhone, USSD for basic phones."),
        ("Partners, mentors, data access, funding or technical support. Be specific.",
         "A partner to vet guardians, SMS credit, the MoLS licensed-agency list, and native-speaker reviewers."),
        ("One number you will track, such as reports completed, response time or women reached.",
         "Minutes from SOS to the first guardian accepting. Target: under 5 minutes in the pilot."),
        ("REVIEWERS LOOK FOR", "AT A GLANCE"),
        ("A realistic 30-day plan", "Pilot-ready in 30 days"),
        ("Clear asks, not a vague wish list", "Clear asks: partner, SMS, data"),
        ("One measurable impact goal", "One metric: SOS response time"),
        ("Check each point is visible on this slide before you submit.", "ALEN · አለን — we are here."),
    ],
}

NOTES = {
    1: ["ALEN means “we are here” in Amharic.",
        "It is a free Android app, in Amharic, Afaan Oromo and English, that gets help to a woman fast and warns her before danger: SOS to nearby vetted volunteers and her family, a ride check that alerts family if she doesn’t arrive, a crowd safety map and a fake-job-ad checker.",
        "Track 2: preventing GBV and raising awareness."],
    2: ["Our user walks home at night, takes taxis and bajajs, and sees job ads on Telegram promising work abroad.",
        "When something goes wrong, calling for help is slow and her family often doesn’t know where she is.",
        "Fake recruitment ads are a known route into trafficking, and violence is so normalised that many women never report it.",
        "The user on this slide is illustrative; we used no real survivor data. (Check: confirm the 55% / 39% figure is for Ethiopia before presenting.)"],
    3: ["Three things matter most.",
        "One: hold SOS for two seconds. The closest few vetted guardians and her emergency contacts are alerted with her location; guardians see only a rough area until they accept.",
        "Two: Arrive Safe. She enters the plate and when she expects to arrive. If she doesn’t confirm after three checks, her family gets the plate, destination and last location. The timer runs on our server, so it still works if her phone dies.",
        "Three: know before you go. A community safety map, safe walking routes that avoid danger zones, and an AI check that explains what is risky in a job ad.",
        "Also: a fake incoming call to leave a situation calmly, and survivor stories that teach warning signs."],
    4: ["Live at alen-eight.vercel.app; the admin website is at /admin.",
        "Stack: Flutter Android app, Next.js API on Vercel, Postgres with PostGIS on Supabase. Gemini reads job ads and stories, always behind keyword rules and human review.",
        "Family are reached by Telegram, SMS or inside the ALEN app; no app is required for them.",
        "Plug-in path: a helpline such as 7711 or an NGO could receive SOS alerts as a guardian organisation, and the admin roles let a partner vet volunteers.",
        "Honest status: push notifications need the Firebase step; SMS is simulated until we pay a provider; translations need native review; there is no iPhone version yet."],
    5: ["Every record in the demo is fictional and labelled.",
        "We designed for the moment an abuser holds her phone: a duress PIN that looks like “safe” but alerts her family, an optional app lock that never blocks SOS, the app hidden from the recent-apps screen, private lock-screen notifications and a quick exit.",
        "Guardians must give real details, and an admin checks their ID in person and calls a referee before approving.",
        "Her account has no phone number or email. Map reports are blurred to about 75 m and guardian areas to about 110 m. Old locations and messages are deleted after 30 days.",
        "AI never decides alone: it explains job-ad risks with quotes, and any story it rejects or is unsure about goes to a human. A story about being in danger right now is never published automatically."],
    6: ["Every screen is in Amharic, Afaan Oromo and English. The Amharic uses the informal feminine forms women use with each other.",
        "Big touch targets, high contrast, plain language, and a press-and-hold SOS so it can’t go off in a pocket.",
        "Her family don’t need a smartphone app: alerts go by Telegram or SMS.",
        "Testing so far is by our team with fictional data. A tester found that a forwarded Telegram invite let the wrong person receive alerts; we fixed it the same day with single-use invites and phone-number confirmation.",
        "Still to do: TalkBack screen-reader testing and native-speaker review."],
    7: ["Next 30 days: native-speaker review, TalkBack test, a real SMS provider and an account recovery code.",
        "Next 3 months: a pilot in Lideta with a women’s association that recruits and vets guardians, linked to the 7711 helpline.",
        "Within a year: more cities, Tigrinya and Af-Somali, an iPhone version, and USSD for basic phones.",
        "We need a partner organisation to vet guardians, SMS credit, the official MoLS licensed-agency list, and native-speaker reviewers.",
        "We will measure one thing: minutes from SOS to the first guardian accepting, with a target under five minutes. Thank you."],
}


def replace_texts(xml: str, pairs, slide_no: int) -> str:
    pos = 0
    for old, new in pairs:
        needle = f"<a:t>{escape(old)}</a:t>"
        i = xml.find(needle, pos)
        if i < 0:
            sys.exit(f"slide {slide_no}: template text not found (or out of order): {old!r}")
        rep = f"<a:t>{escape(new)}</a:t>"
        xml = xml[:i] + rep + xml[i + len(needle):]
        pos = i + len(rep)
    return xml


def notes_xml(xml: str, paras) -> str:
    body = "".join(
        f'<a:p><a:pPr marL="0" lvl="0" indent="0" algn="l" rtl="0"><a:spcBef><a:spcPts val="0"/></a:spcBef>'
        f'<a:spcAft><a:spcPts val="600"/></a:spcAft><a:buNone/></a:pPr><a:r><a:rPr lang="en-US"/><a:t>{escape(p)}</a:t></a:r></a:p>'
        for p in paras)
    # the notes body placeholder (idx 1) holds one empty paragraph in the template
    m = re.search(r'(<p:ph idx="1" type="body"/>.*?<a:lstStyle/>)(.*?)(</p:txBody>)', xml, re.S)
    if not m:
        sys.exit("notes body placeholder not found")
    return xml[:m.start(2)] + body + xml[m.end(2):]


def add_logo(work: Path):
    media = work / "ppt/media"
    media.mkdir(exist_ok=True)
    shutil.copy(LOGO, media / "alen-logo.png")
    ct = work / "[Content_Types].xml"
    c = ct.read_text()
    if 'Extension="png"' not in c:
        c = c.replace("<Types ", "<Types ", 1).replace(
            "<Default ", '<Default Extension="png" ContentType="image/png"/><Default ', 1)
        ct.write_text(c)
    rels = work / "ppt/slides/_rels/slide1.xml.rels"
    r = rels.read_text()
    r = r.replace("</Relationships>",
                  '<Relationship Id="rIdAlenLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/alen-logo.png"/></Relationships>')
    rels.write_text(r)
    s1 = work / "ppt/slides/slide1.xml"
    x = s1.read_text()
    E = 914400
    off_x, off_y, size = int(8.18 * E), int(1.12 * E), int(0.9 * E)
    pic = (f'<p:pic><p:nvPicPr><p:cNvPr id="900" name="ALEN logo" descr="ALEN logo: an open white ring around a coral dot on plum"/>'
           f'<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>'
           f'<p:blipFill><a:blip r:embed="rIdAlenLogo"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'
           f'<p:spPr><a:xfrm><a:off x="{off_x}" y="{off_y}"/><a:ext cx="{size}" cy="{size}"/></a:xfrm>'
           f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>')
    x = x.replace("</p:spTree>", pic + "</p:spTree>", 1)
    s1.write_text(x)


def main():
    if WORK.exists():
        shutil.rmtree(WORK)
    WORK.mkdir(parents=True)
    zipfile.ZipFile(TEMPLATE).extractall(WORK)
    for n, pairs in SLIDES.items():
        p = WORK / f"ppt/slides/slide{n}.xml"
        p.write_text(replace_texts(p.read_text(), pairs, n))
    for n, paras in NOTES.items():
        p = WORK / f"ppt/notesSlides/notesSlide{n}.xml"
        p.write_text(notes_xml(p.read_text(), paras))
    add_logo(WORK)
    # every XML part must still parse
    for f in WORK.rglob("*"):
        if f.suffix in (".xml", ".rels"):
            minidom.parse(str(f))
    if OUT.exists():
        OUT.unlink()
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        ct = WORK / "[Content_Types].xml"
        z.write(ct, "[Content_Types].xml")  # first entry, as Office expects
        for f in sorted(WORK.rglob("*")):
            if f.is_file() and f != ct:
                z.write(f, f.relative_to(WORK).as_posix())
    print(f"✓ {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
