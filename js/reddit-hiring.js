/*
 * Reddit hiring posts: reads the newest public posts of the chosen
 * subreddits from Reddit's public JSON listings. No key needed.
 */

async function fetchRedditHiringPosts() {
  const subs = document.getElementById("redditSubs").value
    .split(",")
    .map(function(sub) { return sub.trim().replace(/^r\//i, ""); })
    .filter(function(sub) { return /^[A-Za-z0-9_]{2,30}$/.test(sub); })
    .slice(0, 10);
  const keywords = document.getElementById("redditKeywords").value
    .split(",")
    .map(function(keyword) { return keyword.trim().toLowerCase(); })
    .filter(Boolean);
  const hiringOnly = document.getElementById("redditHiringOnly").checked;
  const results = document.getElementById("redditResults");

  if (!subs.length) {
    setText("redditStatus", "Add at least one subreddit.");
    return;
  }

  results.innerHTML = "";
  setText("redditStatus", `Reading ${subs.length} subreddits...`);

  const posts = [];
  const failed = [];

  await Promise.all(subs.map(async function(sub) {
    try {
      const response = await fetch(`https://www.reddit.com/r/${encodeURIComponent(sub)}/new.json?limit=75&raw_json=1`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      ((data.data && data.data.children) || []).forEach(function(child) {
        if (child && child.data) posts.push(child.data);
      });
    } catch (error) {
      failed.push(sub);
    }
  }));

  const seen = new Set();
  const matches = posts.filter(function(post) {
    if (!post.permalink || seen.has(post.permalink)) return false;
    seen.add(post.permalink);
    const title = String(post.title || "");
    const flair = String(post.link_flair_text || "");
    const text = (title + " " + flair + " " + String(post.selftext || "")).toLowerCase();
    if (hiringOnly) {
      const tagged = /hiring|\[task\]|\[paid\]|looking for (an? )?(video )?editor/i.test(title + " " + flair);
      const forHire = /for\s*hire|\[offer\]|\[for hire\]/i.test(title + " " + flair);
      if (!tagged || forHire) return false;
    }
    return !keywords.length || keywords.some(function(keyword) { return text.includes(keyword); });
  }).sort(function(a, b) {
    return (b.created_utc || 0) - (a.created_utc || 0);
  });

  renderRedditPosts(matches);

  const failedNote = failed.length
    ? ` Could not read: ${failed.map(function(sub) { return "r/" + sub; }).join(", ")}. Reddit sometimes blocks browser requests; open them directly: ${failed.map(function(sub) { return `reddit.com/r/${sub}/new`; }).join(", ")}.`
    : "";
  setText("redditStatus", `${matches.length} matching posts from ${posts.length} recent posts.${failedNote}`);
}

function renderRedditPosts(posts) {
  const results = document.getElementById("redditResults");
  results.innerHTML = "";
  posts.slice(0, 60).forEach(function(post) {
    const url = `https://www.reddit.com${post.permalink}`;
    const ageHours = Math.max(0, (Date.now() / 1000 - (post.created_utc || 0)) / 3600);
    const age = ageHours < 1 ? "under an hour ago" : (ageHours < 48 ? `${Math.floor(ageHours)} hours ago` : `${Math.floor(ageHours / 24)} days ago`);
    const snippet = String(post.selftext || "").replace(/\s+/g, " ").slice(0, 260);
    const contacts = extractContacts(post.selftext || "");

    const item = document.createElement("div");
    item.className = "reddit-item";
    item.innerHTML = `
      <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(post.title)}</a>
      <div class="muted-small">r/${escapeHtml(post.subreddit)} · u/${escapeHtml(post.author)} · ${escapeHtml(age)}${post.link_flair_text ? " · " + escapeHtml(post.link_flair_text) : ""}</div>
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
