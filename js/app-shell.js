/*
 * App shell: switches between views (tabs) so the app doesn't need one long
 * scroll. The current view is kept in the address bar (#find, #leads, ...),
 * and links to an element id inside a view (e.g. #settingsSection) open
 * that view and scroll to it.
 */

const APP_VIEWS = ["find", "leads", "outreach", "reddit", "icp", "settings", "help"];

function showView(name, scrollTargetId) {
  const view = APP_VIEWS.includes(name) ? name : "find";
  document.querySelectorAll(".view").forEach(function(section) {
    section.hidden = section.dataset.view !== view;
  });
  document.querySelectorAll(".app-tab").forEach(function(tab) {
    const active = tab.dataset.view === view;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-current", active ? "page" : "false");
  });
  if (location.hash.slice(1) !== (scrollTargetId || view)) {
    history.replaceState(null, "", "#" + (scrollTargetId || view));
  }
  const target = scrollTargetId && document.getElementById(scrollTargetId);
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    window.scrollTo({ top: 0 });
  }
  document.dispatchEvent(new CustomEvent("velh:view-changed", { detail: { view: view } }));
}

/* Open whichever view contains the element with this id, then scroll to it. */
function goToSection(id) {
  const element = document.getElementById(id);
  const view = element && element.closest(".view");
  if (view) {
    showView(view.dataset.view, view.id === id ? null : id);
  }
}

function routeFromHash() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (!hash) {
    showView("find");
  } else if (APP_VIEWS.includes(hash)) {
    showView(hash);
  } else if (document.getElementById(hash)) {
    goToSection(hash);
  } else {
    showView("find");
  }
}

document.querySelector(".app-tabs").addEventListener("click", function(event) {
  const tab = event.target.closest(".app-tab");
  if (tab) showView(tab.dataset.view);
});

window.addEventListener("hashchange", routeFromHash);

document.addEventListener("click", function(event) {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const id = link.getAttribute("href").slice(1);
  if (id && (APP_VIEWS.includes(id) || document.getElementById(id))) {
    event.preventDefault();
    APP_VIEWS.includes(id) ? showView(id) : goToSection(id);
  }
});

routeFromHash();
