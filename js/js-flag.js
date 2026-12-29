// Marks the page as script-capable before it paints, so the mobile menu starts closed.
// External, not inline, so pages with a strict Content-Security-Policy can use it.
document.documentElement.classList.add('js');
