/* ===== Smooth scroll with nav offset ===== */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    e.preventDefault();
    const t = document.querySelector(a.getAttribute('href'));
    if (t) window.scrollTo({ top: t.getBoundingClientRect().top + window.pageYOffset - 58, behavior: 'smooth' });
  });
});

/* ===== Active nav highlight on scroll ===== */
const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.topnav .links a');
window.addEventListener('scroll', () => {
  let current = '';
  sections.forEach(s => {
    if (window.scrollY >= s.offsetTop - 120) current = s.id;
  });
  navLinks.forEach(a => {
    a.classList.toggle('active', a.getAttribute('href') === '#' + current);
  });
});

/* ===== Cloud Tabs ===== */
document.querySelectorAll('.cloud-tabs').forEach(tabGroup => {
  const buttons = tabGroup.querySelectorAll('button');
  const container = tabGroup.parentElement;
  const panels = container.querySelectorAll('.tab-panel');

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const cloud = btn.dataset.cloud;
      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      panels.forEach(p => {
        p.classList.toggle('active', p.dataset.cloud === cloud);
      });
    });
  });
});

/* ===== Keyboard search (Ctrl+K) ===== */
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
    e.preventDefault();
    const q = prompt('Search topics:');
    if (!q) return;
    const term = q.toLowerCase();
    const all = document.querySelectorAll('h2, h3, h4, td, li, summary, p');
    for (const el of all) {
      if (el.textContent.toLowerCase().includes(term)) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.style.outline = '2px solid #3b82f6';
        el.style.outlineOffset = '4px';
        setTimeout(() => { el.style.outline = ''; el.style.outlineOffset = ''; }, 3000);
        break;
      }
    }
  }
});
