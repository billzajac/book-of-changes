// "Skip to content": the link's href="#view" would change the hash, and the hash router would show the
// not-found page. The click moves focus to the page instead and keeps the route.
export function wireSkipLink(doc = document) {
  const a = doc.querySelector('a.skip');
  if (!a) return;
  a.addEventListener('click', (e) => {
    e.preventDefault();
    doc.getElementById('view')?.focus();
  });
}
