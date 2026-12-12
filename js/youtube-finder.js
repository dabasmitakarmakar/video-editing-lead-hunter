/*
 * Find Leads: YouTube lead finder (official YouTube Data API v3).
 * - search.list (100 units) finds recent videos for each niche keyword
 * - channels.list + videos.list (1 unit per 50 ids) add subscriber counts,
 *   description contacts, and the latest video's length and views
 * Leads appear in the workspace as each search finishes.
 */

const YT_API = "https://www.googleapis.com/youtube/v3";
const YT_QUOTA_KEY = "videoEditingLeadHunter_ytQuota_v1";
const YT_FINDER_PREFS_KEY = "videoEditingLeadHunter_finderPrefs_v1";
const YT_DAILY_QUOTA = 10000;

/* popular: shown before "Show all niches". Keywords are searched as written. */
const NICHE_PRESETS = [
  { id: "coaches", label: "Coaches", popular: true, keywords: ["business coach tips", "life coach advice", "high ticket coaching", "mindset coach", "coaching business"] },
  { id: "realestate", label: "Real estate", popular: true, keywords: ["realtor home tour", "real estate agent vlog", "house tour for sale", "moving to city guide", "luxury home tour"] },
  { id: "fitness", label: "Fitness", popular: true, keywords: ["online fitness coach", "personal trainer tips", "home workout routine", "fat loss transformation", "gym owner vlog"] },
  { id: "podcasts", label: "Podcasts", popular: true, keywords: ["video podcast episode", "podcast full episode", "interview podcast", "business podcast", "podcast clips"] },
  { id: "courses", label: "Course creators", popular: true, keywords: ["online course creator", "how i make money teaching online", "course launch", "teach online business", "skool community"] },
  { id: "finance", label: "Finance", popular: true, keywords: ["personal finance tips", "investing for beginners", "stock market explained", "budgeting tips", "financial freedom"] },
  { id: "gaming", label: "Gaming", popular: true, keywords: ["gaming highlights", "gameplay commentary", "lets play", "indie game devlog", "fortnite montage"] },
  { id: "vloggers", label: "Vloggers", popular: true, keywords: ["day in my life vlog", "weekly vlog", "family vlog", "college vlog", "life update vlog"] },
  { id: "agencies", label: "Agencies", popular: true, keywords: ["agency owner vlog", "smma agency", "marketing agency tips", "how i run my agency", "agency growth"] },
  { id: "doctors", label: "Doctors & clinics", popular: true, keywords: ["doctor explains", "dermatologist reacts", "physician tips", "clinic vlog", "medical myths explained"] },
  { id: "lawyers", label: "Lawyers", popular: true, keywords: ["lawyer explains", "attorney reacts", "legal advice", "law firm", "immigration lawyer"] },
  { id: "ecommerce", label: "E-commerce", popular: true, keywords: ["shopify store", "ecommerce business", "amazon fba", "product launch", "dropshipping"] },
  { id: "saas", label: "SaaS & startups", popular: true, keywords: ["saas founder", "building a startup", "indie hacker", "bootstrapped saas", "startup founder vlog"] },
  { id: "talkinghead", label: "Talking head & personal brand", popular: true, keywords: ["personal brand tips", "entrepreneur advice", "founder story", "creator economy", "build in public"] },
  { id: "cinematic", label: "Cinematic & filmmakers", popular: true, keywords: ["cinematic video", "cinematic vlog", "short film", "filmmaking tips", "b roll cinematic"] },
  { id: "travel", label: "Travel", popular: true, keywords: ["travel vlog", "solo travel", "travel guide", "backpacking vlog", "van life"] },
  { id: "explainer", label: "SaaS animation & explainers", keywords: ["explainer video saas", "app tutorial walkthrough", "software tutorial", "product demo walkthrough", "ai tool review"] },
  { id: "motion", label: "Motion graphics & animation", keywords: ["motion graphics", "2d animation short", "after effects animation", "animated explainer", "3d animation short"] },
  { id: "techreview", label: "Tech reviews", keywords: ["tech review", "unboxing review", "smartphone review", "desk setup tour", "pc build"] },
  { id: "ai", label: "AI & automation", keywords: ["ai tools tutorial", "chatgpt tutorial", "ai automation business", "no code automation", "ai news"] },
  { id: "marketing", label: "Marketing & social media", keywords: ["digital marketing tips", "social media marketing", "instagram growth tips", "seo tips", "email marketing"] },
  { id: "sales", label: "Sales & B2B", keywords: ["sales training", "b2b sales tips", "cold calling tips", "linkedin sales", "closing deals"] },
  { id: "crypto", label: "Crypto & trading", keywords: ["crypto news today", "day trading strategy", "forex trading", "bitcoin analysis", "options trading"] },
  { id: "investors", label: "Real estate investors", keywords: ["real estate investing tips", "rental property", "airbnb host tips", "house flipping", "wholesaling real estate"] },
  { id: "mortgage", label: "Mortgage & insurance", keywords: ["mortgage broker explains", "first time home buyer tips", "insurance agent tips", "loan officer", "life insurance explained"] },
  { id: "dentists", label: "Dentists", keywords: ["dentist explains", "dental clinic", "teeth whitening", "orthodontist", "cosmetic dentistry"] },
  { id: "medspa", label: "Med spas & aesthetics", keywords: ["med spa treatment", "botox explained", "aesthetic clinic", "laser hair removal", "skin clinic"] },
  { id: "physio", label: "Physio & chiropractors", keywords: ["physiotherapy exercises", "chiropractor adjustment", "back pain relief", "sports injury rehab", "mobility routine"] },
  { id: "nutrition", label: "Nutrition & diet", keywords: ["nutritionist tips", "meal prep", "healthy recipes", "weight loss diet", "dietitian explains"] },
  { id: "mentalhealth", label: "Therapists & mental health", keywords: ["therapist explains", "mental health tips", "anxiety tips", "relationship advice", "psychologist explains"] },
  { id: "selfimprovement", label: "Self-improvement", keywords: ["self improvement", "productivity tips", "discipline motivation", "morning routine", "habits that changed my life"] },
  { id: "yoga", label: "Yoga & spirituality", keywords: ["yoga class", "meditation guide", "spiritual awakening", "breathwork", "yoga for beginners"] },
  { id: "faith", label: "Churches & faith", keywords: ["sunday sermon", "church service", "bible study", "christian podcast", "worship"] },
  { id: "education", label: "Educators & tutors", keywords: ["explained simply", "study tips", "math tutorial", "science explained", "exam preparation"] },
  { id: "languages", label: "Language teachers", keywords: ["learn english", "learn spanish", "language learning tips", "ielts preparation", "english speaking practice"] },
  { id: "kids", label: "Kids & family channels", keywords: ["kids activities", "family channel", "toy review", "parenting tips", "mom vlog"] },
  { id: "comedy", label: "Comedy & sketches", keywords: ["comedy sketch", "stand up comedy", "funny skit", "prank video", "parody"] },
  { id: "sports", label: "Sports & athletes", keywords: ["basketball training", "soccer skills", "athlete vlog", "golf tips", "boxing training"] },
  { id: "outdoors", label: "Outdoors & fishing", keywords: ["fishing vlog", "camping", "hunting", "hiking vlog", "overlanding"] },
  { id: "diy", label: "DIY & home improvement", keywords: ["diy home renovation", "woodworking project", "home improvement tips", "tiny house build", "garage makeover"] },
  { id: "interior", label: "Interior designers", keywords: ["interior design tips", "home makeover reveal", "room transformation", "home decor ideas", "apartment tour"] },
  { id: "architecture", label: "Architects & builders", keywords: ["architect house design", "custom home builder", "construction vlog", "home build progress", "architecture tour"] },
  { id: "localservices", label: "Local services", keywords: ["plumber vlog", "roofing company", "hvac technician", "electrician day in the life", "landscaping business"] },
  { id: "restaurants", label: "Restaurants & cafes", keywords: ["restaurant owner vlog", "cafe vlog", "food truck", "bakery business", "coffee shop owner"] },
  { id: "food", label: "Food & cooking", keywords: ["home cooking recipe", "easy recipes", "baking recipe", "street food", "food review"] },
  { id: "beauty", label: "Beauty & skincare", keywords: ["makeup tutorial", "skincare routine", "hair tutorial", "nail art", "beauty review"] },
  { id: "fashion", label: "Fashion", keywords: ["fashion haul", "outfit ideas", "styling tips", "streetwear", "thrift haul"] },
  { id: "jewelry", label: "Jewelry & handmade", keywords: ["handmade jewelry", "etsy shop", "small business packing orders", "pottery", "candle business"] },
  { id: "weddings", label: "Wedding & event filmmakers", keywords: ["wedding film", "wedding highlight video", "wedding videographer", "event recap video", "wedding planner"] },
  { id: "photographers", label: "Photographers", keywords: ["photography tips", "portrait photography", "photographer vlog", "lightroom editing", "photo walk"] },
  { id: "music", label: "Musicians", keywords: ["original song", "singer songwriter", "music video", "cover song", "band vlog"] },
  { id: "producers", label: "Music producers & DJs", keywords: ["music producer", "beat making", "dj set", "fl studio tutorial", "mixing and mastering"] },
  { id: "authors", label: "Authors & book creators", keywords: ["author vlog", "self publishing", "writing tips", "booktube", "book review"] },
  { id: "art", label: "Artists & illustrators", keywords: ["digital art", "drawing tutorial", "painting process", "procreate", "art vlog"] },
  { id: "automotive", label: "Automotive", keywords: ["car review", "car detailing", "car restoration", "car dealership", "motorcycle vlog"] },
  { id: "pets", label: "Pets & animals", keywords: ["dog training", "pet care tips", "cat vlog", "dog grooming", "aquarium"] },
  { id: "esports", label: "Esports & streamers", keywords: ["stream highlights", "valorant clips", "esports", "twitch highlights", "minecraft"] },
  { id: "hospitality", label: "Hotels & Airbnb", keywords: ["boutique hotel", "airbnb tour", "resort tour", "hotel review", "glamping"] },
  { id: "events", label: "Event planners", keywords: ["event planner", "party planning", "event decor", "corporate event", "event setup"] },
  { id: "recruiters", label: "Recruiters & careers", keywords: ["career advice", "job interview tips", "recruiter explains", "resume tips", "remote jobs"] },
  { id: "nonprofits", label: "Nonprofits", keywords: ["nonprofit organization", "charity", "fundraising", "volunteer", "community project"] },
  { id: "speakers", label: "Speakers & authors", keywords: ["keynote speaker", "motivational speech", "ted style talk", "public speaking tips", "leadership talk"] }
];

const VIDEO_TYPES = ["short", "medium", "long"];

const COUNTRY_OPTIONS = [
  { code: "", name: "Any country", lang: "" },
  { code: "US", name: "United States", lang: "en" },
  { code: "GB", name: "United Kingdom", lang: "en" },
  { code: "CA", name: "Canada", lang: "en" },
  { code: "AU", name: "Australia", lang: "en" },
  { code: "NZ", name: "New Zealand", lang: "en" },
  { code: "IE", name: "Ireland", lang: "en" },
  { code: "IN", name: "India", lang: "en" },
  { code: "BD", name: "Bangladesh", lang: "bn" },
  { code: "AE", name: "United Arab Emirates", lang: "en" },
  { code: "SA", name: "Saudi Arabia", lang: "ar" },
  { code: "SG", name: "Singapore", lang: "en" },
  { code: "MY", name: "Malaysia", lang: "en" },
  { code: "PH", name: "Philippines", lang: "en" },
  { code: "ZA", name: "South Africa", lang: "en" },
  { code: "NG", name: "Nigeria", lang: "en" },
  { code: "KE", name: "Kenya", lang: "en" },
  { code: "DE", name: "Germany", lang: "de" },
  { code: "FR", name: "France", lang: "fr" },
  { code: "ES", name: "Spain", lang: "es" },
  { code: "IT", name: "Italy", lang: "it" },
  { code: "NL", name: "Netherlands", lang: "nl" },
  { code: "SE", name: "Sweden", lang: "sv" },
  { code: "CH", name: "Switzerland", lang: "de" },
  { code: "BR", name: "Brazil", lang: "pt" },
  { code: "MX", name: "Mexico", lang: "es" }
];

const ytState = {
  running: false,
  stopRequested: false,
  results: [],
  selectedNiches: new Set(["podcasts"]),
  videoType: "",
  showAllNiches: false,
  tab: "search",
  activity: []
};

/* ---------------- Quota ---------------- */

function getPacificDate() {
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
  localStorage.setItem(YT_QUOTA_KEY, JSON.stringify({ date: getPacificDate(), used: getQuotaUsed() + units }));
  renderQuota();
}

function renderQuota() {
  const left = Math.max(0, YT_DAILY_QUOTA - getQuotaUsed());
  setText("ytQuotaText", `YouTube quota left today: ${left.toLocaleString()} / ${YT_DAILY_QUOTA.toLocaleString()} · resets midnight Pacific`);
}

/* ---------------- Activity log ---------------- */

function logActivity(message) {
  ytState.activity.unshift({ time: new Date(), message: message });
  ytState.activity = ytState.activity.slice(0, 80);
  const list = document.getElementById("ytActivityList");
  list.innerHTML = ytState.activity.map(function(entry) {
    return `<li><time>${entry.time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</time> ${escapeHtml(entry.message)}</li>`;
  }).join("");
}

function setStatus(message) {
  setText("ytStatus", message);
}

/* ---------------- Sidebar ---------------- */

function renderNicheChips() {
  const filter = document.getElementById("ytNicheFilter").value.trim().toLowerCase();
  const container = document.getElementById("ytNicheChips");
  const visible = NICHE_PRESETS.filter(function(niche) {
    if (filter) return niche.label.toLowerCase().includes(filter) || niche.keywords.some(function(k) { return k.includes(filter); });
    return ytState.showAllNiches || niche.popular || ytState.selectedNiches.has(niche.id);
  });
  container.innerHTML = visible.map(function(niche) {
    const active = ytState.selectedNiches.has(niche.id);
    return `<button class="chip-toggle${active ? " active" : ""}" type="button" data-niche="${niche.id}" aria-pressed="${active}" title="${escapeHtml(niche.keywords.join(", "))}">${escapeHtml(niche.label)}</button>`;
  }).join("") || '<span class="side-help">No niche matches. Type it into "Your own keywords" below.</span>';
  setText("ytToggleNiches", ytState.showAllNiches ? "Show popular niches only" : `Show all ${NICHE_PRESETS.length} niches`);
}

function populateFinderForm() {
  const countrySelect = document.getElementById("ytCountry");
  countrySelect.innerHTML = COUNTRY_OPTIONS.map(function(country) {
    return `<option value="${country.code}">${escapeHtml(country.name)}</option>`;
  }).join("");
  countrySelect.value = "US";

  const prefs = (function() {
    try { return JSON.parse(localStorage.getItem(YT_FINDER_PREFS_KEY) || "null"); } catch (error) { return null; }
  })();
  if (prefs) {
    if (Array.isArray(prefs.niches)) ytState.selectedNiches = new Set(prefs.niches.filter(function(id) { return NICHE_PRESETS.some(function(n) { return n.id === id; }); }));
    ytState.videoType = VIDEO_TYPES.includes(prefs.videoType) ? prefs.videoType : "";
    ["ytKeywords", "ytCountry", "ytCountryMatch", "ytSubsMin", "ytSubsMax", "ytActiveDays", "ytMaxLeads", "ytBudget"].forEach(function(id) {
      if (prefs[id] !== undefined) document.getElementById(id).value = prefs[id];
    });
  }

  renderNicheChips();
  renderVideoTypeChips();
  renderQuota();
}

function saveFinderPrefs() {
  const prefs = { niches: Array.from(ytState.selectedNiches), videoType: ytState.videoType };
  ["ytKeywords", "ytCountry", "ytCountryMatch", "ytSubsMin", "ytSubsMax", "ytActiveDays", "ytMaxLeads", "ytBudget"].forEach(function(id) {
    prefs[id] = document.getElementById(id).value;
  });
  localStorage.setItem(YT_FINDER_PREFS_KEY, JSON.stringify(prefs));
}

function renderVideoTypeChips() {
  document.querySelectorAll("#ytVideoTypeChips .chip-toggle").forEach(function(chip) {
    const active = chip.dataset.type === ytState.videoType;
    chip.classList.toggle("active", active);
    chip.setAttribute("role", "radio");
    chip.setAttribute("aria-checked", String(active));
  });
  const picked = VIDEO_TYPES.includes(ytState.videoType);
  if (picked) {
    document.getElementById("ytVideoTypeChips").classList.remove("needs-pick");
    document.getElementById("ytVideoTypeHelp").classList.remove("needs-pick");
  }
}

/* Build the list of searches: round-robin across picked niches and own keywords. */
function buildSearchPlan(maxSearches) {
  const groups = [];
  NICHE_PRESETS.forEach(function(niche) {
    if (ytState.selectedNiches.has(niche.id)) {
      groups.push({ label: niche.label, keywords: niche.keywords.slice() });
    }
  });
  const ownKeywords = document.getElementById("ytKeywords").value.split(",").map(function(k) { return k.trim(); }).filter(Boolean);
  if (ownKeywords.length) {
    groups.push({ label: "Your keywords", keywords: ownKeywords, own: true });
  }

  const plan = [];
  let round = 0;
  while (plan.length < maxSearches) {
    let added = false;
    groups.forEach(function(group) {
      if (plan.length < maxSearches && group.keywords[round]) {
        plan.push({ keyword: group.keywords[round], niche: group.own ? group.keywords[round] : group.label });
        added = true;
      }
    });
    if (!added) break;
    round += 1;
  }
  return plan;
}

function readFinderOptions() {
  const countryCode = document.getElementById("ytCountry").value;
  return {
    country: COUNTRY_OPTIONS.find(function(c) { return c.code === countryCode; }) || COUNTRY_OPTIONS[0],
    strictCountry: document.getElementById("ytCountryMatch").value === "strict",
    videoType: ytState.videoType,
    subsMin: Number(document.getElementById("ytSubsMin").value) || 0,
    subsMax: Number(document.getElementById("ytSubsMax").value) || Infinity,
    activeDays: Number(document.getElementById("ytActiveDays").value) || 30,
    maxLeads: Number(document.getElementById("ytMaxLeads").value) || 50,
    maxSearches: Math.max(1, Math.floor((Number(document.getElementById("ytBudget").value) || 1000) / 100)),
    requireEmail: document.getElementById("ytRequireEmail").checked,
    requireInstagram: document.getElementById("ytRequireInstagram").checked,
    requireWhatsapp: document.getElementById("ytRequireWhatsapp").checked,
    requireAny: document.getElementById("ytRequireAny").checked,
    includeHidden: document.getElementById("ytIncludeHidden").checked
  };
}

/* ---------------- API ---------------- */

async function ytFetch(endpoint, params, units) {
  const settings = getSettings();
  const query = new URLSearchParams({ ...params, key: settings.youtubeKey });
  const response = await fetch(`${YT_API}/${endpoint}?${query.toString()}`);
  addQuotaUsed(units);
  const data = await response.json().catch(function() { return {}; });

  if (!response.ok) {
    const reason = data.error && data.error.errors && data.error.errors[0] && data.error.errors[0].reason;
    const message = (data.error && data.error.message) || `HTTP ${response.status}`;
    if (reason === "quotaExceeded" || reason === "dailyLimitExceeded") throw new Error("Your YouTube API quota for today is used up. It resets at midnight Pacific time.");
    if (reason === "keyInvalid" || /API key not valid/i.test(message)) throw new Error("Your YouTube key is not valid. Open Setup, step 2, paste it again and click Save and test.");
    if (/referer|referrer/i.test(message)) throw new Error("Your API key's website restriction blocks this page. Add this page's address to the key in Google Cloud.");
    if (reason === "accessNotConfigured" || /has not been used|is disabled/i.test(message)) throw new Error("YouTube Data API v3 is not enabled for your key's project. Enable it in Google Cloud, APIs & Services, Library.");
    throw new Error(`YouTube API error: ${message}`);
  }
  return data;
}

function chunk(list, size) {
  const chunks = [];
  for (let i = 0; i < list.length; i += size) chunks.push(list.slice(i, i + size));
  return chunks;
}

function parseIsoDuration(duration) {
  const match = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(String(duration || ""));
  if (!match) return 0;
  return (Number(match[1] || 0) * 86400) + (Number(match[2] || 0) * 3600) + (Number(match[3] || 0) * 60) + Number(match[4] || 0);
}

/* ---------------- Search run ---------------- */

async function runYoutubeFinder() {

  const options = readFinderOptions();
  if (!VIDEO_TYPES.includes(options.videoType)) {
    setStatus("Pick a video type first: short-form, mid-length or long-form.");
    document.getElementById("ytVideoTypeChips").classList.add("needs-pick");
    document.getElementById("ytVideoTypeHelp").classList.add("needs-pick");
    document.getElementById("ytVideoTypeChips").scrollIntoView({ block: "center", behavior: "smooth" });
    return;
  }
  const settings = getSettings();
  if (!settings.youtubeKey) {
    setStatus("One-time step: connect YouTube with a free key (about 3 minutes). Your filters are saved.");
    saveFinderPrefs();
    sessionStorage.setItem("velh_return_find", "1");
    goToSection("setupYoutube");
    const keyStatus = document.getElementById("youtubeKeyStatus");
    if (keyStatus) keyStatus.textContent = "To search YouTube you need a free key. Follow steps 1 to 4 here; afterwards a button takes you straight back to your search.";
    return;
  }
  const plan = buildSearchPlan(options.maxSearches);
  if (!plan.length) {
    setStatus("Pick at least one niche or type your own keywords.");
    return;
  }
  if (options.subsMin > options.subsMax) {
    setStatus("Min subscribers is higher than max subscribers.");
    return;
  }
  const quotaLeft = YT_DAILY_QUOTA - getQuotaUsed();
  if (plan.length * 102 > quotaLeft && !confirm(`This run can use about ${plan.length * 102} units and you have about ${Math.max(0, quotaLeft)} left today. Run anyway?`)) {
    return;
  }

  saveFinderPrefs();
  ytState.running = true;
  ytState.stopRequested = false;
  ytState.results = [];
  setWorkspaceTab("search");
  toggleFinderButtons(true);
  logActivity(`New search: ${plan.length} searches across ${unique(plan.map(function(p) { return p.niche; })).length} niche(s).`);

  const publishedAfter = new Date(Date.now() - options.activeDays * 86400000).toISOString();
  const seenChannels = new Set();
  const existingKeys = buildExistingKeySet();
  const totals = { checked: 0, saved: 0, outOfRange: 0, noContact: 0, wrongCountry: 0 };

  try {
    for (let i = 0; i < plan.length; i += 1) {
      if (ytState.stopRequested || ytState.results.length >= options.maxLeads) break;
      const step = plan[i];
      setStatus(`Searching "${step.keyword}" (${i + 1} of ${plan.length}) · ${ytState.results.length} leads so far...`);

      const params = {
        part: "snippet",
        type: "video",
        q: step.keyword,
        maxResults: "50",
        order: "date",
        publishedAfter: publishedAfter,
        safeSearch: "moderate"
      };
      if (options.country.code) params.regionCode = options.country.code;
      if (options.country.lang) params.relevanceLanguage = options.country.lang;
      params.videoDuration = options.videoType;

      const data = await ytFetch("search", params, 100);
      const videosByChannel = new Map();
      (data.items || []).forEach(function(item) {
        const channelId = item.snippet && item.snippet.channelId;
        const videoId = item.id && item.id.videoId;
        if (!channelId || !videoId) return;
        if (!videosByChannel.has(channelId)) videosByChannel.set(channelId, []);
        videosByChannel.get(channelId).push({
          videoId: videoId,
          title: decodeHtmlEntities(item.snippet.title || ""),
          publishedAt: item.snippet.publishedAt
        });
      });

      const newIds = Array.from(videosByChannel.keys()).filter(function(id) {
        if (seenChannels.has(id)) return false;
        seenChannels.add(id);
        if (existingKeys.has("yt:" + id)) {
          totals.saved += 1;
          return false;
        }
        return true;
      });

      const found = await processChannels(newIds, videosByChannel, step, options, totals);
      ytState.results = ytState.results.concat(found);
      logActivity(`"${step.keyword}": ${videosByChannel.size} channels, ${found.length} new lead${found.length === 1 ? "" : "s"}.`);
      renderWorkspace();
    }

    ytState.results = sortLeads(ytState.results, "match").slice(0, options.maxLeads);
    renderWorkspace();
    const stopped = ytState.stopRequested ? " Stopped early." : "";
    setStatus(`Found ${ytState.results.length} lead${ytState.results.length === 1 ? "" : "s"}.${stopped} Checked ${totals.checked} channels: ${totals.saved} already saved, ${totals.outOfRange} outside your subscriber range, ${totals.noContact} without the contacts you asked for${options.strictCountry ? `, ${totals.wrongCountry} in another country` : ""}.`);
    logActivity(`Done: ${ytState.results.length} leads.`);
  } catch (error) {
    setStatus(error.message);
    logActivity(`Error: ${error.message}`);
    renderWorkspace();
  } finally {
    ytState.running = false;
    toggleFinderButtons(false);
  }
}

async function processChannels(channelIds, videosByChannel, step, options, totals) {
  if (!channelIds.length) return [];
  const channels = [];
  for (const ids of chunk(channelIds, 50)) {
    const data = await ytFetch("channels", { part: "snippet,statistics", id: ids.join(","), maxResults: "50" }, 1);
    channels.push(...(data.items || []));
  }
  totals.checked += channels.length;

  const inRange = channels.filter(function(channel) {
    const stats = channel.statistics || {};
    const country = (channel.snippet && channel.snippet.country) || "";
    if (options.strictCountry && options.country.code && country !== options.country.code) {
      totals.wrongCountry += 1;
      return false;
    }
    if (!options.strictCountry && options.country.code && country && country !== options.country.code) {
      totals.wrongCountry += 1;
      return false;
    }
    const ok = stats.hiddenSubscriberCount
      ? options.includeHidden
      : Number(stats.subscriberCount || 0) >= options.subsMin && Number(stats.subscriberCount || 0) <= options.subsMax;
    if (!ok) totals.outOfRange += 1;
    return ok;
  });

  const videoDetails = new Map();
  const latestIds = inRange.map(function(channel) { return getLatestVideo(videosByChannel.get(channel.id)).videoId; }).filter(Boolean);
  for (const ids of chunk(latestIds, 50)) {
    const data = await ytFetch("videos", { part: "contentDetails,statistics", id: ids.join(","), maxResults: "50" }, 1);
    (data.items || []).forEach(function(video) {
      videoDetails.set(video.id, {
        seconds: parseIsoDuration(video.contentDetails && video.contentDetails.duration),
        views: Number((video.statistics && video.statistics.viewCount) || 0)
      });
    });
  }

  return inRange.map(function(channel) {
    return buildChannelResult(channel, videosByChannel.get(channel.id), videoDetails, step, options);
  }).filter(function(result) {
    const ok = passesContactFilter(result, options);
    if (!ok) totals.noContact += 1;
    return ok;
  });
}

function getLatestVideo(videos) {
  return (videos || []).slice().sort(function(a, b) { return new Date(b.publishedAt) - new Date(a.publishedAt); })[0] || {};
}

function buildChannelResult(channel, videos, videoDetails, step, options) {
  const snippet = channel.snippet || {};
  const stats = channel.statistics || {};
  const description = snippet.description || "";
  const contacts = extractContacts(description);
  const latest = getLatestVideo(videos);
  const details = videoDetails.get(latest.videoId) || {};
  const handle = snippet.customUrl ? (snippet.customUrl.startsWith("@") ? snippet.customUrl : "@" + snippet.customUrl) : "";

  const result = {
    channelId: channel.id,
    title: decodeHtmlEntities(snippet.title || "Untitled channel"),
    handle: handle,
    channelUrl: handle ? `https://www.youtube.com/${handle}` : `https://www.youtube.com/channel/${channel.id}`,
    country: snippet.country || "",
    description: description,
    subscribers: stats.hiddenSubscriberCount ? null : Number(stats.subscriberCount || 0),
    videoCount: Number(stats.videoCount || 0),
    latestTitle: latest.title || "",
    latestVideoId: latest.videoId || "",
    latestPublishedAt: latest.publishedAt || "",
    latestSeconds: details.seconds || 0,
    latestViews: details.views ?? null,
    daysSinceUpload: latest.publishedAt ? Math.max(0, (Date.now() - new Date(latest.publishedAt)) / 86400000) : 999,
    uploadsInWindow: (videos || []).length,
    email: contacts.emails[0] || "",
    instagram: contacts.instagram[0] || "",
    phone: contacts.phones[0] || "",
    linkedin: contacts.linkedin[0] || "",
    website: contacts.websites[0] || contacts.linktree[0] || "",
    firstName: guessFirstName(description),
    nicheLabel: step.niche,
    keyword: step.keyword
  };
  result.matchScore = scoreChannel(result, step.keyword);
  return result;
}

function scoreChannel(result, keyword) {
  let score = result.subscribers === null ? 12 : 25;
  const days = result.daysSinceUpload;
  score += days <= 3 ? 20 : days <= 7 ? 16 : days <= 14 ? 12 : days <= 30 ? 8 : 4;
  score += result.uploadsInWindow >= 3 ? 10 : result.uploadsInWindow === 2 ? 6 : 3;
  score += result.videoCount >= 20 ? 5 : result.videoCount >= 8 ? 3 : 0;
  if (result.email) score += 25;
  if (result.instagram) score += 8;
  if (result.phone) score += 7;
  if (!result.email && result.website) score += 4;
  const haystack = (result.title + " " + result.description).toLowerCase();
  if (String(keyword).toLowerCase().split(/\s+/).some(function(word) { return word.length > 3 && haystack.includes(word); })) score += 5;
  return Math.max(0, Math.min(100, score));
}

function passesContactFilter(result, options) {
  // Ticked contact types are "any of these": a lead with an email OR Instagram passes when both are ticked.
  const wanted = [];
  if (options.requireEmail) wanted.push(Boolean(result.email));
  if (options.requireInstagram) wanted.push(Boolean(result.instagram));
  if (options.requireWhatsapp) wanted.push(Boolean(result.phone));
  if (wanted.length && !wanted.some(Boolean)) return false;
  if (!wanted.length && options.requireAny && !(result.email || result.instagram || result.phone || result.website || result.linkedin)) return false;
  return true;
}

function guessFirstName(description) {
  const match = /\b(?:I'm|I am|my name is|hi,? i'm|hey,? i'm)\s+([A-Z][a-z]{1,15})\b/.exec(String(description || ""));
  const blocked = ["a", "an", "the", "just", "not", "here", "so", "very", "your", "passionate", "currently", "always"];
  return match && !blocked.includes(match[1].toLowerCase()) ? match[1] : "";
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
  if (days > 900) return "";
  return `${Math.floor(days)} days ago`;
}

/* ---------------- Workspace (stats, tabs, list) ---------------- */

function resultToLead(result) {
  const perWeek = result.uploadsInWindow / Math.max(1, (Number(document.getElementById("ytActiveDays").value) || 30) / 7);
  const subsText = result.subscribers === null ? "hidden subscriber count" : `${formatNumber(result.subscribers)} subscribers`;
  return {
    name: result.title,
    niche: result.nicheLabel,
    city: result.country,
    website: result.channelUrl,
    contact: result.firstName,
    email: result.email,
    phone: result.phone,
    postingFrequency: perWeek >= 5 ? "Daily" : perWeek >= 0.9 ? "Weekly" : "Monthly",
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
    latestVideoUrl: result.latestVideoId ? `https://www.youtube.com/watch?v=${result.latestVideoId}` : "",
    latestVideoSeconds: result.latestSeconds,
    latestVideoViews: result.latestViews === null ? "" : result.latestViews,
    bio: result.description,
    matchScore: result.matchScore
  };
}

/* One shape for both search results and saved leads, so one renderer works. */
function leadToRow(lead) {
  const days = lead.lastUploadAt ? (Date.now() - new Date(lead.lastUploadAt)) / 86400000 : 999;
  return {
    key: lead.id,
    saved: true,
    title: lead.name,
    url: safeUrl(lead.channelUrl || lead.website || lead.linkedin),
    sub: [lead.source, lead.niche, lead.city].filter(Boolean).join(" · "),
    subscribers: lead.subscribers === "" || lead.subscribers === undefined ? null : Number(lead.subscribers),
    videoCount: lead.videoCount,
    latestTitle: lead.latestVideoTitle || "",
    latestUrl: lead.latestVideoUrl || "",
    daysSinceUpload: days,
    latestSeconds: lead.latestVideoSeconds,
    latestViews: lead.latestVideoViews === "" ? null : lead.latestVideoViews,
    score: Number(lead.score || 0),
    status: lead.status,
    contacts: lead,
    searchText: [lead.name, lead.email, lead.niche, lead.instagram, lead.source, lead.notes].join(" ").toLowerCase()
  };
}

function resultToRow(result, index) {
  return {
    key: "r" + index,
    index: index,
    saved: false,
    title: result.title,
    url: result.channelUrl,
    sub: [result.handle, result.nicheLabel, result.country, result.firstName ? `Name: ${result.firstName}` : ""].filter(Boolean).join(" · "),
    subscribers: result.subscribers,
    videoCount: result.videoCount,
    latestTitle: result.latestTitle,
    latestUrl: result.latestVideoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(result.latestVideoId)}` : "",
    daysSinceUpload: result.daysSinceUpload,
    latestSeconds: result.latestSeconds,
    latestViews: result.latestViews,
    uploadsInWindow: result.uploadsInWindow,
    score: result.matchScore,
    contacts: { email: result.email, instagram: result.instagram, phone: result.phone, linkedin: result.linkedin, extraWebsite: result.website },
    searchText: [result.title, result.handle, result.email, result.instagram, result.nicheLabel, result.keyword].join(" ").toLowerCase()
  };
}

function sortLeads(list, mode) {
  const copy = list.slice();
  const subs = function(item) { return item.subscribers === null || item.subscribers === undefined || item.subscribers === "" ? -1 : Number(item.subscribers); };
  const score = function(item) { return Number(item.matchScore ?? item.score ?? 0); };
  if (mode === "subsDesc") copy.sort(function(a, b) { return subs(b) - subs(a); });
  else if (mode === "subsAsc") copy.sort(function(a, b) { return subs(a) - subs(b); });
  else if (mode === "recent") copy.sort(function(a, b) { return (a.daysSinceUpload ?? 999) - (b.daysSinceUpload ?? 999); });
  else copy.sort(function(a, b) { return score(b) - score(a); });
  return copy;
}

const CONTACTED_STATUSES = ["Queued", "Contacted", "Replied", "Won"];

function getWorkspaceRows() {
  const filter = document.getElementById("wsSearch").value.trim().toLowerCase();
  let rows;
  if (ytState.tab === "search") {
    rows = ytState.results.map(resultToRow);
  } else {
    rows = leads.filter(function(lead) {
      return ytState.tab === "contacted" ? CONTACTED_STATUSES.includes(lead.status) : !CONTACTED_STATUSES.includes(lead.status);
    }).map(getScoredLead).map(leadToRow);
  }
  if (filter) rows = rows.filter(function(row) { return row.searchText.includes(filter); });
  return sortLeads(rows, document.getElementById("wsSort").value);
}

function setWorkspaceTab(tab) {
  ytState.tab = tab;
  document.querySelectorAll(".ws-tab").forEach(function(button) {
    const active = button.dataset.tab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  renderWorkspace();
}

function renderWorkspace() {
  const rows = getWorkspaceRows();
  const has = function(test) { return rows.filter(test).length; };
  setText("wsStatLeads", rows.length);
  setText("wsStatEmail", has(function(row) { return String(row.contacts.email || "").includes("@"); }));
  setText("wsStatInstagram", has(function(row) { return row.contacts.instagram; }));
  setText("wsStatPhone", has(function(row) { return row.contacts.phone; }));

  setText("wsCountSearch", ytState.results.length);
  setText("wsCountSaved", leads.filter(function(lead) { return !CONTACTED_STATUSES.includes(lead.status); }).length);
  setText("wsCountContacted", leads.filter(function(lead) { return CONTACTED_STATUSES.includes(lead.status); }).length);
  setText("tabCountLeads", leads.length);

  document.getElementById("wsSaveAllBtn").hidden = ytState.tab !== "search";

  const list = document.getElementById("wsList");
  if (!rows.length) {
    const emptyText = ytState.tab === "search"
      ? (ytState.running ? "Searching... leads show up here as they're found." : "Pick your niches, country and subscriber range in the filters on the right, then press Find leads. Every channel that fits shows up here with its public contacts, ready to save or send to your Google Sheet.")
      : (ytState.tab === "saved" ? "No saved leads yet. Save leads from a search, or capture them with the browser extension." : "Nobody contacted yet. Queue emails in Email Outreach, or mark leads as contacted here.");
    list.innerHTML = `
      <div class="empty-hero">
        <img class="empty-logo" src="assets/logo.svg" alt="" width="96" height="96" />
        <h3>${ytState.tab === "search" ? "Start the hunt" : ytState.tab === "saved" ? "Your saved leads live here" : "Your contacted leads live here"}</h3>
        <p>${escapeHtml(emptyText)}</p>
      </div>`;
    return;
  }

  list.innerHTML = rows.slice(0, 300).map(renderLeadRow).join("");
}

function renderLeadRow(row) {
  const scoreClass = row.score >= 75 ? "match-high" : row.score >= 50 ? "match-mid" : "";
  const chips = renderContactChips(row.contacts) || '<span class="muted-small">No public contact</span>';
  const facts = [
    row.subscribers === null || row.subscribers === undefined || Number.isNaN(row.subscribers) ? "" : `<strong>${escapeHtml(formatNumber(row.subscribers))}</strong> subs`,
    row.videoCount ? `${escapeHtml(formatNumber(row.videoCount))} videos` : "",
    row.uploadsInWindow ? `${row.uploadsInWindow} recent` : ""
  ].filter(Boolean).join(" · ");
  const latestMeta = [describeDaysAgo(row.daysSinceUpload), describeDuration(row.latestSeconds), row.latestViews !== null && row.latestViews !== undefined && row.latestViews !== "" ? `${formatNumber(row.latestViews)} views` : ""].filter(Boolean).join(" · ");

  let actions;
  if (!row.saved) {
    actions = `<button class="small-button" type="button" data-save="${row.index}">Save</button>`;
  } else if (CONTACTED_STATUSES.includes(row.status)) {
    actions = `<span class="state-pill state-sent">${escapeHtml(row.status)}</span>`;
  } else {
    actions = `<button class="secondary small-button" type="button" data-contacted="${escapeHtml(row.key)}">Mark contacted</button>`;
  }

  return `
    <article class="lead-row">
      <div class="lead-score"><span class="match-pill ${scoreClass}">${escapeHtml(row.score)}</span></div>
      <div class="lead-main">
        <div class="lead-title">${row.url ? `<a href="${escapeHtml(row.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.title)}</a>` : escapeHtml(row.title)}</div>
        <div class="lead-sub">${escapeHtml(row.sub)}</div>
        ${facts ? `<div class="lead-facts">${facts}</div>` : ""}
        ${row.latestTitle ? `<div class="lead-latest">Latest: ${row.latestUrl ? `<a href="${escapeHtml(row.latestUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(row.latestTitle.slice(0, 90))}</a>` : escapeHtml(row.latestTitle.slice(0, 90))}${latestMeta ? ` <span>${escapeHtml(latestMeta)}</span>` : ""}</div>` : ""}
        <div class="lead-chips">${chips}</div>
      </div>
      <div class="lead-actions">${actions}</div>
    </article>`;
}

function saveResultsByIndex(indexes) {
  const selected = indexes.map(function(index) { return ytState.results[index]; }).filter(Boolean);
  if (!selected.length) return;
  const outcome = importExternalLeads(selected.map(resultToLead));
  const savedIds = new Set(selected.map(function(result) { return result.channelId; }));
  ytState.results = ytState.results.filter(function(result) { return !savedIds.has(result.channelId); });
  renderWorkspace();
  setStatus(`Saved ${outcome.added} lead${outcome.added === 1 ? "" : "s"}${outcome.skipped ? `, ${outcome.skipped} were already saved` : ""}. Find them under Saved, in My Leads, and in Email Outreach.`);
  logActivity(`Saved ${outcome.added} lead(s).`);
}

function downloadWorkspaceCsv() {
  if (ytState.tab !== "search") {
    exportCsv();
    return;
  }
  if (!ytState.results.length) {
    alert("No search results to download yet.");
    return;
  }
  const headers = ["Channel", "Handle", "Channel URL", "Niche", "Country", "Subscribers", "Videos", "Latest Video", "Days Since Upload", "Email", "Instagram", "WhatsApp / Phone", "LinkedIn", "Website", "First Name", "Match Score"];
  const rows = ytState.results.map(function(r) {
    return [r.title, r.handle, r.channelUrl, r.nicheLabel, r.country, r.subscribers ?? "hidden", r.videoCount, r.latestTitle, Math.floor(r.daysSinceUpload), r.email, r.instagram, r.phone, r.linkedin, r.website, r.firstName, r.matchScore].map(escapeCsvValue).join(",");
  });
  const blob = new Blob([[headers.map(escapeCsvValue).join(",")].concat(rows).join("\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `youtube-leads-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function toggleFinderButtons(running) {
  document.getElementById("ytFindBtn").disabled = running;
  document.getElementById("ytFindBtn").textContent = running ? "Searching..." : "Find leads";
  document.getElementById("ytStopBtn").disabled = !running;
}

/* ---------------- Wiring ---------------- */

document.getElementById("ytNicheChips").addEventListener("click", function(event) {
  const chip = event.target.closest("[data-niche]");
  if (!chip) return;
  const id = chip.dataset.niche;
  if (ytState.selectedNiches.has(id)) ytState.selectedNiches.delete(id);
  else ytState.selectedNiches.add(id);
  renderNicheChips();
  saveFinderPrefs();
});
document.getElementById("ytNicheFilter").addEventListener("input", renderNicheChips);
document.getElementById("ytToggleNiches").addEventListener("click", function() {
  ytState.showAllNiches = !ytState.showAllNiches;
  renderNicheChips();
});
document.getElementById("ytClearNiches").addEventListener("click", function() {
  ytState.selectedNiches.clear();
  renderNicheChips();
  saveFinderPrefs();
});
document.getElementById("ytVideoTypeChips").addEventListener("click", function(event) {
  const chip = event.target.closest("[data-type]");
  if (!chip) return;
  if (!VIDEO_TYPES.includes(chip.dataset.type)) return;
  ytState.videoType = chip.dataset.type;
  renderVideoTypeChips();
  saveFinderPrefs();
});
document.getElementById("ytSubsPresets").addEventListener("click", function(event) {
  const chip = event.target.closest("[data-min]");
  if (!chip) return;
  document.getElementById("ytSubsMin").value = chip.dataset.min;
  document.getElementById("ytSubsMax").value = chip.dataset.max;
  saveFinderPrefs();
});
["ytKeywords", "ytCountry", "ytCountryMatch", "ytSubsMin", "ytSubsMax", "ytActiveDays", "ytMaxLeads", "ytBudget"].forEach(function(id) {
  document.getElementById(id).addEventListener("change", saveFinderPrefs);
});
document.getElementById("ytFindBtn").addEventListener("click", runYoutubeFinder);
document.getElementById("ytStopBtn").addEventListener("click", function() {
  ytState.stopRequested = true;
  setStatus("Stopping after the current search...");
});

document.querySelector(".ws-tabs").addEventListener("click", function(event) {
  const tab = event.target.closest(".ws-tab");
  if (tab) setWorkspaceTab(tab.dataset.tab);
});
document.getElementById("wsSearch").addEventListener("input", renderWorkspace);
document.getElementById("wsSort").addEventListener("change", renderWorkspace);
document.getElementById("wsSaveAllBtn").addEventListener("click", function() {
  if (!ytState.results.length) {
    setStatus("No search results to save yet.");
    return;
  }
  saveResultsByIndex(ytState.results.map(function(result, index) { return index; }));
});
document.getElementById("wsSheetBtn").addEventListener("click", sendLeadsToSheet);
document.getElementById("wsCsvBtn").addEventListener("click", downloadWorkspaceCsv);
document.getElementById("wsClearBtn").addEventListener("click", function() {
  if (ytState.tab !== "search") {
    setStatus("Clear list only clears search results. Manage saved leads in My Leads.");
    return;
  }
  ytState.results = [];
  renderWorkspace();
  setStatus("Search results cleared.");
});
document.getElementById("wsList").addEventListener("click", function(event) {
  const save = event.target.closest("[data-save]");
  if (save) {
    saveResultsByIndex([Number(save.dataset.save)]);
    return;
  }
  const contacted = event.target.closest("[data-contacted]");
  if (contacted) {
    const lead = leads.find(function(item) { return item.id === contacted.dataset.contacted; });
    if (lead) {
      lead.status = "Contacted";
      saveLeads();
      renderLeads();
    }
  }
});
document.addEventListener("velh:leads-changed", renderWorkspace);

populateFinderForm();
renderWorkspace();
