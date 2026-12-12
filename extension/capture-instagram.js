/*
 * Instagram: adds "Add to Lead Hunter" on profile pages and reads only what
 * is visible on the profile you are viewing (name, handle, bio, followers,
 * links). One profile per click; nothing runs in the background.
 */

(function() {
  const RESERVED = ["p", "reel", "reels", "explore", "stories", "accounts", "direct", "tv", "about", "legal", "developer", "challenge", "emails"];

  function getHandle() {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts.length !== 1 && !(parts.length === 2 && ["tagged", "reels", "saved"].includes(parts[1]))) return "";
    const handle = parts[0];
    return RESERVED.includes(handle.toLowerCase()) || !/^[A-Za-z0-9_.]{1,30}$/.test(handle) ? "" : handle;
  }

  function capture() {
    const handle = getHandle();
    const header = document.querySelector("header");
    const headerText = header ? header.innerText : "";
    const ogTitle = VELH.meta("og:title");                     // "Name (@handle) • Instagram photos and videos"
    const description = VELH.meta("og:description") || VELH.meta("description"); // "1,234 Followers, 56 Following, 78 Posts - ..."
    const nameMatch = /^(.*?)\s*\(@/.exec(ogTitle);
    const followersMatch = /([\d.,]+[KMkm]?)\s+Followers/i.exec(description || headerText);

    const links = header ? Array.from(header.querySelectorAll("a[href]")).map(function(a) {
      const href = a.getAttribute("href") || "";
      const wrapped = /l\.instagram\.com\/\?u=([^&]+)/.exec(href);
      return wrapped ? decodeURIComponent(wrapped[1]) : href;
    }).join(" ") : "";
    const contacts = VELH.extractContacts(headerText + " " + links);

    const name = (nameMatch && nameMatch[1].trim()) || handle;
    return {
      source: "Instagram",
      name: name ? `${name}${name !== handle ? ` (@${handle})` : ""}` : "",
      instagram: handle,
      profileUrl: `https://www.instagram.com/${handle}/`,
      followers: followersMatch ? followersMatch[1] : "",
      email: contacts.email,
      phone: contacts.phone,
      website: contacts.website,
      bio: headerText.slice(0, 900)
    };
  }

  VELH.floatingButton(function() { return Boolean(getHandle()); }, capture);
})();
