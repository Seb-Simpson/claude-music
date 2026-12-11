// Optional enhancement (<1 KB): copy link and native share. Every page works without it.
for (const a of document.querySelectorAll('[data-copy]')) {
  a.addEventListener('click', (e) => {
    if (!navigator.clipboard) return;
    e.preventDefault();
    navigator.clipboard.writeText(a.dataset.copy).then(() => { a.textContent = 'Link copied'; }, () => { location.href = a.href; });
  });
}
if (navigator.share) {
  for (const b of document.querySelectorAll('[data-share]')) {
    b.hidden = false;
    b.addEventListener('click', () => navigator.share({ title: document.title, text: b.dataset.text, url: b.dataset.share }).catch(() => {}));
  }
}
