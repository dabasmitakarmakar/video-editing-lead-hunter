/*
 * Google results: adds a small "+ Lead" button under results that link to
 * an Instagram, LinkedIn, YouTube or TikTok profile, so you can save it
 * straight from a search like: site:instagram.com "real estate" "gmail.com"
 */

(function() {
  const PROFILE_PATTERNS = [
    { source: "Instagram", pattern: /^https:\/\/(www\.)?instagram\.com\/([A-Za-z0-9_.]{1,30})\/?$/ },
    { source: "LinkedIn", pattern: /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/(in|company)\/[^/?#]+\/?$/ },
    { source: "YouTube", pattern: /^https:\/\/(www\.)?youtube\.com\/(@[^/?#]+|channel\/[^/?#]+|c\/[^/?#]+)\/?$/ },
    { source: "Website", pattern: /^https:\/\/(www\.)?tiktok\.com\/@[^/?#]+\/?$/ }
  ];
  const RESERVED_IG = ["p", "reel", "reels", "explore", "stories", "accounts", "tv"];

  function addButtons() {
    document.querySelectorAll("#search a[href]:not([data-velh])").forEach(function(link) {
      link.setAttribute("data-velh", "1");
      const heading = link.querySelector("h3");
      if (!heading) return;
      const href = (link.getAttribute("href") || "").split("?")[0];
      const kind = PROFILE_PATTERNS.find(function(item) { return item.pattern.test(href); });
      if (!kind) return;
      if (kind.source === "Instagram" && RESERVED_IG.includes(href.split("/").filter(Boolean).pop().toLowerCase())) return;

      const block = link.closest("[data-hveid]") || link.parentElement;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "velh-inline-btn";
      button.textContent = "+ Lead";
      button.addEventListener("click", async function(event) {
        event.preventDefault();
        event.stopPropagation();
        const snippet = block ? block.innerText : "";
        const contacts = VELH.extractContacts(snippet);
        const title = heading.innerText.replace(/\s*[|•·-]\s*(Instagram|LinkedIn|YouTube|TikTok).*$/i, "").trim();
        const igHandle = kind.source === "Instagram" ? href.split("/").filter(Boolean).pop() : "";
        const result = await VELH.saveLead({
          source: kind.source === "Website" ? "Google" : kind.source,
          name: title || href,
          profileUrl: href,
          instagram: igHandle,
          linkedin: kind.source === "LinkedIn" ? href.replace(/^https:\/\/[a-z]{2,3}\./, "https://www.") : "",
          email: contacts.email,
          phone: contacts.phone,
          website: contacts.website,
          niche: "Google search capture",
          bio: snippet.slice(0, 600)
        });
        button.textContent = result.duplicate ? "Already saved" : "Saved ✓";
        button.disabled = true;
      });
      heading.parentElement.insertAdjacentElement("afterend", button);
    });
  }

  addButtons();
  new MutationObserver(addButtons).observe(document.body, { childList: true, subtree: true });
})();
