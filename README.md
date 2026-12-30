# DeeCee Elevators — Company OS

One system for the whole company. Every client gets a **client tab** that moves through the same pipeline, and each team sees only what is waiting for them:

```
Quotation → Order → Advance → Drawing → Site Ready → Dispatch 1 → Stages 1–4 → Client & civil work → Dispatch 2 → Stages 5–6 → Stage 7 Handover
```

**Company website (v2.40 redesign)** — hero is a working landing door (floor display counts down, doors open on gallery photos; the call button rides to the next one), the journey is a shaft the cabin rides as you scroll, *Design your lift* is a live configurator that fills the enquiry, and clients are shown by sector. Client names per sector: **Settings → Website** (saved in `galleryConfig/site`, public read, Admin write).

**Website photos (v2.41)** — the website's photos and videos are the company's own, served from the Cloudinary account `dknsjvavr` (list in `site/media.js`). Do not delete those files on Cloudinary, or the website loses them. Photos pinned in the system's client gallery are added at the end of *Our work*.

**Website design (v2.42)** — the page is a building: sections are floors G–7 (`data-floor` on each `main > section`), and the lift panel `.cop` is the navigation. Colours: marble, steel, ink, cobalt (Jaipur blue), LED amber for the floor display only. Fonts Archivo (width axis) and Doto are bundled from `@fontsource`.

**Website photos (v2.44)** — the system's client gallery comes first (`site/system.js`: visible photos, pinned first, up to 48; full-size copies from `galleryFull` when shown large). Gallery photos are enhanced in the browser (`site/enhance.js`: levels, vibrance, light sharpen); Cloudinary files are enhanced in their URLs (`ENH_IMG` / `ENH_VID` in `site/media.js`) with a fallback to the plain file. To change which photos lead, pin them in Client gallery; set a photo's category and finish so it lands in the right place on the website.

**Website status: preview only.** The new website runs at deeceeelevators-in.web.app while the old site stays on deeceeelevators.in. It is hidden from search engines (`noindex` meta in `site/index.html`, `Disallow: /` in `site/public/robots.txt`). At launch: remove the noindex line, restore robots.txt (`Allow: /` plus the Sitemap line), then connect the domain in Firebase Hosting.

**Company website (v2.39)** — `site/` (index.html, site.css, site.js), built by `vite build -c vite.site.config.js` into `dist-site/` and served as Firebase Hosting target `site` (site id `deeceeelevators-in`, see `.firebaserc`). The app stays target `app`. Photos come from the public gallery (`gallery` where hidden == false, pinned first). Forms write to `webRequests` (public create, validated in firestore.rules; office reads) — shown by `pages/WebRequests.jsx` in Enquiries and Service, and on My day.

**Client company name (v2.37)** — `src/clientName.js`: with a company, `clientName` / `clients.name` = company, the person is in `clientPerson` / `clients.person` with `personTitle`, and `clientTitle` = 'M/s.'. `renameClientEverywhere` updates projects, AMCs, open visits and complaints. `fixCompanyNames` converts older records once (Admin login, flag `dc_coname_v1`).

**Cancel order (v2.36)** — `pages/CancelOrder.jsx`: Admin / Sales / Accounts / Projects. Saves `projects.cancel {reason, at, by, prevStatus, received}`; removes Scheduled visits, closes open tasks, cancels active AMCs and (Accounts / Service / Admin) unpaid invoices. Rules: Projects may set status Cancelled / Order / On Hold; Sales & Accounts may delete Scheduled visits and set an AMC to Cancelled.

**Calendar (v2.35)** — Month view (`MonthCal`), company dates (`useCompanyDates`: projects.expectedHandover, material/material2.neededBy, amcs.end), filters saved in user prefs `calOff`, phone Move (`PlanTicket`, `MoveVisit`), site stage on Teams via SiteWork `nextStep`.

**v2.34 improvements** — pages load on demand (`LOADERS` / `lazyPage` in App.jsx, warmed in the background for offline use; a missing chunk after a deploy reloads once). Quotation drafts in localStorage `dc_qdraft_<uid>_<project|new>` (21 days). Hindi: every `t()` string must have an entry in i18n.js (toasts are translated in `toast()`). Order page tabs (`dc_order_tab` in sessionStorage) with `OrderGlance`. `orderDiff` / `DiffList` show revision changes. Quick quotation mode (`quick`) after picking a preset.

**Shaft construction (v2.33)** — `proposal.shaftType` / `proposal.shaftNote` print as “Shaft Construction” in the technical table; an MS pipe shaft by the client adds a line to the client's scope on the print.

**Client company (v2.32)** — quotations and clients have an optional company name. The quotation prints “M/s. Company” and then “Mr. Person” on the next line. Stored as `clients.company` and `projects.clientCompany`; renaming it on the client updates their orders.

**Installation stages (v2.31)** — our work: Stage 1 Scaffolding & C-channel · Stage 2 Guide rails · Stage 3 Motor · Stage 4 Door frames → **client's work** (buffer making, trap window, space for panel, 3-phase line route, earthing) and **civil work** (repair of motor mounting, door frame grouting / fixing, cladding, hole in wall for LOP, paint of shaft) — ticked by the site team (phone) or the office (client tab) → Stage 5 Cabin installation & mechanical work · Stage 6 Wiring · Stage 7 Handover.
**Two dispatches**: Dispatch 1 — door frames, motor, guide rails (unlocks after advance + site ready); Dispatch 2 — cabin and the rest (after dispatch 1; warns if client / civil work is pending). Each has its own request, status, challan and "received at site". Orders from before: the old checklist maps onto the stages and a single dispatch before 22 Dec 2026 counts as both.

Built with **React + Firebase** (Authentication + Firestore). Live at **https://deecee-elevators.web.app**.

---

## How the order flow works

| Step | Who | What they do | Unlocks when |
|---|---|---|---|
| **Quotation** | Sales | *Enquiries → + New client enquiry*: a 4-step form (client & site → lift & shaft → car & finish → price & terms) with DeeCee's usual values pre-filled. It creates the client tab and the quotation in the DeeCee 4-page proposal format (letter, technical specifications, cost summary + AMC + commercial terms, scope + T&C + bank) with Ref No. like DCEPL/UP/AG/26/10/2830. *Print / PDF* saves it as a PDF named after the client. | — |
| **Order Confirmed** | Sales | *Order confirmed →*: final value, client PO no., payment milestones (40/40/15/5 by default), target date, installation team. The tab now appears in **Orders** for every team. | Quotation has a price |
| **Advance Received** | Sales / Material / Accounts | *Confirm advance received*: records the payment and releases the order to Drawing and Material. | Order confirmed |
| **Drawing Issued** | Drawing team | *+ Upload drawing* (PDF/image, Rev 0, Rev 1…). Everyone — office, the site team and the client — can open and download it. *Approved by client* when signed off. | Advance received |
| **Site Ready** | Installation (manager or site team on phone) | Site readiness checklist (shaft, pit, hook, openings, power, scaffolding, storage) → *Site is ready* / *Not ready* with notes. Client sees the update. | Order confirmed |
| **Material Dispatched** | Material | *Procuring → Ready to dispatch → Dispatch to site* (delivery challan, stock reduced, client & site team informed) → *Mark delivered*. | Advance received **and** site ready |
| **Installation** | Installation / site team | 8-step progress checklist (rails, machine, cabin, doors, wiring, testing…) with % shown to the client. | Material dispatched |
| **Handover** | Installation manager | Handover date, licence done → order Completed → *Create AMC*. | Installation complete |

Locked steps show *why* they're locked (e.g. "Waiting for site ready"). Only the Admin can override a lock.

## Who sees what

| Role | Sees |
|---|---|
| Admin / Owner | Everything (incl. Client gallery settings) |
| Sales | Dashboard, Enquiries & Quotes, Orders, Clients, Client gallery, Billing (view + record payments) |
| Drawing team | Drawings (their queue), Orders, Tasks |
| Material & Dispatch | Dashboard, Orders (advance, dispatch), Material & Stock |
| Installation manager | Dashboard, Orders (site, team, installation, handover), Clients (view only, no amounts), Service, Staff & Teams, Field App |
| Service & AMC | Dashboard, Clients, Orders, Service & AMC, Staff & Teams, Field App |
| Accounts | Dashboard, Reports, Clients, Orders, Billing (incl. CA / Tally export), Staff & attendance |
| **Technician** | **Phone app only — just their own team's sites and jobs**: drawings, site status, installation progress, photos (shared with the client), job reports with customer signature, check-in |
| Client | Their own portal (phone-first): see the **Client portal** section below |

This is enforced by the database rules (`firestore.rules`), not just hidden in the menu. Amounts (invoices, payments) can only be read by Admin, Sales, Accounts, Material and Service. Order value, quotation, payment stages and status can only be changed by Admin, Sales and Accounts; Material may confirm the advance, Service may link invoices to stages and Installation may mark the handover complete.

**Accessibility**: *Text size* (Normal / Large / Extra large) under your name in the menu, or the **AA** button in the technician app and client portal — remembered per device. Works with the keyboard (Tab, Enter on list rows, Escape closes the top window) and screen readers; text colours meet the standard contrast level. A technician's phone cannot load another team's site even if they know the link.

## Site team phone app (v2.28)
- **Next step** card on each site: the one thing to do now (site status → material received → next installation step → today's diary).
- **Reached site / Left site** (time + location) — the office sees *On site today* on the client tab.
- **Today** lists jobs and the installation sites in progress, with **Route for today** (Google Maps).
- **Report a problem** (site and job screens): material short/damaged, site not ready, no power, client not available, need help, safety, other — note + photo. Shows in My day (Installation; material ones also to Material) and on the client tab under *Problems from site*; reply and **Sorted**, the team sees it.
- **No signal**: changes are kept on the phone and uploaded later; a bar shows how many are waiting, and anything the server refuses shows in red.

- **Handover from the phone**: after the last installation step, *Hand over to the client* — 8 checks, photos, lift stickers (camera scan or typed code), client name + signature. Office: *Handed over on site — confirm* (My day, client tab) → **Confirm handover** (pre-filled). The signature prints on the Handover Certificate.

## Live board (Installation / Service managers)
Menu → **Live board**: each team's people (checked in, on which site since when), today's jobs and late ones, open site problems (reply / Sorted), installation sites with today's diary status, and a WhatsApp nudge to the team leader for missing diaries after 5 pm.

## Free maintenance after handover
Set on the quotation (price step): **Free maintenance after handover (months)** — default 12; prints as "12 Months Free Maintenance from the date of handover". At **Complete handover** the months are confirmed and the lift is added to **Service & AMC** as a *Free service* contract (value 0, no bills) from the handover date. Near the end it appears in **Renewals** with the paid AMC price from the quotation / handover pack. Older handed-over lifts still in their free period: *Service & AMC → AMC contracts → Start free service*.

## AMC renewals
**Service & AMC → Renewals**: AMCs ending within 60 days or ended up to 60 days ago. New price = last value + *AMC renewal increase %* (Settings → Company, default 5). *Send renewal offer* (WhatsApp) books the next reminder (5, then 7 days); **Renew** opens the new contract at the new price; *Not renewing* records why. Due offers show in My day for Service.

## Follow-ups (Sales)
**Enquiries → Today's follow-ups**: quotations due for follow-up with the WhatsApp message ready (changes each time; own wording in My settings). *Send on WhatsApp* logs it and books the next one (3, 5, 7, 10, 15 days); *Call* lets you note what the client said; *Later…* moves it. History on the client tab. Admin can tick *Everyone's*.

## Money going out (Accounts)
**Billing → Money going out**: bills and expenses (paid or to pay, due dates, GST part, order link, office). Also counts salary slips marked paid and costs added on client tabs. Month view (where the money went) and 12-month money in vs out. Bills linked to an order count in its *Costs & profit* and in Reports → profit per order.

## Client ratings
*Ask for a rating* (client tab after handover; complaint after it is resolved) sends a WhatsApp link — no login, 1–5 stars and a comment, answered once. 4–5 stars are invited to post a Google review: set the link in **Settings → Company → Google review link**. Results: **Reports → Client ratings**.

## My settings
Every office login has **My settings** (button under your name, or Settings → My settings). Saved on the login, so it follows the person to any device:
- **My details**: name, mobile, email, address, emergency contact, profile photo (shown to clients in the portal), quotation sign-off (Sales). **Change** next to *Signs in with* moves the login to a new email or mobile number (password needed; access, tickets and diary move with it; signed out to sign in again).
- **Screen**: text size, page to open after signing in, office shown first.
- **My day**: sections to show, *Remind me* alert time, which tab Orders opens on.
- **WhatsApp**: sign-off line, and own wording for quotation / follow-up / payment-reminder messages ({client} {ref} {amount} {lift} {invoice} {due} {me} {company}).
- **Complaint alerts** (Service, Admin), **password** change (and reset link for email logins), **Signed in on** with *Sign out of all other devices*.

**Admin, per person** (Settings → Logins & access → open a login → *Limits*): lock to one office; *cannot change prices* (rates come from presets / standard lines). These limits work on screen.

## Lift presets
Ready lift set-ups for quotations. In the quotation form, step **Lift & shaft**, tap a preset under *Start from a preset*: make, type, drive, persons, speed, machine, pit/overhead, car and door sizes, door, finishes, LOP/COP, features, scope and terms fill in (plus price lines and GST if the preset was saved with them). Floors, stops, travel, shaft size and site details are never changed. *Save this as a preset* saves the lift on screen (same name = replace). **Enquiries → Lift presets** lists them; Sales / Admin rename or delete.

## Orders list
Columns include **Order date** (date + month-year). The **Order date** filter above the list picks this month, last month, a month, a year, a financial year (Apr–Mar) or a date range; a line then shows the number of orders, their value and money received. The choice is remembered per device until *Clear*.

## Drawings (v2.22)
Menu → **Drawings** is the drawing team's desk. Tabs: **To do** (advance received and no drawing yet, client asked for changes, or order sizes changed after the last revision), **With client** (issued, waiting for approval), **Approved**, **All orders**. Open an order to see the sizes to draw from (quotation + site survey), give it to a draughtsman with a due date, *Start drawing*, *Upload Rev n*, *Approved by client* or *Client asked changes*. Each order keeps a short drawing history. Client change requests from the portal show on the order and close when the next revision is uploaded.

## Client portal
Clients log in at the same address with the login you create (**Clients → open client → Client portal login**). On a phone it has a bottom tab bar:
- **Home** — progress ring, current stage and target handover, *Needs your attention* (pay advance, approve drawing, get site ready, invoice due, rate a fix), quick actions, and **your Dee Cee team**: salesperson, site-team leader and office, with Call / WhatsApp buttons.
- **Progress** — all 8 stages explained in plain words with dates, *your part* where the client must act, installation checklist, site photos, all updates.
- **Documents** — separate sections for **Quotations** (current + earlier versions), **Drawings** (approve / ask for changes), **Invoices**, **Payment receipts** and **Other documents**. Every document can be viewed, downloaded as PDF or sent on WhatsApp.
- **Payments** — order value / paid / balance, milestones, invoices to pay, bank details with Copy, and **I have made a payment** (amount, UTR, screenshot).
- **Service** — report a problem (with photo), complaint tracker (Received → Assigned → In progress → Resolved, with team name), AMC status and **Request renewal**, upcoming visits, service history, and star ratings.

**What clients send reaches the office** as *From the client* on the client tab and *From clients* on the Dashboard (with a red count on the menu). On the client tab the buttons do the real work: **Record this payment** (pre-filled), **Mark drawing approved**, **Verified — mark site ready**. Any reply typed there shows up in the client's portal.
Contact cards are copied automatically from the staff record (salesperson) and the team leader of the assigned site team, so keep their phone numbers filled in under Staff & Teams.

## Client gallery (public)
One link for clients instead of sending 60+ photos on WhatsApp: **https://deecee-elevators.web.app/gallery**. It is the **only** part of the system anyone can open without logging in.
- **What clients see**:
  - category tiles with a cover photo and photo count
  - a grid of photos; tap one to view it full size (swipe on phones)
  - a code on every photo (CAB-014…)
  - **heart shortlist → Send on WhatsApp**, with the codes in the message
  - links straight to one category, e.g. `/gallery#home`
- **Client gallery** page (Sales & Admin):
  - **Add videos**: switch to **Video link**, paste a Google Drive link (shared as *Anyone with the link → Viewer*) or a YouTube link (Unlisted is fine). It gets a code like **VID-001** and plays inside the gallery. The video file stays on Drive / YouTube, so it uses none of the system's storage. Tick *Vertical video* for phone videos; add a cover photo if Drive's preview picture isn't ready yet.
  - **Add photos**: pick a category, add an optional title (no client names), select many photos. Each is resized in the browser (full photo ≤1800 px under ~900 KB, thumbnail 560 px), stored in Firestore — no paid Storage — and given a code.
  - **Organise**: **Pin** (shown first and used as the category cover), **Hide** (clients can't see it), change title or category, delete. Every change is in the Audit log.
  - **Client selections**: *Make a client selection* → tap photos → *Create link*. Send the link on WhatsApp; it shows only those photos, with a button to the full gallery. Edit or delete a selection any time (deleting stops its link).
  - **Categories & settings** (Admin): rename, reorder or add categories, set code prefixes, the WhatsApp number that shortlists go to, and the intro text.
- **Security**: `gallery`, `galleryFull` and `galleryConfig` are readable by anyone. For `gallery` and `galleryFull`, only photos not marked hidden. `gallerySets` can be opened only by its exact link, not listed. Only Sales / Admin can write. Public records hold only code, category, title and image; no client, site or staff details.
- The public page is a separate small bundle (`gallery.html` + `src/gallery/public.js`, Firestore *lite*). It does not load the Company OS code. The app's service worker never caches it.

## Material (no stock-keeping needed)
1. **Installation** marks the site ready (*Update site status*, or the site team on the phone) — the same form **requests material** with a *needed by* date and a note. (A separate *Request material* button exists too.)
2. **Material team** sees the request on the order (highlighted) and updates **Procuring → Ready to dispatch → Dispatch to site**. Dispatch asks for date, vehicle, driver and a typed list of what is sent (pre-filled for a full lift set) and prints a **delivery challan**.
3. The **site team** taps *✓ Material received at site* on their phone (or the office uses *Mark delivered*). Installation then starts.
Dispatch still needs the advance and site ready (Admin can override). If you later want item-wise stock, switch on **Settings → Quotation settings → Stock tracking** — the Material & Stock page comes back and dispatch reduces stock.

## Winning the order
- **Site survey** (client tab → *Site survey*): Sales fills shaft width/depth, pit, overhead, floors, stops, travel, door width, machine room, 3-phase power, photos (location is saved) — or *Send team* puts a survey job on a site team's phones. **Use in quotation** copies the sizes into the proposal.
- **Client accepts online**: in the portal the client taps **Accept quotation** (name, PO no., PO photo/PDF). Sales sees *Quotation accepted* under *From the client* / Dashboard → **Confirm order →** opens the usual order form with the PO no. filled in; the PO copy is saved to the order's documents.

## Team
- **Calendar** (every office login): **My day** — one person's day in time order (tickets, their team's field jobs, follow-ups for Sales, payments due for Accounts, leave), with Navigate / Call / Open, *Route for the day*, *Send list* and *Remind me* (adds it to the phone's calendar with a 30-minute reminder); managers pick anyone in their team. **People** (Admin, Installation, Service, managers) — a row per person for the week, coloured by load (*Settings → Company → Jobs per person per day*), leave and holidays (*Settings → Company → Holidays*) shaded; drag tickets between days and people, drag from **Not planned**, click an empty box for a new ticket. Tickets and field jobs take an optional **time** and **duration**; overlaps show a time-clash warning.
- **Personal diary** (Calendar → My day → *+ My diary*): your own to-dos, meetings, calls and reminders with time, place and notes, ticked off when done; unfinished ones carry over (*Not done from earlier*). *Notes for the day* is a private notes box. Private to you unless an entry is ticked *Show this to my manager*; not written to the Audit log.
- **Teams view** (in Calendar) — formerly *Team calendar*; drag a field job to another day or team.
- **Team calendar (Teams view)** (Admin, Installation, Service): week view — each team's installation sites, survey / installation / service / AMC jobs and site-diary entries per day. Click an empty day to plan a job. Shows delay reasons of the last 30 days.
- **Daily site diary**: on the site screen of the phone app — men, hours, work done, delay reason. Shown on the client tab (man-days, delay days) and the calendar.
- **Hierarchy**: in each staff record set **Level in company** (Director → CEO / GM → Head of department → Manager → Supervisor → Executive / office staff; field: Site team leader → Technician / Fitter → Helper) and **Reports to**. *Staff & Teams → Organisation* shows the chart and lists anyone without a manager. Only field levels (or the *Field technician* tick) get a site team and the phone app — a Director in the Installation department is not a technician. Older records without a level are guessed from their designation until you set it.
- **Managers**: see *My team* in Tasks (everyone under them) and approve their team's leave from the Dashboard.
- **Tasks (tickets)**: *+ New ticket* — pick a type, client (address and phone fill in), the work, who does it, due date. The worker taps **Start work** and **Complete & report** on their phone; location and time are saved at both, so the ticket shows where, when and how long. The giver reads the report, then **Close** or **Send back**.
  - **Ticket types** (*Settings → Ticket types*, one per line `Name | step; step | photo sign`): each type brings its steps to tick and whether a photo and/or the client's signature is needed before completing.
  - **Send report**: a work report PDF on the letterhead (steps, findings, photos, client signature) to send to the client on WhatsApp.
  - **Repeat**: every day / week / month — the office app makes each date's ticket by itself (*Tasks → Repeating* to pause or stop).
  - Managers see their team's overdue tickets in My day and **Today per person** on Tasks; the owner sees everyone's.
  - **Make ticket** on a complaint fills a Breakdown ticket from it; linked tickets show on the complaint.
  - **Running the list** (owner / managers): team numbers at the top; tickets grouped Overdue / Today / Upcoming; buttons on each row — *Remind* (WhatsApp), *Call client*, *Move date*, *Give to…*; tick several to move or give them together; search, type and *Urgent only* filters.
  - **Today per person**: tap a person's chip to see their tickets, **Send today's list** on WhatsApp (uses the phone in their staff record), **Route on map** (Google Maps through today's addresses) or call.
  - **Automatic tickets** (*Settings → Company*): advance received → material ticket to the chosen person; handover → 30-day check ticket; site survey → ticket for the team leader (tick to turn on).
  - **Escalation**: 2+ days late → the person's managers' My day; 4+ days → the owner's too. Tickets also show on the **Team calendar**, and **Staff → Performance** has tickets done, on time, average time on the job and sent back.
- **Leave**: everyone (office and technicians) has a *Leave* button next to Sign out. Accounts / Admin approve in *Staff & Teams → Leave requests*; approval marks the days in attendance (Unpaid leave = Absent).
- **Salary slips** (*Staff & Teams → Salary slips*): uses the salary in each staff record and that month's attendance; add allowance / advance; print or WhatsApp the slip; *Mark paid* keeps a record.
- **Performance** (*Staff & Teams → Performance*): per person per month — attendance, tasks done and on time, enquiries and orders won, jobs done, diary days.

## Client number & phone
- The **client no.** is the client's quotation number without the revision letter (2661 from DCEPL/UP/AG/26/12/2661C). There is no separate client numbering any more (the old DCC-0001 numbers are not shown anywhere).
- It shows in the Client no. column of every list, next to client names, on the client tab, on invoices, challans, receipts, the handover pack, the client portal and the portal invite.
- Phone numbers show with **tap-to-call** and **WhatsApp** buttons.
- **Find client** (top of the sidebar, or Ctrl+K): type a name, client number, phone (any 4+ digits), quotation ref or order number and press Enter. Every table's search box also matches client number and phone.

## Owner tools
- **Offices (Agra, Jaipur…)**: list them in *Settings → Company → Offices*. Every enquiry belongs to one office (enquiry form), and its client, order, invoices, payments, AMC, complaints, field jobs, change orders and costs carry it. Each office has its own **quotation number series** (*Settings → Quotation settings*). The **office switch** at the top (All / Agra / Jaipur) filters Enquiries, Orders, Billing, Service & AMC, Reports, the dashboard and the day summary; Enquiries and Orders also have office tabs. A staff record's *Office* decides which office their lists open on. Records from before default to the first office.
- **Money coming in** (*Billing → Money coming in*): overdue, next 30 / 31–60 / 61–90 days and not-billed-yet — unpaid invoices by due date, order payment stages not invoiced yet (advance now; last two stages by the target handover date) and coming AMC billing periods. Tap a box to see its list; export to CSV.
- **Service billing**: on service / breakdown tickets the worker adds **parts used** and ticks **client has to pay**. *Make invoice* on the finished ticket fills the visit charge (*Settings → Company → Service visit charge*) and the parts; the ticket then shows *Invoiced*. A comprehensive AMC shows a warning first.
- **Weekly backup**: the owner's My day reminds to download a backup when the last one is over 7 days old.
- **Day summary** (owner's home page): today's or yesterday's enquiries, quotations, orders, payments, extra work approved, complaints, tickets, field jobs, dispatches and handovers — **Share on WhatsApp** sends it as a message.
- **Editing a confirmed order**: *Change order details* (Quotation card) unlocks the quotation form for the order — specs, finish, site, contact (same Ref No.). *Order value & terms* (top of the client tab, Sales / Accounts) changes the order value, client PO no., target handover, installation team and payment stages. Each change is listed under **Changed after order** (old → new, who, when, why) and posted to the updates; the drawing team is reminded if a drawing was already issued.
- **Change orders** (client tab → *Extra work / change orders*, Sales / Accounts): lines + GST → PDF → *Send to client* (they approve or decline in the portal) or *Mark approved*. An approved one is added to the order value as its own payment stage (*Add to order value* if the client approved it; it also shows in My day).
- **Costs & profit** (client tab, internal): add labour, transport, site, subcontract and other costs; with material POs it shows the profit and margin so far. Reports → profit per order counts them.
- **Lift register & QR stickers** (*Service & AMC → Lift register*, or *Lifts & QR stickers* on the client tab): each lift gets a code (DCL-0001) and a printable QR sticker. Anyone at the building scans it — no login — to report a problem; reports show in My day and the register, and *Make complaint* turns one into a complaint on that lift. Each lift keeps its complaint and ticket history.
  - **Import from Excel** (*Lift register → Import from Excel*, template from *Download template*): one row per lift — client name (required), phone, site, lift details, handover date, licence, AMC type / start / end / value / visits per year. Clients matched by phone, then name; rows of one client with the same AMC dates become one AMC covering those lifts. Re-importing skips lifts already there. **Print stickers** prints many at once.
  - **AMC ↔ lifts**: the AMC form lists the client's lifts to tick; **Visit tickets** on an AMC makes a repeating Service visit ticket per lift (every 12 ÷ visits-per-year months) until the AMC ends.
- **Reports** (Admin, Accounts): per financial year — sales funnel (enquiries → quoted → won, win rate, lost reasons), orders booked vs money collected by month, **profit per order** (order value without GST minus material purchase orders and costs added on the order, or the internal costing), salesperson performance, and who owes us. Every table exports to CSV.
- **Reminders** on the Dashboard, each with a one-tap **WhatsApp** message: follow-ups due (Sales), invoices due in 3 days or overdue (Accounts), AMC ending in 30 days (Service), site not ready 2+ weeks after the order (Sales / Installation), lift licence pending or expiring (Installation). ✕ hides one for 3 days.
- **AMC billing**: each AMC has a billing cycle (yearly, half-yearly, quarterly, monthly). *AMC bills due* (Dashboard, Billing, Service → AMC) lists the running period's unbilled invoice — **Raise all** creates them (SAC from Settings, GST 18%, due in 15 days) and the client sees them in the portal.
- **Lift licence** on every client tab: status (applied → inspection → issued), number, validity, upload a copy. All licences: *Service & AMC → Lift licences*. The client sees the status in the portal.
- **Handover pack** (client tab, after handover): Handover Certificate, Warranty Card and AMC Offer as PDFs — print, send on WhatsApp, or **Save all 3 to client documents** (they appear in the client's portal).
- **Client portal invite**: *Client portal* on the client tab or client page (and offered right after *Order confirmed*). Creates the client's login — **their mobile number** + an auto password — and opens WhatsApp with the link and login. Clients can sign in with the mobile number instead of an email. Set the address you send in *Settings → Company → Client portal address*.
- **Export for CA / Tally** (*Billing → Export for CA / Tally*): pick a period → **Excel** (sales register with CGST/SGST/IGST, receipts, HSN summary, GST summary B2B/B2C, cancelled invoices) and **Tally XML** (1: party ledgers, 2: sales + receipt vouchers with bill references). Ledger names are set in *Settings → Company*; they must match your Tally ledgers.

## Finding your way (v2.7)
- **Side menu** is grouped: Sales, Projects & site, Money, Team, Admin. People only see the groups their role uses. Tap a group heading to fold it.
- **My day** (home page) lists what is waiting for you right now, with the most urgent first. The same list is behind the bell in the top bar.
- **Search** (top bar, or press Ctrl K or /) finds clients, client numbers, phone numbers, quotes, orders, invoices, complaints, staff and gallery codes.
- **+ New** (top bar) starts a new enquiry, client, payment, invoice, complaint, site diary, task or leave request from any page.

## Phones
- **Works on phones for every team** (v2.8): bottom tab bar with each person's main pages, full-screen forms with the buttons always at the bottom, one-day view of the team calendar, price lines as cards.
- **Lists on phones** turn into cards with **Call** and **WhatsApp** buttons.- **Install as an app**: the ⤓ button (or on iPhone: Share → Add to Home Screen) puts a Dee Cee icon on the home screen; it opens full-screen. The app keeps working when the signal drops — changes are sent when the internet is back.
- **Technician check-in** with a selfie and GPS location, and check-out; field jobs record where they were started and completed. The office sees the photo and map links in *Staff & Teams → Mark attendance* and on each job.
- **Hindi**: the हिंदी / EN button in the technician app and the client portal.

## Other modules
- **Billing**: GST tax invoices with HSN/SAC per line and *place of supply* (CGST+SGST in your state, IGST outside), amount in words, cancel invoice (number kept), payments by milestone, **Admin can delete** a wrong/test payment (invoice balance and advance are reversed) or a test invoice (with its payments) — every deletion stays in the Audit log, order balances, invoice ageing, WhatsApp reminders.
- **Service & AMC**: complaints → assign a service team → visit; AMC contracts, renewal alerts, one-click yearly maintenance schedule, AMC billing.
- **Alerts**: a new complaint (e.g. from the client portal) shows a red banner with a sound for Admin and Service, plus a desktop notification if turned on. *(Phone push notifications need Firebase's paid plan and are not included yet.)*
- **Material & Stock**: stock with minimum levels, purchase orders (receive → stock in), dispatch challans, vendors, stock ledger. Stock and payment totals update safely even when two people save at the same moment.
- **Staff & Teams**: staff records, **site teams** (installation crews, service team), attendance; salaries visible only to Admin & Accounts.
- **Send on WhatsApp**: every quotation, invoice, delivery challan, purchase order, drawing and uploaded document has a green *Send on WhatsApp* button. It makes the PDF (named after the client), fills in the client's number (cleaned: +91, a leading 0, two numbers saved; a landline shows a warning) and a ready message. WhatsApp does not let a website attach a file for you, so: **on a phone** — *1. Send the PDF* (share menu, PDF only, pick the client) and *2. Send the message* (opens the client's chat); **on a computer** — *Download PDF & open chat* opens the client's chat in WhatsApp Web; drag the PDF in or use the clip → Document.
- **Revoke a payment** (Accounts / Admin): for a bounced cheque or failed transfer — the entry stays, marked *Reversed* with the reason, and stops counting everywhere (invoice balance goes back up; optionally the advance is un-confirmed). **Delete** (Admin) is for test or wrong entries.
- **Reset test data** (*Settings → Backup & reset*, Admin): when testing is over, download a backup, tick what to clear, type RESET. Clients, orders, invoices, payments, AMC, service, files and photos are deleted (optionally stock, attendance, client logins, audit log and numbering). Staff, teams, staff logins and company settings are always kept. Test client logins also need deleting in the Firebase console → Authentication if you want to reuse those mobile numbers.
- **Audit log**, **CSV export** on every table, **full backup** in Settings.

---

## Version number
The version (e.g. **v2.1.0**) shows on the login screen, under your name in the sidebar, at the bottom of the client portal and in the technician app. Click it to see what changed in each version. When a newer version is deployed, everyone with the app open gets a **“A new version is available — Refresh now”** notice.
For every release: add an entry at the top of `src/changelog.js` and set the same number in `package.json` → `"version"`.

## Removing someone
- **Left the company but keep the record:** open them in *Staff & Teams → Staff directory*, untick **Currently working**, and in System access choose **Disable login**.
- **Delete completely (Admin):** open the person → **Delete**, or *Settings → Logins & access* → open the login → **Delete**. Type DELETE to confirm. Their login is removed (they can no longer sign in) and, if ticked, their staff record, salary and team-leader role. History (attendance, tasks, jobs, quotations, audit log) is kept. You can't delete yourself.
- The sign-in email / mobile stays reserved in Firebase. To reuse it for someone new, also delete it in the **Firebase console → Authentication → Users**.

## Update the live site (after pulling new code)

On your computer, in the `DeeCee-System` folder:

```bash
git pull
npm install
npm run build
firebase deploy --only firestore,hosting
```

`firestore` deploys both the security rules and the database indexes the team views need. The indexes take a few minutes to build after the first deploy — if a list looks empty right after deploying, wait 5 minutes and refresh.

## First-time setup checklist
1. **Settings → Company & Quotation settings**: check the letterhead details, paste your **bank details**, upload the **authorised signatory's signature**, and set the **next quotation serial no.** (e.g. 2830).
2. **Staff directory**: for each salesperson, fill in *Quotation sign-off* (name, firm, address, mobile, email) — it prints on page 1.
3. **Settings → Company**: address, **state**, GSTIN, bank details, default **HSN/SAC** codes (confirm with your CA), quotation terms.
4. **Staff & Teams → Staff directory**: add everyone. Tick *Field technician* for fitters/helpers/service engineers.
5. **Staff & Teams → Site teams**: create e.g. *Installation Team A*, *Installation Team B*, *Service Team* and add members.
6. Give logins from the same staff form: open the person → **System access** → tick *Give a login*, enter email + temporary password, and tick what they can access (Sales, Drawing, Material & Dispatch, Installation manager, Service & AMC, Accounts, Technician, Admin — several allowed). Change or block access later from the same place. All logins are also listed in **Settings → Logins & access**.
7. For clients who should use the portal: **Clients → open client → Client portal login**.

## Importing your old register (Excel)
**Settings → Import old data** (Admin). In Google Sheets: *File → Download → Microsoft Excel (.xlsx)*, then choose the file.
- Row colour decides the status: **white** = quote to be given, **yellow** = quote given, **green** = order confirmed (choose whether green rows are running or completed). Other colours can be mapped or skipped.
- Columns (changeable): A serial (used in Ref No.), B building type, C address, D city, E client name, F phone, G other, H lifts e.g. `1(6P)HYD`, I architect / referred by, J date, K spec e.g. `G+3,ACO/RG/GD/MRL,W=1550XD=1650`, L costing (lakh), M quoted price (lakh).
- Codes are decoded: persons → load, HYD/MRL drive, ACO/ATSD doors, GD glass door, RG rose gold, SS steel, W×D shaft size, floors & stops.
- Costing is stored privately (Admin, Sales, Accounts only) and shows margin on the client tab.
- Re-importing is safe: serials already imported are skipped. Rows can be limited by date.

## Free-plan notes
- Drawings and documents are stored inside the database in pieces (max **12 MB** per file) so no paid Storage is needed. Keep drawings as compact PDFs. The free plan has 1 GB in total — enough for several hundred drawings plus all business data. If you outgrow it, Firebase's pay-as-you-go plan can be switched on without code changes.
- The JSON backup does not include drawing files — keep originals in the drawing team's folder.

## Try it without touching live data
`npm run dev` uses the live Firebase project. For a demo with sample data, build with `VITE_DEMO=1 npm run build` (or blank out `apiKey` in `src/firebaseConfig.js`).

---

## Project structure
```
src/
  firebaseConfig.js   ← Firebase project settings
  data.js             ← data layer: Firebase/demo, audit trail, numbering, safe increments, file storage
  workflow.js         ← the 8-step pipeline: who acts, what unlocks what
  constants.js        ← roles & menus, checklists, milestones, GST state codes, dropdown lists
  seed.js             ← sample data for demo mode only
  ui.jsx              ← shared components (pipeline, tables, modals, files, photos, print layout)
  App.jsx             ← login, layout, menu badges, complaint alerts
  pages/              ← Dashboard, Enquiries, Orders (client tab), Clients, Billing, Service,
                         Inventory, Staff (teams), FieldApp (technicians), Portal (clients), Audit, Settings
firestore.rules       ← server-side permissions per role and per team
firestore.indexes.json← database indexes for team & client views
```
