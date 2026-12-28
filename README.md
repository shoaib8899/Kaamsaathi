# KaamSaathi v10 — local demo
Windows with Node 26.15.1 and npm. Stop v9 using Ctrl+C. Extract so kaamsaathi-v10 and kaamsaathi-v9 sit side by side. Open PowerShell in kaamsaathi-v10.
1. Run `node import-v9.mjs` before first startup to copy your existing data. Skip only for a fresh database. If the import fails, fix the folder layout before starting v10. Never copy over a running database.
2. Run `npm.cmd run install:all` once.
3. Run `npm.cmd run dev` and visit http://localhost:5173. Sign out and back in if you see an old session. Use the demo buttons to fill login credentials. Stop with Ctrl+C. For later launches only repeat step 3.
4. Use Worker → My profile to enter skills separated by commas, experience and visit fee. Zero means quote on request. Turning availability off blocks new requests. Admin approval is still required for new workers.
5. Customer → book a future IST slot. Pending and confirmed jobs reserve the time. Either participant may cancel an active job. Worker confirms then completes. Customer → Bookings → choose stars and submit once. Open Bookings again to refresh. Existing jobs without slots display Time unspecified.
6. Run `node server/test.mjs` for isolated API checks. Run `npm.cmd run build --prefix client` to check the frontend.
Local demonstration only. Use fictional data. Demo credentials and local sessions are unsuitable for deployment. Profiles contain self-reported details. No real payments in this version.

## Map and receipt demo
Worker → My profile → choose a suggested service area and set a positive visit fee before creating a new booking. Customer → Dashboard → choose a search centre and radius. Workers are sorted by Haversine distance between approximate area centres. Unmapped areas appear only under Any distance. The map requires access to OpenStreetMap tiles. No live tracking.
After the worker confirms and completes the new booking, the customer can simulate UPI or cash under Bookings. Download the text receipt from the booking. No credentials or money are involved. Old bookings with no fixed price remain unchanged.

## V4 analytics
Admin → Analytics shows real database counts (including demo accounts). A service filter applies to all database metrics. Try sample forecast uses an isolated synthetic series for the forecast panel and never writes to the database. Run node client/forecast.test.mjs for tests.
The browser computes a least-squares trend plus weekday residuals for daily requests created in IST. This is a basic statistical model, not a validated deployment forecast. Zero-filled history before the first booking can bias results. The holdout MAE compares predictions to the last seven completed days. The model then refits using 42 days.

## V6 notifications
Sign in as customer and worker in separate browser profiles. Create a booking and check the worker bell within 15 seconds. Confirm it and check the customer bell. Both parties receive status changes including cancellations. Workers also receive demo payment alerts. Open the bell and mark updates read. The latest 30 events are displayed. Earlier bookings have no retrospective alerts. 

## V7 registration and booking confirmations
Preview is the default. Use fictional data. Select Create account, enter an email, click Send verification code and read the six digits in the backend terminal. Enter the code and submit. Codes expire after 10 minutes, five incorrect attempts, replacement or server restart. Resend after 60 seconds. The local server allows 40 sends per hour across users. Worker approval remains separate.

For live Gmail delivery, stop the server. From the project root run
    # Nodemailer is included in V9
    if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
Edit server/.env privately. Set MAIL_MODE=smtp, SMTP_USER to your sending Gmail address and SMTP_PASS to a Gmail app password. Keep this file private. Never share it or use your normal account password. Restart with npm.cmd run dev. Register a fresh customer using an inbox you control. After worker confirmation, check that inbox for the booking reference, date and IST time. Delivery failures leave the booking confirmed with an in-app alert. No automatic retry.

V6 accounts still sign in. Imported accounts and preview registrations do not qualify for live confirmation emails. Preview codes are printed locally and do not verify inbox ownership. Keep the demo local even with SMTP enabled.

## V8 accounts and upgrade
Stop V9 first. The importer also copies server/.env if present and leaves existing V10 settings intact. Keep both folders private. Never share .env or a working database. The first V10 launch requires a fresh sign-in. If the importer reports missing settings, copy V9 server/.env locally before startup to keep Gmail active.

Forgot password uses a separate six-digit code valid for ten minutes and five attempts. Only accounts registered with the current delivery mode can reset this way. SMTP requires an email verified through SMTP. Preview registrations use the terminal only in preview mode. Older imported and seeded accounts can use My profile → Change password while signed in. Password updates invalidate previous sessions. Keep demo credentials unchanged if using the quick login buttons.

Customers can edit their name, phone and city. Workers also have service details and a map area check. Email stays fixed. Use fictional contact details for demos.

## V9 worker discovery
Click a heart to save a favourite. Choose Favourites to see saved profiles. The radius uses approximate area centres. Available matches come first. Recommended order adds 40/(1+km/5) for proximity (zero for unmapped areas), 20 for a favourite, 5 times the average star rating (zero without reviews), and one point per year of experience capped at 15. This is a rule-based ranking. Profiles show up to eight recent reviews. Review comments are visible to customers, so leave personal information out.

Worker → My profile accepts a public photo up to 5 MB, crops it to a square and saves a 180-pixel JPEG immediately. Initials remain until a photo is added. Six fictional workers are added once, included in admin totals. For a local test use demo9-1@kaamsaathi.local with Worker123! for Arif Ali. Do not publish the demo with these accounts.

Select a date to see times in IST. Slots refresh every five seconds while the booking form is open. The server checks again at submission. Pending and confirmed bookings block the slot. Cancellation releases it. Both parties and administrators see the reason.

## V10 service management
Use separate browser profiles for the customer and worker. Give the worker a fixed fee before making a booking. Open Bookings again to refresh changes from another account.
1. Choose Service details to see progress. Chat refreshes every four seconds when open, shows the latest 100 messages and becomes read-only after completion or cancellation. Keep personal information and codes out of chat.
2. Worker confirms. After the job is finished, the customer opens Service details → Generate completion code. Give only this booking code to the worker. The worker enters it under Service details → Verify and complete. No email is needed. A replacement code invalidates the previous one. Codes expire after ten minutes, five failed attempts or a server restart.
3. Customer opens History and simulates the payment. Both participants can download the PDF from Service details. Standard PDF fonts support Latin text and may render other scripts incorrectly. Worker Earnings counts simulated payments by payment date in IST. Quote-only jobs have no simulated payment.
4. Use Book again to start a fresh request. Check the address, fee and service before choosing a new date and time.
5. Either participant can use Report issue once per booking. The reporter and admin can see the case in Complaints. Admin enters a response to resolve it. Refresh complaints to see changes.
Local demo only. Keep the working database, messages, photos and .env private.
