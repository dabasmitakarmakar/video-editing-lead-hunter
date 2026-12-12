/*
 * Video Editing Lead Hunter v2.0
 * Shared helpers: settings, contact extraction, importing leads from the
 * finder / extension, and the client for the Gmail sender (Apps Script).
 *
 * Loaded after the main inline script, so it can use its globals
 * (leads, saveLeads, renderLeads, calculateLeadScore, generateOfferData,
 * generateOutreachData, getLeadTemperature, escapeHtml, makeLink).
 */

const SETTINGS_STORAGE_KEY = "videoEditingLeadHunter_settings_v1";

const DEFAULT_SETTINGS = {
  myName: "",
  myService: "",
  portfolio: "",
  signature: "",
  address: "",
  youtubeKey: "",
  anthropicKey: "",
  aiModel: "claude-opus-5-5",
  scriptUrl: "",
  scriptToken: "",
  youtubeOk: false,
  scriptOk: false
};

const SETTINGS_FIELDS = {
  myName: "setMyName",
  myService: "setMyService",
  portfolio: "setPortfolio",
  signature: "setSignature",
  address: "setAddress",
  youtubeKey: "setYoutubeKey",
  anthropicKey: "setAnthropicKey",
  aiModel: "setAiModel",
  scriptUrl: "setScriptUrl",
  scriptToken: "setScriptToken"
};

function getSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch (error) {
    return { ...DEFAULT_SETTINGS };
  }
}

function storeSettings(settings) {
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  document.dispatchEvent(new Event("velh:settings-changed"));
}

function saveSettingsFromForm(options) {
  const previous = getSettings();
  const settings = { ...previous };
  Object.keys(SETTINGS_FIELDS).forEach(function(key) {
    const element = document.getElementById(SETTINGS_FIELDS[key]);
    if (element) settings[key] = element.value.trim();
  });
  // A changed key or URL has to be tested again.
  if (settings.youtubeKey !== previous.youtubeKey) settings.youtubeOk = false;
  if (settings.scriptUrl !== previous.scriptUrl || settings.scriptToken !== previous.scriptToken) settings.scriptOk = false;
  storeSettings(settings);
  if (!(options && options.quiet)) setText("detailsSaved", "Saved.");
  renderSetupChecklist();
  return settings;
}

function fillSettingsForm() {
  const settings = getSettings();
  Object.keys(SETTINGS_FIELDS).forEach(function(key) {
    const element = document.getElementById(SETTINGS_FIELDS[key]);
    if (element && settings[key] !== undefined) {
      element.value = settings[key];
    }
  });
}

function clearSavedKeys() {
  if (!confirm("Remove your YouTube key, Anthropic key, and Gmail sender URL and secret from this browser?")) {
    return;
  }
  const settings = getSettings();
  settings.youtubeKey = "";
  settings.anthropicKey = "";
  settings.scriptUrl = "";
  settings.scriptToken = makeSecret();
  settings.youtubeOk = false;
  settings.scriptOk = false;
  storeSettings(settings);
  fillSettingsForm();
  renderSetupChecklist();
  setText("detailsSaved", "Saved keys removed.");
}

function setText(id, text) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = text;
  }
}

/* ---------------- Contact extraction ---------------- */

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
const IGNORED_EMAIL_ENDINGS = [".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"];
const IGNORED_EMAIL_DOMAINS = ["example.com", "email.com", "domain.com", "sentry.io"];
const RESERVED_INSTAGRAM_PATHS = ["p", "reel", "reels", "explore", "stories", "accounts", "direct", "tv", "about", "legal", "developer"];

function extractContacts(text) {
  const raw = String(text || "");
  // Undo common obfuscation: "name [at] gmail [dot] com" / "name (at) gmail (dot) com"
  const normalized = raw
    .replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, "@")
    .replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, ".");

  const emails = unique((normalized.match(EMAIL_PATTERN) || [])
    .map(function(email) { return email.replace(/\.+$/, "").toLowerCase(); })
    .filter(function(email) {
      const domain = email.split("@")[1] || "";
      return !IGNORED_EMAIL_ENDINGS.some(function(ending) { return email.endsWith(ending); })
        && !IGNORED_EMAIL_DOMAINS.includes(domain);
    }));

  const instagram = [];
  const igUrlPattern = /instagram\.com\/([A-Za-z0-9_.]{1,30})/gi;
  let match;
  while ((match = igUrlPattern.exec(normalized)) !== null) {
    const handle = match[1].replace(/\.+$/, "");
    if (handle && !RESERVED_INSTAGRAM_PATHS.includes(handle.toLowerCase())) {
      instagram.push(handle);
    }
  }
  const igHandlePattern = /(?:\bIG\b|instagram|insta)\s*[:\-–]?\s*@([A-Za-z0-9_.]{2,30})/gi;
  while ((match = igHandlePattern.exec(normalized)) !== null) {
    instagram.push(match[1].replace(/\.+$/, ""));
  }

  const phones = [];
  const waLinkPattern = /(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp\.com\/send\/?\?phone=)\+?(\d{7,15})/gi;
  while ((match = waLinkPattern.exec(normalized)) !== null) {
    phones.push("+" + match[1]);
  }
  const waTextPattern = /(?:whats\s?app|\bwa\b|phone|call|tel|mobile)\s*[:\-–]?\s*(\+?\d[\d\s\-().]{7,18}\d)/gi;
  while ((match = waTextPattern.exec(normalized)) !== null) {
    phones.push(cleanPhone(match[1]));
  }
  const intlPhonePattern = /(?:^|\s)(\+\d{1,3}[\s\-]?\(?\d{2,4}\)?[\s\-]?\d{3,4}[\s\-]?\d{3,4})(?=\s|$|[,.;])/g;
  while ((match = intlPhonePattern.exec(normalized)) !== null) {
    phones.push(cleanPhone(match[1]));
  }

  const linkedin = unique((normalized.match(/linkedin\.com\/(?:in|company)\/[A-Za-z0-9_\-%.]+/gi) || [])
    .map(function(url) { return "https://www." + url.replace(/\/+$/, ""); }));

  const urls = (normalized.match(/https?:\/\/[^\s<>"')]+/gi) || []).map(function(url) {
    return url.replace(/[.,;:!?)]+$/, "");
  });
  const socialHosts = /(youtube\.com|youtu\.be|instagram\.com|linkedin\.com|wa\.me|whatsapp\.com|facebook\.com|fb\.com|twitter\.com|x\.com|tiktok\.com|t\.me|discord\.gg|patreon\.com|spotify\.com|apple\.com|amzn\.|amazon\.|bit\.ly|linktr\.ee)/i;
  const websites = unique(urls.filter(function(url) { return !socialHosts.test(url); }));
  const linktree = unique(urls.filter(function(url) { return /linktr\.ee|beacons\.ai|bio\.link|stan\.store/i.test(url); }));

  return {
    emails: emails,
    instagram: unique(instagram.map(function(handle) { return handle.toLowerCase(); })),
    phones: unique(phones.filter(function(phone) { return phone.replace(/\D/g, "").length >= 8; })),
    linkedin: linkedin,
    websites: websites,
    linktree: linktree
  };
}

function cleanPhone(value) {
  const trimmed = String(value || "").trim();
  const plus = trimmed.startsWith("+") ? "+" : "";
  return plus + trimmed.replace(/\D/g, "");
}

function unique(list) {
  return Array.from(new Set(list.filter(Boolean)));
}

/* ---------------- Importing leads ---------------- */

function getLeadKeys(lead) {
  const keys = [];
  if (lead.channelId) keys.push("yt:" + lead.channelId);
  if (lead.instagram) keys.push("ig:" + String(lead.instagram).toLowerCase().replace(/^@/, ""));
  if (lead.linkedin) keys.push("li:" + String(lead.linkedin).toLowerCase().replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/, ""));
  if (lead.email && String(lead.email).includes("@")) keys.push("em:" + String(lead.email).toLowerCase());
  if (lead.website) keys.push("web:" + String(lead.website).toLowerCase().replace(/\/+$/, "").replace(/^https?:\/\/(www\.)?/, ""));
  return keys;
}

function buildExistingKeySet() {
  const keys = new Set();
  leads.forEach(function(lead) {
    getLeadKeys(lead).forEach(function(key) { keys.add(key); });
  });
  return keys;
}

function isLeadAlreadySaved(partialLead, keySet) {
  const keys = keySet || buildExistingKeySet();
  return getLeadKeys(partialLead).some(function(key) { return keys.has(key); });
}

/*
 * Takes partial lead objects (from the finder, Reddit, or the extension),
 * fills in the fields the rest of the app expects, scores them, skips
 * duplicates, and saves them. Returns { added, skipped }.
 */
function importExternalLeads(partialLeads) {
  const keySet = buildExistingKeySet();
  const added = [];
  let skipped = 0;

  partialLeads.forEach(function(partial, index) {
    if (!partial || !partial.name) {
      skipped += 1;
      return;
    }

    if (isLeadAlreadySaved(partial, keySet)) {
      skipped += 1;
      return;
    }

    const lead = {
      id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 7)}`,
      name: String(partial.name).slice(0, 160),
      niche: partial.niche || "",
      city: partial.city || "",
      website: partial.website || "",
      mapsUrl: partial.mapsUrl || "",
      contact: partial.contact || "",
      email: partial.email || "",
      phone: partial.phone || "",
      status: partial.status || "New",
      contentQuality: partial.contentQuality || "Average",
      postingFrequency: partial.postingFrequency || "Weekly",
      hasVideoContent: partial.hasVideoContent || "Yes",
      premiumLooking: partial.premiumLooking || "No",
      easyToContact: partial.easyToContact || (partial.email ? "Yes" : "No"),
      decisionMakerVisible: partial.decisionMakerVisible || "Yes",
      notes: partial.notes || "",
      addedAt: new Date().toLocaleDateString(),
      addedAtIso: new Date().toISOString(),
      source: partial.source || "Manual",
      channelId: partial.channelId || "",
      channelUrl: partial.channelUrl || "",
      instagram: partial.instagram || "",
      linkedin: partial.linkedin || "",
      extraWebsite: partial.extraWebsite || "",
      subscribers: partial.subscribers ?? "",
      videoCount: partial.videoCount ?? "",
      followers: partial.followers || "",
      lastUploadAt: partial.lastUploadAt || "",
      latestVideoTitle: partial.latestVideoTitle || "",
      latestVideoUrl: partial.latestVideoUrl || "",
      latestVideoSeconds: partial.latestVideoSeconds || 0,
      latestVideoViews: partial.latestVideoViews ?? "",
      headline: partial.headline || "",
      bio: String(partial.bio || "").slice(0, 900),
      matchScore: partial.matchScore ?? ""
    };

    const scoreData = calculateLeadScore(lead);
    if (Number.isFinite(Number(partial.matchScore)) && partial.matchScore !== "") {
      lead.score = Math.max(0, Math.min(100, Math.round(Number(partial.matchScore))));
      lead.temperature = getLeadTemperature(lead.score);
    } else {
      lead.score = scoreData.score;
      lead.temperature = scoreData.temperature;
    }

    const offerData = generateOfferData(lead);
    lead.offerAngle = offerData.offerAngle;
    lead.suggestedPackage = offerData.packageName;
    lead.suggestedDeliverables = offerData.deliverables;

    const outreachData = generateOutreachData(lead);
    lead.instagramDm = outreachData.instagramDm;
    lead.coldEmailSubject = outreachData.coldEmailSubject;
    lead.coldEmailBody = outreachData.coldEmailBody;
    lead.whatsappMessage = outreachData.whatsappMessage;
    lead.firstFollowUp = outreachData.firstFollowUp;
    lead.secondFollowUp = outreachData.secondFollowUp;

    getLeadKeys(lead).forEach(function(key) { keySet.add(key); });
    added.push(lead);
  });

  if (added.length) {
    leads = added.concat(leads);
    saveLeads();
    renderLeads();
  }

  return { added: added.length, skipped: skipped, addedLeads: added };
}

/* Extra cell in the Saved Leads table: source + quick contact chips. */
function renderLeadSourceCell(lead) {
  const parts = [];
  if (lead.source) {
    parts.push(`<span class="chip chip-muted">${escapeHtml(lead.source)}</span>`);
  }
  parts.push(renderContactChips(lead));
  if (lead.subscribers !== undefined && lead.subscribers !== "") {
    parts.push(`<div class="muted-small">${escapeHtml(formatNumber(lead.subscribers))} subs</div>`);
  }
  return parts.join("");
}

function renderContactChips(lead) {
  const chips = [];
  const email = String(lead.email || "");
  if (email.includes("@")) {
    chips.push(`<a class="chip chip-email" href="mailto:${escapeHtml(email)}">✉ ${escapeHtml(email)}</a>`);
  }
  if (lead.instagram) {
    const handle = String(lead.instagram).replace(/^@/, "");
    chips.push(`<a class="chip chip-ig" href="https://www.instagram.com/${encodeURIComponent(handle)}/" target="_blank" rel="noopener noreferrer">IG @${escapeHtml(handle)}</a>`);
  }
  if (lead.phone) {
    const digits = String(lead.phone).replace(/\D/g, "");
    if (digits.length >= 8) {
      chips.push(`<a class="chip chip-wa" href="https://wa.me/${digits}" target="_blank" rel="noopener noreferrer">WA ${escapeHtml(lead.phone)}</a>`);
    }
  }
  if (lead.linkedin) {
    chips.push(`<a class="chip chip-in" href="${escapeHtml(safeUrl(lead.linkedin))}" target="_blank" rel="noopener noreferrer">LinkedIn</a>`);
  }
  if (lead.channelUrl) {
    chips.push(`<a class="chip" href="${escapeHtml(safeUrl(lead.channelUrl))}" target="_blank" rel="noopener noreferrer">▶ Channel</a>`);
  }
  if (lead.extraWebsite) {
    chips.push(`<a class="chip chip-muted" href="${escapeHtml(safeUrl(lead.extraWebsite))}" target="_blank" rel="noopener noreferrer">Website</a>`);
  }
  return chips.join("");
}

function safeUrl(url) {
  const value = String(url || "").trim();
  return /^https?:\/\//i.test(value) ? value : "";
}

function formatNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString() : String(value || "");
}

/* ---------------- Gmail sender (Apps Script) client ---------------- */

async function callGmailSender(action, payload) {
  const settings = getSettings();
  if (!settings.scriptUrl || !settings.scriptToken) {
    throw new Error("Automatic sending is not connected yet. Connect it in Setup (step 3), or use Open in Gmail on each email.");
  }
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(settings.scriptUrl)) {
    throw new Error("The Apps Script URL should start with https://script.google.com/");
  }

  // text/plain keeps this a "simple" request, which Apps Script web apps accept cross-origin.
  const response = await fetch(settings.scriptUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ token: settings.scriptToken, action: action, ...(payload || {}) })
  });

  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new Error("The Gmail sender did not answer with JSON. Check the deployment is a Web app with access set to Anyone.");
  }
  if (!data.ok) {
    throw new Error(data.error || "The Gmail sender returned an error.");
  }
  return data;
}

async function testGmailSender() {
  saveSettingsFromForm({ quiet: true });
  if (!getSettings().scriptUrl) {
    setText("settingsStatus", "Paste the Web app URL from step 5 first.");
    return;
  }
  setText("settingsStatus", "Connecting...");
  try {
    const data = await callGmailSender("ping");
    const settings = getSettings();
    settings.scriptOk = true;
    storeSettings(settings);
    setText("settingsStatus", `Connected to ${data.account || "your Gmail"}. It can send ${data.dailyLimit} emails today (sent so far: ${data.sentToday}, waiting: ${data.queued}).`);
  } catch (error) {
    const settings = getSettings();
    settings.scriptOk = false;
    storeSettings(settings);
    let hint = error.message;
    if (/password|token|secret|unauthori/i.test(hint)) hint = "the script's password doesn't match. Click \"Copy my script\" again, paste it over everything in the code editor, save, then deploy again (Deploy → Manage deployments → edit → New version).";
    else if (/JSON|Failed to fetch|NetworkError|Load failed/i.test(hint)) hint = "Google didn't answer like a web app. Check step 5: type Web app, Execute as Me, Who has access Anyone. Then copy the URL that ends in /exec.";
    setText("settingsStatus", `Not connected yet: ${hint}`);
  }
  renderSetupChecklist();
}

/* ---------------- Guided setup ---------------- */

function makeSecret() {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return "lh-" + Array.from(bytes, function(b) { return b.toString(16).padStart(2, "0"); }).join("");
}

function ensureScriptSecret() {
  const settings = getSettings();
  if (!settings.scriptToken) {
    settings.scriptToken = makeSecret();
    storeSettings(settings);
  }
  return getSettings().scriptToken;
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false;
  }
}

const SCRIPT_SOURCE_FALLBACK_URL = "https://github.com/dabasmitakarmakar/video-editing-lead-hunter/blob/main/apps-script/Code.gs";

async function copyGmailScript() {
  const secret = ensureScriptSecret();
  fillSettingsForm();
  setText("copyScriptStatus", "Getting your script...");
  let source = "";
  try {
    const response = await fetch("apps-script/Code.gs", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    source = await response.text();
  } catch (error) {
    source = "";
  }
  const secretLine = /const SECRET = '[^']*';/;
  if (!source || !secretLine.test(source)) {
    const status = document.getElementById("copyScriptStatus");
    status.innerHTML = `Couldn't load the script from here (this happens when the tool is opened as a file). Open <a href="${SCRIPT_SOURCE_FALLBACK_URL}" target="_blank" rel="noopener noreferrer">the script on GitHub</a>, copy it all, paste it in, then replace <code>CHANGE-ME-to-a-long-random-phrase</code> with this password: <code>${escapeHtml(secret)}</code>`;
    return;
  }
  source = source.replace(secretLine, `const SECRET = '${secret}';`);
  if (await copyText(source)) {
    setText("copyScriptStatus", "Copied, with your private password already inside. Now paste it into the code editor and save.");
  } else {
    setText("copyScriptStatus", "Your browser blocked copying. Select all the text in the box below, copy it, and paste it into the code editor.");
    const box = document.createElement("textarea");
    box.className = "script-box";
    box.readOnly = true;
    box.value = source;
    document.getElementById("copyScriptStatus").after(box);
    box.focus();
    box.select();
  }
}

function describeYoutubeKeyError(data, status) {
  const error = (data && data.error) || {};
  const reason = (error.errors && error.errors[0] && error.errors[0].reason) || "";
  const details = JSON.stringify(error.details || "");
  const message = String(error.message || "");
  if (/keyInvalid/.test(reason) || /API key not valid|API_KEY_INVALID/i.test(message + details)) {
    return "Google says this key isn't valid. Copy it again from step 3 (it starts with AIza) and paste the whole thing.";
  }
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason + details) || /has not been used|is disabled/i.test(message)) {
    return "YouTube isn't turned on for this key's project yet. Do step 2 (click Enable), make sure the same project is selected at the top, wait a minute, then test again.";
  }
  if (/referer|referrer|ipRefererBlocked|API_KEY_HTTP_REFERRER_BLOCKED/i.test(reason + message + details)) {
    return "The key is limited to other websites. Open step 3, click the key's name, and under Application restrictions add this tool's address, or choose None.";
  }
  if (/API_KEY_SERVICE_BLOCKED/i.test(details) || /are blocked/i.test(message)) {
    return "The key isn't allowed to use YouTube. Open step 3, click the key's name, and under API restrictions tick YouTube Data API v3 (or choose Don't restrict key). Click Save, wait 5 minutes, then test again.";
  }
  if (/suspended|CONSUMER_SUSPENDED/i.test(message + details)) {
    return "Google has suspended this key or its project. Create a new project and key (steps 1 to 3), or check the warning at the top of Google Cloud.";
  }
  if (/"ACCESS_DENIED"/.test(details)) {
    return "Google won't let this Google account or project use YouTube (access denied). This usually happens with a work, school or organization Google account, where an admin limits Google Cloud or YouTube. Fix: sign in to Google Cloud with a personal Gmail account (a private window works), then do steps 1 to 3 again for a new key.";
  }
  if (/PERMISSION_DENIED/i.test(details + (error.status || "")) || /permission denied|forbidden/i.test(message)) {
    return "Google refused this key (permission denied). Check these in order: 1) step 2: YouTube Data API v3 is enabled in the same project as the key (the project name at the top must match); 2) the key's API restrictions include YouTube Data API v3; 3) under Application restrictions, choose None or add this tool's address with * at the end. New keys and changes can take 5 minutes to work. Google said: " + message;
  }
  if (/quotaExceeded|dailyLimitExceeded/i.test(reason)) {
    return "This key works, but today's free searches are used up. They reset at midnight Pacific time.";
  }
  return `Google answered: ${message || "HTTP " + status}`;
}

function showYoutubeErrorDetails(data, status, key) {
  const box = document.getElementById("youtubeKeyStatus");
  if (!box) return;
  const error = (data && data.error) || {};
  const first = (error.errors && error.errors[0]) || {};
  const info = (error.details || []).find(function(item) { return item && item.reason; }) || {};
  const lines = [
    "HTTP " + status + " · " + (error.status || "-"),
    "Reason: " + (info.reason || first.reason || "-"),
    "Service: " + ((info.metadata && (info.metadata.service || info.metadata.serviceTitle)) || "-"),
    "Project: " + ((info.metadata && (info.metadata.consumer || info.metadata.containerInfo)) || "-"),
    "Key used: " + key.slice(0, 4) + "…" + key.slice(-4) + " (" + key.length + " characters)",
    "Message: " + (error.message || "-")
  ];
  const details = document.createElement("details");
  details.className = "key-error-details";
  const summary = document.createElement("summary");
  summary.textContent = "Show Google's full answer (safe to screenshot)";
  const pre = document.createElement("pre");
  pre.textContent = lines.join("\n");
  details.append(summary, pre);
  box.append(details);
}

async function testYoutubeKey() {
  const settings = saveSettingsFromForm({ quiet: true });
  if (!settings.youtubeKey) {
    setText("youtubeKeyStatus", "Paste your key first. It's a long text starting with AIza.");
    return;
  }
  if (!/^AIza[0-9A-Za-z_\-]{20,}$/.test(settings.youtubeKey)) {
    setText("youtubeKeyStatus", "That doesn't look like a YouTube key. It should start with AIza and have no spaces. Copy it again from step 3.");
    return;
  }
  setText("youtubeKeyStatus", "Testing your key...");
  let ok = false;
  try {
    const query = new URLSearchParams({ part: "id", id: "UC_x5XG1OV2P6uZZ5FSM9Ttw", key: settings.youtubeKey });
    const response = await fetch(`https://www.googleapis.com/youtube/v3/channels?${query.toString()}`);
    if (typeof addQuotaUsed === "function") addQuotaUsed(1);
    const data = await response.json().catch(function() { return {}; });
    if (response.ok) {
      ok = true;
      setText("youtubeKeyStatus", "It works! YouTube is connected. You can search now.");
    } else {
      setText("youtubeKeyStatus", describeYoutubeKeyError(data, response.status));
      showYoutubeErrorDetails(data, response.status, settings.youtubeKey);
    }
  } catch (error) {
    setText("youtubeKeyStatus", "Couldn't reach YouTube. Check your internet connection and try again.");
  }
  const updated = getSettings();
  updated.youtubeOk = ok;
  storeSettings(updated);
  const back = document.getElementById("backToFindBtn");
  if (back) back.hidden = !(ok && sessionStorage.getItem("velh_return_find"));
  renderSetupChecklist();
}

function renderSetupChecklist() {
  const box = document.getElementById("setupChecklist");
  if (!box) return;
  const settings = getSettings();
  const extensionText = (document.querySelector(".extension-status-text") || {}).textContent || "";
  const rows = [
    { target: "setupDetails", label: "Your details", done: Boolean(settings.myName && settings.myService && settings.address), need: "Needed for emails" },
    { target: "setupYoutube", label: "YouTube connected", done: Boolean(settings.youtubeKey && settings.youtubeOk), need: settings.youtubeKey ? "Key saved, click Save and test" : "Needed for Find Leads" },
    { target: "setupGmail", label: "Automatic sending", done: Boolean(settings.scriptUrl && settings.scriptOk), need: "Optional" },
    { target: "setupExtension", label: "Instagram and LinkedIn add-on", done: /connected/i.test(extensionText), need: "Optional" },
    { target: "setupAi", label: "AI writing", done: Boolean(settings.anthropicKey), need: "Optional, not needed" }
  ];
  box.innerHTML = rows.map(function(row) {
    return `<button type="button" class="check-row ${row.done ? "done" : ""}" data-target="${row.target}"><span class="check-dot" aria-hidden="true">${row.done ? "✓" : ""}</span><span>${escapeHtml(row.label)}</span><em>${row.done ? "Done" : escapeHtml(row.need)}</em></button>`;
  }).join("");
}

function fillToolAddress() {
  const element = document.getElementById("toolAddress");
  if (element && /^https?:/.test(location.protocol)) element.textContent = location.origin + location.pathname.replace(/[^/]*$/, "") + "*";
}

async function sendLeadsToSheet() {
  if (!leads.length) {
    alert("No leads to send yet.");
    return;
  }
  const rows = leads.map(function(lead) {
    return {
      id: lead.id,
      name: lead.name,
      source: lead.source || "Manual",
      niche: lead.niche,
      country: lead.city,
      email: lead.email,
      instagram: lead.instagram || "",
      phone: lead.phone,
      linkedin: lead.linkedin || "",
      channelUrl: lead.channelUrl || lead.website || "",
      subscribers: lead.subscribers ?? "",
      score: lead.score,
      temperature: lead.temperature,
      status: lead.status,
      latestVideo: lead.latestVideoTitle || "",
      notes: lead.notes,
      addedAt: lead.addedAtIso || lead.addedAt
    };
  });
  try {
    const data = await callGmailSender("leads", { leads: rows });
    alert(`Sent to Google Sheets: ${data.inserted} new, ${data.updated} updated.`);
  } catch (error) {
    alert(`Could not send leads: ${error.message}`);
  }
}

/* ---------------- Wiring ---------------- */

// Let other modules react whenever the lead list is redrawn.
const originalRenderLeads = renderLeads;
renderLeads = function() {
  originalRenderLeads();
  document.dispatchEvent(new Event("velh:leads-changed"));
};

document.getElementById("saveSettingsBtn").addEventListener("click", function() {
  saveSettingsFromForm();
  setText("detailsSaved", "Everything is saved in this browser.");
});
document.getElementById("testScriptBtn").addEventListener("click", testGmailSender);
document.getElementById("testYoutubeBtn").addEventListener("click", testYoutubeKey);
document.getElementById("copyScriptBtn").addEventListener("click", copyGmailScript);
document.getElementById("backToFindBtn").addEventListener("click", function() {
  sessionStorage.removeItem("velh_return_find");
  document.getElementById("backToFindBtn").hidden = true;
  showView("find");
  document.getElementById("ytFindBtn").click();
});
document.getElementById("setupChecklist").addEventListener("click", function(event) {
  const row = event.target.closest("[data-target]");
  if (!row) return;
  const target = document.getElementById(row.dataset.target);
  if (target.tagName === "DETAILS") target.open = true;
  target.scrollIntoView({ behavior: "smooth", block: "start" });
});
document.getElementById("view-settings").addEventListener("click", async function(event) {
  const button = event.target.closest(".copy-text");
  if (!button) return;
  const done = await copyText(button.dataset.copy);
  const original = button.dataset.label || button.textContent;
  button.dataset.label = original;
  button.textContent = done ? "Copied" : button.dataset.copy;
  setTimeout(function() { button.textContent = original; }, 2000);
});
let settingsAutosaveTimer = null;
Object.values(SETTINGS_FIELDS).forEach(function(id) {
  const element = document.getElementById(id);
  if (!element) return;
  element.addEventListener("input", function() {
    clearTimeout(settingsAutosaveTimer);
    settingsAutosaveTimer = setTimeout(function() { saveSettingsFromForm(); }, 500);
  });
});
document.addEventListener("velh:extension-status", renderSetupChecklist);
document.getElementById("clearKeysBtn").addEventListener("click", clearSavedKeys);
document.getElementById("sendLeadsToSheetBtn").addEventListener("click", sendLeadsToSheet);

ensureScriptSecret();
fillSettingsForm();
fillToolAddress();
renderSetupChecklist();
renderLeads();
