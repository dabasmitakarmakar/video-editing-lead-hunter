# Video Editing Lead Hunter

Video Editing Lead Hunter is a browser-based lead finder and outreach tool for freelance video editors, designers and other service providers.

Pick a niche and a country, find small YouTube creators who fit, capture Instagram and LinkedIn profiles in one click, spot people hiring on Reddit, and send personalized email outreach from your own Gmail, with a daily limit and automatic follow-ups.

<p align="center"><img src="assets/logo.svg" alt="Video Editing Lead Hunter detective logo" width="120" /></p>

First created on June 28, 2026 by **@dabasmitaedits**.

## What's new in v2.0

- **New look:** a detective logo, plus a dark navy and black design on every page with royal blue accents.
- **App layout with tabs**: Find Leads, My Leads, Email Outreach, Reddit Hiring, ICP & Maps, Settings, and Help & Backup. Each tab fits on one screen, so there's much less scrolling.
- **Find Leads workspace**: filters sit in a panel on the right. Next to them you get stat cards (leads found, emails, Instagram, WhatsApp or phone) and Fresh finds / Saved / Contacted tabs. The list can be searched and sorted, with Save all, Send to Google Sheet, Download CSV, and case notes (an activity log).
- **62 niches as chips**, 16 shown by default. Among them: coaches, real estate, fitness, podcasts, course creators, finance, gaming, vloggers, agencies, doctors and clinics, dentists, lawyers, e-commerce, SaaS, beauty, food, travel, cars, tech reviews, education, churches, musicians, wedding filmmakers and many more. Pick several at once, filter the list, and add your own keywords.
- **Quota control**: choose how much YouTube quota a run can use and how many leads to stop at. A "Strict" country match keeps only channels that state your country.
- **YouTube Lead Finder.** Ready-made niches and ICPs (podcasts, coaches, real estate, SaaS and explainer animation, motion graphics, talking head, cinematic, travel, fitness, finance and more), or your own keywords. Filter by country, video length, subscriber range (for example 100 to 1,000) and activity in the last 7, 14, 30 or 90 days. Email, Instagram, WhatsApp, LinkedIn and website are pulled from each channel's public description and shown as one-click chips. Every lead gets a match score.
- **Reddit hiring posts.** Finds people asking to hire a video editor. It reads 10 hiring and creator subreddits, and also searches all of Reddit for phrases like "looking for video editor". Editors advertising themselves are skipped. Filter by the last 24 hours, 7 days or 30 days, then message the poster or save the post as a lead.
- **Browser extension** (in `extension/`). An "Add to Lead Hunter" button on Instagram profiles, LinkedIn people and company pages, and Google results. Captured leads appear in the app automatically.
- **Email outreach campaigns.** Choose leads, fill a template (six template sets), optionally personalize each opening line and subject with Claude, review every email, then queue them.
- **Gmail sender** (in `apps-script/Code.gs`). Runs in your own Google account. It sends at a safe pace with a warm-up (15 a day rising to 50), sends only during working hours, stops follow-ups when someone replies, moves "stop" or "unsubscribe" replies to Do Not Contact, and marks bounces.
- **Duplicate skipping** across every source, plus sync of Sent and Replied status back into your leads.
- **Google Sheets export** of all leads through the same Apps Script, plus richer CSV export.

## Setup

Everything is free. There's no Claude subscription and no credit card; you only need a Google account. The **Setup** tab walks through each step with direct links and a progress checklist.

1. **Open the tool** in Chrome, Edge or Brave (GitHub Pages works, or open `index.html` from your computer).
2. **Your details.** Your name, what you offer and your city and country. They're typed once and added to every email automatically.
3. **Connect YouTube (needed for Find Leads, free).** Three links take you straight to the right Google Cloud pages: create a project, turn on YouTube, create a key. Paste the key and click **Save and test**; the tool explains any problem in plain words. If you pressed Find leads before setting this up, a button takes you back to your search.
4. **Automatic sending (optional, free).** Without it, every email has an **Open in Gmail** button and a **Mark as sent** button. To have the tool send for you, open a new Google Sheet, go to Extensions > Apps Script, and click **Copy my script**: the script is copied with your private password already inside. Paste it, run `setup`, deploy it as a web app (Execute as: Me, Who has access: Anyone), and paste the URL back.
5. **Instagram and LinkedIn add-on (optional, free).** Download `downloads/lead-hunter-extension.zip` from the Setup tab, unzip it, open `chrome://extensions`, turn on Developer mode, click Load unpacked and choose the `lead-hunter-extension` folder. If you host the tool somewhere other than GitHub Pages or localhost, add that address to the bridge `matches` list in `extension/manifest.json`. After changing anything in `extension/`, rebuild the zip.
6. **AI writing (optional, not needed).** Emails are already personalized without AI. An Anthropic API key (pay-as-you-go, separate from any Claude subscription) only rewrites the opening line.

## Recommended workflow

1. In Find Leads, pick one or more niche chips, a video type and a country. Tick "Email" if you only want leads you can email (ticking several contact types means a lead needs any one of them).
2. Save leads with a high match score. Capture extra leads from Instagram and LinkedIn with the extension.
3. In Email Outreach, choose a template, select the top leads, and generate drafts.
4. Read and edit every draft, untick anything that doesn't read right, then queue them.
5. Click Sync once a day to see who was contacted and who replied. Reply to warm leads yourself.
6. Export a JSON backup regularly.

## Deliverability and the law

- **Warm up the inbox.** Start a new inbox at 10 to 15 emails a day and raise the limit by about 5 a day, up to 50. These are the defaults in `Code.gs`. A separate Google Workspace inbox on your own domain, with SPF, DKIM and DMARC set up, protects your main email.
- **Keep emails plain.** Plain text, no attachments, and ideally no links in the first email.
- **Identify yourself and offer an opt-out.** Every email ends with your name, your postal address and an opt-out line, and the app won't queue a draft that has lost it. Opt-outs and bounces are never emailed again.
- **Know the rules where you send.** Cold email rules differ by country (for example CAN-SPAM in the US, and GDPR and PECR in the UK and EU). You are responsible for following the rules where your recipients live.

## How the data sources are used

- **YouTube:** only the official YouTube Data API, with your own key. Contacts come from public channel descriptions. The "View email address" button on YouTube is behind a CAPTCHA and is not used.
- **Instagram and LinkedIn:** the extension reads only the profile you are viewing, when you click its button. It does not crawl, run in the background, or use those sites' private APIs. Using the extension is still your responsibility under those sites' terms.
- **Reddit:** public "new posts" listings.
- **Storage:** leads, settings and keys live in your browser's localStorage. API keys are never included in JSON backups. Nothing goes to a server of ours. Requests go directly to YouTube, Reddit, Anthropic and your own Apps Script.

## Files

- `assets/logo.svg`: the logo
- `index.html`: the app (layout, styles, and the original ICP, Maps, leads and backup features)
- `js/app-shell.js`: tab navigation
- `js/settings.js`: settings, contact extraction, lead import and deduplication, Gmail sender client
- `js/youtube-finder.js`: YouTube Lead Finder
- `js/reddit-hiring.js`: Reddit hiring posts
- `js/extension-bridge.js`: receives leads from the browser extension
- `js/outreach.js`: campaigns, templates, AI personalization, review queue
- `apps-script/Code.gs`: Gmail sender and Google Sheets export
- `extension/`: Chrome, Edge and Brave capture extension (Manifest V3)
- `downloads/lead-hunter-extension.zip`: the same extension, zipped for the one-click download in Setup
- `downloads/lead-hunter-user-guide.pdf`: the Help tab guide as a PDF. After editing the guide in `index.html`, rebuild it with `node tools/make-guide-pdf.js` (needs Playwright)

## Ownership and Rights

Copyright © 2026 Dabasmita Karmakar. All rights reserved.

This project is source-available for transparency and public hosting, but it is not open-source.

You may use the hosted tool, but you may not copy, modify, redistribute, resell, rebrand, or republish the source code, design, workflow, written content, or derivative versions without written permission.

## Disclaimer

This tool is provided “as is” without guarantees of accuracy, availability, or fitness for a particular purpose.

Users are responsible for how they research and contact leads, including following anti-spam and privacy laws and the terms of the platforms they use.
