// Version history shown in the app (click the version number). Add a new entry at the TOP for every release
// and set the same number in package.json "version".
export const CHANGELOG = [
  { version: '2.45.0', date: '2027-01-02', items: [
    'New AMC: type the client’s name, company or phone — pick an existing client and their phone, email, address, city, state and GSTIN fill in, or add a new client right in the AMC form.',
    'New AMC: choose Our lift or Other brand. For another brand, note the make (Otis, KONE, Schindler…), who maintained it before, the lift details and its condition when we took it over — and add the lifts to the lift register with QR stickers.',
    'AMC list and AMC page show the lift make and the contact; renewals keep them. The lift register has a Make field too.',
    'Phone lists: the card heading no longer overlaps the number under it.',
  ] },
  { version: '2.44.1', date: '2026-12-30', items: ['Website headline changed to “Built for every floor you build.”'] },
  { version: '2.44.0', date: '2026-12-30', items: [
    'Website now uses the photos from the client gallery in the system first: pinned photos lead, then the newest. They appear in Cabins (doors, cabins, panels), Build your lift (by lift type and finish — gold, steel, rose gold), the client directory (by kind of building) and Our work, opening full size in the viewer.',
    'Every photo and video on the website is enhanced: gallery photos get auto levels, a little colour and a light sharpen in the browser; Cloudinary photos and videos are improved by Cloudinary as they are delivered. If an enhancement ever fails, the plain photo shows instead.',
  ] },
  { version: '2.43.0', date: '2026-12-30', items: [
    'Tickets now close when the work is completed and reported. Tick “I will check the report before it closes” on a ticket if you want to read the report first.',
    'The person who gave a ticket, their team lead or Admin can close an open ticket with “Close — work done” (for work finished on the phone or without the app), and can close several done tickets together.',
    'Resolving or closing a complaint closes its tickets too, and closing a ticket made from a complaint marks the complaint resolved.',
    'Links from My day now open the right ticket even when the Tasks page is already open.',
  ] },
  { version: '2.42.0', date: '2026-12-30', items: [
    'Company website redesigned from scratch. The page is a building: a lift button panel on the side (at the bottom on phones) shows the floor you are on and takes you to any floor.',
    'The website opens with steel landing doors that part on a real Dee Cee lift video; the call button shows another lift. Cabins are a sideways walk past our ceilings, doors, floors and cabins; clients are shown as a lobby directory board.',
    'New look: Jaipur blue, marble and steel, with an amber floor display; fonts are now part of the website (no outside font service).',
  ] },
  { version: '2.41.0', date: '2026-12-30', items: [
    'Company website rebuilt around our real installation photos and videos: the hero landing door opens on real lift videos, scrolling strips of our ceilings, doors and floors, the journey shows a photo for each milestone, and “Build your lift” shows a real cabin for each finish.',
    'New on the website: “See them move” lift videos that play as you scroll, client sectors shown on real photos, and “Our work” with filters (cabins, ceilings, doors, glass lifts, floors, panels) and a full-screen photo viewer.',
    'Website on phones: cleaner sector tiles, a top bar that hides while you scroll down, and smaller videos to save data.',
  ] },
  { version: '2.40.0', date: '2026-12-30', items: [
    'Company website redesigned: a working lift landing door in the hero (the display counts down to G and the doors open on our real cabin photos; the call button rides to the next one), our journey told as a lift shaft you ride while scrolling, a live “Design your lift” tool, 900+ clients shown by sector, a draggable photo reel, leadership, and both offices with hours and email.',
    'Settings → Website: add the client names shown under each sector on the website (one per line, “Name | City”).',
  ] },
  { version: '2.39.0', date: '2026-12-30', items: [
    'New company website (site/ folder, hosted as a second Firebase site for deeceeelevators.in): lifts we install, how a project goes, live photos from the client gallery, service & AMC, offices in Agra and Jaipur, enquiry form and lift problem form.',
    'Website enquiries appear under Enquiries → “From the website” and on My day. “Make enquiry” opens a new quotation already filled in (source: Website).',
    'Lift problems sent from the website appear on Service → Complaints and on My day; “Make complaint” fills in the complaint.',
    'Client login and the photo gallery are linked from the website.',
  ] },
  { version: '2.38.0', date: '2026-12-30', items: [
    'Order page: Back, WhatsApp and + Ticket stay at the top; Client portal, Edit details, Order value & terms and Cancel order (in red, last) are under “More”.',
    'New complaint alerts are a small pop-up instead of a red bar over every page. “Later” hides it for this visit (it stays in the bell and My day); ordinary complaints tuck away after 15 seconds, critical ones stay until opened.',
    'My day is grouped by kind — Payment overdue, AMC renewal, Price to enter, Complaint… — worst first, each with a count. Groups open and close; closed ones show the first names.',
    'On a computer, My day shows the to-do list beside the numbers and today’s field jobs.',
    'Phone: the order progress shows the current step large (“Step 7 of 11”) with a bar; “All steps” opens the full list.',
    'Phone lists: tighter cards with the client no. on the same line as the name; search and CSV on one line; filter chips scroll in one row.',
    'Buttons: secondary buttons are outlined so the one main (blue) action stands out; danger actions are red.',
    'Grey placeholders while lists load, instead of “Nothing here yet” for a moment.',
    'My settings → Phone bottom bar: choose your own four tabs.',
  ] },
  { version: '2.37.0', date: '2026-12-26', items: [
    'When a company name is entered, the client is shown by the company name everywhere in the software — orders, enquiries, clients, search, AMCs, jobs, calendar, portal. The person is kept as the contact.',
    'The quotation still prints “M/s. Company” with the person’s name under it.',
    'Clients → Edit: “Company name” and “Person’s name” are separate. Adding or removing a company updates the client’s orders, AMCs, open jobs and complaints (issued invoices keep their copy).',
    'Clients already saved with a company are switched over automatically the first time the Admin opens the app.',
  ] },
  { version: '2.36.0', date: '2026-12-25', items: [
    'New “Cancel order” button on the order page for Admin, Sales, Accounts and the Installation manager. It asks for the reason and shows what is linked to the order.',
    'In one go it can remove the planned site jobs, close open tickets, cancel the AMC / free service and (for Accounts / Admin) cancel unpaid invoices. Partly paid invoices and money already received are flagged for Accounts.',
    'The cancellation (who, when, why) goes on the timeline and a red note shows on the order. Orders has a new “Cancelled” tab; cancelled orders are no longer counted in “All”.',
    '“Put the order back” returns a cancelled order to where it was. Cancelling is now only done through this button, not the Status box in Edit details.',
  ] },
  { version: '2.35.0', date: '2026-12-25', items: [
    'Calendar → Month: the whole month at a glance with coloured items per day; tap a day for its full list. On a phone each day shows coloured dots and a count.',
    'Company dates on the calendar: target handovers, material needed at site (dispatch 1 and 2) and AMC contracts ending — each shown to the teams that act on them.',
    'Teams view shows the stage each site is at (e.g. “Stage 4: Door frame installation”, “Waiting for material”), and the sites waiting for material are listed by name.',
    'Planning on a phone: a Move button on tickets (People and My day) and on site jobs (Teams) to change the day, person or team.',
    'Filters on every calendar view: switch Tickets, Site jobs, Follow-ups, Payments, Handover & dispatch, AMC renewals, Leave and My diary on or off. Each person\'s choice is remembered.',
  ] },
  { version: '2.34.1', date: '2026-12-22', items: [
    'One “Cost & profit” card on confirmed orders: planned cost (set while quoting) with expected profit, money spent so far with how much of the plan is used, and a bar that turns amber near the plan and red when spending goes over it.',
    'Profit no longer shows “100%” before any cost is entered — it says “No costs yet”.',
    'The costing line on the quotation card is now called “Planned cost” and only shows before the order is confirmed; after that it is edited in the Cost & profit card.',
  ] },
  { version: '2.34.0', date: '2026-12-22', items: [
    'Faster start on phones: each page now loads when it is opened (the main app file is about a third smaller). All pages are then saved quietly in the background so they still open offline on site.',
    'Quotations are never lost: unsaved work is kept on the phone or computer. Opening the form again offers “Continue where I left” or “Discard it”.',
    'Hindi for the site team: every technician screen, the problem list, site status, photos, drawings, WhatsApp sending, signatures and all pop-up messages now show in Hindi when Hindi is chosen.',
    'Order page split into tabs: Overview (at a glance, quotation, client & site, timeline), Money, Site & material, Photos & documents. Each team opens on its own tab; the last tab used is remembered.',
    'Quotation revisions: while making Rev B you see exactly what changes from Rev A (sizes, floors, price lines, GST, ticked items). Earlier versions have “What changed” to compare any two versions.',
    'Quick quotation: pick a lift preset on the first screen and fill client, site, floors, shaft and price on one page. “All details” opens the full 4 steps.',
    'Lists on phones: invoices, payments, complaints, AMCs and field jobs now show the client name and client no. at the top of each card, with the amount near the top.',
    'Fixed: installation % on the Sites tab of the technician app.',
  ] },
  { version: '2.33.0', date: '2026-12-22', items: [
    'Quotation, Lift & shaft step: new "Shaft made of" (Brick / RCC, MS pipe structure by client, MS pipe structure by Dee Cee, or type your own) and "Shaft details" boxes.',
    'They print as "Shaft Construction" under the shaft size. MS pipe by client also adds "MS pipe shaft structure as per our drawing" at the top of the client\'s scope.',
  ] },
  { version: '2.32.1', date: '2026-12-22', items: [
    'Quotation: the person\'s name now prints on its own line under the company name, without "Kind Attn:".',
  ] },
  { version: '2.32.0', date: '2026-12-22', items: [
    'Quotation: new "Company name" box above the person\'s name. The quotation prints "M/s. Company" first, then "Kind Attn: Mr. Name".',
    'Company name is saved on the client too (Clients → Edit), shows on the client page, is in the PDF file name and can be searched.',
  ] },
  { version: '2.31.2', date: '2026-12-22', items: [
    'System check: every page opened for every role on phone and computer with no errors.',
    'Fixed: the salary slip print could fail because the company logo was not loaded.',
    'Installation progress on My jobs and the Calendar now uses the new stage plan, so old and new orders show the right %.',
    'Hand over button on an order now appears as soon as all installation stages are done.',
    'Dispatch 2 now waits for the client and civil work (or a material request) before it shows as a job for the stores team.',
    'Removed the old discount limit that was still checked when saving a quotation.',
    'Cleaned up old material buttons code and repeated Hindi words.',
  ] },
  {
    version: '2.31.1', date: '2026-12-22', title: 'Owner on the staff list',
    items: ['My settings → “Add me as an employee” (Admin logins not on the staff list yet): makes your staff record — Director, Management — and links it to your login. Admin and all your access stay exactly as they are'],
  },
  {
    version: '2.31.0', date: '2026-12-22', title: 'New installation stages and two dispatches',
    items: [
      'The order now runs: Site ready → Dispatch 1 (door frames, motor, guide rails) → Stage 1 Scaffolding & C-channel → Stage 2 Guide rails → Stage 3 Motor → Stage 4 Door frames → Client & civil work → Dispatch 2 (cabin and the rest) → Stage 5 Cabin & mechanical → Stage 6 Wiring → Stage 7 Handover',
      'Client’s work (buffer, trap window, panel space, 3-phase line route, earthing) and civil work (motor mounting repair, door frame grouting, cladding, LOP hole, shaft paint) are ticked by the site team on the phone or by the office on the client tab',
      'Material card has two dispatches, each with request → procuring → ready → dispatched → received and its own challan. Dispatch 2 shows a warning while client / civil work is pending, but is not locked',
      'Technician app: Next step follows the new order; both dispatches have “Request material” and “Material received”; the installation form is grouped into our work, client’s work, civil work',
      'Client portal: the new stages are explained, and “Your part: client & civil work” shows what is pending',
      'Orders from before keep their progress: the old checklist is read into the new stages, and a single dispatch made before today counts as both dispatches',
    ],
  },
  {
    version: '2.30.1', date: '2026-12-21', title: 'Search: client no.',
    items: ['Search results (top search and Find client) showed the old DCC number under a client or invoice — they now show the client no. (quotation number)'],
  },
  {
    version: '2.30.0', date: '2026-12-21', title: 'Free maintenance after handover',
    items: [
      'Quotation: “Free maintenance after handover (months)” — 12 by default, change it for longer deals. It prints as “12 Months Free Maintenance from the date of handover” (24 months prints as “2 Years”)',
      'Handover: the free months come from the quotation (editable). On Complete handover the lift is added to Service & AMC as “Free service” from the handover date to the end of the free period — with its lifts, monthly visits and end date, and no bills',
      'Near the end, the Renewals list offers the paid AMC at the price agreed on the quotation / handover pack, with a WhatsApp message (“the free maintenance period … ends on …, the AMC for the next year is …”). Renew starts the paid contract from the next day',
      'Lifts already handed over and still in their free period are listed in Service & AMC → AMC contracts with “Start free service”. The client tab has “Start free service” / “Free service (12 months)”',
    ],
  },
  {
    version: '2.29.2', date: '2026-12-19', title: 'No more DCC numbers',
    items: ['The separate DCC-0001 client numbers are removed everywhere. The client no. is always the quotation number (e.g. 2661) — in every list, next to client names, on the client tab, on all documents, in the client portal and in search. New clients no longer get a DCC number'],
  },
  {
    version: '2.29.1', date: '2026-12-19', title: 'Client no. on the handover pack',
    items: ['Handover certificate, warranty card and AMC offer numbers now use the client no. (e.g. HO/2661, WC/2661) and so do their PDF names. The client tab heading shows the client no. instead of DCC-____'],
  },
  {
    version: '2.29.0', date: '2026-12-19', title: 'Phone handover, live board, AMC renewals',
    items: [
      'Handover from the phone: when every installation step is done, the site team’s Next step is “Hand over to the client” — 8 checks, photos, lift stickers scanned with the camera (or code typed), the client’s name and signature. The office gets “Handed over on site — confirm” in My day and on the client tab; Confirm handover fills in the details. The client’s signature prints on the Handover Certificate, and “Ask for a rating” is right there',
      'Live board (Installation, Service, Admin): every team on one screen — who checked in, which site each person is on now and since when, today’s jobs, late jobs, open problems (reply and mark sorted right there) and site diaries still missing, with a WhatsApp reminder to the team leader after 5 pm',
      'AMC renewals (Service & AMC → Renewals): contracts ending in the next 60 days or ended in the last 60, with the new price (last year + 5%, set in Settings → Company). “Send renewal offer” on WhatsApp books the next reminder; Renew opens the new contract with the new price; “Not renewing” keeps the reason. Reminders show in My day',
    ],
  },
  {
    version: '2.28.0', date: '2026-12-19', title: 'Site team, follow-ups, money going out, client ratings',
    items: [
      'Site team — Next step: each site shows one big button for what to do now (report site status, material received, the next installation step, fill today’s diary)',
      'Site team — Reached site / Left site buttons (time and location saved); the office sees “On site today” on the client tab',
      'Site team — Today shows the installation sites being worked on, with “Route for today” through all jobs and sites on Google Maps',
      'Site team — Report a problem: material short / damaged, site not ready, no power, client not available, need help, safety — with a note and photo. The office sees it at once in My day and on the client tab, replies and marks it sorted; the team sees the answer',
      'No signal: changes are kept on the phone and uploaded by themselves when the signal is back. A bar shows how many are waiting, and any change the server refuses is shown in red — nothing is lost silently',
      'Sales — Today’s follow-ups on Enquiries: each quotation due for a follow-up with the WhatsApp message ready (the wording changes each time). One tap sends it and books the next follow-up (3, 5, 7, 10, 15 days); calls can be noted; “Later…” moves it. The history shows on the client tab',
      'Billing → Money going out: add bills and expenses (supplier, rent, transport, fuel…) paid or to pay, with due dates. Salaries marked paid and costs on client tabs are included. Money in vs out per month for the last 12 months, per office. Bills for an order count in its costs & profit',
      'Client ratings: “Ask for a rating” after handover (client tab) and on resolved complaints sends a WhatsApp link — the client taps 1–5 stars, no login. 4–5 stars are asked to post a Google review (Settings → Company → Google review link). Reports shows the ratings',
    ],
  },
  {
    version: '2.27.4', date: '2026-12-19', title: 'Client no. on printed documents',
    items: ['Invoices, delivery challans, the handover certificate, warranty card, AMC offer and the portal invite message now show the quotation number as the client no. (e.g. 2661) instead of DCC-0001. The quotation itself no longer repeats it (the Ref No. already has it)'],
  },
  {
    version: '2.27.3', date: '2026-12-19', title: 'Client portal: client number',
    items: ['The client portal now shows the client number the office uses — the quotation number (e.g. 2661 from DCEPL/UP/AG/26/12/2661C) — instead of DCC-0001, at the top and on payment receipts and invoices opened in the portal'],
  },
  {
    version: '2.27.2', date: '2026-12-17', title: 'Edit order value from the quotation card',
    items: ['“Edit order value” button right under the order value on the Quotation card (Sales, Accounts, Admin). “Change order details” changes the specs only — it now says so clearly'],
  },
  {
    version: '2.27.1', date: '2026-12-17', title: 'Order value fixes, no more discount lines',
    items: [
      'Order value box: the GST % no longer changes by itself while you type (typing the total digit by digit could turn 6.3% into 3.09%). Type the amount without GST and the GST ₹ (or %) — the total incl. GST is worked out and shown',
      '“Order value & terms” could not be saved when the GST amount was changed — fixed',
      'Discount removed: no discount box on new quotations, no “less ₹…” line on the quotation card, and no “discount agreed on order” row on the printed quotation. After an order, the printed quotation shows the lift lines and “Order price agreed (excluding GST)” as the total',
      'Removed the “highest discount %” limit (there is no discount box any more); “cannot change prices” stays',
    ],
  },
  {
    version: '2.27.0', date: '2026-12-17', title: 'More in My settings',
    items: [
      'Change your own name, mobile, email, address and emergency contact (login and staff record together). Old quotations and history keep the name they were made with',
      'Profile photo — shown on your avatar and to clients in their portal under “Your Dee Cee team”',
      'Change how you sign in: move your login to a new email or mobile number yourself, with your password. Your access, tickets and diary come with you',
      'My day: untick sections you don’t need (e.g. Money, Material)',
      '“Remind me” alert time: 10 minutes to 2 hours before',
      'Your own WhatsApp wording for sending a quotation, follow-ups and payment reminders, with {client}, {ref}, {amount} and more filled in',
      'Choose which tab the Orders list opens on',
      'Signed in on: see every phone and computer where you are signed in, and “Sign out of all other devices”',
      'Email logins can send themselves a password reset link',
      'Admin, per person (Settings → Logins & access): lock someone to one office, set the highest discount % a salesperson may give, and stop someone changing prices (they use presets and standard price lines)',
    ],
  },
  {
    version: '2.26.0', date: '2026-12-17', title: 'My settings — each person’s own settings',
    items: [
      'New My settings page (button under your name, and in the menu) for every office login. Settings are saved on the login, so they follow you to every phone and computer',
      'Text size (normal / large / extra large) now follows your login too',
      'Choose which page opens after signing in (e.g. Enquiries for Sales, Billing for Accounts)',
      'Choose which office’s lists open first (Agra / Jaipur / all)',
      'WhatsApp sign-off: a line like “Regards, Rahul — Dee Cee Elevators” added at the end of every WhatsApp message you send from the system',
      'Correct your own mobile number, and (Sales) your quotation sign-off — no need to ask Accounts',
      'Service & Admin: turn the new-complaint banner and its sound on or off for yourself, and turn on desktop alerts',
      'Change your own password',
    ],
  },
  {
    version: '2.25.4', date: '2026-12-17', title: 'Client scope: removed lines gone everywhere',
    items: [
      '“Landing swing doors and frame (all opening)” and “Welding machine (if required)” are now removed from every quotation — old quotations, revisions and presets too, on screen and when printed or sent',
    ],
  },
  {
    version: '2.25.3', date: '2026-12-16', title: 'Printing with large text',
    items: [
      'Printing a quotation (or any document) with Large / Extra large text switched on made the pages bigger than A4 — a 4-page quotation printed as 7–8 pages with blank pages and shifted content. Printing now always uses the normal size',
      'With Large / Extra large text, pop-up windows went past the bottom of the screen and their buttons (Print, Send on WhatsApp, Save) could not be reached. They now fit the screen',
    ],
  },
  {
    version: '2.25.2', date: '2026-12-16', title: 'Client scope list',
    items: [
      'Removed “Landing swing doors and frame (all opening)” and “Welding machine (if required)” from the client scope on new quotations. Quotations made before keep them as they were',
    ],
  },
  {
    version: '2.25.1', date: '2026-12-16', title: 'Scrolling fixes',
    items: [
      'A page now always opens at the top — before, it could open half-way down or at the bottom, keeping the scroll of the previous page',
      'Going back from a client tab to the list returns you to the same place in the list',
      'Opening or closing a pop-up window no longer moves the page behind it, and the page can no longer stay stuck without scrolling after a window closes',
      'On phones, scrolling inside a pop-up window no longer drags the page behind it',
    ],
  },
  {
    version: '2.25.0', date: '2026-12-15', title: 'Lift presets',
    items: [
      'Lift presets for quotations: on step 2 (Lift & shaft) pick a preset and the lift set-up fills in — make, type, drive, persons, speed, machine, control, pit, overhead, car and door sizes, door, cabin finish, LOP/COP, features, scope and terms',
      'A preset can also carry its price lines and GST, so the price is ready too',
      'Floors, stops, travel, shaft size, architect and site details are never touched by a preset',
      'Make one from any quotation with “Save this as a preset”; saving with an existing name replaces it',
      'Enquiries → Lift presets lists them; Sales and Admin can rename or delete. Quotations already made are not changed',
      'Full backup now also includes tickets, leave, salary slips, site diary, client messages, costings, lift register, change orders, order costs and presets',
    ],
  },
  {
    version: '2.24.0', date: '2026-12-15', title: 'Orders: order date column and filter',
    items: [
      'New Order date column on Orders (date and month-year), sortable and in the CSV export',
      'Order date filter above the list: this month, last month, any month, year or financial year that has orders, or pick dates',
      'With a period chosen, a line shows how many orders, their total value and the money received so far',
      'The chosen period is remembered on that phone or computer until you press Clear',
    ],
  },
  {
    version: '2.23.1', date: '2026-12-12', title: 'Sales can record payments',
    items: [
      'Sales can record a payment and confirm the advance on the client tab, from + New → Record a payment, on a client’s “I have made a payment” message, and on an invoice in Billing',
      'Cancelling or editing invoices, revoking payments and the CA export stay with Accounts',
    ],
  },
  {
    version: '2.23.0', date: '2026-12-12', title: 'Tighter access and easier to read',
    items: [
      'Amounts are now locked at the database: invoices and payments can only be read by Sales, Accounts, Material and Service (and Admin) — the Drawing team and Installation no longer receive them at all',
      'Order value, price, quotation, payment stages and order status can only be changed by Sales, Accounts and Admin. Other teams can still do their own part: Material confirms the advance, Service links invoices, Installation completes the handover',
      'Sales can open Billing & Payments to check what a client has paid (view only — no new invoices, payments or CA export)',
      'Installation manager can open Clients to look up phone numbers and addresses (view only, no amounts)',
      'Text size: Normal / Large / Extra large under your name (and the AA button in the technician app and client portal) — remembered on that phone or computer',
      'Easier to read: grey and green text made darker so it passes the standard contrast check',
      'Keyboard and screen readers: a visible ring shows where you are, list rows open with Enter, pop-up windows take the focus and give it back when closed, Escape closes only the top window, messages are read aloud, and Hindi pages are marked as Hindi',
    ],
  },
  {
    version: '2.22.0', date: '2026-12-12', title: 'Drawings page for the drawing team',
    items: [
      'New Drawings page in the menu (Drawing team, Sales, Installation manager, Admin): every confirmed order with its drawing status — To do, With the client, Approved',
      'To do lists orders whose advance is received and still need a drawing, where the client asked for changes, or where the order sizes changed after the last revision',
      'Open an order to see what to draw (lift, floors, shaft, pit, overhead, car and door sizes, site survey), give it to a draughtsman with a due date, start it, upload the next revision, mark approved or note the client’s changes',
      'Each drawing keeps a short history — who started it, revisions issued, changes asked, approvals',
      'Overdue drawings are shown in red; tick Only mine to see just your own work. The Drawing team’s phone menu now opens on Drawings',
    ],
  },
  {
    version: '2.21.5', date: '2026-12-12', title: 'Change a login’s email',
    items: [
      'Settings → Logins & access → open a login → Change email: type the new email and a password — they keep their name, access and staff record, and their tickets move with them',
      'The old email stops working straight away (it can be deleted completely in the Firebase console → Authentication)',
      'The personal diary now belongs to the staff record, so it stays with the person when their login changes',
    ],
  },
  {
    version: '2.21.4', date: '2026-12-12', title: 'Everyone in Settings → Logins & access',
    items: [
      'Settings → Logins & access now lists every active staff member, not only those with a login — people without a login show “No login yet” with a Give login button (their name is already picked)',
      'The list has a search box',
    ],
  },
  {
    version: '2.21.3', date: '2026-12-11', title: 'Car size on the quotation',
    items: [
      'Quotation form → Car & finish: Car width and Car depth now sit with Car height and the door sizes, right under the elevator height choice',
      'The quotation always has a Car Size row: width × depth × height when filled in, or “width × depth as per GAD (after site measurement)” when not yet known — it no longer disappears',
    ],
  },
  {
    version: '2.21.2', date: '2026-12-11', title: 'Order value = amount + GST, exactly',
    items: [
      'Confirm order and Order value & terms now ask for the amount without GST and the GST (as % or exact ₹) — the order value is worked out (e.g. ₹7,60,000 + ₹63,000 = ₹8,23,000); you can also type the total and the amount is worked back',
      'Fixed: an order could show GST added again on top of a value that already included GST (e.g. ₹8.96 lakh instead of ₹8.23 lakh)',
      'The exact amount and GST are kept on the order and used by payments, the quotation printout, invoices for payment stages, reports and costs',
      'Typing a GST amount on a quotation keeps it exact (the % prints rounded)',
    ],
  },
  {
    version: '2.21.1', date: '2026-12-11', title: 'Type the GST amount, the % is worked out',
    items: [
      'Quotation and invoice pricing: next to GST % there is a GST (₹) box — type the GST amount and the percentage is worked out (e.g. ₹41,000 on ₹8,20,000 → 5%)',
      'Order value & terms: “or GST amount (₹)” works the same way from the order value',
      'GST percentages print neatly (rounded to 2 decimals) on quotations, invoices and change orders',
    ],
  },
  {
    version: '2.21.0', date: '2026-12-11', title: 'Mr. / Mrs. / Ms. / Dr. / M/s. before names',
    items: [
      'The enquiry form asks for the title (Mr. / Mrs. / Ms. / Dr. / M/s., or None) before the client’s name and the architect’s name',
      'The quotation prints it — e.g. MR. ANIL SHARMA, Architect MR. RAKESH JAIN — and the PDF file is named with it (M/s. becomes M-s in file names)',
      'Invoices, challans, the handover pack and change orders print the client’s title too, and use it in the WhatsApp message',
      'Clients → Edit has the title; changing it updates the client’s orders',
    ],
  },
  {
    version: '2.20.2', date: '2026-12-11', title: 'Quotation follows the order',
    items: [
      'Order value & terms has a GST rate for the order (e.g. 5% instead of 18%); the client tab shows the order value split into amount + GST',
      'After the order, the printed quotation shows what was agreed: the difference from the quoted price as “discount agreed on order” (or “changes agreed on order”), the order’s GST rate, the order value including GST, and the order’s payment stages',
      'New invoices for the order, change orders, costs & profit, reports and the handover pack use the order’s GST rate',
      'Earlier quotation versions still print exactly as they were sent',
    ],
  },
  {
    version: '2.20.1', date: '2026-12-11', title: 'Quotation card shows the order value',
    items: [
      'After the order is confirmed, the Quotation card on the client tab shows the agreed order value (the same as Payments), with the quoted price and the difference underneath',
      'The internal costing margin is now worked out on the order value without GST, not on the quoted price',
    ],
  },
  {
    version: '2.20.0', date: '2026-12-11', title: 'Edit an order after it is confirmed',
    items: [
      'Client tab → Quotation → Change order details: the quotation form opens unlocked for a confirmed order — floors, sizes, doors, finish, buttons, site and contact can all be changed (same Ref No.)',
      'Order value & terms (top of the client tab, Sales / Accounts): order value (or “use the quotation total”), client PO no., target handover, installation team and payment stages — amounts are worked out again',
      'Every change is recorded in “Changed after order” on the client tab: what changed (old → new), when, by whom and why; the earlier details are kept',
      'The teams are told in the updates; if the drawing was already issued, the drawing team is reminded to check if it needs a new revision; the client sees changes to the order value and target date',
    ],
  },
  {
    version: '2.19.1', date: '2026-12-11', title: 'Access device on quotations',
    items: ['Quotation form → Car & finish → LOP / COP: tick “Biometric / Numeric / Card device” — it prints under LOP / COP as one combined unit'],
  },
  {
    version: '2.19.0', date: '2026-12-11', title: 'Agra and Jaipur offices kept separate',
    items: [
      'Every enquiry belongs to an office (chosen in the enquiry form); its client and everything that follows — order, invoices, payments, AMC, complaints, field jobs, change orders, costs — carry the same office',
      'Each office has its own quotation number series (Settings → Quotation settings → First quotation serial no. for the second office)',
      'Office switch at the top of the screen: All offices / Agra / Jaipur — Enquiries, Orders, Billing, Service & AMC, Reports, the dashboard and the day summary show that office’s work; everyone can still look at the other office',
      'Enquiries and Orders have office tabs with counts, and an Office column when showing all',
      'Staff records have an Office: people open on their own office’s work (the owner opens on All)',
      'Quotations already made from the Jaipur office are moved to Jaipur by themselves the first time the owner opens this version',
      'Jaipur gets JP in the Ref No. (other cities still use their first two letters; the city code can be changed on the quotation)',
    ],
  },
  {
    version: '2.18.0', date: '2026-12-10', title: 'Personal diary in the calendar',
    items: [
      'Calendar → My day → + My diary: add your own to-dos, meetings, calls, visits and reminders with a time, place, phone and notes — they sit in your day next to your tickets and jobs',
      'Tick them off when done; “Tomorrow” moves one a day; anything not done from earlier days waits under “Not done from earlier” with Move to today',
      'Notes for the day: a private box for what happened and what to remember tomorrow, saved by itself',
      'Your diary is private — only you see it, unless you tick “Show this to my manager” on an entry; it never shows in the Audit log',
      'Remind me works for diary entries too (adds them to your phone calendar)',
    ],
  },
  {
    version: '2.17.0', date: '2026-12-10', title: 'Calendar for everyone',
    items: [
      'Calendar → My day (every office login): your tickets, your team’s field jobs, quotation follow-ups, payments due and leave for a day, in time order — with Navigate, Call, Open, Route for the day and Send list; managers can look at anyone in their team',
      'Tickets and field jobs can have a time and how long they take; two jobs at the same time for one person show a time-clash warning',
      'Calendar → People: one row per person for the week, coloured by how full each day is (Settings → Company → Jobs per person per day); drag a ticket to another day or person; click an empty box to give a new ticket',
      '“Not planned”: tickets with no date or past their date sit beside the calendar — drag them in or tap Plan',
      'Approved leave and holidays (Settings → Company → Holidays) show on the calendar; giving work to someone on leave is blocked on the calendar and warned in the ticket form',
      'Remind me / Add day to phone calendar: puts the job in the phone’s own calendar with a reminder 30 minutes before',
      'Teams view: drag a field job to another day or team',
      'The technician app lists jobs by their planned time',
    ],
  },
  {
    version: '2.16.4', date: '2026-12-10', title: 'No more white screens',
    items: [
      'If a screen ever fails, it now shows what went wrong with Reload and Go to home buttons, instead of a white page — the rest of the app keeps working',
      'If the app cannot start at all, the page shows the reason (for a screenshot) instead of staying white',
      'After an update, a phone that still has the old app files reloads by itself once',
    ],
  },
  {
    version: '2.16.3', date: '2026-12-10', title: 'Sign-in fix',
    items: [
      'Fixed: after signing in, screens that were already open (like the company details) stopped updating until the page was reloaded',
      'Lists that are still loading no longer make screens redraw again and again on slow connections',
    ],
  },
  {
    version: '2.16.2', date: '2026-12-09', title: 'Bank name for cheques',
    items: [
      'Recording a cheque payment now asks for the bank of the cheque along with the cheque number (pick from the list or type); both are required',
      'Clients sending cheque details from the portal can add the bank too',
      'The bank shows with the cheque number on the order, payments list, receipts, payment checks and the CA / Tally export',
    ],
  },
  {
    version: '2.16.1', date: '2026-12-09', title: 'Lists use the full page again',
    items: ['Fixed: since v2.15.0 every list (Enquiries, Orders, Clients, Billing…) was cut to half the screen with its own scroll bar; lists now run to the bottom of the page again'],
  },
  {
    version: '2.16.0', date: '2026-12-09', title: 'Service billing, money coming in, client lifts',
    items: [
      'Service and breakdown tickets: the worker adds parts used / replaced and ticks if the client has to pay (not under AMC); both show on the ticket and the work report',
      'Make invoice on a finished ticket: visit charge (Settings → Company → Service visit charge) and the parts are filled in; the ticket shows Invoiced and can’t be billed twice; a warning shows if the client has a comprehensive AMC',
      'Billing → Money coming in: overdue, next 30 / 31–60 / 61–90 days and not-billed-yet — unpaid invoices, order payment stages not invoiced yet and coming AMC bills',
      'Client portal → Service: “Your lifts” with AMC status and Report problem for that lift',
      'Fixed: the Service tab of the client portal did not open (since v2.8.2)',
      'Weekly reminder in the owner’s My day to download a backup',
      'Hindi for the new ticket and portal screens',
    ],
  },
  {
    version: '2.15.0', date: '2026-12-09', title: 'Lift register: import from Excel, AMCs per lift, visit tickets',
    items: [
      'Service → Lift register → Import from Excel: one row per lift (download the template). Clients are matched by phone or name, new ones are created, and rows with AMC dates become AMC contracts covering those lifts. Importing again skips lifts already there',
      'Print stickers for many lifts at once: added in the last 7 days, one client, or all',
      'AMC contracts list the lifts they cover; each lift shows its AMC (with a link)',
      'AMC → Visit tickets: a Service visit ticket for each lift every month (or every 2, 3… months from visits per year) until the AMC ends — with checklist, photo and client signature',
      'Repeating tickets can now repeat every few months and stop on an end date',
    ],
  },
  {
    version: '2.14.0', date: '2026-12-09', title: 'Faster, and fewer database reads',
    items: [
      'Going back to a page you opened in the last few minutes is instant — lists stay in memory and are shared between screens instead of being read again',
      'Tasks reads open tickets only; closed tickets are read when you open Closed, for the period you choose',
      'Reports, CA / Tally export, Performance and the Day summary read only the period they show',
      'One-time fixes (client numbers, order numbers, ticket numbers) check once a day instead of keeping whole lists open all the time',
      'Search finds gallery photos by their code without loading the whole gallery',
    ],
  },
  {
    version: '2.13.1', date: '2026-12-08', title: 'Closed tickets easier to look back on',
    items: [
      'Closed tab shows the latest closed first, with who closed it and when, who did the work, the report, photos and signature at a glance',
      'Choose the period: last 7 days, 30 days, 3 months or all closed tickets',
    ],
  },
  {
    version: '2.13.0', date: '2026-12-08', title: 'Tasks: faster to run the team',
    items: [
      'Owner and managers see team numbers at the top: overdue, due today, waiting for your check, done today',
      'Open tickets are grouped into Overdue, Today, Upcoming and No due date',
      'Buttons on each ticket: Remind on WhatsApp, Call client, Move date, Give to someone else — no need to open it',
      'Search, type filter and Urgent only; tick several tickets to give them to someone else or move their date together',
      '“Today per person” is now a row of chips: tap a person to see only their tickets, send them today’s list on WhatsApp, open their route on Google Maps or call them',
      'Old tasks got ticket numbers; a ticket with no client or address asks you to add them',
      'Warning when the client already has an open ticket, so nobody is sent twice for the same work',
      '+ Ticket on the client page and the client tab, with client, address and phone filled in',
      'Automatic tickets (Settings → Company): advance received → material ticket, handover → 30-day check, site survey → ticket for the team leader',
      'Escalation: a ticket 2+ days late shows in the manager’s My day; 4+ days late also in the owner’s',
      'Tickets appear on the Team calendar on their due date (people without a team get their own row)',
      'Staff → Performance: tickets done, on time, average time on the job and how many were sent back',
    ],
  },
  {
    version: '2.12.2', date: '2026-12-08', title: 'Photos open properly',
    items: [
      'Ticket photos now open full screen inside the app (they opened a blank tab before), with Next / Prev and Download',
      'The same viewer is used for site photos, survey photos, client payment proofs and portal photos',
    ],
  },
  {
    version: '2.12.1', date: '2026-12-08', title: 'WhatsApp sending fixed',
    items: [
      'On phones, “Send the PDF” now shares the PDF on its own — WhatsApp was dropping the file when a message was added; the message goes as a second step to the client’s chat (and is copied, to paste if needed)',
      'On computers, the client’s chat opens directly in WhatsApp Web instead of WhatsApp’s own page; a button opens the WhatsApp app instead if you use that',
      'Numbers are cleaned before opening the chat: +91, a leading 0, spaces and dashes are handled, and only the first number is used when two are saved',
      'A landline or a wrong number now shows a warning instead of opening WhatsApp’s home page',
    ],
  },
  {
    version: '2.12.0', date: '2026-12-08', title: 'Change orders, costs per order, day summary',
    items: [
      'Extra work / change orders on the order: lines and GST, a PDF on the letterhead, send to the client to approve in their app (or mark approved after a call)',
      'An approved change order is added to the order value as its own payment stage, and the client sees it in their updates',
      'Costs & profit on each order: add labour, transport, site and other costs; with material POs it shows the real profit and margin so far',
      'Reports → profit per order now counts these costs too',
      'Day summary on the owner’s home page: enquiries, quotes, orders, payments, complaints, tickets, field jobs and dispatches for today or yesterday, with Share on WhatsApp',
    ],
  },
  {
    version: '2.11.0', date: '2026-12-08', title: 'Lift register and QR stickers',
    items: [
      'Service → Lift register: every lift gets a code (DCL-0001) with its client, site, type, capacity, handover date, licence and AMC',
      'Add lifts from the order’s client tab (details filled from the order) and print a QR sticker for each lift',
      'Anyone at the building can scan the sticker — no login — and report a problem; “someone is stuck” shows the call button at once',
      'New QR reports show in My day and the Lift register; “Make complaint” fills the complaint with the lift, client, phone and priority',
      'Complaints can be logged against a specific lift; each lift shows its full complaint and ticket history',
    ],
  },
  {
    version: '2.10.0', date: '2026-12-08', title: 'Tickets: types, checklists, location, client signature, repeats',
    items: [
      'Ticket types (Settings → Ticket types): Service visit, Breakdown attend, Site measurement and more, each with its own steps to tick and whether a photo or client signature is required',
      'Start work and Complete save the worker’s location and time — the ticket shows where, when and how long they were on the job',
      'Completing asks the worker to tick each step, add photos and take the client’s signature on the phone (or write why it could not be taken)',
      'Send report: a work report PDF on the company letterhead, ready to send to the client on WhatsApp',
      'Repeating tickets: every day, week or month — a new ticket is made by itself on each date (Tasks → Repeating to pause or stop)',
      'Overdue tickets of your team (all for the owner) show in My day and the bell; “Today per person” shows how loaded everyone is',
      'Complaints: “Make ticket” turns a complaint into a filled-in Breakdown ticket in one tap; linked tickets show on the complaint',
    ],
  },
  { v: '2.9.0', date: '2026-12-07', items: [
    'Tasks are now tickets (TKT/26-27/0001): client name (picks address and phone from the client list), address, phone, the work, who does it, due date and priority',
    'The worker presses Start work, then Complete & report — they must write what was done and what they found, and can add up to 3 photos',
    'Whoever gave the ticket sees “Ticket done — check” in My day and the bell with the report, then Closes it or Sends it back with a note',
    'Every ticket keeps a timeline: created, started, completed (with the report), sent back, closed. Technicians do all of this from the phone app, in Hindi too',
  ] },
  { v: '2.8.11', date: '2026-12-07', items: [
    'Opening an enquiry now keeps you in Enquiries & Quotes (the menu no longer jumps to Orders). Once the order is confirmed, the same client tab shows under Orders',
  ] },
  { v: '2.8.10', date: '2026-12-07', items: [
    'Quotation: Travel / rise fills itself at 3.1 m per stop (G+1 → 6.2 m, G+2 → 9.3 m, G+4 → 15.5 m). Type your own figure and it stays',
  ] },
  { v: '2.8.9', date: '2026-12-07', items: [
    'Typing the city fills the state by itself (Agra → Uttar Pradesh, Jaipur → Rajasthan, Gurugram → Haryana… most cities in North India and all big cities). Pick a different state and it stays as you chose',
    'Quotation: typing the floors fills the stops (G+4 → 5, B+G+4 → 6). New box “No. of openings” fills from the stops (doubled for front & rear / front & side). Both can be changed by hand',
    'The quotation prints “G+4 (5 Stops / 5 Openings)”',
  ] },
  { v: '2.8.8', date: '2026-12-07', items: [
    'Enquiries, Orders and Clients lists: under the client’s name you now see their address and phone, instead of their name a second time',
  ] },
  { v: '2.8.7', date: '2026-12-07', items: [
    'Lists remember how you sorted them: click a column heading (↑ ascending, click again ↓ descending) and the list opens in that order next time too',
  ] },
  { v: '2.8.6', date: '2026-12-07', items: [
    'Enquiries, Orders and Clients lists: the “Client no.” column now shows the short quotation number (DCEPL/UP/AG/26/12/2866A → 2866A) instead of DCC-0001, and sorts by it. Clients with more than one quotation show all of them',
  ] },
  { v: '2.8.5', date: '2026-12-07', items: [
    'Confirming an order no longer creates a separate project number (PRJ/…) — the order keeps its quotation number everywhere (order page, payments, dispatch challans, client portal)',
    'Orders confirmed earlier are switched to their quotation number automatically the first time the Owner opens the system; their old PRJ number can still be found with Search',
  ] },
  { v: '2.8.4', date: '2026-12-07', items: [
    'New quotation: choosing “Architect / Builder” as the source no longer asks for the name again — it uses the name in the Architect box (and only asks for their phone, optional)',
    'The architect stays the same everywhere: changing it in Edit details or Update follow-up also changes the name printed on the quotation',
  ] },
  { v: '2.8.3', date: '2026-12-02', items: [
    'Fixed: editing a quotation hid the client & enquiry details (source, referred by, follow-up, office, sales person, notes). They now show when editing and are saved; the contact person and phone can be changed there too',
    '“Edit details” on a client tab now shows the enquiry source and who referred the client, and keeps them when saving',
    'Fixed: an enquiry source that is not in the list (e.g. “Old register” from the import) was wiped when the follow-up was updated',
    'Renaming a client or changing their phone now updates their orders and AMCs too (issued invoices keep the details they were printed with)',
    'Editing an invoice no longer overwrites the amount received with an old copy',
  ] },
  { v: '2.8.2', date: '2026-12-01', items: [
    'All emoji removed across the office app, technician app and client portal — replaced by clean line icons (search, notifications, call, navigate, location, camera, signature, attachments, video play) or plain text',
  ] },
  { v: '2.8.1', date: '2026-12-01', items: [
    'Phones: the side menu (More) now opens with your details at the top — name, role, login — with Leave and Sign out, and lists only the pages that are not already in the bottom bar',
    'Menu icons are now clean line icons, the same size and colour on every phone (iPhones were showing some as coloured emoji)',
  ] },
  { v: '2.8.0', date: '2026-12-01', items: [
    'Phones: a bottom tab bar with the 4 pages each person uses most (e.g. Installation: My day, Orders, Calendar, Field app) and “More” for the full menu',
    'Phones: every form opens full-screen with Back / Next / Save always visible at the bottom — the new quotation no longer runs off the screen, and its 4 steps always fit',
    'Phones: quotation and invoice price lines become one card per line (description, HSN, qty, rate, amount)',
    'Phones: tabs show as buttons that wrap, so every tab is visible (no hidden tabs off the edge)',
    'Phones: Team calendar shows one day at a time — tap a day, see each team’s jobs and sites, “+ Plan job” per team',
    'Phones: slimmer complaint alert, shorter page headers, bigger buttons and text boxes (no zooming when typing), tidier reminders',
  ] },
  { v: '2.7.9', date: '2026-12-01', items: [
    'New quotation: “Quotation no.” box — leave blank for the next number, type only a serial number (e.g. from the paper register) or the full Ref No.',
    'Change a quotation number: open the quotation (Edit / Enter price) and change “Quotation no.”; the change is noted on the client tab',
    'A number already used for another client is refused, and automatic numbering continues after the highest number typed',
  ] },
  { v: '2.7.8', date: '2026-12-01', items: [
    'Quotation → Car & finish: door in taps — Automatic Central Opening, Automatic Telescopic Side Opening (Left → Right or Right → Left) or Manual; and Full Glass, Half Glass or Solid door',
    'The door line on the quotation is built from these choices (e.g. “Automatic Telescopic Side Opening (Left to Right) — Half Glass Door”) and can still be edited',
  ] },
  { v: '2.7.7', date: '2026-12-01', items: [
    'Quotation page 1: the subject line now says the height, e.g. “Proposal for Passenger Elevator — 8 FT Cabin Height”',
    'Quotation sign-off: the designation is no longer printed; the office address prints under the email — “Office: 2/49, Ramnagar Colony, Civil Lines, Agra, Uttar Pradesh 282002”',
    'New quotation asks which office it is sent from (Agra to start with; remembers your last choice). Add more offices in Settings → Company → “Offices quotations are sent from”',
  ] },
  { v: '2.7.6', date: '2026-12-01', items: [
    'Quotation → Car & finish: pick the elevator height — 7 ft (cabin 2100, door 2000), 8 ft (cabin 2400, door 2150 or 2300) or 9 ft (cabin 2700, door 2600) — and the cabin and door heights fill in by themselves',
    'Door clear width in one tap: 600, 650, 700, 800, 900, 1000, 1100 or 1200 mm. Any other size can still be typed (shown as “Custom size”)',
    'The quotation prints “Elevator Height: 7 FT / 8 FT / 9 FT CABIN” in the specifications',
    'Site survey: asks which lift height the client wants and suggests the standard door widths; “Use in quotation” fills the heights',
  ] },
  { v: '2.7.5', date: '2026-12-01', items: [
    'New enquiry: choosing “Referral” as the source asks who referred the client (name required, phone optional). “Architect / Builder” asks for their name too. Shown on the client tab and can be changed in “Update follow-up”',
    'Quotation: the client’s mobile number is printed under the client’s address (page 1 and the specifications page)',
  ] },
  { v: '2.7.4', date: '2026-11-30', items: [
    'Fixed: an invoice raised for an order stage that was already paid showed the full amount as due (the earlier payment was not counted). New invoices now count it, and the client portal no longer asks a client to pay what they have already paid',
    'Recording a payment now warns — and needs a tick — if the same amount was already entered for the order (same reference or within 10 days), if it would take the order above its value, or if it is more than the invoice balance',
    'New Billing → Check payments: lists money entered twice, orders paid more than their value and invoices showing the wrong balance, with Revoke and Fix buttons. A red note appears on Billing when something needs checking',
    'Revoking or deleting a payment now re-works the invoice balance from the payments that remain',
  ] },
  { v: '2.7.3', date: '2026-11-30', items: [
    'Payments: the reference box now changes with the mode — UTR no. for bank transfer, UPI transaction ID, cheque no. — and Cash needs no reference (client portal only asks who took the cash, optional; office form asks for a receipt no., optional)',
  ] },
  { v: '2.7.2', date: '2026-11-30', items: [
    'Client portal: the quotation card no longer squeezes the quotation number into the amount on phones — it shows the amount (with “valid till” date) on its own line and two equal buttons below',
  ] },
  { v: '2.7.1', date: '2026-11-30', items: [
    'Every empty box now says what to type in it (e.g. “Client’s full name or company name”, “Width in mm”) instead of showing sample data — new quotation form first, and the rest of the app too',
    'List boxes in the quotation (building type, machine, doors, finishes…) say “Pick from the list or type your own”',
  ] },
  { v: '2.7.0', date: '2026-11-30', items: [
    'Side menu grouped by department — Sales, Projects & site, Money, Team, Admin. Each person sees only their groups; tap a heading to fold it',
    '“My day” home page: the things waiting for YOU at the top (payments overdue, quotes to price, follow-ups, complaints, AMC renewals, leave to approve…), and the numbers that matter for your job first',
    'Top bar on every page: one search box for clients, client no., phone, quotes, orders, invoices, complaints, staff and gallery codes (Ctrl K or / to jump to it)',
    '+ New button: new enquiry, client, payment, invoice, complaint, site diary, task or leave from any page',
    'Notifications bell: everything waiting for you in one list with a count of new items',
    'Phones: lists become cards with Call and WhatsApp buttons; less important columns are hidden on small screens',
    'Technician app: bigger buttons and text, and “My tasks” — technicians now see tasks the office gives them and tick them done',
    'Same status colours everywhere (green done, amber waiting, red problem, blue new); helpful empty screens; more Hindi',
    'Client gallery videos: “+ Add video” takes a Google Drive or YouTube link, gives it a code (VID-001), and it plays inside the gallery — with categories, colour, description, heart shortlist and client selections like photos',
  ] },
  { v: '2.6.4', date: '2026-11-30', items: [
    'Reset test data never touches the client photo gallery — and gallery photo codes (CAB-001…) are no longer restarted by “Restart numbering”',
    'Reset now also clears test tasks, site diary, leave requests and salary slips',
  ] },
  { v: '2.6.3', date: '2026-11-30', items: [
    'Cleaner login page: just email + password, Show/Hide password, Forgot password, and a Client login button',
    'Client login asks for the mobile number; clients who forgot their password are sent to WhatsApp / call the office',
    'Removed the “First-time setup” option from the login page',
    'Portal invite links open straight on the Client login',
  ] },
  { v: '2.6.2', date: '2026-11-30', items: [
    'Admin can delete a person: Staff & Teams → open the person → Delete (removes their login and, if ticked, their staff record, salary and team leader role)',
    'Admin can delete any login (staff or client portal) from Settings → Logins & access → open the login → Delete; you cannot delete yourself',
    'Their past attendance, tasks, jobs, quotations and audit log stay; people who reported to them move up to their manager',
    'A deleted login that still signs in sees “no access” instead of the first-time setup screen',
  ] },
  { v: '2.6.1', date: '2026-11-28', items: [
    'Gallery: colour / finish for every photo — Steel, Rose gold, Gold — shown as a coloured tag on the photo; clients and staff can filter by colour',
    'Gallery: description for every photo, shown under the photo in the public gallery and in the enlarged view; title shown under the photo too',
    'Set colour and description while uploading (applies to the whole batch) or on each photo card',
  ] },
  { v: '2.6.0', date: '2026-11-28', items: [
    'Client gallery: one public link (/gallery) with real photos sorted into categories — cabins, doors, home lifts, capsule, hospital, goods & car lifts, buttons, finishes, completed projects',
    'Sales / Admin add photos from the new “Client gallery” page: pick a category, select many photos at once — each is resized automatically and gets a code (CAB-001, DR-004…)',
    'Pin best photos (shown first, used as the category cover), hide without deleting, change title or category, delete',
    'Client selections: pick a few photos for one client and send a link that shows only those (Send on WhatsApp / Copy link)',
    'Clients tap the heart on photos and send their shortlist with photo codes to your WhatsApp in one message',
    'Admin: Categories & settings — rename, reorder or add categories, code prefixes, WhatsApp number, intro text',
    'Only gallery records are public; everything else still needs a login (firestore.rules)',
  ] },
  { v: '2.5.0', date: '2026-11-26', items: [
    'Company hierarchy: every staff record has a Level (Director, CEO / GM, Head of department, Manager, Supervisor, Executive, Site team leader, Technician, Helper) and “Reports to”',
    'Staff & Teams → Organisation: organisation chart, plus a list of people with no manager set',
    'Fix: directors and managers in the Installation / Service department are no longer treated as technicians or asked to join a site team — only field levels (or the “Field technician” tick) are',
    'Managers see “My team” in Tasks and approve leave of the people who report to them (Accounts / Admin still can)',
  ] },
  { v: '2.4.0', date: '2026-11-26', items: [
    'Material made simple: Installation marks the site ready and requests material in one step (needed-by date, note); Material team updates Procuring → Ready → Dispatched with a typed list and a printed challan; site team confirms “Material received”',
    'Stock tracking is now optional (Settings → Quotation settings → Stock tracking); Material & Stock is hidden while it is off',
    'Client can accept the quotation in the portal (with PO no. and PO copy); Sales gets it under “From the client” and confirms the order in one tap — PO saved to documents',
    'Site survey on the phone (shaft, pit, overhead, floors, power, photos, location) by Sales or a site team; “Use in quotation” copies the sizes',
    'Team calendar: week view of every team — sites, surveys, service and AMC visits; click a day to plan a job',
    'Daily site diary from technicians’ phones (men, hours, work done, delay reason); delay summary on the calendar and the client tab',
    'Tasks between staff with due dates and priority, “My tasks” on the Dashboard, + Task on every client tab',
    'Leave requests from any login; approval by Accounts marks attendance',
    'Salary slips (deductions from attendance, allowance, advance) as PDF / WhatsApp; Monthly performance per person',
  ] },
  { v: '2.3.1', date: '2026-11-25', items: ['Client no. column in Enquiries & Quotations and Orders lists (sortable, exported in CSV)', 'Numbering of existing clients is much faster and shows its progress'] },
  { v: '2.3.0', date: '2026-11-25', items: ['Client number for every client (DCC-0001…) — existing clients numbered automatically, oldest first', 'Client number on client tab, lists, quotations, invoices, receipts, handover pack, portal and portal invite', 'Phone number with tap-to-call and WhatsApp on client lists, client page and client tab', '“Find client” box in the sidebar (Ctrl+K): search by name, client no., phone, quotation ref or order no.', 'Every list’s search also matches client no. and phone'] },
  { v: '2.2.0', date: '2026-11-25', items: ['Revoke a payment (cheque bounced, transfer failed, entered twice…) — kept on record marked Reversed, removed from all totals; Accounts can revoke', 'Settings → Backup & reset: clear all test data when going live (staff, teams, staff logins and settings are kept), restart numbering, set the next quotation serial'] },
  { v: '2.1.0', date: '2026-11-25', items: ['Version number on every screen, with this list of changes', 'Notice when a newer version has been deployed — tap Refresh to load it'] },
  { v: '2.0.0', date: '2026-11-25', items: ['Reports: sales funnel, bookings vs collections, profit per order, salesperson performance, dues', 'Dashboard reminders with one-tap WhatsApp', 'AMC billing cycles and “Raise all” AMC invoices', 'Lift licence tracking', 'Handover pack: certificate, warranty card, AMC offer', 'One-tap client portal invite — clients log in with their mobile number', 'Export for CA / Tally (Excel + Tally XML)', 'Install as an app, works offline', 'Technician check-in/out with selfie and location', 'Hindi for client portal and technician app'] },
  { v: '1.9.0', date: '2026-11-24', items: ['Client portal rebuilt for phones: home, progress, documents, payments, service', 'Clients can send payment details, approve drawings, report site ready, message the team, rate service', '“From clients” on the client tab and Dashboard'] },
  { v: '1.8.0', date: '2026-11-03', items: ['Admin can delete wrong or test payments and invoices'] },
  { v: '1.7.0', date: '2026-11-03', items: ['Send any quotation, invoice, challan, PO, drawing or document on WhatsApp as a PDF'] },
  { v: '1.6.0', date: '2026-11-02', items: ['Import old client register from Excel (row colour = status)'] },
  { v: '1.5.0', date: '2026-10-31', items: ['Staff logins with several access areas (tick boxes)'] },
  { v: '1.4.0', date: '2026-10-30', items: ['Quotation revisions (…2830A, …2830B)', 'Redesigned 4-page proposal', 'Bank details on quotations and invoices'] },
  { v: '1.3.0', date: '2026-10-30', items: ['Quotations in the DeeCee proposal format with logo'] },
  { v: '1.2.0', date: '2026-10-30', items: ['Order workflow: client tabs, team gates, drawings, technician teams'] },
  { v: '1.0.0', date: '2026-10-29', items: ['First version of DeeCee Company OS'] },
];
