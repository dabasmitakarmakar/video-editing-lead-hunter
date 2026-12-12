/*
 * Email Outreach Campaign
 * 1. Pick leads with an email address.
 * 2. Fill a template (optionally with an AI-written opening line per lead).
 * 3. Review drafts, then queue them in the user's own Gmail sender
 *    (Google Apps Script), which paces sending and handles follow-ups.
 */

const QUEUE_STORAGE_KEY = "videoEditingLeadHunter_outreachQueue_v1";
const DNC_STORAGE_KEY = "videoEditingLeadHunter_doNotContact_v1";
const TEMPLATE_STORAGE_KEY = "videoEditingLeadHunter_outreachTemplate_v1";
const ANTHROPIC_SDK_URL = "https://esm.sh/@anthropic-ai/sdk";

const TEMPERATURE_RANK = { Cold: 0, Warm: 1, Hot: 2 };
const campaignSelection = new Set();
let outreachQueue = loadJson(QUEUE_STORAGE_KEY, []);

const TEMPLATE_SETS = {
  youtube: {
    label: "YouTube creators",
    subject: "quick idea for {{leadName}}",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I do {{myService}} for creators like you. At your stage, the thing that usually moves the needle is posting consistently without losing your weekends to editing.

{{offerIdea}} If you like it, we can talk about doing it regularly. If not, you keep the edit.

{{portfolioLine}}

Would that be useful?`,
    follow1: `Hi {{firstName}},

Just bumping this in case it got buried. I'm still happy to do that free sample edit for {{leadName}}, no strings attached.

Want me to go ahead?`,
    follow2: `Hi {{firstName}},

Last note from me. If editing ever becomes the thing slowing {{leadName}} down, I'd be glad to help.

Either way, good luck with the channel.`
  },
  podcast: {
    label: "Podcasts",
    subject: "clips from your latest episode",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I help podcasters turn each episode into short clips for Shorts, Reels and TikTok, which is where most new listeners find a show now.

{{offerIdea}} You can post them or not. Either way, you'll see what your episode looks like as short-form.

{{portfolioLine}}

Should I send them over?`,
    follow1: `Hi {{firstName}},

Following up on the clips idea for {{leadName}}. Happy to cut a few from your next episode instead if that's easier.

Interested?`,
    follow2: `Hi {{firstName}},

I'll leave it here. If you ever want help getting more out of each episode, just reply to this email.

Good luck with the show.`
  },
  coach: {
    label: "Coaches & talking head",
    subject: "{{firstName}}, short-form idea",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I edit talking-head videos for coaches and experts: tight cuts, captions people actually read, and hooks that stop the scroll.

{{offerIdea}}

{{portfolioLine}}

Open to seeing a sample?`,
    follow1: `Hi {{firstName}},

Quick follow-up. The free sample offer still stands, and it only takes one video you've already recorded.

Want to try it?`,
    follow2: `Hi {{firstName}},

Last email from me. If you ever want your videos edited so you can just record and post, I'm here.

All the best.`
  },
  realEstate: {
    label: "Real estate agents",
    subject: "listing video idea",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I edit listing tours, agent intro videos and short Reels for real estate agents, so your listings get seen beyond the portals.

{{offerIdea}}

{{portfolioLine}}

Would that help with your next listing?`,
    follow1: `Hi {{firstName}},

Following up in case this got lost. Happy to edit one listing video as a free sample so you can judge the quality.

Want to try it on your next one?`,
    follow2: `Hi {{firstName}},

Last note from me. If you ever need listing videos turned around quickly, just reply here.

Good luck with your listings.`
  },
  saas: {
    label: "SaaS, tech & motion",
    subject: "{{leadName}} demo video idea",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I make product demos, feature launch videos and animated explainers for software teams, the kind that make a product click in 60 seconds.

{{offerIdea}}

{{portfolioLine}}

Worth a quick chat?`,
    follow1: `Hi {{firstName}},

Bumping this in case it's useful for your next launch. Happy to storyboard a short demo for {{leadName}} first so you can see the idea before committing.

Interested?`,
    follow2: `Hi {{firstName}},

I'll stop here. If you ever need a demo or launch video, reply to this email and I'll get back to you.

Best of luck with {{leadName}}.`
  },
  local: {
    label: "Local businesses",
    subject: "video idea for {{leadName}}",
    body: `Hi {{firstName}},

{{personalLine}}

I'm {{myName}}. I edit short videos for local businesses: Reels, offers, behind the scenes, and customer stories that bring in nearby customers.

{{offerIdea}}

{{portfolioLine}}

Would you be open to that?`,
    follow1: `Hi {{firstName}},

Just following up. The free sample video offer for {{leadName}} still stands.

Want me to make one?`,
    follow2: `Hi {{firstName}},

Last note from me. If you ever want help with video for {{leadName}}, just reply here.

All the best.`
  }
};

/* ---------------- Storage helpers ---------------- */

function loadJson(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value === null ? fallback : value;
  } catch (error) {
    return fallback;
  }
}

function saveQueue() {
  localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(outreachQueue));
}

function getDoNotContact() {
  return loadJson(DNC_STORAGE_KEY, []);
}

function isDoNotContact(email) {
  const address = String(email || "").toLowerCase().trim();
  const domain = "@" + (address.split("@")[1] || "");
  return getDoNotContact().some(function(entry) {
    const value = String(entry).toLowerCase().trim();
    return value && (value === address || (value.startsWith("@") && value === domain));
  });
}

function addToDoNotContact(emails) {
  const list = getDoNotContact();
  emails.forEach(function(email) {
    const value = String(email || "").toLowerCase().trim();
    if (value && !list.includes(value)) list.push(value);
  });
  localStorage.setItem(DNC_STORAGE_KEY, JSON.stringify(list));
  document.getElementById("campDoNotContact").value = list.join("\n");
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
}

/* ---------------- Lead picker ---------------- */

function getCampaignCandidates() {
  const niche = document.getElementById("campNiche").value;
  const minTemp = document.getElementById("campMinTemp").value;
  const source = document.getElementById("campSource").value;
  const onlyNew = document.getElementById("campOnlyNew").checked;
  const queuedLeadIds = new Set(outreachQueue.filter(function(item) { return item.state !== "draft"; }).map(function(item) { return item.leadId; }));

  return leads.map(getScoredLead).filter(function(lead) {
    if (!isValidEmail(lead.email)) return false;
    if (isDoNotContact(lead.email)) return false;
    if (niche && lead.niche !== niche) return false;
    if (source && (lead.source || "Manual") !== source) return false;
    if ((TEMPERATURE_RANK[lead.temperature] || 0) < (TEMPERATURE_RANK[minTemp] || 0)) return false;
    if (onlyNew && (!["New", "Checked"].includes(lead.status) || queuedLeadIds.has(lead.id))) return false;
    return true;
  }).sort(function(a, b) {
    return Number(b.score || 0) - Number(a.score || 0);
  });
}

function refreshNicheFilter() {
  const select = document.getElementById("campNiche");
  const current = select.value;
  const niches = unique(leads.map(function(lead) { return lead.niche; })).sort();
  select.innerHTML = '<option value="">All niches</option>' + niches.map(function(niche) {
    return `<option value="${escapeHtml(niche)}">${escapeHtml(niche)}</option>`;
  }).join("");
  if (niches.includes(current)) select.value = current;
}

function renderCampaignLeads() {
  const body = document.getElementById("campLeadBody");
  const candidates = getCampaignCandidates();
  const candidateIds = new Set(candidates.map(function(lead) { return lead.id; }));
  Array.from(campaignSelection).forEach(function(id) {
    if (!candidateIds.has(id)) campaignSelection.delete(id);
  });

  if (!candidates.length) {
    body.innerHTML = '<tr><td colspan="6" class="empty-state">No leads with an email match these filters. Save leads with emails from the YouTube Finder or the extension first.</td></tr>';
  } else {
    body.innerHTML = candidates.map(function(lead) {
      return `
        <tr>
          <td><input type="checkbox" class="camp-lead-check" data-id="${escapeHtml(lead.id)}" ${campaignSelection.has(lead.id) ? "checked" : ""} aria-label="Select ${escapeHtml(lead.name)}" /></td>
          <td>${escapeHtml(lead.name)}<div class="muted-small">${escapeHtml(lead.source || "Manual")}</div></td>
          <td>${escapeHtml(lead.email)}</td>
          <td>${escapeHtml(lead.niche)}</td>
          <td><span class="score-pill">${escapeHtml(lead.score)}</span> <span class="${getTemperatureClass(lead.temperature)}">${escapeHtml(lead.temperature)}</span></td>
          <td>${escapeHtml(lead.status)}</td>
        </tr>`;
    }).join("");
  }
  setText("campLeadCount", `${campaignSelection.size} selected of ${candidates.length} leads with email`);
  renderTemplatePreview();
}

function selectTopCandidates() {
  const count = Math.max(1, Number(document.getElementById("campSelectTop").value) || 15);
  campaignSelection.clear();
  getCampaignCandidates().slice(0, count).forEach(function(lead) { campaignSelection.add(lead.id); });
  renderCampaignLeads();
}

/* ---------------- Templates ---------------- */

function populateTemplateSets() {
  const select = document.getElementById("campTemplateSet");
  select.innerHTML = Object.keys(TEMPLATE_SETS).map(function(key) {
    return `<option value="${key}">${escapeHtml(TEMPLATE_SETS[key].label)}</option>`;
  }).join("");

  const saved = loadJson(TEMPLATE_STORAGE_KEY, null);
  if (saved && saved.set && TEMPLATE_SETS[saved.set]) {
    select.value = saved.set;
    document.getElementById("campSubject").value = saved.subject || "";
    document.getElementById("campBody").value = saved.body || "";
    document.getElementById("campFollow1").value = saved.follow1 || "";
    document.getElementById("campFollow2").value = saved.follow2 || "";
    if (saved.followDays) document.getElementById("campFollowDays").value = saved.followDays;
  } else {
    applyTemplateSet("youtube");
  }

  select.addEventListener("change", function() {
    if (confirm("Replace the current subject and emails with this template?")) {
      applyTemplateSet(select.value);
    }
  });
}

function applyTemplateSet(key) {
  const set = TEMPLATE_SETS[key] || TEMPLATE_SETS.youtube;
  document.getElementById("campTemplateSet").value = key;
  document.getElementById("campSubject").value = set.subject;
  document.getElementById("campBody").value = set.body;
  document.getElementById("campFollow1").value = set.follow1;
  document.getElementById("campFollow2").value = set.follow2;
  saveTemplate();
  renderTemplatePreview();
}

function saveTemplate() {
  localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify({
    set: document.getElementById("campTemplateSet").value,
    subject: document.getElementById("campSubject").value,
    body: document.getElementById("campBody").value,
    follow1: document.getElementById("campFollow1").value,
    follow2: document.getElementById("campFollow2").value,
    followDays: document.getElementById("campFollowDays").value
  }));
}

/* ---------------- Per-lead personalization ---------------- */

function cleanLeadName(name) {
  // "Maya Homes (@mayahomes)" -> "Maya Homes"; "u/podguy (r/forhire)" -> "u/podguy"
  return String(name || "").replace(/\s*\((@|r\/)[^)]*\)\s*$/, "").trim() || String(name || "");
}

function getFirstName(lead) {
  const contact = String(lead.contact || "").trim();
  if (contact) return contact.split(/\s+/)[0];
  return "there";
}

function nicheForSentence(lead) {
  const niche = String(lead.niche || "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  if (!niche || /capture|hiring post/i.test(niche)) return "";
  return niche.toLowerCase();
}

function buildObservation(lead) {
  const seconds = Number(lead.latestVideoSeconds || 0);
  const niche = nicheForSentence(lead);

  if (lead.source === "YouTube" && seconds) {
    if (seconds >= 1200) return "long episodes like this usually hide 5 to 10 moments that would work as Shorts or Reels on their own.";
    if (seconds >= 240) return "tightening the first 30 seconds of a video like this is usually the quickest way to keep more viewers to the end.";
    return "short-form like this lives or dies on the first second, and a consistent edit style is what makes people binge the rest of a channel.";
  }
  if (lead.postingFrequency === "Monthly") {
    return "posting more often is usually the fastest way to grow at this stage, and editing is what slows most people down.";
  }
  if (/real estate|realtor|mortgage/.test(niche)) return "listing tours and short agent intros tend to reach far more people on Reels than photos do.";
  if (/podcast/.test(niche)) return "most podcasts grow fastest through short clips now, but cutting them takes hours every week.";
  if (/saas|startup|software|tech/.test(niche)) return "a clear 60-second demo usually does more for sign-ups than another page of copy.";
  if (/coach|brand|expert|educator|finance|health/.test(niche)) return "short talking-head clips are one of the most reliable ways to build trust with people who haven't met you yet.";
  return "consistent short-form video is one of the cheapest ways to get in front of new people right now.";
}

function buildOfferIdea(lead) {
  const seconds = Number(lead.latestVideoSeconds || 0);
  const niche = nicheForSentence(lead);
  if (lead.source === "YouTube" && seconds >= 1200) return "I could turn your latest video into 3 short clips with captions, ready to post, as a free sample.";
  if (lead.source === "YouTube" && seconds >= 240) return "I could re-edit the first minute of your latest video as a free sample, so you can compare it with the original.";
  if (lead.source === "YouTube") return "I could edit 2 or 3 Shorts from your raw footage in your style as a free sample.";
  if (/podcast/.test(niche)) return "I could cut 3 clips from your latest episode as a free sample.";
  if (/real estate|realtor/.test(niche)) return "I could edit one listing video or Reel from your footage as a free sample.";
  if (/saas|startup|software|tech/.test(niche)) return "I could put together a short demo storyboard for your product as a free sample.";
  return "I could edit one short video from footage you already have, as a free sample.";
}

function buildDefaultPersonalLine(lead) {
  const niche = nicheForSentence(lead);
  if (lead.source === "YouTube" && lead.latestVideoTitle) {
    return `I came across "${lead.latestVideoTitle}" while looking at ${niche ? niche + " on YouTube" : "smaller YouTube channels"}, and ${buildObservation(lead)}`;
  }
  if (lead.source === "Instagram" && lead.instagram) {
    return `I came across your Instagram (@${String(lead.instagram).replace(/^@/, "")}) while looking at ${niche || "creators in your space"}, and ${buildObservation(lead)}`;
  }
  if (lead.source === "LinkedIn") {
    return `I came across your LinkedIn profile${lead.headline ? ` (${lead.headline.slice(0, 80)})` : ""}, and ${buildObservation(lead)}`;
  }
  if (lead.source === "Reddit") {
    return `I saw your post about needing an editor (${String(lead.notes || "").slice(0, 90)}).`;
  }
  return `I came across ${cleanLeadName(lead.name)}${niche ? ` while looking at ${niche}` : ""}, and ${buildObservation(lead)}`;
}

function buildTokens(lead, aiResult, settings, includePortfolio) {
  const portfolioLine = includePortfolio && settings.portfolio
    ? `You can see some of my recent work here: ${settings.portfolio}`
    : "Happy to send a few examples of similar edits if you'd like.";
  return {
    firstName: (aiResult && aiResult.firstName) || getFirstName(lead),
    leadName: cleanLeadName(lead.name),
    niche: nicheForSentence(lead) || "independent",
    latestVideo: lead.latestVideoTitle || "your latest video",
    observation: buildObservation(lead),
    offerIdea: buildOfferIdea(lead),
    personalLine: (aiResult && aiResult.personalLine) || buildDefaultPersonalLine(lead),
    myName: settings.myName || "[your name]",
    myService: settings.myService || "video editing",
    portfolioLine: portfolioLine,
    signature: settings.signature || settings.myName || ""
  };
}

function fillTemplate(template, tokens) {
  return String(template || "").replace(/\{\{\s*(\w+)\s*\}\}/g, function(whole, name) {
    return Object.prototype.hasOwnProperty.call(tokens, name) ? tokens[name] : whole;
  }).replace(/\n{3,}/g, "\n\n").trim();
}

function buildFooter(settings) {
  const lines = ["--", settings.signature || settings.myName || ""];
  if (settings.address) lines.push(settings.address);
  lines.push('Not relevant for you? Just reply "stop" and I won\'t email you again.');
  return lines.filter(Boolean).join("\n");
}

/* ---------------- AI personalization (Anthropic SDK) ---------------- */

let anthropicClientPromise = null;

function getAnthropicClient(apiKey) {
  if (!anthropicClientPromise) {
    anthropicClientPromise = import(ANTHROPIC_SDK_URL).then(function(module) {
      const Anthropic = module.default;
      // The key belongs to the user and stays in their own browser.
      return new Anthropic({ apiKey: apiKey, dangerouslyAllowBrowser: true });
    }).catch(function(error) {
      anthropicClientPromise = null;
      throw new Error(`Could not load the Anthropic SDK (${error.message}).`);
    });
  }
  return anthropicClientPromise;
}

const AI_SYSTEM_PROMPT = `You write the opening of a cold email from a freelance video editor to a small creator or business.
You get facts about the recipient. Write:
- personalLine: one or two sentences, at most 45 words, that reference something specific from the facts (a video title, what they post, their niche, their headline) and connect it to why editing could help them.
- subject: a lowercase subject line of 2 to 6 words that sounds like a person wrote it. No clickbait, no emojis, no exclamation marks.
- firstName: the recipient's first name if the facts clearly state it (for example "I'm Sarah" in a description, or a person's name on LinkedIn). Otherwise an empty string. Never guess from a channel or brand name.

Rules:
- Use only the facts given. Never invent numbers, results, compliments about specific moments, or claim the sender watched or listened to anything.
- Say "I came across" rather than "I watched" or "I loved".
- Plain, warm, direct. No hype words (amazing, incredible, game-changer), no flattery, no em dashes.
- The personalLine must read naturally right after "Hi <name>," and before the sender introduces themselves.`;

const AI_OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    firstName: { type: "string" },
    subject: { type: "string" },
    personalLine: { type: "string" }
  },
  required: ["firstName", "subject", "personalLine"],
  additionalProperties: false
};

function describeLeadForAi(lead) {
  const facts = {
    name: lead.name,
    source: lead.source || "Manual",
    niche: lead.niche,
    country: lead.city,
    knownContactName: lead.contact || "",
    subscribers: lead.subscribers,
    followers: lead.followers,
    totalVideos: lead.videoCount,
    latestVideoTitle: lead.latestVideoTitle,
    latestVideoLengthMinutes: lead.latestVideoSeconds ? Math.round(Number(lead.latestVideoSeconds) / 60) : "",
    latestVideoViews: lead.latestVideoViews,
    postingFrequency: lead.postingFrequency,
    linkedinHeadline: lead.headline,
    descriptionOrBio: String(lead.bio || "").slice(0, 700),
    notes: String(lead.notes || "").slice(0, 300)
  };
  Object.keys(facts).forEach(function(key) {
    if (facts[key] === undefined || facts[key] === null || facts[key] === "") delete facts[key];
  });
  return JSON.stringify(facts, null, 2);
}

async function personalizeWithAi(lead, settings) {
  const client = await getAnthropicClient(settings.anthropicKey);
  const model = settings.aiModel || "claude-opus-5-5";
  const params = {
    model: model,
    max_tokens: 16000,
    system: AI_SYSTEM_PROMPT,
    messages: [{
      role: "user",
      content: `Recipient facts:\n${describeLeadForAi(lead)}\n\nSender offers: ${settings.myService || "video editing"}.`
    }],
    output_config: {
      effort: "medium",
      format: { type: "json_schema", schema: AI_OUTPUT_SCHEMA }
    }
  };

  // Opus 5.5 and Sonnet 5.5 can route a declined request to a fallback model server-side.
  const response = model === "claude-haiku-5-5"
    ? await client.messages.create(params)
    : await client.beta.messages.create({ ...params, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" });

  if (response.stop_reason === "refusal") {
    return null;
  }
  const textBlock = (response.content || []).find(function(block) { return block.type === "text"; });
  if (!textBlock) return null;

  const parsed = JSON.parse(textBlock.text);
  return {
    firstName: String(parsed.firstName || "").trim().split(/\s+/)[0] || "",
    subject: String(parsed.subject || "").trim().slice(0, 80),
    personalLine: String(parsed.personalLine || "").trim()
  };
}

function describeAiError(error) {
  const status = error && error.status;
  if (status === 401) return "the Anthropic key was rejected (check it in Setup)";
  if (status === 429) return "rate limited by Anthropic, try fewer leads at once";
  if (status === 400 && /credit|billing/i.test(error.message || "")) return "your Anthropic account needs credit";
  return (error && error.message) || "unknown error";
}

/* ---------------- Generate drafts ---------------- */

async function generateCampaignDrafts() {
  const settings = getSettings();
  const selectedLeads = leads.filter(function(lead) { return campaignSelection.has(lead.id); }).map(getScoredLead);

  if (!selectedLeads.length) {
    setText("campGenerateStatus", "Select at least one lead in step A.");
    return;
  }
  if (!settings.myName) {
    setText("campGenerateStatus", "Add your name, what you offer and your city in Setup first (step 1). It's a one-time step.");
    goToSection("setupDetails");
    return;
  }

  const useAi = document.getElementById("campUseAi").checked;
  if (useAi && !settings.anthropicKey) {
    setText("campGenerateStatus", "Add your Anthropic API key in Setup (step 5), or untick the AI option.");
    return;
  }

  saveTemplate();
  const includePortfolio = document.getElementById("campIncludePortfolio").checked;
  const subjectTemplate = document.getElementById("campSubject").value;
  const bodyTemplate = document.getElementById("campBody").value;
  const follow1Template = document.getElementById("campFollow1").value;
  const follow2Template = document.getElementById("campFollow2").value;
  const followDays = document.getElementById("campFollowDays").value.split(",").map(Number);
  const footer = buildFooter(settings);
  const generateBtn = document.getElementById("campGenerateBtn");
  generateBtn.disabled = true;

  const existingDraftLeadIds = new Set(outreachQueue.map(function(item) { return item.leadId; }));
  let created = 0;
  let aiFailures = 0;
  let lastAiError = "";
  const pending = selectedLeads.filter(function(lead) {
    return !existingDraftLeadIds.has(lead.id) && !isDoNotContact(lead.email);
  });

  // Small worker pool so AI personalization of 50 leads stays quick but polite.
  const concurrency = useAi ? 3 : pending.length || 1;
  let cursor = 0;

  async function worker() {
    while (cursor < pending.length) {
      const lead = pending[cursor];
      cursor += 1;
      let aiResult = null;
      if (useAi) {
        try {
          aiResult = await personalizeWithAi(lead, settings);
        } catch (error) {
          aiFailures += 1;
          lastAiError = describeAiError(error);
        }
      }
      const tokens = buildTokens(lead, aiResult, settings, includePortfolio);
      outreachQueue.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        leadId: lead.id,
        to: String(lead.email).trim().toLowerCase(),
        leadName: lead.name,
        subject: (aiResult && aiResult.subject) || fillTemplate(subjectTemplate, tokens),
        body: `${fillTemplate(bodyTemplate, tokens)}\n\n${footer}`,
        follow1: followDays[0] && follow1Template.trim() ? `${fillTemplate(follow1Template, tokens)}\n\n${footer}` : "",
        follow2: followDays[1] && follow2Template.trim() ? `${fillTemplate(follow2Template, tokens)}\n\n${footer}` : "",
        follow1Days: followDays[0] || 0,
        follow2Days: followDays[1] || 0,
        approved: true,
        aiPersonalized: Boolean(aiResult),
        state: "draft",
        createdAt: new Date().toISOString()
      });
      created += 1;
      setText("campGenerateStatus", `Writing emails... ${created} of ${pending.length}`);
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
  } finally {
    generateBtn.disabled = false;
  }

  saveQueue();
  renderQueue();
  const skipped = selectedLeads.length - pending.length;
  const aiNote = useAi && aiFailures ? ` AI personalization failed for ${aiFailures} (${lastAiError}); those use the template line.` : "";
  setText("campGenerateStatus", `Created ${created} draft${created === 1 ? "" : "s"}${skipped ? `, skipped ${skipped} already drafted or on Do Not Contact` : ""}.${aiNote} Review them below.`);
  document.getElementById("campQueueList").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------------- Queue review ---------------- */

const STATE_LABELS = {
  draft: ["Draft", "state-pill"],
  queued: ["Queued in Gmail", "state-pill state-ready"],
  sent: ["Sent", "state-pill state-sent"],
  followup1: ["Follow-up 1 sent", "state-pill state-sent"],
  followup2: ["Follow-up 2 sent", "state-pill state-sent"],
  done: ["Sequence finished", "state-pill state-sent"],
  replied: ["Replied", "state-pill state-replied"],
  stopped: ["Opted out", "state-pill state-error"],
  bounced: ["Bounced", "state-pill state-error"],
  skipped: ["Skipped by sender", "state-pill state-error"],
  error: ["Error", "state-pill state-error"]
};

function renderQueue() {
  const list = document.getElementById("campQueueList");
  if (!outreachQueue.length) {
    list.innerHTML = '<div class="empty-state">No drafts yet. Select leads and click Generate Emails.</div>';
    return;
  }

  const counts = {};
  outreachQueue.forEach(function(item) { counts[item.state] = (counts[item.state] || 0) + 1; });
  const summary = Object.keys(counts).map(function(state) { return `${(STATE_LABELS[state] || [state])[0]}: ${counts[state]}`; }).join(" · ");

  list.innerHTML = `<div class="muted-small">${escapeHtml(summary)}</div>` + outreachQueue.map(function(item) {
    const label = STATE_LABELS[item.state] || [item.state, "state-pill"];
    const editable = item.state === "draft";
    const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(item.to)}&su=${encodeURIComponent(item.subject)}&body=${encodeURIComponent(item.body)}`;
    return `
      <div class="queue-item" data-id="${escapeHtml(item.id)}">
        <div class="queue-item-header">
          <div>
            ${editable ? `<label class="inline-check"><input type="checkbox" class="queue-approve" ${item.approved ? "checked" : ""} /> Approve</label>` : ""}
            <strong style="margin-left: 6px;">${escapeHtml(item.leadName)}</strong>
            <span class="muted-small">&lt;${escapeHtml(item.to)}&gt;${item.aiPersonalized ? " · AI personalized" : ""}</span>
          </div>
          <div>
            <span class="${label[1]}">${escapeHtml(label[0])}</span>
            ${item.note ? `<span class="muted-small"> ${escapeHtml(item.note)}</span>` : ""}
          </div>
        </div>
        <input class="queue-subject" type="text" value="${escapeHtml(item.subject)}" ${editable ? "" : "readonly"} aria-label="Subject" />
        <textarea class="queue-body" ${editable ? "" : "readonly"} aria-label="Email body">${escapeHtml(item.body)}</textarea>
        <details class="setup-guide">
          <summary>Follow-ups${item.follow1Days ? ` (day ${item.follow1Days}${item.follow2Days ? ` and day ${item.follow2Days}` : ""})` : " (none)"}</summary>
          <label>Follow-up 1</label>
          <textarea class="queue-follow1" ${editable ? "" : "readonly"}>${escapeHtml(item.follow1)}</textarea>
          <label>Follow-up 2</label>
          <textarea class="queue-follow2" ${editable ? "" : "readonly"}>${escapeHtml(item.follow2)}</textarea>
        </details>
        <div class="button-row">
          <a class="chip queue-open-gmail" href="${escapeHtml(gmailUrl)}" target="_blank" rel="noopener noreferrer">Open in Gmail</a>
          ${editable ? '<button class="secondary small-button queue-mark-sent" type="button">Mark as sent</button>' : ""}
          ${editable ? '<button class="danger small-button queue-remove" type="button">Remove</button>' : ""}
        </div>
      </div>`;
  }).join("");
}

function updateQueueItemFromInput(event) {
  const card = event.target.closest(".queue-item");
  if (!card) return;
  const item = outreachQueue.find(function(entry) { return entry.id === card.dataset.id; });
  if (!item || item.state !== "draft") return;

  if (event.target.classList.contains("queue-approve")) item.approved = event.target.checked;
  if (event.target.classList.contains("queue-subject")) item.subject = event.target.value;
  if (event.target.classList.contains("queue-body")) item.body = event.target.value;
  if (event.target.classList.contains("queue-follow1")) item.follow1 = event.target.value;
  if (event.target.classList.contains("queue-follow2")) item.follow2 = event.target.value;
  saveQueue();
}

function markDraftSentByHand(id) {
  const item = outreachQueue.find(function(entry) { return entry.id === id; });
  if (!item || item.state !== "draft") return;
  item.state = "sent";
  item.note = "sent by you from Gmail (follow-ups are up to you)";
  item.sentAt = new Date().toISOString();
  const lead = leads.find(function(entry) { return entry.id === item.leadId; });
  if (lead && ["New", "Checked", "Queued"].includes(lead.status)) {
    lead.status = "Contacted";
    saveLeads();
    renderLeads();
  }
  saveQueue();
  renderQueue();
  renderCampaignLeads();
}

/* ---------------- Live preview ---------------- */

const PREVIEW_SAMPLE_LEAD = {
  name: "Sarah Talks Business",
  contact: "Sarah",
  niche: "Podcasts",
  source: "YouTube",
  latestVideoTitle: "Episode 12: Building a podcast brand",
  latestVideoSeconds: 2900
};

function renderTemplatePreview() {
  const settings = getSettings();
  const selected = leads.find(function(lead) { return campaignSelection.has(lead.id); });
  const lead = selected ? getScoredLead(selected) : PREVIEW_SAMPLE_LEAD;
  const tokens = buildTokens(lead, null, settings, document.getElementById("campIncludePortfolio").checked);
  setText("campPreviewFor", selected
    ? `for ${cleanLeadName(selected.name)}, the first selected lead`
    : "for a sample lead. Select leads in step A to preview a real one.");
  setText("campPreviewSubject", `Subject: ${fillTemplate(document.getElementById("campSubject").value, tokens)}`);
  const missing = !settings.myName ? "\n\n(Add your name in Setup so it appears here instead of [your name].)" : "";
  setText("campPreviewBody", `${fillTemplate(document.getElementById("campBody").value, tokens)}\n\n${buildFooter(settings)}${missing}`);
}

/* ---------------- Gmail sender actions ---------------- */

async function queueApprovedEmails() {
  const settings = getSettings();
  const approved = outreachQueue.filter(function(item) { return item.state === "draft" && item.approved; });
  if (!approved.length) {
    setText("campQueueStatus", "No approved emails waiting. Write emails in step B first.");
    return;
  }
  if (!settings.scriptUrl) {
    setText("campQueueStatus", "Automatic sending isn't connected yet. Either connect it once in Setup (step 3, free), or use Open in Gmail on each email below.");
    return;
  }
  if (!settings.address) {
    if (!confirm("You have not added your city and country in Setup. US anti-spam law requires a postal address in sales emails. Send anyway?")) {
      return;
    }
  }
  const missingOptOut = approved.filter(function(item) { return !/reply\s+"?stop"?|unsubscribe/i.test(item.body); });
  if (missingOptOut.length) {
    setText("campQueueStatus", `${missingOptOut.length} draft(s) no longer contain the opt-out line ("reply stop"). Put it back before queueing.`);
    return;
  }
  if (!confirm(`Queue ${approved.length} email${approved.length === 1 ? "" : "s"} in your Gmail sender? They will go out at your daily limit, with follow-ups if there is no reply.`)) {
    return;
  }

  setText("campQueueStatus", "Sending drafts to your Gmail sender...");
  try {
    const data = await callGmailSender("queue", {
      items: approved.map(function(item) {
        return {
          id: item.id,
          leadId: item.leadId,
          to: item.to,
          leadName: item.leadName,
          subject: item.subject,
          body: item.body,
          follow1: item.follow1,
          follow2: item.follow2,
          follow1Days: item.follow1Days,
          follow2Days: item.follow2Days
        };
      }),
      doNotContact: getDoNotContact()
    });

    const skipped = new Map((data.skipped || []).map(function(entry) { return [entry.id, entry.reason]; }));
    approved.forEach(function(item) {
      if (skipped.has(item.id)) {
        item.state = "skipped";
        item.note = skipped.get(item.id);
      } else {
        item.state = "queued";
        item.queuedAt = new Date().toISOString();
        const lead = leads.find(function(entry) { return entry.id === item.leadId; });
        if (lead) lead.status = "Queued";
      }
    });
    saveQueue();
    saveLeads();
    renderLeads();
    renderQueue();
    setText("campQueueStatus", `Queued ${data.added} email${data.added === 1 ? "" : "s"}${skipped.size ? `, ${skipped.size} skipped by the sender (already contacted or opted out)` : ""}. Today's limit: ${data.dailyLimit}. Use Sync to see progress.`);
  } catch (error) {
    setText("campQueueStatus", `Could not queue: ${error.message}`);
  }
}

async function syncSenderStatus() {
  setText("campQueueStatus", "Checking your Gmail sender...");
  try {
    const data = await callGmailSender("status");
    const byId = new Map((data.items || []).map(function(entry) { return [entry.id, entry]; }));
    const optedOut = [];
    let changed = 0;

    outreachQueue.forEach(function(item) {
      const remote = byId.get(item.id);
      if (!remote || remote.state === item.state) return;
      item.state = remote.state;
      item.note = remote.note || "";
      item.lastSentAt = remote.lastSentAt || item.lastSentAt;
      changed += 1;

      const lead = leads.find(function(entry) { return entry.id === item.leadId; });
      if (!lead) return;
      if (["sent", "followup1", "followup2", "done"].includes(remote.state) && ["New", "Checked", "Queued"].includes(lead.status)) lead.status = "Contacted";
      if (remote.state === "replied" && !["Won"].includes(lead.status)) lead.status = "Replied";
      if (remote.state === "stopped") {
        lead.status = "Not Fit";
        optedOut.push(item.to);
      }
      if (remote.state === "bounced") lead.status = "Not Fit";
    });

    if (optedOut.length) addToDoNotContact(optedOut);
    if (Array.isArray(data.doNotContact) && data.doNotContact.length) addToDoNotContact(data.doNotContact);

    saveQueue();
    saveLeads();
    renderLeads();
    renderQueue();
    setText("campQueueStatus", `Synced. ${changed} update${changed === 1 ? "" : "s"}. Sent today: ${data.sentToday} of ${data.dailyLimit}. Waiting in queue: ${data.queued}.`);
  } catch (error) {
    setText("campQueueStatus", `Could not sync: ${error.message}`);
  }
}

function exportQueueCsv() {
  if (!outreachQueue.length) {
    alert("No drafts to export.");
    return;
  }
  const headers = ["To", "Lead", "Subject", "Body", "Follow-up 1", "Follow-up 1 Day", "Follow-up 2", "Follow-up 2 Day", "State"];
  const rows = outreachQueue.map(function(item) {
    return [item.to, item.leadName, item.subject, item.body, item.follow1, item.follow1Days, item.follow2, item.follow2Days, item.state].map(escapeCsvValue).join(",");
  });
  const blob = new Blob([[headers.map(escapeCsvValue).join(",")].concat(rows).join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `outreach-queue-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function clearUnsentDrafts() {
  const drafts = outreachQueue.filter(function(item) { return item.state === "draft" || item.state === "skipped"; }).length;
  if (!drafts) {
    setText("campQueueStatus", "No unsent drafts to clear.");
    return;
  }
  if (!confirm(`Delete ${drafts} unsent draft${drafts === 1 ? "" : "s"}? Queued and sent emails are kept for tracking.`)) return;
  outreachQueue = outreachQueue.filter(function(item) { return item.state !== "draft" && item.state !== "skipped"; });
  saveQueue();
  renderQueue();
  renderCampaignLeads();
}

function saveDoNotContactFromForm() {
  const list = unique(document.getElementById("campDoNotContact").value
    .split(/[\n,]+/)
    .map(function(value) { return value.trim().toLowerCase(); }));
  localStorage.setItem(DNC_STORAGE_KEY, JSON.stringify(list));
  setText("campQueueStatus", `Do Not Contact list saved (${list.length} entr${list.length === 1 ? "y" : "ies"}). It is sent to the Gmail sender with your next queue.`);
  renderCampaignLeads();
}

/* ---------------- Wiring ---------------- */

["campNiche", "campMinTemp", "campSource", "campOnlyNew"].forEach(function(id) {
  document.getElementById(id).addEventListener("change", renderCampaignLeads);
});
document.getElementById("campLeadBody").addEventListener("change", function(event) {
  if (!event.target.classList.contains("camp-lead-check")) return;
  if (event.target.checked) campaignSelection.add(event.target.dataset.id);
  else campaignSelection.delete(event.target.dataset.id);
  setText("campLeadCount", `${campaignSelection.size} selected of ${getCampaignCandidates().length} leads with email`);
});
document.getElementById("campCheckAll").addEventListener("change", function(event) {
  getCampaignCandidates().forEach(function(lead) {
    if (event.target.checked) campaignSelection.add(lead.id);
    else campaignSelection.delete(lead.id);
  });
  renderCampaignLeads();
});
document.getElementById("campSelectTopBtn").addEventListener("click", selectTopCandidates);
document.getElementById("campClearSelBtn").addEventListener("click", function() {
  campaignSelection.clear();
  document.getElementById("campCheckAll").checked = false;
  renderCampaignLeads();
});
["campSubject", "campBody", "campFollow1", "campFollow2", "campFollowDays"].forEach(function(id) {
  document.getElementById(id).addEventListener("change", saveTemplate);
  document.getElementById(id).addEventListener("input", renderTemplatePreview);
});
document.getElementById("campIncludePortfolio").addEventListener("change", renderTemplatePreview);
document.getElementById("campTemplateSet").addEventListener("change", renderTemplatePreview);
document.addEventListener("velh:settings-changed", renderTemplatePreview);
document.getElementById("campResetTemplateBtn").addEventListener("click", function() {
  applyTemplateSet(document.getElementById("campTemplateSet").value);
});
document.getElementById("campGenerateBtn").addEventListener("click", generateCampaignDrafts);
document.getElementById("campQueueList").addEventListener("input", updateQueueItemFromInput);
document.getElementById("campQueueList").addEventListener("change", updateQueueItemFromInput);
document.getElementById("campQueueList").addEventListener("click", function(event) {
  if (event.target.classList.contains("queue-mark-sent")) {
    markDraftSentByHand(event.target.closest(".queue-item").dataset.id);
    return;
  }
  if (!event.target.classList.contains("queue-remove")) return;
  const card = event.target.closest(".queue-item");
  outreachQueue = outreachQueue.filter(function(item) { return item.id !== card.dataset.id; });
  saveQueue();
  renderQueue();
  renderCampaignLeads();
});
document.getElementById("campQueueBtn").addEventListener("click", queueApprovedEmails);
document.getElementById("campSyncBtn").addEventListener("click", syncSenderStatus);
document.getElementById("campExportCsvBtn").addEventListener("click", exportQueueCsv);
document.getElementById("campClearQueueBtn").addEventListener("click", clearUnsentDrafts);
document.getElementById("campSaveDncBtn").addEventListener("click", saveDoNotContactFromForm);
document.addEventListener("velh:leads-changed", function() {
  refreshNicheFilter();
  renderCampaignLeads();
});

document.getElementById("campDoNotContact").value = getDoNotContact().join("\n");
populateTemplateSets();
refreshNicheFilter();
renderCampaignLeads();
renderQueue();
renderTemplatePreview();
