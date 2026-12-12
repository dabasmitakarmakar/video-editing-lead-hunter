/*
 * Reddit hiring posts: reads the newest public posts of the chosen
 * subreddits, and optionally searches all of Reddit for hiring phrases,
 * using Reddit's public JSON listings. No key needed.
 */

const REDDIT_WINDOW_SECONDS = { day: 86400, week: 7 * 86400, month: 30 * 86400 };

// Someone asking for an editor ("hiring", "looking for a video editor", "[Task]", "editor needed").
const REDDIT_HIRING_RE = /\bhiring\b|\[(task|paid|hiring)\]|\b(looking for|need|needed|seeking|searching for|want to hire|wanting to hire|in need of)\s+(an?\s+)?([a-z-]+\s+){0,3}(video\s+|youtube\s+|reels?\s+|shorts?\s+|podcast\s+|tiktok\s+)?editors?\b|\beditors?\s+(wanted|needed|required)\b|\bpaid\s+(video\s+)?edit(ing|or)\b/i;
// Someone offering their own services.
const REDDIT_FOR_HIRE_RE = /for\s*hire|\[offer\]|\[for hire\]|\bi('m| am) an? (video )?editor\b|\b(editor|editing services?) (available|for you)\b|\blooking for (work|clients|gigs|projects)\b|\bhire me\b/i;

function isRedditHiringPost(post) {
  const head = String(post.title || "") + " " + String(post.link_flair_text || "");
  if (REDDIT_FOR_HIRE_RE.test(head)) return false;
  return REDDIT_HIRING_RE.test(head);
}

async function fetchRedditJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  return ((data.data && data.data.children) || []).map(function(child) { return child && child.data; }).filter(Boolean);
}

async function fetchRedditHiringPosts() {
  const subs = document.getElementById("redditSubs").value
    .split(",")
    .map(function(sub) { return sub.trim().replace(/^\/?r\//i, ""); })
    .filter(function(sub) { return /^[A-Za-z0-9_]{2,30}$/.test(sub); })
    .slice(0, 12);
  const keywords = document.getElementById("redditKeywords").value
    .split(",")
    .map(function(keyword) { return keyword.trim().toLowerCase(); })
    .filter(Boolean);
  const phrases = document.getElementById("redditPhrases").value
    .split(",")
    .map(function(phrase) { return phrase.trim(); })
    .filter(function(phrase) { return phrase.length >= 3; })
    .slice(0, 6);
  const windowKey = document.getElementById("redditWindow").value;
  const maxAge = REDDIT_WINDOW_SECONDS[windowKey] || REDDIT_WINDOW_SECONDS.week;
  const hiringOnly = document.getElementById("redditHiringOnly").checked;
  const sitewide = document.getElementById("redditSitewide").checked && phrases.length > 0;
  const results = document.getElementById("redditResults");

  if (!subs.length && !sitewide) {
    setText("redditStatus", "Add at least one subreddit, or turn on searching all of Reddit.");
    return;
  }

  results.innerHTML = "";
  setText("redditStatus", `Reading ${subs.length} subreddits${sitewide ? ` and searching all of Reddit for ${phrases.length} phrases` : ""}...`);

  const tagged = [];
  const failed = [];
  let searchFailed = 0;

  const subJobs = subs.map(async function(sub) {
    try {
      const posts = await fetchRedditJson(`https://www.reddit.com/r/${encodeURIComponent(sub)}/new.json?limit=100&raw_json=1`);
      posts.forEach(function(post) { tagged.push({ post: post, via: "sub" }); });
    } catch (error) {
      failed.push(sub);
    }
  });
  const searchJobs = sitewide ? phrases.map(async function(phrase) {
    try {
      const posts = await fetchRedditJson(`https://www.reddit.com/search.json?q=${encodeURIComponent('"' + phrase + '"')}&sort=new&t=${encodeURIComponent(windowKey)}&type=link&limit=50&raw_json=1`);
      posts.forEach(function(post) { tagged.push({ post: post, via: "search" }); });
    } catch (error) {
      searchFailed += 1;
    }
  }) : [];
  await Promise.all(subJobs.concat(searchJobs));

  const now = Date.now() / 1000;
  const seen = new Set();
  const matches = [];
  tagged.forEach(function(entry) {
    const post = entry.post;
    if (!post.permalink || seen.has(post.permalink)) return;
    if (post.over_18 || post.removed_by_category) return;
    if (post.created_utc && now - post.created_utc > maxAge) return;
    const text = (String(post.title || "") + " " + String(post.link_flair_text || "") + " " + String(post.selftext || "")).toLowerCase();
    // Site-wide search results come from any subreddit, so they always have to read as hiring.
    if ((hiringOnly || entry.via === "search") && !isRedditHiringPost(post)) return;
    if (keywords.length && !keywords.some(function(keyword) { return text.includes(keyword); })) return;
    seen.add(post.permalink);
    post._velhVia = entry.via;
    matches.push(post);
  });
  matches.sort(function(a, b) { return (b.created_utc || 0) - (a.created_utc || 0); });

  renderRedditPosts(matches);

  const notes = [];
  if (failed.length) {
    notes.push(`Could not read: ${failed.map(function(sub) { return "r/" + sub; }).join(", ")}. Reddit sometimes blocks browser requests; open them directly: ${failed.map(function(sub) { return `reddit.com/r/${sub}/new`; }).join(", ")}.`);
  }
  if (searchFailed) notes.push(`${searchFailed} of ${phrases.length} site-wide searches did not load.`);
  setText("redditStatus", `${matches.length} hiring posts found from ${tagged.length} posts read.${notes.length ? " " + notes.join(" ") : ""}`);
}

function renderRedditPosts(posts) {
  const results = document.getElementById("redditResults");
  results.innerHTML = "";
  posts.slice(0, 60).forEach(function(post) {
    const url = `https://www.reddit.com${post.permalink}`;
    const ageHours = Math.max(0, (Date.now() / 1000 - (post.created_utc || 0)) / 3600);
    const age = ageHours < 1 ? "under an hour ago" : (ageHours < 48 ? `${Math.floor(ageHours)} hour${Math.floor(ageHours) === 1 ? "" : "s"} ago` : `${Math.floor(ageHours / 24)} days ago`);
    const snippet = String(post.selftext || "").replace(/\s+/g, " ").slice(0, 260);
    const contacts = extractContacts(post.selftext || "");

    const item = document.createElement("div");
    item.className = "reddit-item";
    item.innerHTML = `
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.title)}</a>
      <div class="muted-small">r/${escapeHtml(post.subreddit)} · u/${escapeHtml(post.author)} · ${escapeHtml(age)}${post.link_flair_text ? " · " + escapeHtml(post.link_flair_text) : ""}${post._velhVia === "search" ? '<span class="reddit-source">found by site-wide search</span>' : ""}</div>
      ${snippet ? `<p style="margin: 6px 0; font-size: 14px;">${escapeHtml(snippet)}${post.selftext && post.selftext.length > 260 ? "..." : ""}</p>` : ""}
      <div class="button-row" style="margin-top: 6px;">
        <a class="chip" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">Open post</a>
        <a class="chip" href="https://www.reddit.com/message/compose/?to=${encodeURIComponent(post.author)}" target="_blank" rel="noopener noreferrer">Message u/${escapeHtml(post.author)}</a>
        <button class="secondary small-button" type="button">Save as lead</button>
      </div>
    `;
    item.querySelector("button").addEventListener("click", function(event) {
      const outcome = importExternalLeads([{
        name: `u/${post.author} (r/${post.subreddit})`,
        niche: "Reddit hiring post",
        website: url,
        email: contacts.emails[0] || "",
        phone: contacts.phones[0] || "",
        instagram: contacts.instagram[0] || "",
        source: "Reddit",
        status: "New",
        easyToContact: "Yes",
        notes: post.title,
        bio: post.selftext || "",
        matchScore: 80
      }]);
      event.target.textContent = outcome.added ? "Saved" : "Already saved";
      event.target.disabled = true;
    });
    results.appendChild(item);
  });
}

document.getElementById("redditFetchBtn").addEventListener("click", fetchRedditHiringPosts);
