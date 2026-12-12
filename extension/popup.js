function render() {
  chrome.storage.local.get({ pendingLeads: [], capturedHistory: [], appUrl: "" }, function(data) {
    document.getElementById("pendingCount").textContent = data.pendingLeads.length;
    document.getElementById("appUrl").value = data.appUrl;
    const list = document.getElementById("history");
    list.textContent = "";
    data.capturedHistory.slice(0, 30).forEach(function(lead) {
      const item = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = lead.name || lead.profileUrl;
      const meta = document.createElement("small");
      meta.textContent = `${lead.source || ""}${lead.email ? " · " + lead.email : ""} · ${new Date(lead.capturedAt).toLocaleDateString()}`;
      item.append(name, meta);
      list.appendChild(item);
    });
    if (!data.capturedHistory.length) {
      const item = document.createElement("li");
      item.textContent = "Nothing captured yet. Visit an Instagram or LinkedIn profile and click \"Add to Lead Hunter\".";
      list.appendChild(item);
    }
  });
}

document.getElementById("appUrl").addEventListener("change", function(event) {
  chrome.storage.local.set({ appUrl: event.target.value.trim() });
});

document.getElementById("openApp").addEventListener("click", function() {
  const url = document.getElementById("appUrl").value.trim();
  if (!/^(https?|file):\/\//.test(url)) {
    document.getElementById("appUrl").focus();
    return;
  }
  chrome.storage.local.set({ appUrl: url });
  chrome.tabs.create({ url: url });
});

document.getElementById("clearPending").addEventListener("click", function() {
  if (confirm("Delete captured leads that have not been imported yet?")) {
    chrome.storage.local.set({ pendingLeads: [] }, render);
  }
});

render();
