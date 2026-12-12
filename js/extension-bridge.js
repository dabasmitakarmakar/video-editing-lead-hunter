/*
 * Page side of the browser extension bridge.
 * The extension's bridge content script posts captured Instagram, LinkedIn
 * and Google leads to this page; we import them and acknowledge the ids so
 * the extension can clear them from its pending list.
 */

const EXTENSION_SOURCE = "velh-extension";
const PAGE_SOURCE = "velh-page";
function setExtensionStatus(text) {
  document.querySelectorAll(".extension-status-text").forEach(function(element) { element.textContent = text; });
  document.dispatchEvent(new Event("velh:extension-status"));
}

const ALLOWED_CAPTURE_SOURCES = ["Instagram", "LinkedIn", "Google", "YouTube", "Website"];

function cleanCapturedString(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength || 300) : "";
}

function capturedToLead(captured) {
  const source = ALLOWED_CAPTURE_SOURCES.includes(captured.source) ? captured.source : "Website";
  const profileUrl = safeUrl(cleanCapturedString(captured.profileUrl, 500));
  return {
    name: cleanCapturedString(captured.name, 160) || profileUrl || "Captured lead",
    niche: cleanCapturedString(captured.niche, 120) || `${source} capture`,
    city: cleanCapturedString(captured.location, 120),
    website: profileUrl,
    contact: cleanCapturedString(captured.contact, 80),
    email: cleanCapturedString(captured.email, 160),
    phone: cleanCapturedString(captured.phone, 40),
    instagram: cleanCapturedString(captured.instagram, 40).replace(/^@/, ""),
    linkedin: safeUrl(cleanCapturedString(captured.linkedin, 500)),
    extraWebsite: safeUrl(cleanCapturedString(captured.website, 500)),
    followers: cleanCapturedString(captured.followers, 40),
    headline: cleanCapturedString(captured.headline, 300),
    bio: cleanCapturedString(captured.bio, 900),
    notes: [cleanCapturedString(captured.headline, 200), cleanCapturedString(captured.followers, 40) ? `${cleanCapturedString(captured.followers, 40)} followers` : ""].filter(Boolean).join(" · "),
    source: source,
    easyToContact: captured.email ? "Yes" : "No",
    decisionMakerVisible: source === "LinkedIn" ? "Yes" : "No"
  };
}

window.addEventListener("message", function(event) {
  if (event.source !== window || !event.data || event.data.source !== EXTENSION_SOURCE) {
    return;
  }

  if (event.data.type === "VELH_HELLO") {
    setExtensionStatus(`connected (version ${cleanCapturedString(event.data.version, 20) || "unknown"})`);
    return;
  }

  if (event.data.type === "VELH_PENDING" && Array.isArray(event.data.leads)) {
    const captured = event.data.leads.slice(0, 200).filter(function(item) { return item && typeof item === "object"; });
    const ids = captured.map(function(item) { return cleanCapturedString(item.captureId, 80); }).filter(Boolean);
    const outcome = importExternalLeads(captured.map(capturedToLead));
    window.postMessage({ source: PAGE_SOURCE, type: "VELH_ACK", ids: ids }, window.location.origin === "null" ? "*" : window.location.origin);
    setExtensionStatus(`connected · imported ${outcome.added} new lead${outcome.added === 1 ? "" : "s"}${outcome.skipped ? `, ${outcome.skipped} already saved` : ""}`);
  }
});

// Ask the extension (if installed) to introduce itself and send anything pending.
window.postMessage({ source: PAGE_SOURCE, type: "VELH_PAGE_READY" }, window.location.origin === "null" ? "*" : window.location.origin);
