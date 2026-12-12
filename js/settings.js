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
  scriptToken: ""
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

function saveSettingsFromForm() {
  const settings = {};
  Object.keys(SETTINGS_FIELDS).forEach(function(key) {
    const element = document.getElementById(SETTINGS_FIELDS[key]);
    settings[key] = element ? element.value.trim() : "";
  });
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  setText("settingsStatus", "Settings saved in this browser.");
  document.dispatchEvent(new Event("velh:settings-changed"));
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
  settings.scriptToken = "";
  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  fillSettingsForm();
  setText("settingsStatus", "Saved keys removed.");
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
    throw new Error("Add your Apps Script Web App URL and Shared Secret in Settings first.");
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
  setText("settingsStatus", "Testing connection...");
  try {
    const data = await callGmailSender("ping");
    setText("settingsStatus", `Connected to ${data.account || "your Gmail"}. Today's limit: ${data.dailyLimit}, sent today: ${data.sentToday}, waiting in queue: ${data.queued}.`);
  } catch (error) {
    setText("settingsStatus", `Connection failed: ${error.message}`);
  }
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

document.getElementById("saveSettingsBtn").addEventListener("click", saveSettingsFromForm);
document.getElementById("testScriptBtn").addEventListener("click", testGmailSender);
document.getElementById("clearKeysBtn").addEventListener("click", clearSavedKeys);
document.getElementById("sendLeadsToSheetBtn").addEventListener("click", sendLeadsToSheet);

fillSettingsForm();
renderLeads();
