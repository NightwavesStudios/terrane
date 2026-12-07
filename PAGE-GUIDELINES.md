# Terrane Page Guidelines

**Status:** definitive page anatomy for every POI detail page. The page is a
place to discover, not a database record dump.

## 1. The page in one sentence

A reader should see **what the place is, where it is, what they can do there,
a real description of the area, and the next useful action** without opening a
source table or a safety tab.

The page order is fixed:

1. breadcrumb and place name;
2. a sourced image, or an honest location panel when no image exists;
3. activity type, country, region and coordinates;
4. **About the area**, written by a person;
5. action buttons and links;
6. a compact source and licence footer.

There is **no "Before you go" tab** and **no "Where this record comes from"
tab**. Those were provenance and caveat containers, and they pushed the place
off the page. Access, safety and licensing belong in one short action note and
the source footer, not in a second page about the database.

## 2. What goes above the fold

### 2.1 Name and identity

- The place name is the `<h1>`, without a trailing full stop.
- A short breadcrumb names the category, for example `Climbing areas ›
  Castleton Tower` or `Paddling / Kayaking`.
- The primary activity is a visible chip or label, not hidden in metadata.
- A secondary activity is a chip too. Do not repeat the same activity twice.

### 2.2 Media

- Use a source-stated photograph of **this place** when one exists.
- Every photograph carries the author, licence and a link to the source file.
- Do not use a nearby place, a generic activity photo or an AI illustration as
  a substitute. If there is no defensible photograph, show a location panel
  with the mapped point and a clear `Mapped location` label.
- The image is decorative context, never evidence of access, conditions or a
  route.

### 2.3 Facts

Show four facts, in this order, before the description:

| Fact | Rule |
| --- | --- |
| Activity | The primary activity, followed by any other valid activities |
| Country | The sourced country value; keep cross-border values |
| Region | The named source region; `Not recorded` is allowed when honest |
| Coordinates or address | Coordinates when mapped; an address only when a source supplies one. Do not invent a postal address |

A coordinate is a point, not a surveyed trailhead or put-in. The page says so
once, in small text. It does not need a whole tab.

## 3. About the area

This is the heart of the page and must be **written by a human**.

- Be specific: name the landscape, the character of the place, the activity
  that fits it and one useful orientation detail.
- Write in plain, natural English. No `Nestled in the heart of`, no
  `Whether you're a beginner or an expert`, no list of adjectives, no invented
  history, no claim that the place is `perfect`, `hidden` or `world-class`.
- A sourced fact can be paraphrased; an unsourced opinion cannot.
- Do not describe the database, the import, the OSM tag, the licence or the
  verification method here. That is footer material.
- Do not promise access, conditions, bookings, opening hours or safety.

**Records flagged `editorial: true`:** the hand-written `summary` is the
`About the area` copy. It may be edited only by a person. Only 47 records
currently carry that flag.

**Everything else, including most hand-reviewed records:** show the
source-derived orientation as a short `Place note`, clearly marked as a source
note. A hand-reviewed identity does not make a template sentence editorial.
An editor replaces it when the place is curated. The page never fabricates a
local guide.

The page guide is deliberately stricter than the data layer: adding a POI is
not permission to publish an AI-written description.

## 4. Actions

After the description, give the reader a small set of useful exits. Put the
strongest action first.

Preferred order:

1. **Official website** — the operator, land manager or official destination
   page, when the source supplies one.
2. **Get directions** — a maps link to the recorded coordinate. This is a
   convenience link, not a route.
3. **Plan with a specialist** — the activity's specialist guide, dive
   directory, ski map or climbing database.
4. **Background** — Wikipedia or another reference.
5. **Structured source** — Wikidata, only when it adds something.

Rules:

- A button says what happens when clicked. `Learn more` is not a label.
- `Book`, `Reserve`, `Schedule` or `Buy` may appear only when the destination
  page actually supports that action. Otherwise label the official page and
  say what it holds.
- Never invent booking availability, prices, opening hours or a phone number.
- Every external action opens in a new tab with `rel="noreferrer"`.
- Keep the action set to four or five links. The source footer is not an action
  list.

## 5. Source footer

The footer is a compact acknowledgement, not a tab:

- the named source(s), with only the defensible outbound links;
- the licence for each source;
- the checked date;
- one line saying that access, conditions and prices can change and the
  official source is the authority.

Map audit URLs (OpenStreetMap element pages) are not destination links. They
stay in the data for the audit and may be named in the footer as the identity
source, but are not rendered as a planning button.

## 6. Page types

The same anatomy applies to every POI:

- **Activity place:** hero, activity/location facts, About the area, actions,
  source footer.
- **Climbing area / crag:** hero, climbing style and location facts, About the
  area, Mountain Project/Wikipedia/directions actions, compact source footer.
- **Cave:** hero, country/coordinate/access facts, About the cave from the
  sourced description, official site/Wikipedia/directions actions, compact
  source footer. Do not turn the legal caveat into a tab.
- **Peak activity:** hero with the activity and its list or route context,
  elevation/prominence/range/coordinate facts, the activity basis (a publisher
  list objective or a source-stated route), About the peak when editorial copy
  exists, map/source actions, compact source footer. Say “Peak bagging” when the
  list states no route; never present the list as a route grade.
- **Mountain range:** name, member peak activities, map/list actions; no
  invented boundary or access claim.

## 7. Writing and accessibility checks

- One `<h1>`; section headings are `<h2>`.
- The image has descriptive alt text, width and height.
- Facts are a `<dl>`, not a row of styled `<div>`s without semantics.
- The page is usable at 360 px: facts stack, actions wrap, the image does not
  force horizontal scroll.
- Colour is not the only verification signal.
- Do not hide the source or licence on mobile.
- No autoplay, no carousel, no modal before the place content.
- A failed image hides the figure; it does not leave a broken frame.

## 8. Definition of done for a page

- [ ] Source-stated image, or an honest mapped-location panel.
- [ ] Activity, country, region and coordinate/address visible before the
      description.
- [ ] Human-written About copy, or an explicit source note with an editorial
      backlog reason.
- [ ] Action links work and are labelled by outcome.
- [ ] No "Before you go" or "Where this record comes from" section.
- [ ] Compact source footer with licence and checked date.
- [ ] Works at 360 px and with a keyboard.
- [ ] Build, tests and the POI guideline checker pass.

## 9. Current implementation note

The activity detail page is the reference implementation: sourced hero image
or mapped-location panel, activity/country/region/coordinates strip, About the
area, actions, then a compact source footer. The climbing, cave and
peak-activity pages now use the same source/action treatment and no longer have
their old provenance/access cards.

The editorial gap is explicit: 47 activity records have human `summary` copy;
the other 29,042 activity records show a labelled source note until an editor
writes a local guide. Climbing and peak-activity pages still need a human editorial
pass because their source records do not carry a description.
A page with a provenance tab is not finished, and a page with an unlabelled
generated paragraph pretending to be editorial is also not finished.
