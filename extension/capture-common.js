/*
 * Shared helpers for the capture content scripts.
 * Captured leads are stored in chrome.storage.local under "pendingLeads"
 * until the Lead Hunter page is opened and imports them.
 */

const VELH = {
  extractContacts: function(text) {
    const normalized = String(text || "")
      .replace(/\s*[\[(]\s*at\s*[\])]\s*/gi, "@")
      .replace(/\s*[\[(]\s*dot\s*[\])]\s*/gi, ".");
    const emails = (normalized.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi) || [])
      .map(function(email) { return email.replace(/\.+$/, "").toLowerCase(); })
      .filter(function(email) { return !/\.(png|jpe?g|gif|webp|svg)$/.test(email); });

    const phones = [];
    let match;
    const waLink = /(?:wa\.me\/|whatsapp\.com\/send\/?\?phone=)\+?(\d{7,15})/gi;
    while ((match = waLink.exec(normalized)) !== null) phones.push("+" + match[1]);
    const labelled = /(?:whats\s?app|\bwa\b|phone|call|tel|mobile)\s*[:\-–]?\s*(\+?\d[\d\s\-().]{7,18}\d)/gi;
    while ((match = labelled.exec(normalized)) !== null) {
      const raw = match[1].trim();
      phones.push((raw.startsWith("+") ? "+" : "") + raw.replace(/\D/g, ""));
    }

    const urls = (normalized.match(/https?:\/\/[^\s<>"')]+/gi) || []).map(function(url) { return url.replace(/[.,;:!?)]+$/, ""); });
    const website = urls.find(function(url) {
      return !/(instagram\.com|linkedin\.com|facebook\.com|youtube\.com|tiktok\.com|wa\.me|whatsapp\.com|google\.)/i.test(url);
    }) || "";

    return {
      email: emails[0] || "",
      phone: phones.find(function(phone) { return phone.replace(/\D/g, "").length >= 8; }) || "",
      website: website
    };
  },

  saveLead: function(lead) {
    return new Promise(function(resolve) {
      chrome.storage.local.get({ pendingLeads: [], capturedHistory: [] }, function(data) {
        const key = (lead.profileUrl || lead.name || "").toLowerCase().replace(/\/+$/, "");
        const alreadyCaptured = data.capturedHistory.some(function(item) {
          return (item.profileUrl || item.name || "").toLowerCase().replace(/\/+$/, "") === key;
        });
        if (alreadyCaptured) {
          resolve({ duplicate: true });
          return;
        }
        const entry = Object.assign({}, lead, {
          captureId: "c-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8),
          capturedAt: new Date().toISOString()
        });
        const pending = data.pendingLeads.concat([entry]).slice(-500);
        const history = [entry].concat(data.capturedHistory).slice(0, 300);
        chrome.storage.local.set({ pendingLeads: pending, capturedHistory: history }, function() {
          resolve({ duplicate: false });
        });
      });
    });
  },

  toast: function(message) {
    const existing = document.querySelector(".velh-toast");
    if (existing) existing.remove();
    const toast = document.createElement("div");
    toast.className = "velh-toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(function() { toast.remove(); }, 3500);
  },

  text: function(selector, root) {
    const element = (root || document).querySelector(selector);
    return element ? element.innerText.trim() : "";
  },

  meta: function(property) {
    const element = document.querySelector(`meta[property="${property}"], meta[name="${property}"]`);
    return element ? element.getAttribute("content") || "" : "";
  },

  /* Floating button that follows single-page navigation. */
  floatingButton: function(isEligible, capture) {
    let button = null;
    let lastUrl = "";

    function refresh() {
      if (location.href === lastUrl) return;
      lastUrl = location.href;
      if (isEligible()) {
        if (!button) {
          button = document.createElement("button");
          button.type = "button";
          button.className = "velh-capture-btn";
          button.addEventListener("click", async function() {
            button.disabled = true;
            try {
              const lead = capture();
              if (!lead || !lead.name) {
                VELH.toast("Could not read this page yet. Wait for it to load, then try again.");
              } else {
                const result = await VELH.saveLead(lead);
                VELH.toast(result.duplicate ? "Already captured." : `Saved ${lead.name}. Open Lead Hunter to import it.`);
                button.textContent = result.duplicate ? "Already saved" : "Saved ✓";
                return;
              }
            } catch (error) {
              VELH.toast("Could not capture this profile.");
            }
            button.disabled = false;
          });
          document.body.appendChild(button);
        }
        button.textContent = "+ Add to Lead Hunter";
        button.disabled = false;
        button.style.display = "block";
      } else if (button) {
        button.style.display = "none";
      }
    }

    refresh();
    setInterval(refresh, 1000);
  }
};
