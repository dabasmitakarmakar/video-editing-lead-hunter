/*
 * Runs on pages that could be the Lead Hunter app (GitHub Pages, localhost,
 * local files). It only acts when the page carries the app's marker meta tag,
 * then hands over pending captured leads and clears them once acknowledged.
 */

(function() {
  const marker = document.querySelector('meta[name="velh-app"][content="video-editing-lead-hunter"]');
  if (!marker) return;

  const targetOrigin = location.origin === "null" ? "*" : location.origin;
  const version = chrome.runtime.getManifest().version;

  function sendPending() {
    chrome.storage.local.get({ pendingLeads: [] }, function(data) {
      window.postMessage({ source: "velh-extension", type: "VELH_HELLO", version: version }, targetOrigin);
      if (data.pendingLeads.length) {
        window.postMessage({ source: "velh-extension", type: "VELH_PENDING", leads: data.pendingLeads }, targetOrigin);
      }
    });
  }

  window.addEventListener("message", function(event) {
    if (event.source !== window || !event.data || event.data.source !== "velh-page") return;
    if (event.data.type === "VELH_PAGE_READY") {
      sendPending();
    }
    if (event.data.type === "VELH_ACK" && Array.isArray(event.data.ids)) {
      const acknowledged = new Set(event.data.ids);
      chrome.storage.local.get({ pendingLeads: [] }, function(data) {
        chrome.storage.local.set({
          pendingLeads: data.pendingLeads.filter(function(lead) { return !acknowledged.has(lead.captureId); })
        });
      });
    }
  });

  chrome.storage.onChanged.addListener(function(changes, area) {
    if (area === "local" && changes.pendingLeads && (changes.pendingLeads.newValue || []).length > (changes.pendingLeads.oldValue || []).length) {
      sendPending();
    }
  });

  sendPending();
})();
