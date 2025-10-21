// Fetch and inject shared header markup from header.html into the page
async function loadHeader() {
    try {
        const resp = await fetch('header.html');
        if (!resp.ok) throw new Error('Header not found');
        const html = await resp.text();
        const container = document.getElementById('site-header');
        if (container) {
            container.innerHTML = html;
            // Set header title based on document.title or optional data attribute
            try {
                const pageTitle = document.querySelector('meta[name="page-title"]')?.getAttribute('content')
                    || document.body.getAttribute('data-page-title')
                    || (document.title ? document.title.split(' - ')[0] : null);
                if (pageTitle) {
                    const h1 = container.querySelector('h1');
                    if (h1) h1.textContent = pageTitle;
                }
            } catch (e) {
                console.warn('Failed to set dynamic header title', e);
            }
            // After injecting header, re-run any setup that depends on header elements
            if (typeof setupAuth === 'function') {
                setupAuth();
            }
            if (typeof setupMenuButtons === 'function') {
                setupMenuButtons();
            }
            if (typeof setupCartDropdown === 'function') {
                setupCartDropdown();
            }
            // ensure account label reflects current user
            if (typeof updateAccountUI === 'function') updateAccountUI();
        }
    } catch (err) {
        console.warn('Failed to load header:', err);
    }
}

// Load header as early as possible
document.addEventListener('DOMContentLoaded', loadHeader);
