/*
 * YouTube Lead Finder: uses the official YouTube Data API v3.
 * search.list (100 units) finds recent videos for each keyword,
 * channels.list and videos.list (1 unit per 50 ids) add channel stats,
 * description contacts and the latest video's length and views.
 */

const YT_API = "https://www.googleapis.com/youtube/v3";
const YT_QUOTA_KEY = "videoEditingLeadHunter_ytQuota_v1";
const YT_DAILY_QUOTA = 10000;

const NICHE_PRESETS = [
  { group: "Podcasts & talking head", label: "Podcasts (video podcasts)", keywords: ["video podcast episode", "podcast full episode", "interview podcast", "podcast clips", "business podcast", "self improvement podcast"] },
  { group: "Podcasts & talking head", label: "Business & life coaches", keywords: ["business coach tips", "life coach advice", "mindset coaching", "coaching business", "high ticket coaching"] },
  { group: "Podcasts & talking head", label: "Advanced talking head / personal brand", keywords: ["personal brand tips", "founder story", "talking head video", "entrepreneur advice", "creator economy"] },
  { group: "Podcasts & talking head", label: "Finance & investing educators", keywords: ["personal finance tips", "investing for beginners", "stock market explained", "real estate investing tips", "side hustle ideas"] },
  { group: "Podcasts & talking head", label: "Health & wellness experts", keywords: ["nutrition tips", "doctor explains", "mental health tips", "holistic health", "physiotherapy exercises"] },
  { group: "Real estate & local business", label: "Real estate agents & realtors", keywords: ["realtor home tour", "house tour for sale", "real estate agent vlog", "moving to city guide", "luxury home tour"] },
  { group: "Real estate & local business", label: "Real estate investors & mortgage", keywords: ["mortgage broker explains", "first time home buyer tips", "airbnb host tips", "real estate wholesaling", "property investment"] },
  { group: "Real estate & local business", label: "Interior designers & architects", keywords: ["interior design tips", "home makeover reveal", "architect house design", "room transformation"] },
  { group: "Real estate & local business", label: "Gyms & fitness coaches", keywords: ["online fitness coach", "home workout routine", "personal trainer tips", "gym owner vlog", "fat loss transformation"] },
  { group: "Real estate & local business", label: "Clinics, dentists & med spas", keywords: ["dentist explains", "dermatologist reacts", "med spa treatment", "cosmetic clinic"] },
  { group: "Real estate & local business", label: "Restaurants, cafes & food", keywords: ["restaurant owner vlog", "cafe vlog", "home cooking recipe", "food truck", "baking recipe"] },
  { group: "SaaS, tech & motion", label: "SaaS founders & startups", keywords: ["saas founder", "building a startup", "indie hacker", "product demo walkthrough", "bootstrapped saas"] },
  { group: "SaaS, tech & motion", label: "SaaS animation & explainer videos", keywords: ["explainer video saas", "app tutorial walkthrough", "software tutorial", "no code tool tutorial", "ai tool review"] },
  { group: "SaaS, tech & motion", label: "Motion graphics & animation", keywords: ["motion graphics", "2d animation short", "after effects animation", "animated explainer", "3d animation short"] },
  { group: "SaaS, tech & motion", label: "Tech reviewers & gadgets", keywords: ["tech review", "unboxing review", "smartphone review", "pc build", "desk setup tour"] },
  { group: "SaaS, tech & motion", label: "Marketing & agency owners", keywords: ["digital marketing tips", "social media marketing", "agency owner vlog", "lead generation tips", "seo tips"] },
  { group: "Creative & lifestyle", label: "Cinematic videos & filmmakers", keywords: ["cinematic video", "cinematic vlog", "short film", "filmmaking tips", "b roll cinematic"] },
  { group: "Creative & lifestyle", label: "Travel vloggers", keywords: ["travel vlog", "solo travel", "travel guide", "van life", "backpacking vlog"] },
  { group: "Creative & lifestyle", label: "Wedding & event filmmakers", keywords: ["wedding film", "wedding highlight video", "wedding videographer", "event recap video"] },
  { group: "Creative & lifestyle", label: "Beauty, fashion & lifestyle", keywords: ["makeup tutorial", "skincare routine", "fashion haul", "day in my life vlog", "outfit ideas"] },
  { group: "Creative & lifestyle", label: "Music artists & producers", keywords: ["music producer", "beat making", "original song", "music video", "singer songwriter"] },
  { group: "Creative & lifestyle", label: "Gaming creators", keywords: ["gaming highlights", "gameplay commentary", "minecraft lets play", "fortnite montage", "indie game devlog"] },
  { group: "Education & faith", label: "Educators, tutors & course creators", keywords: ["online course creator", "study tips", "explained simply", "tutorial for beginners", "language learning"] },
  { group: "Education & faith", label: "Churches & faith creators", keywords: ["sunday sermon", "church service", "bible study", "christian podcast"] },
  { group: "Ecommerce", label: "Ecommerce & product brands", keywords: ["shopify store", "small business owner", "product launch", "dropshipping", "amazon fba"] },
  { group: "Ecommerce", label: "Automotive creators & dealers", keywords: ["car review", "car detailing", "car dealership", "car restoration"] },
  { group: "Custom", label: "Custom keywords only", keywords: [] }
];

const COUNTRY_OPTIONS = [
  { code: "", name: "Any country", lang: "" },
  { code: "US", name: "United States", lang: "en" },
  { code: "GB", name: "United Kingdom", lang: "en" },
  { code: "CA", name: "Canada", lang: "en" },
  { code: "AU", name: "Australia", lang: "en" },
  { code: "NZ", name: "New Zealand", lang: "en" },
  { code: "IE", name: "Ireland", lang: "en" },
  { code: "IN", name: "India", lang: "en" },
  { code: "AE", name: "United Arab Emirates", lang: "en" },
  { code: "SG", name: "Singapore", lang: "en" },
  { code: "ZA", name: "South Africa", lang: "en" },
  { code: "NG", name: "Nigeria", lang: "en" },
  { code: "PH", name: "Philippines", lang: "en" },
  { code: "DE", name: "Germany", lang: "de" },
  { code: "FR", name: "France", lang: "fr" },
  { code: "ES", name: "Spain", lang: "es" },
  { code: "IT", name: "Italy", lang: "it" },
  { code: "NL", name: "Netherlands", lang: "nl" },
  { code: "SE", name: "Sweden", lang: "sv" },
  { code: "BR", name: "Brazil", lang: "pt" },
  { code: "MX", name: "Mexico", lang: "es" }
];

const ytState = {
  running: false,
  stopRequested: false,
  results: []
};

/* ---------------- Quota tracking ---------------- */

function getPacificDate() {
  // YouTube quota resets at midnight Pacific time.
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

function getQuotaUsed() {
  try {
    const saved = JSON.parse(localStorage.getItem(YT_QUOTA_KEY) || "{}");
    return saved.date === getPacificDate() ? Number(saved.used || 0) : 0;
  } catch (error) {
    return 0;
  }
}

function addQuotaUsed(units) {
  const used = getQuotaUsed() + units;
  localStorage.setItem(YT_QUOTA_KEY, JSON.stringify({ date: getPacificDate(), used: used }));
  renderQuota();
}

function renderQuota() {
  const used = getQuotaUsed();
  setText("ytQuotaText", `YouTube quota used today (estimate): ${used.toLocaleString()} / ${YT_DAILY_QUOTA.toLocaleString()} units`);
  const bar = document.getElementById("ytQuotaBar");
  if (bar) {
    bar.style.width = `${Math.min(100, (used / YT_DAILY_QUOTA) * 100)}%`;
  }
}

/* ---------------- Form setup ---------------- */

function populateFinderForm() {
  const nicheSelect = document.getElementById("ytNiche");
  let currentGroup = null;
  let optgroup = null;
  NICHE_PRESETS.forEach(function(preset, index) {
    if (preset.group !== currentGroup) {
      currentGroup = preset.group;
      optgroup = document.createElement("optgroup");
      optgroup.label = preset.group;
      nicheSelect.appendChild(optgroup);
    }
    const option = document.createElement("option");
    option.value = String(index);
    option.textContent = preset.label;
    optgroup.appendChild(option);
  });

  const countrySelect = document.getElementById("ytCountry");
  COUNTRY_OPTIONS.forEach(function(country) {
    const option = document.createElement("option");
    option.value = country.code;
    option.textContent = country.name;
    countrySelect.appendChild(option);
  });
  countrySelect.value = "US";

  nicheSelect.addEventListener("change", fillKeywordsFromNiche);
  fillKeywordsFromNiche();
  renderQuota();
}

function fillKeywordsFromNiche() {
  const preset = NICHE_PRESETS[Number(document.getElementById("ytNiche").value)] || NICHE_PRESETS[0];
  document.getElementById("ytKeywords").value = preset.keywords.join(", ");
}

function readFinderOptions() {
  const preset = NICHE_PRESETS[Number(document.getElementById("ytNiche").value)] || NICHE_PRESETS[0];
  const countryCode = document.getElementById("ytCountry").value;
  const country = COUNTRY_OPTIONS.find(function(item) { return item.code === countryCode; }) || COUNTRY_OPTIONS[0];
  const keywords = document.getElementById("ytKeywords").value
    .split(",")
    .map(function(keyword) { return keyword.trim(); })
    .filter(Boolean);
  const maxSearches = Number(document.getElementById("ytMaxSearches").value) || 3;

  return {
    nicheLabel: preset.label === "Custom keywords only" ? (keywords[0] || "Custom") : preset.label,
    country: country,
    keywords: keywords.slice(0, maxSearches),
    videoType: document.getElementById("ytVideoType").value,
    subsMin: Number(document.getElementById("ytSubsMin").value) || 0,
    subsMax: Number(document.getElementById("ytSubsMax").value) || Infinity,
    activeDays: Number(document.getElementById("ytActiveDays").value) || 30,
    requireEmail: document.getElementById("ytRequireEmail").checked,
    requireInstagram: document.getElementById("ytRequireInstagram").checked,
    requireWhatsapp: document.getElementById("ytRequireWhatsapp").checked,
    requireAny: document.getElementById("ytRequireAny").checked,
    includeHidden: document.getElementById("ytIncludeHidden").checked
  };
}

/* ---------------- API calls ---------------- */

async function ytFetch(endpoint, params, units) {
  const settings = getSettings();
  const query = new URLSearchParams({ ...params, key: settings.youtubeKey });
  const response = await fetch(`${YT_API}/${endpoint}?${query.toString()}`);
  addQuotaUsed(units);
  const data = await response.json().catch(function() { return {}; });

  if (!response.ok) {
    const reason = data.error && data.error.errors && data.error.errors[0] && data.error.errors[0].reason;
    const message = (data.error && data.error.message) || `HTTP ${response.status}`;
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") {
      throw new Error("Your YouTube API quota for today is used up. It resets at midnight Pacific time.");
    }
    if (reason === "keyInvalid" || /API key not valid/i.test(message)) {
      throw new Error("Your YouTube API key is not valid. Check it in Settings.");
    }
    if (/referer|referrer/i.test(message)) {
      throw new Error("Your API key's website restriction blocks this page. Add this page's address to the key in Google Cloud.");
    }
    if (reason === "accessNotConfigured" || /has not been used|is disabled/i.test(message)) {
      throw new Error("YouTube Data API v3 is not enabled for your key's project. Enable it in Google Cloud, APIs & Services, Library.");
    }
    throw new Error(`YouTube API error: ${message}`);
  }
  return data;
}

function chunk(list, size) {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) {
    chunks.push(list.slice(i, i + size));
  }
  return chunks;
}

function parseIsoDuration(duration) {
  const match = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(String(duration || ""));
  if (!match) return 0;
  return (Number(match[1] || 0) * 86400) + (Number(match[2] || 0) * 3600) + (Number(match[3] || 0) * 60) + Number(match[4] || 0);
}

/* ---------------- Main search ---------------- */

async function runYoutubeFinder() {
  const settings = getSettings();
  if (!settings.youtubeKey) {
    setText("ytStatus", "Add your free YouTube API key in Settings first (section 9).");
    document.getElementById("settingsSection").scrollIntoView({ behavior: "smooth" });
    return;
  }

  const options = readFinderOptions();
  if (!options.keywords.length) {
    setText("ytStatus", "Add at least one search keyword.");
    return;
  }
  if (options.subsMin > options.subsMax) {
    setText("ytStatus", "Min subscribers is higher than max subscribers.");
    return;
  }

  const estimatedUnits = options.keywords.length * 102;
  if (getQuotaUsed() + estimatedUnits > YT_DAILY_QUOTA) {
    if (!confirm(`This search needs about ${estimatedUnits} units and you have about ${Math.max(0, YT_DAILY_QUOTA - getQuotaUsed())} left today. Try anyway?`)) {
      return;
    }
  }

  ytState.running = true;
  ytState.stopRequested = false;
  ytState.results = [];
  toggleFinderButtons(true);
  renderFinderResults();

  const publishedAfter = new Date(Date.now() - options.activeDays * 86400000).toISOString();
  const videosByChannel = new Map();

  try {
    for (let i = 0; i < options.keywords.length; i += 1) {
      if (ytState.stopRequested) break;
      const keyword = options.keywords[i];
      setText("ytStatus", `Searching "${keyword}" (${i + 1} of ${options.keywords.length})...`);

      const params = {
        part: "snippet",
        type: "video",
        q: keyword,
        maxResults: "50",
        order: "date",
        publishedAfter: publishedAfter,
        safeSearch: "moderate"
      };
      if (options.country.code) params.regionCode = options.country.code;
      if (options.country.lang) params.relevanceLanguage = options.country.lang;
      if (options.videoType !== "any") params.videoDuration = options.videoType;

      const data = await ytFetch("search", params, 100);
      (data.items || []).forEach(function(item) {
        const channelId = item.snippet && item.snippet.channelId;
        const videoId = item.id && item.id.videoId;
        if (!channelId || !videoId) return;
        if (!videosByChannel.has(channelId)) {
          videosByChannel.set(channelId, []);
        }
        const list = videosByChannel.get(channelId);
        if (!list.some(function(video) { return video.videoId === videoId; })) {
          list.push({
            videoId: videoId,
            title: decodeHtmlEntities(item.snippet.title || ""),
            publishedAt: item.snippet.publishedAt,
            keyword: keyword
          });
        }
      });
    }

    const existingKeys = buildExistingKeySet();
    const channelIds = Array.from(videosByChannel.keys()).filter(function(id) {
      return !existingKeys.has("yt:" + id);
    });
    const alreadySaved = videosByChannel.size - channelIds.length;

    setText("ytStatus", `Checking ${channelIds.length} channels...`);
    const channels = [];
    for (const ids of chunk(channelIds, 50)) {
      if (ytState.stopRequested) break;
      const data = await ytFetch("channels", { part: "snippet,statistics", id: ids.join(","), maxResults: "50" }, 1);
      channels.push(...(data.items || []));
    }

    // Filter by subscriber range before spending units on video details.
    const inRange = channels.filter(function(channel) {
      const stats = channel.statistics || {};
      if (stats.hiddenSubscriberCount) return options.includeHidden;
      const subs = Number(stats.subscriberCount || 0);
      return subs >= options.subsMin && subs <= options.subsMax;
    });

    const latestVideoIds = inRange.map(function(channel) {
      return getLatestVideo(videosByChannel.get(channel.id)).videoId;
    });
    const videoDetails = new Map();
    for (const ids of chunk(latestVideoIds, 50)) {
      if (ytState.stopRequested) break;
      const data = await ytFetch("videos", { part: "contentDetails,statistics", id: ids.join(","), maxResults: "50" }, 1);
      (data.items || []).forEach(function(video) {
        videoDetails.set(video.id, {
          seconds: parseIsoDuration(video.contentDetails && video.contentDetails.duration),
          views: Number((video.statistics && video.statistics.viewCount) || 0)
        });
      });
    }

    const results = inRange.map(function(channel) {
      return buildChannelResult(channel, videosByChannel.get(channel.id), videoDetails, options);
    }).filter(function(result) {
      return passesContactFilter(result, options);
    }).sort(function(a, b) {
      return b.matchScore - a.matchScore;
    });

    ytState.results = results;
    renderFinderResults();

    const stoppedNote = ytState.stopRequested ? " (stopped early)" : "";
    const outOfRange = channels.length - inRange.length;
    const noContact = inRange.length - results.length;
    setText("ytStatus", `Found ${results.length} matching channel${results.length === 1 ? "" : "s"}${stoppedNote}. Checked ${channels.length}: ${alreadySaved} already in your leads, ${outOfRange} outside your subscriber range, ${noContact} without the contacts you asked for.`);
  } catch (error) {
    setText("ytStatus", error.message);
    renderFinderResults();
  } finally {
    ytState.running = false;
    toggleFinderButtons(false);
  }
}

function getLatestVideo(videos) {
  return (videos || []).slice().sort(function(a, b) {
    return new Date(b.publishedAt) - new Date(a.publishedAt);
  })[0] || {};
}

function buildChannelResult(channel, videos, videoDetails, options) {
  const snippet = channel.snippet || {};
  const stats = channel.statistics || {};
  const description = snippet.description || "";
  const contacts = extractContacts(description);
  const latest = getLatestVideo(videos);
  const details = videoDetails.get(latest.videoId) || {};
  const subs = stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount || 0);
  const videoCount = Number(stats.videoCount || 0);
  const daysSinceUpload = latest.publishedAt ? Math.max(0, (Date.now() - new Date(latest.publishedAt)) / 86400000) : 999;
  const uploadsInWindow = (videos || []).length;
  const handle = snippet.customUrl ? (snippet.customUrl.startsWith("@") ? snippet.customUrl : "@" + snippet.customUrl) : "";
  const channelUrl = handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${channel.id}`;

  const result = {
    channelId: channel.id,
    title: decodeHtmlEntities(snippet.title || "Untitled channel"),
    handle: handle,
    channelUrl: channelUrl,
    country: snippet.country || options.country.code || "",
    description: description,
    subscribers: subs,
    videoCount: videoCount,
    latestTitle: latest.title || "",
    latestVideoId: latest.videoId || "",
    latestPublishedAt: latest.publishedAt || "",
    latestSeconds: details.seconds || 0,
    latestViews: details.views ?? null,
    daysSinceUpload: daysSinceUpload,
    uploadsInWindow: uploadsInWindow,
    email: contacts.emails[0] || "",
    instagram: contacts.instagram[0] || "",
    phone: contacts.phones[0] || "",
    linkedin: contacts.linkedin[0] || "",
    website: contacts.websites[0] || contacts.linktree[0] || "",
    firstName: guessFirstName(description),
    nicheLabel: options.nicheLabel,
    keywordsMatched: unique((videos || []).map(function(video) { return video.keyword; }))
  };

  result.matchScore = scoreChannel(result, options);
  return result;
}

function scoreChannel(result, options) {
  let score = 0;

  // In the chosen subscriber range (or hidden but allowed).
  score += result.subscribers === null ? 12 : 25;

  // Recently active.
  const days = result.daysSinceUpload;
  if (days <= 3) score += 20;
  else if (days <= 7) score += 16;
  else if (days <= 14) score += 12;
  else if (days <= 30) score += 8;
  else score += 4;

  // Consistency: several uploads found in the window, and a real back catalogue.
  if (result.uploadsInWindow >= 3) score += 10;
  else if (result.uploadsInWindow === 2) score += 6;
  else score += 3;
  if (result.videoCount >= 20) score += 5;
  else if (result.videoCount >= 8) score += 3;

  // Reachable.
  if (result.email) score += 25;
  if (result.instagram) score += 8;
  if (result.phone) score += 7;
  if (!result.email && result.website) score += 4;

  // Relevance: niche words in the channel name or description.
  const haystack = (result.title + " " + result.description).toLowerCase();
  const nicheWords = options.keywords.join(" ").toLowerCase().split(/\s+/).filter(function(word) { return word.length > 3; });
  if (nicheWords.some(function(word) { return haystack.includes(word); })) score += 5;

  return Math.max(0, Math.min(100, score));
}

function passesContactFilter(result, options) {
  if (options.requireEmail && !result.email) return false;
  if (options.requireInstagram && !result.instagram) return false;
  if (options.requireWhatsapp && !result.phone) return false;
  if (options.requireAny && !(result.email || result.instagram || result.phone || result.website || result.linkedin)) return false;
  return true;
}

function guessFirstName(description) {
  const match = /\b(?:I'm|I am|my name is|hi,? i'm|hey,? i'm)\s+([A-Z][a-z]{1,15})\b/.exec(String(description || ""));
  const blocked = ["a", "an", "the", "just", "not", "here", "so", "very", "your", "passionate", "currently", "always"];
  if (match && !blocked.includes(match[1].toLowerCase())) {
    return match[1];
  }
  return "";
}

function decodeHtmlEntities(text) {
  const textarea = document.createElement("textarea");
  textarea.innerHTML = String(text || "");
  return textarea.value;
}

function describeDuration(seconds) {
  if (!seconds) return "";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes} min`;
}

function describeDaysAgo(days) {
  if (days < 1) return "today";
  if (days < 2) return "yesterday";
  return `${Math.floor(days)} days ago`;
}

/* ---------------- Rendering ---------------- */

function renderFinderResults() {
  const wrap = document.getElementById("ytResultsWrap");
  const body = document.getElementById("ytResultsBody");
  body.innerHTML = "";

  if (!ytState.results.length) {
    wrap.style.display = "none";
    return;
  }

  wrap.style.display = "block";
  setText("ytResultCount", `${ytState.results.length} results`);

  ytState.results.forEach(function(result, index) {
    const scoreClass = result.matchScore >= 75 ? "match-pill match-high" : (result.matchScore >= 50 ? "match-pill match-mid" : "match-pill");
    const latestUrl = result.latestVideoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(result.latestVideoId)}` : "";
    const contactChips = renderContactChips({
      email: result.email,
      instagram: result.instagram,
      phone: result.phone,
      linkedin: result.linkedin,
      extraWebsite: result.website
    }) || '<span class="muted-small">No public contact</span>';

    const row = document.createElement("tr");
    row.innerHTML = `
      <td><input type="checkbox" class="yt-result-check" data-index="${index}" aria-label="Select ${escapeHtml(result.title)}" /></td>
      <td><span class="${scoreClass}">${result.matchScore}</span></td>
      <td class="channel-cell">
        <strong><a class="table-link" href="${escapeHtml(result.channelUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(result.title)}</a></strong>
        <small>${escapeHtml(result.handle)}${result.country ? " · " + escapeHtml(result.country) : ""}${result.firstName ? " · " + escapeHtml(result.firstName) : ""}</small>
      </td>
      <td>${result.subscribers === null ? '<span class="muted-small">hidden</span>' : escapeHtml(formatNumber(result.subscribers))}</td>
      <td>${escapeHtml(formatNumber(result.videoCount))}<div class="muted-small">${result.uploadsInWindow} recent</div></td>
      <td>
        ${latestUrl ? `<a class="table-link" href="${escapeHtml(latestUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(result.latestTitle.slice(0, 70))}</a>` : ""}
        <div class="muted-small">${escapeHtml(describeDaysAgo(result.daysSinceUpload))}${result.latestSeconds ? " · " + escapeHtml(describeDuration(result.latestSeconds)) : ""}${result.latestViews !== null ? " · " + escapeHtml(formatNumber(result.latestViews)) + " views" : ""}</div>
      </td>
      <td>${contactChips}</td>
      <td><button class="small-button" type="button" data-save-index="${index}">Save</button></td>
    `;
    body.appendChild(row);
  });
}

function resultToLead(result) {
  const perWeek = result.uploadsInWindow / Math.max(1, (Number(document.getElementById("ytActiveDays").value) || 30) / 7);
  const postingFrequency = perWeek >= 5 ? "Daily" : (perWeek >= 0.9 ? "Weekly" : "Monthly");
  const latestUrl = result.latestVideoId ? `https://www.youtube.com/watch?v=${result.latestVideoId}` : "";
  const subsText = result.subscribers === null ? "hidden subscriber count" : `${formatNumber(result.subscribers)} subscribers`;

  return {
    name: result.title,
    niche: result.nicheLabel,
    city: result.country,
    website: result.channelUrl,
    contact: result.firstName,
    email: result.email,
    phone: result.phone,
    postingFrequency: postingFrequency,
    hasVideoContent: "Yes",
    easyToContact: result.email ? "Yes" : "No",
    decisionMakerVisible: "Yes",
    notes: `${subsText} · ${formatNumber(result.videoCount)} videos · latest: "${result.latestTitle}" (${describeDaysAgo(result.daysSinceUpload)})`,
    source: "YouTube",
    channelId: result.channelId,
    channelUrl: result.channelUrl,
    instagram: result.instagram,
    linkedin: result.linkedin,
    extraWebsite: result.website,
    subscribers: result.subscribers === null ? "" : result.subscribers,
    videoCount: result.videoCount,
    lastUploadAt: result.latestPublishedAt,
    latestVideoTitle: result.latestTitle,
    latestVideoUrl: latestUrl,
    latestVideoSeconds: result.latestSeconds,
    latestVideoViews: result.latestViews === null ? "" : result.latestViews,
    bio: result.description,
    matchScore: result.matchScore
  };
}

function saveFinderResults(indexes) {
  const selected = indexes.map(function(index) { return ytState.results[index]; }).filter(Boolean);
  if (!selected.length) {
    setText("ytStatus", "Tick at least one channel to save.");
    return;
  }
  const outcome = importExternalLeads(selected.map(resultToLead));
  const savedIds = new Set(selected.map(function(result) { return result.channelId; }));
  ytState.results = ytState.results.filter(function(result) { return !savedIds.has(result.channelId); });
  renderFinderResults();
  setText("ytStatus", `Saved ${outcome.added} lead${outcome.added === 1 ? "" : "s"}${outcome.skipped ? `, skipped ${outcome.skipped} already saved` : ""}. They are in Saved Leads and ready for Email Outreach.`);
}

function toggleFinderButtons(running) {
  document.getElementById("ytFindBtn").disabled = running;
  document.getElementById("ytStopBtn").disabled = !running;
}

/* ---------------- Wiring ---------------- */

document.getElementById("ytFindBtn").addEventListener("click", runYoutubeFinder);
document.getElementById("ytStopBtn").addEventListener("click", function() {
  ytState.stopRequested = true;
  setText("ytStatus", "Stopping after the current request...");
});
document.getElementById("ytCheckAll").addEventListener("change", function(event) {
  document.querySelectorAll(".yt-result-check").forEach(function(box) { box.checked = event.target.checked; });
});
document.getElementById("ytSelectAllBtn").addEventListener("click", function() {
  document.querySelectorAll(".yt-result-check").forEach(function(box) { box.checked = true; });
  document.getElementById("ytCheckAll").checked = true;
});
document.getElementById("ytSaveSelectedBtn").addEventListener("click", function() {
  const indexes = Array.from(document.querySelectorAll(".yt-result-check:checked")).map(function(box) { return Number(box.dataset.index); });
  saveFinderResults(indexes);
  document.getElementById("ytCheckAll").checked = false;
});
document.getElementById("ytResultsBody").addEventListener("click", function(event) {
  const button = event.target.closest("[data-save-index]");
  if (button) {
    saveFinderResults([Number(button.dataset.saveIndex)]);
  }
});

populateFinderForm();
