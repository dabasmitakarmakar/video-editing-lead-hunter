const { chromium } = require('playwright');
const path = require('path');
const ROOT = path.join(__dirname, '..');
// Rebuilds downloads/lead-hunter-user-guide.pdf from the Help tab's guide. Run: node tools/make-guide-pdf.js
const SITE = 'https://dabasmitakarmakar.github.io/video-editing-lead-hunter/';
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
  await p.goto('file://' + path.join(ROOT, 'index.html') + '#help');
  await p.waitForTimeout(500);
  await p.evaluate((SITE) => {
    const guide = document.getElementById('userGuide');
    // Links to app tabs/sections point at the live site; links inside the guide stay internal.
    guide.querySelectorAll('a[href^="#"]').forEach(a => {
      const id = a.getAttribute('href').slice(1);
      if (!id.startsWith('guide-')) a.href = SITE + '#' + id;
    });
    guide.querySelectorAll('details').forEach(d => d.open = true);
    guide.querySelectorAll('img[src^="assets/"]').forEach(img => img.src = img.src);
    const dl = guide.querySelector('.ug-download'); if (dl) dl.remove();
    document.body.innerHTML = '';
    document.body.appendChild(guide);
    const st = document.createElement('style');
    st.textContent = `html,body{background:#050816!important;margin:0;padding:0}
      body{padding:0!important} .ug{margin:0!important;border:0!important;border-radius:0!important}
      .ug-nav{position:static!important;flex-wrap:wrap!important;overflow:visible!important}
      h2,h3{break-after:avoid} li,p,.ug-step,.ug-card{break-inside:avoid}
      @page{size:A4;margin:0}`;
    document.head.appendChild(st);
  }, SITE);
  await p.emulateMedia({ media: 'screen' });
  await p.pdf({ path: path.join(ROOT, 'downloads', 'lead-hunter-user-guide.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '0', right: '0' } });
  await b.close();
})();
