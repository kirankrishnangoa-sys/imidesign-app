# IMI Design app — setup for app.imidesign.in

Allow about an hour, once. You'll set up four things:

| What | Service | Cost to start |
|---|---|---|
| Database, logins, file storage, email sending code | Supabase (supabase.com) | Free plan |
| Sending emails from @imidesign.in | Resend (resend.com) | Free plan: 3,000 emails a month, 100 a day |
| The website files | Your GoDaddy hosting, or Netlify (free) | — |
| The address app.imidesign.in | GoDaddy DNS | — |

Keep this guide and the `imi-design-app` folder together. You'll copy a few values between steps, so keep a note open.

---

## Step 1 · Create the database (Supabase)

1. Sign up at **supabase.com** → **New project**. Name it `imi-design`, set a strong database password (save it), and choose region **Mumbai (ap-south-1)**.
2. When it's ready, open **SQL Editor** → **New query**. Open `supabase/schema.sql` from this folder in a text editor, copy all of it, paste, and press **Run**. You should see "Success". (Safe to run again later.)
3. Then open a **New query** again, paste all of `supabase/blog-seed.sql` and press **Run**. This loads the 8 starter articles for the website blog.
4. Open **Project Settings → API Keys** and note:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **Publishable key** (starts with `sb_publishable_`). If you only see an "anon" key, that works too.
   Never copy the **secret** key into any file.
5. Open **Authentication → URL Configuration**:
   - **Site URL:** `https://app.imidesign.in`
   - **Redirect URLs:** add `https://app.imidesign.in/**`

## Step 2 · Set up email sending (Resend + GoDaddy DNS)

Invoices, quotations, issue sheets, reminders and portal invitations are sent from your own address, with the PDF attached.

1. Sign up at **resend.com** → **Domains** → **Add domain** → `imidesign.in`.
2. Resend shows 3–4 DNS records (an MX and TXT record for a `send` subdomain, and a DKIM TXT record named `resend._domainkey`). These don't affect your existing inbox.
3. In **GoDaddy**: Domain Portfolio → **imidesign.in** → **DNS** → **Add New Record**. Add each record exactly as Resend shows it.
   - In GoDaddy's **Name** field, enter only the part before `imidesign.in`, e.g. `send` or `resend._domainkey`. GoDaddy adds the domain itself.
   - Copy the **Value** exactly. For the MX record, also enter the priority Resend shows.
4. Back in Resend press **Verify**. It usually turns green within an hour (up to 48 hours).
5. In Resend → **API Keys** → **Create API key** (permission: Sending access). Copy it now; it's shown only once.

**Make sign-up and password emails come from you too.** In Supabase, open **Authentication** → **Emails** → **SMTP Settings**, turn on custom SMTP and enter:

| Field | Value |
|---|---|
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | your Resend API key |
| Sender email | e.g. `noreply@imidesign.in` |
| Sender name | `IMI Design` |

**Brand the sign-in emails.** In Supabase open **Authentication → Emails → Templates**. For each of *Confirm signup*, *Invite user*, *Magic Link*, *Change Email Address* and *Reset Password*, paste the matching file from `supabase/email-templates/` into the message body and set the subject shown in `supabase/email-templates/README.txt`, then **Save**. Keep `{{ .ConfirmationURL }}` as it is.

Leave **Confirm email** switched **on**. With this in place, team members and clients get their confirmation and password-reset emails normally. (Without it, Supabase only sends 2 emails an hour, and only to people on your Supabase account.)

## Step 3 · Add the email function (Supabase)

1. In Supabase open **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Name it exactly **`send-email`**.
3. Delete the sample code. Open `supabase/functions/send-email/index.ts` from this folder, copy all of it, paste, and press **Deploy function**.
4. Open the function's settings and turn **Verify JWT** (sometimes called "Enforce JWT verification") **off**. The function checks the sender's sign-in and role itself.
5. Open **Edge Functions → Secrets** (or Project Settings → Edge Functions) and add:

| Name | Value |
|---|---|
| `RESEND_API_KEY` | your Resend API key |
| `EMAIL_FROM` | `IMI Design <accounts@imidesign.in>` |
| `EMAIL_REPLY_TO` | the inbox replies should go to, e.g. `studio@imidesign.in` |

Only admins and managers can send email from the app. Every email is recorded under **Finance → Email log**.

## Step 3b · Turn on the daily automation (reminders, nudges, follow-ups)

Every morning at 9 am a small job emails payment reminders (before, on and after each due date, once per step), emails team members whose last week's timesheet is short, and raises follow-up alerts for approvals and enquiries.

1. Make up a long random password for the job, e.g. from a password manager (30+ letters and numbers). This is your **CRON_SECRET**.
2. **Edge Functions → Deploy a new function → Via Editor**, name it exactly **`daily-jobs`**, paste all of `supabase/functions/daily-jobs/index.ts`, and press **Deploy function**. In its settings turn **Verify JWT off** (it checks the CRON_SECRET itself).
3. **Edge Functions → Secrets**: add `CRON_SECRET` with the value from step 1. (It uses the same `RESEND_API_KEY`, `EMAIL_FROM` and `EMAIL_REPLY_TO` as the email function.)
4. Open `supabase/cron.sql` in a text editor. Replace `PROJECT_REF` with the part of your Project URL before `.supabase.co`, and `CRON_SECRET` with your password. Copy it all into **SQL Editor → New query → Run**.
5. To check it, wait until after 9 am the next day, then run `select * from cron.job_run_details order by start_time desc limit 5;` in the SQL Editor: the latest run should say **succeeded** (the job is named `imi-design-daily`). Sent reminders appear in **Finance → Email log**.

Change the schedule (days before/after, which weekday for timesheet nudges) in the app under **Settings → Reminders & alerts**, and the wording under **Settings → Email templates**. Any single invoice can have its reminders paused from the invoice page.

## Step 3c · Publish the website blog from the app

Articles are written in the app under **Website**, and the **Publish** button puts them on imidesign.in. Do this after the website (imidesign.in) is live on Netlify.

1. **Netlify token:** in Netlify, click your avatar → **User settings → Applications → Personal access tokens → New access token**. Name it `IMI app publishing`, choose an expiry (or none), and copy the token.
2. **Site ID:** in Netlify open the imidesign.in site → **Site configuration → Site details** and copy the **Site ID**.
3. In Supabase, **Edge Functions → Deploy a new function → Via Editor**, name it exactly **`publish-site`**, paste all of `supabase/functions/publish-site/index.ts`, and **Deploy**. Turn **Verify JWT off** in its settings.
4. **Edge Functions → Secrets**, add:

| Name | Value |
|---|---|
| `NETLIFY_TOKEN` | the token from step 1 |
| `NETLIFY_SITE_ID` | the Site ID from step 2 |
| `SITE_URL` | `https://imidesign.in` |

5. In the app open **Website → Publish website**. The publishing history shows the result. Articles given a future date are published automatically by the daily job on that morning.

Only admins and managers can write and publish articles.

## Step 3d · Website enquiries straight into the app

The contact form on imidesign.in saves every enquiry in the app under **Enquiries** (source "Website", follow-up set for today), alerts admins and managers in the app, and emails the office.

1. **Edge Functions → Deploy a new function → Via Editor**, name it exactly **`website-enquiry`**, paste all of `supabase/functions/website-enquiry/index.ts`, and **Deploy**.
2. In its settings turn **Verify JWT off** (the public website calls it; it has its own spam protection).
3. That's all: it uses the `RESEND_API_KEY`, `EMAIL_FROM` and `EMAIL_REPLY_TO` secrets you already have, and the alert email goes to `EMAIL_REPLY_TO` (add an `ENQUIRY_ALERT_TO` secret to send it elsewhere). The website finds the function by reading the app's `config.js`, so the app must be live at app.imidesign.in.

## Step 4 · Connect the website to the database

Open `site/config.js` in a text editor (Notepad, TextEdit) and paste your two values from Step 1:

```
supabaseUrl: "https://abcd1234.supabase.co",
supabaseKey: "sb_publishable_xxxxxxxxxxxx"
```

Save the file.

## Step 5 · Put it online at app.imidesign.in

Pick **one** option.

### Option A · Your GoDaddy web hosting (cPanel)
1. GoDaddy → **My Products** → **Web Hosting** → **Manage** → **cPanel Admin**.
2. In cPanel open **Domains** (older versions: **Subdomains**) → **Create a New Domain** → `app.imidesign.in`. Note the folder it creates, usually `public_html/app.imidesign.in` or `public_html/app`.
3. Open **File Manager** → that folder → **Upload** everything inside the `site` folder: `index.html`, `app.js`, `styles.css`, `config.js`, `manifest.webmanifest`, `sw.js`, `.htaccess` and the `icons` folder. (`.htaccess` is hidden on Mac; in File Manager → Settings, tick **Show hidden files** to confirm it uploaded.)
4. In cPanel open **SSL/TLS Status** and make sure `app.imidesign.in` has a certificate. If not, tick it and run **AutoSSL**. If your plan doesn't include SSL, use Option B instead.

### Option B · Netlify (free) with your GoDaddy domain
1. Sign up at **app.netlify.com** → **Add new site → Deploy manually** → drag the `site` folder in. You get an address like `imi-ledger.netlify.app`.
2. Netlify → **Domain management → Add a domain** → `app.imidesign.in`.
3. GoDaddy → **imidesign.in → DNS → Add New Record**: Type **CNAME**, Name **app**, Value **imi-ledger.netlify.app** (your Netlify address), TTL default → **Save**.
4. Wait up to an hour (sometimes 48). Netlify adds HTTPS automatically.

## Step 6 · First sign-in

1. Open **https://app.imidesign.in** → **Create an account** → confirm via the email you receive. **The first account becomes the admin**, so do this yourself first.
2. **Settings**:
   - **Company:** legal name, address, state, GSTIN, PAN, COA registration, phone, email, logo and signature.
   - **Invoices & tax:** bank details and UPI ID (a UPI QR code goes on every invoice), GST rate, SAC code, numbering (`INV/{FY}/` gives INV/26-27/001), payment terms.
   - **Quotations & documents:** quotation terms, free revisions per stage, the fee for an extra revision, order confirmation and completion certificate wording.
   - **Standard stages:** your usual fee split (advance, concept, schematic…), weeks and revisions per stage.
   - **Email templates:** the wording of each email.
3. **Team:** add each person with their work email, access level and rates. Send them `https://app.imidesign.in`; they choose **Create an account** with that same email.
4. **Leave → Manage holidays:** add your office holidays.

## How the workflow runs

1. **Clients** → add the client. The **registered email** is where invoices go.
2. **Quotations** → New quotation → **Send to client**. The client gets a PDF and can accept online.
3. When accepted → **Issue order confirmation** → **Create project**. Phases and payment milestones are set up, and the advance invoice is drafted.
4. **Review and send** each drafted invoice. Record the payment (with TDS if deducted). The next phase unlocks automatically.
5. While a phase is open, the team logs time, works through its tasks, and adds drawings and revisions. Log every client change request: once a phase's free revisions are used, extras are marked chargeable and added to the next invoice.
6. Present design options. The client approves online, or you record their decision.
7. Issue drawings on **issue sheets** and email them; the client can download them in the portal.
8. **Mark phase complete** → the invoice is drafted → send → payment → next phase opens.
9. At the end, issue the **Completion Certificate** from the project.

**Around the workflow:**
- **Enquiries:** log every call or message, set a follow-up date (you get an alert that morning), then **Make client & quote** turns it into a client and a pre-filled quotation.
- **Approvals** (project tab and its own page): TCP technical clearance, Panchayat/Municipal licence, conversion sanad, NOCs, occupancy, with reference numbers, a progress log, documents and follow-up dates.
- **Consultants** (project tab): who is appointed, their fee, and payments to them with TDS. **Tenders & bills:** compare bids against your estimate, award, then certify contractors' running bills and send the client a **Certificate for Payment**.
- **Team planning:** book people onto projects week by week against their hours; phases that have used 80% of their fee show on the home page and the project.
- **Website:** write blog articles for imidesign.in with a built-in SEO checklist, schedule them, and publish with one button.
- **WhatsApp** buttons on invoices, quotations, issue sheets, site reports and certificates open WhatsApp with the message and link ready, to the client's number.

**Locks:** team members can't log time or issue drawings on a phase waiting for payment. An admin can **Unlock anyway** with a reason, which is recorded.

**Client portal:** on the client's page → Contacts → **Invite to portal**. They sign up at app.imidesign.in with that email and see their project stages, issued drawings, design approvals, invoices (with UPI QR) and shared site reports. They can also approve drawings or ask for changes, comment on drawings, follow government approvals you've shared, and see certificates for payment to contractors. They can't see your fees, rates, other clients or internal notes.

## On your phone

Open **https://app.imidesign.in** on your phone and sign in.
- **Android (Chrome):** tap **Install app** at the bottom of the menu (or Chrome's menu → **Install app**).
- **iPhone (Safari):** tap **Share → Add to Home Screen**.

It then opens full screen from its own icon. On site, **New site visit → Take photo** opens the camera directly; photos are shrunk before uploading so they go up quickly on mobile data, and an unfinished report is kept on the phone if you lose signal. Tap **Allow pop-up alerts** in the bell menu to get a pop-up when a client approves a drawing, raises a change, or pays, while the app is open or in the background.

## Bringing in your existing records

**Settings → Import from Excel** takes clients, running projects (with the stage each has reached), past invoices with payments received, enquiries, and consultants & contractors. Download the template for each, paste your data in (or rename your own column headings to match), and choose the file. You see every row checked before anything is saved.

## Upgrading from an earlier version

Run the latest `supabase/schema.sql` again in the SQL Editor (it only adds what's missing and keeps your data), redeploy the two functions if they changed, and upload the new `site` files.

## Keeping it healthy

- **Backups:** Settings → Data → **Download backup**, monthly.
- **Free plan pause:** Supabase pauses a free project after 7 days with little activity, and emails you first. Daily use keeps it awake. For a business, consider Supabase's paid Pro plan: no pausing and automatic daily backups.
- **Updating config or the app:** edit files in `site`, then upload them again (cPanel File Manager, or drag the folder into Netlify → Deploys).
- **Try things safely:** `https://app.imidesign.in/?demo` opens a sample studio stored only in your browser. Use **View as** to see the admin, staff and client views.

## What's in this folder

- `site/` — the finished website. Upload its contents.
- `supabase/schema.sql` — the database setup (Step 1).
- `supabase/email-templates/` — IMI Design sign-up, invite and password emails for Supabase (Step 2).
- `supabase/functions/send-email/index.ts` — the email function (Step 3).
- `supabase/functions/daily-jobs/index.ts` and `supabase/cron.sql` — the daily reminders and alerts (Step 3b).
- `supabase/functions/publish-site/index.ts` and `supabase/blog-seed.sql` — publishing the website blog (Steps 1 and 3c).
- `supabase/functions/website-enquiry/index.ts` — website contact form into the app's Enquiries (Step 3d).
- `source/` — the source code, for a developer (`npm install`, then `node build.mjs`).
