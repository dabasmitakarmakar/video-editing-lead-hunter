/*
 * LinkedIn: adds "Add to Lead Hunter" on person (/in/) and company
 * (/company/) pages and reads the visible name, headline and location of
 * the page you are viewing. One profile per click; no crawling, no use of
 * LinkedIn's internal APIs.
 */

(function() {
  function pageType() {
    if (/^\/in\/[^/]+\/?$/.test(location.pathname)) return "person";
    if (/^\/company\/[^/]+\/?/.test(location.pathname)) return "company";
    return "";
  }

  function cleanUrl() {
    const match = /^\/(in|company)\/([^/]+)/.exec(location.pathname);
    return match ? `https://www.linkedin.com/${match[1]}/${match[2]}` : location.href.split("?")[0];
  }

  function capture() {
    const type = pageType();
    const main = document.querySelector("main") || document.body;
    const name = VELH.text("h1", main);
    const headline = type === "person"
      ? VELH.text(".text-body-medium.break-words", main) || VELH.text(".text-body-medium", main)
      : VELH.text(".org-top-card-summary__tagline", main) || VELH.text("p.org-top-card-summary__tagline", main);
    const location = type === "person"
      ? VELH.text(".text-body-small.inline.t-black--light.break-words", main)
      : VELH.text(".org-top-card-summary-info-list__info-item", main);
    const about = VELH.text("#about ~ div", main) || VELH.text("section.artdeco-card .inline-show-more-text", main);
    const contacts = VELH.extractContacts(about);

    return {
      source: "LinkedIn",
      name: name,
      contact: type === "person" ? name : "",
      headline: headline,
      location: location,
      linkedin: cleanUrl(),
      profileUrl: cleanUrl(),
      email: contacts.email,
      phone: contacts.phone,
      website: contacts.website,
      niche: type === "company" ? "LinkedIn company" : "LinkedIn person",
      bio: about.slice(0, 900)
    };
  }

  VELH.floatingButton(function() { return Boolean(pageType()); }, capture);
})();
