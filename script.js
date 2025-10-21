// script.js — cleaned & fixed version (preserves original IDs/behaviour)

// -------------------------
// Local storage helpers
// -------------------------
function safeParse(raw, def) {
    try { return raw === null ? def : JSON.parse(raw); } catch { return def; }
}
function loadJSON(key, def) {
    try { return safeParse(localStorage.getItem(key), def); } catch { return def; }
}
function saveJSON(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

// -------------------------
// Basic persisted state
// -------------------------
let products = loadJSON('products', []);
let cart = loadJSON('cart', []);
let sortBy = (function(){ try { return localStorage.getItem('sortBy') || 'none'; } catch { return 'none'; } })();

// Legacy simple wrappers used in original code (keeps API compatibility)
function loadCart() { return loadJSON('cart', []); }
function saveCart(c) { cart = c; saveJSON('cart', c); }
function loadProducts() { return loadJSON('products', []); }
function saveProducts(p) { products = p; saveJSON('products', p); }
function loadSortPref() { return (localStorage.getItem('sortBy') || 'none'); }
function saveSortPref(s) { try { localStorage.setItem('sortBy', s); sortBy = s; } catch {} }

// -------------------------
// UI: Sort dropdown label
// -------------------------
function updateSortLabel() {
    const btn = document.getElementById('sortDropdownBtn');
    if (!btn) return;
    const map = {
        'price-asc': 'Price: Low to High',
        'price-desc': 'Price: High to Low',
        'name-asc': 'Name: A-Z',
        'name-desc': 'Name: Z-A',
        'newest': 'Newest First',
        'oldest': 'Oldest First',
        'popular': 'Most Popular',
        'least-popular': 'Least Popular',
        'none': 'Sort By'
    };
    btn.textContent = (map[sortBy] || 'Sort By') + ' \u25BE';
}

// -------------------------
// Dropdown open/close (top-level)
// -------------------------
function setupDropdowns() {
    const sortDropdownBtn = document.getElementById('sortDropdownBtn');
    const sortDropdown = document.getElementById('sortDropdown');
    if (sortDropdownBtn && sortDropdown) {
        sortDropdownBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            sortDropdown.classList.toggle('open');
        });
    }
    document.addEventListener('click', (e) => {
        if (sortDropdown && !sortDropdown.contains(e.target)) {
            sortDropdown.classList.remove('open');
        }
    });

    // Wire up sort-option buttons if present
    document.querySelectorAll('.sort-option').forEach(btn => {
        btn.onclick = null;
        btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-sort');
            if (!key) return;
            saveSortPref(key);
            updateSortLabel();
            if (sortDropdown) sortDropdown.classList.remove('open');
            document.querySelectorAll('.sort-option.active').forEach(x => x.classList.remove('active'));
            btn.classList.add('active');
            renderProducts();
            renderCollectionPage();
        });
    });
}

// -------------------------
// Price/name/other comparator
// -------------------------
function getComparator(key) {
    switch (key) {
        case 'price-asc':
            return (a, b) => parseFloat((a.price || '').toString().replace(/[^0-9.-]+/g, '')) - parseFloat((b.price || '').toString().replace(/[^0-9.-]+/g, ''));
        case 'price-desc':
            return (a, b) => parseFloat((b.price || '').toString().replace(/[^0-9.-]+/g, '')) - parseFloat((a.price || '').toString().replace(/[^0-9.-]+/g, ''));
        case 'name-asc':
            return (a, b) => ('' + (a.name || '')).localeCompare('' + (b.name || ''));
        case 'name-desc':
            return (a, b) => ('' + (b.name || '')).localeCompare('' + (a.name || ''));
        case 'newest':
            return (a, b) => (b._created || 0) - (a._created || 0);
        case 'oldest':
            return (a, b) => (a._created || 0) - (b._created || 0);
        case 'popular':
            return (a, b) => (b._popularity || 0) - (a._popularity || 0);
        case 'least-popular':
            return (a, b) => (a._popularity || 0) - (b._popularity || 0);
        default:
            return null;
    }
}

// -------------------------
// Placeholder image by category
// -------------------------
function getPlaceholderForCategory(category) {
    switch ((category || '').toString().toLowerCase()) {
        case 'hoodies': return 'img/placeholderHoodie.png';
        case 'tops': return 'img/placeholderTop.png';
        case 'pottery': return 'img/placeholderPottery.png';
        case 'bracelets':
        case 'bracelet': return 'img/placeholderBracelet.png';
        case 'necklaces':
        case 'necklace': return 'img/placeholderNecklace.png';
        case 'rings':
        case 'ring': return 'img/placeholderRing.png';
        default: return 'img/placeholderTop.png';
    }
}

// -------------------------
// Canonical helpers
// -------------------------
function canon(s) { return (s || '').toString().trim().toLowerCase(); }

// -------------------------
// Migration: one-time canonicalization
// -------------------------
function runOneTimeStorageMigration() {
    const ts = Date.now();
    const backupIfExists = (k) => {
        try {
            const v = localStorage.getItem(k);
            if (v !== null) localStorage.setItem(`${k}.bak.${ts}`, v);
        } catch {}
    };
    try {
        const raw = localStorage.getItem('products');
        if (raw) {
            backupIfExists('products');
            const arr = safeParse(raw, []);
            const out = arr.map(p => {
                if (!p || typeof p !== 'object') return p;
                p.category = (p.category || '').toString().trim().toLowerCase() || 'all';
                return p;
            });
            localStorage.setItem('products', JSON.stringify(out));
            products = out;
        }
    } catch (e) { console.warn('migration products failed', e); }

    try {
        const cats = loadJSON('categories', []);
        if (Array.isArray(cats) && cats.length) {
            backupIfExists('categories');
            const norm = Array.from(new Set(cats.map(c => (c || '').toString().trim().toLowerCase()).filter(Boolean)));
            localStorage.setItem('categories', JSON.stringify(norm));
        }
    } catch (e) { console.warn('migration categories failed', e); }

    try {
        const map = loadJSON('categoryTarget', {});
        if (map && typeof map === 'object' && Object.keys(map).length) {
            backupIfExists('categoryTarget');
            const canonMap = {};
            Object.keys(map).forEach(k => {
                if (k) canonMap[k.toString().trim().toLowerCase()] = map[k];
            });
            localStorage.setItem('categoryTarget', JSON.stringify(canonMap));
        }
    } catch (e) { console.warn('migration categoryTarget failed', e); }
}

// -------------------------
// Cart UI update
// -------------------------
function updateCartUI() {
    cart = loadJSON('cart', cart);
    const cartCount = document.getElementById('cart-count');
    const cartItems = document.getElementById('cart-items');
    const cartEmpty = document.getElementById('cart-empty');
    if (!cartCount || !cartItems || !cartEmpty) return;
    cartCount.textContent = cart.reduce((s, i) => s + (i.qty || 0), 0);
    cartItems.innerHTML = '';
    if (!cart || cart.length === 0) {
        cartEmpty.style.display = '';
        return;
    }
    cartEmpty.style.display = 'none';
    cart.forEach((it, idx) => {
        const li = document.createElement('li');
        li.innerHTML = `<img src="${it.img}" alt="${it.name}"><span>${it.name}</span><span style="margin-left:auto;color:#b68d40">${it.price}</span><button class="cart-qty-btn" data-idx="${idx}" data-action="-">-</button><span class="cart-qty">${it.qty}</span><button class="cart-qty-btn" data-idx="${idx}" data-action="+">+</button>`;
        cartItems.appendChild(li);
    });
    cartItems.querySelectorAll('.cart-qty-btn').forEach(btn => {
        btn.onclick = null;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const idx = parseInt(btn.getAttribute('data-idx'), 10);
            const action = btn.getAttribute('data-action');
            if (Number.isNaN(idx) || !cart[idx]) return;
            if (action === '+') cart[idx].qty++;
            else if (action === '-' && cart[idx].qty > 1) cart[idx].qty--;
            else if (action === '-' && cart[idx].qty === 1) cart.splice(idx, 1);
            saveCart(cart);
            updateCartUI();
        });
    });
}

// -------------------------
// Products rendering (homepage carousel grouped by category)
// -------------------------
function renderProducts() {
    const container = document.getElementById('category-sections');
    if (!container) return;
    console.info('renderProducts: start');
    container.innerHTML = '';
    products = loadJSON('products', products);
    console.info('renderProducts: products loaded', products && products.length);
    // Do NOT apply the user's sort preference to the homepage carousels.
    // Sorting is intended for the full collection/product pages only.
    const working = products.slice();
    const groups = {};
    working.forEach((p, i) => {
        const k = canon(p.category || 'all') || 'all';
        if (!groups[k]) groups[k] = [];
        groups[k].push({ p, i });
    });
    const previewLimit = 6;
    Object.keys(groups).forEach(cat => {
        const section = document.createElement('section');
        section.className = 'category-section';
        section.setAttribute('data-category', cat);
        const title = document.createElement('h2');
        title.className = 'category-title';
        title.textContent = cat === 'all' ? 'All Products' : (cat.charAt(0).toUpperCase() + cat.slice(1));
        section.appendChild(title);

        const railWrap = document.createElement('div');
        railWrap.className = 'carousel-wrap';
        const leftBtn = document.createElement('button');
        leftBtn.className = 'carousel-arrow left';
        leftBtn.innerHTML = '&#9664;';
        leftBtn.setAttribute('aria-label', 'Scroll left');
        const rightBtn = document.createElement('button');
        rightBtn.className = 'carousel-arrow right';
        rightBtn.innerHTML = '&#9654;';
        rightBtn.setAttribute('aria-label', 'Scroll right');
        const rail = document.createElement('div');
        rail.className = 'carousel-rail';

        groups[cat].slice(0, previewLimit).forEach(({ p, i }) => {
            const card = document.createElement('div');
            card.className = 'product-card';
            const img = p.img && p.img !== '' ? p.img : getPlaceholderForCategory(p.category);
            card.setAttribute('data-category', p.category || 'all');
            // keep original index reference for add-to-cart mapping
            card.innerHTML = `<div class="img-wrap"><img src="${img}" alt="${p.name}"></div><div class="card-footer"><h3>${p.name}</h3><p class="price">${p.price}</p><button data-idx="${i}" class="add-to-cart">Add to cart</button></div>`;
            rail.appendChild(card);
        });

        const showAllWrap = document.createElement('div');
        showAllWrap.className = 'show-all-card';
        const link = document.createElement('a');
        link.className = 'show-all-link';
        link.href = `clothing.html?category=${encodeURIComponent(cat)}`;
        link.textContent = 'Show all';
        showAllWrap.appendChild(link);
        rail.appendChild(showAllWrap);

        railWrap.appendChild(leftBtn);
        railWrap.appendChild(rail);
        railWrap.appendChild(rightBtn);
        section.appendChild(railWrap);
        container.appendChild(section);

        // sizing and interaction
        const gap = 12;
        const cardEls = rail.querySelectorAll('.product-card, .show-all-card');

        function computeAndApplySizing() {
            const railWidth = Math.max(rail.clientWidth, 320);
            let visibleCount = Math.min(3, Math.floor(railWidth / 140));
            if (visibleCount < 1) visibleCount = 1;
            const itemCount = Math.max(1, cardEls.length);
            let cardWidth;
            const maxCardWidth = 300;
            if (itemCount <= visibleCount) {
                cardWidth = Math.max(100, Math.floor((railWidth - (gap * (itemCount - 1))) / itemCount));
                rail.style.overflowX = 'hidden';
            } else {
                cardWidth = Math.max(100, Math.floor((railWidth - (gap * (visibleCount - 1))) / visibleCount));
                rail.style.overflowX = 'auto';
            }
            if (cardWidth > maxCardWidth) cardWidth = maxCardWidth;
            cardEls.forEach(el => {
                el.style.minWidth = cardWidth + 'px';
                el.style.maxWidth = cardWidth + 'px';
                el.style.scrollSnapAlign = 'start';
            });
            rail.style.scrollSnapType = 'x mandatory';
            return { cardWidth, visibleCount };
        }

        let sizing = computeAndApplySizing();
        try {
            const ro = new ResizeObserver(() => { sizing = computeAndApplySizing(); });
            ro.observe(rail);
        } catch (e) {
            window.addEventListener('resize', () => { sizing = computeAndApplySizing(); });
        }

        leftBtn.addEventListener('click', () => {
            rail.scrollBy({ left: - (sizing.cardWidth + gap), behavior: 'smooth' });
        });
        rightBtn.addEventListener('click', () => {
            rail.scrollBy({ left: (sizing.cardWidth + gap), behavior: 'smooth' });
        });

        function updateArrowState() {
            const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth - 1);
            if (maxScroll <= 0) {
                leftBtn.disabled = true;
                rightBtn.disabled = true;
                try { rail.scrollLeft = 0; } catch (e) {}
            } else {
                leftBtn.disabled = rail.scrollLeft <= 0;
                rightBtn.disabled = rail.scrollLeft >= maxScroll;
            }
        }
        rail.addEventListener('scroll', updateArrowState);
        setTimeout(updateArrowState, 120);

        // touch drag support for rail
        (function () {
            let startX = 0, currentX = 0, isDown = false;
            rail.addEventListener('touchstart', (e) => {
                if (e.touches && e.touches[0]) { startX = e.touches[0].clientX; isDown = true; }
            }, { passive: true });
            rail.addEventListener('touchmove', (e) => {
                if (!isDown || !e.touches || !e.touches[0]) return;
                currentX = e.touches[0].clientX;
            }, { passive: true });
            rail.addEventListener('touchend', () => {
                if (!isDown) return;
                isDown = false;
                const dx = startX - currentX;
                const threshold = Math.max(20, (sizing.cardWidth || 140) * 0.12);
                if (dx > threshold) rail.scrollBy({ left: (sizing.cardWidth + gap), behavior: 'smooth' });
                else if (dx < -threshold) rail.scrollBy({ left: - (sizing.cardWidth + gap), behavior: 'smooth' });
                startX = currentX = 0;
            }, { passive: true });
        })();
    });

    // add-to-cart wiring for the carousel product buttons
    document.querySelectorAll('.add-to-cart').forEach(btn => {
        btn.onclick = null;
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-idx'), 10);
            const p = loadJSON('products', products)[idx];
            const img = p && p.img ? p.img : getPlaceholderForCategory(p && p.category);
            const name = p ? p.name : 'Unknown';
            const price = p ? p.price : '';
            const cidx = cart.findIndex(item => item.name === name && item.price === price && item.img === img);
            if (cidx > -1) cart[cidx].qty++;
            else cart.push({ img, name, price, qty: 1 });
            saveCart(cart);
            updateCartUI();
        });
    });
    // diagnostics: ensure cards exist; if not, try a single retry after short delay
    try {
        const found = container.querySelectorAll('.product-card').length;
        console.info('renderProducts: created product cards count =', found);
        if (!found) {
            console.warn('renderProducts: no product cards found; retrying once in 120ms');
            setTimeout(() => { try { renderProducts(); } catch (e) { console.error('renderProducts retry failed', e); } }, 120);
        }
    } catch (e) { console.warn('renderProducts diagnostics failed', e); }
}

// -------------------------
// Collection (full list) page render
// -------------------------
function renderCollectionPage() {
    const container = document.getElementById('collection-content');
    if (!container) return;
    container.innerHTML = '';
    products = loadJSON('products', products);
    const params = new URLSearchParams(window.location.search);
    let category = params.get('category');
    if (!category) {
        const path = window.location.pathname || window.location.href;
        if (path && path.toLowerCase().includes('clothing.html')) category = '__clothing_group__';
        else if (path && path.toLowerCase().includes('crafts.html')) category = '__crafts_group__';
        else category = 'all';
    }
    let filtered = [];
    if (category === 'all') filtered = products.slice();
    else if (category === '__crafts_group__') {
        const hints = ['pottery', 'potter', 'ceram', 'clay', 'ring', 'rings', 'neck', 'necklace', 'necklaces', 'bracelet', 'bracelets', 'craft', 'tray', 'candle'];
        filtered = products.filter(p => {
            const c = (p.category || '').toLowerCase();
            return hints.some(h => c.includes(h));
        });
    } else if (category === '__clothing_group__') {
        const hints = ['pottery', 'potter', 'ceram', 'clay', 'ring', 'rings', 'neck', 'necklace', 'necklaces', 'bracelet', 'bracelets', 'craft', 'tray', 'candle'];
        filtered = products.filter(p => {
            const c = (p.category || '').toLowerCase();
            return c && !hints.some(h => c.includes(h));
        });
    } else {
        const key = (category || '').toString().trim().toLowerCase();
        filtered = products.filter(p => ((p.category || 'all').toString().trim().toLowerCase()) === key);
    }

    const comp = getComparator(sortBy);
    if (comp) {
        try { filtered.sort(comp); } catch {}
    }

    const header = document.createElement('h2');
    header.textContent = category === 'all' ? 'All Products' : `${(category.charAt(0).toUpperCase() + category.slice(1))} - All Items`;
    container.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'product-grid full-list';
    filtered.forEach((p) => {
        const card = document.createElement('div');
        card.className = 'product-card';
        const img = p.img && p.img !== '' ? p.img : getPlaceholderForCategory(p.category);
        const idx = products.indexOf(p); // map to canonical product index
        card.setAttribute('data-category', p.category || 'all');
        card.setAttribute('data-colours', (p.colours || []).join(','));
        card.setAttribute('data-sizes', (p.sizes || []).join(','));
        card.innerHTML = `<div class="img-wrap"><img src="${img}" alt="${p.name}"></div><div class="card-footer"><h3>${p.name}</h3><p class="price">${p.price}</p><button data-idx="${idx}" class="add-to-cart">Add to cart</button></div>`;
        grid.appendChild(card);
    });
    container.appendChild(grid);

    document.querySelectorAll('.add-to-cart').forEach(btn => {
        btn.onclick = null;
        btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-idx'), 10);
            const p = products[idx];
            const img = p && p.img ? p.img : 'img/placeholderTop.png';
            const name = p && p.name ? p.name : 'Unknown';
            const price = p && p.price ? p.price : '';
            const cidx = cart.findIndex(item => item.name === name && item.price === price && item.img === img);
            if (cidx > -1) cart[cidx].qty++;
            else cart.push({ img, name, price, qty: 1 });
            saveCart(cart);
            updateCartUI();
        });
    });
}

// -------------------------
// Side menu categories population
// -------------------------
function populateSideMenuCategories() {
    const side = document.getElementById('side-menu');
    if (!side) return;

    // remove any previously inserted sets
    document.querySelectorAll('#nav-crafts-cats,#nav-cloth-cats,.nav-top-item').forEach(el => el.remove());

    let cats = loadJSON('categories', []);
    if (!Array.isArray(cats) || cats.length === 0) {
        const set = new Set();
        loadJSON('products', products).forEach(p => {
            if (p && p.category) set.add(p.category);
        });
        cats = Array.from(set);
    }
    if (!cats || cats.length === 0) return;

    const mapping = loadJSON('categoryTarget', {});
    const mappingCanonical = {};
    Object.keys(mapping || {}).forEach(k => {
        if (!k) return;
        mappingCanonical[k.toString().trim().toLowerCase()] = mapping[k];
    });

    const craftsHints = ['pottery', 'potter', 'ceram', 'clay', 'ring', 'rings', 'neck', 'necklace', 'necklaces', 'bracelet', 'bracelets', 'craft', 'tray', 'candle'];
    function decideTargetByKey(key) {
        if (mappingCanonical && mappingCanonical[key]) return mappingCanonical[key];
        return craftsHints.some(h => key.includes(h)) ? 'crafts' : 'clothing';
    }

    const navCrafts = document.getElementById('nav-crafts');
    const navCloth = document.getElementById('nav-clothing');

    const craftList = document.createElement('div');
    craftList.id = 'nav-crafts-cats';
    craftList.style.margin = '6px 0 0 12px';
    const clothList = document.createElement('div');
    clothList.id = 'nav-cloth-cats';
    clothList.style.margin = '6px 0 0 12px';

    // helper: compute majority product.target for a given category
    function majorityTargetForCategory(cat) {
        const key = (cat || '').toString().trim().toLowerCase();
        const prods = loadJSON('products', products).filter(p => ((p.category || '').toString().trim().toLowerCase()) === key);
        if (!prods || prods.length === 0) return null;
        const counts = { crafts: 0, clothing: 0 };
        prods.forEach(p => {
            if (p.target === 'crafts') counts.crafts++;
            else if (p.target === 'clothing') counts.clothing++;
        });
        if (counts.crafts === 0 && counts.clothing === 0) return null;
        return counts.crafts >= counts.clothing ? 'crafts' : 'clothing';
    }

    const added = new Set();
    cats.forEach(rawCat => {
        if (!rawCat) return;
        const display = rawCat.toString().trim();
        const key = display.toLowerCase();
        const mapped = mappingCanonical[key];
        const maj = majorityTargetForCategory(key);
        const target = mapped || maj || decideTargetByKey(key);
        if (added.has(key)) return;
        const a = document.createElement('a');
        a.href = `${target}.html?category=${encodeURIComponent(key)}`;
        a.textContent = (display.charAt(0).toUpperCase() + display.slice(1));
        a.style.display = 'block';
        a.style.padding = '4px 0';
        a.style.fontSize = '0.95rem';
        a.style.marginLeft = '6px';
        a.addEventListener('click', () => {
            const overlay = document.getElementById('menu-overlay'); if (overlay) overlay.remove();
            side.classList.remove('open');
        });
        if (target === 'crafts') craftList.appendChild(a);
        else clothList.appendChild(a);
        added.add(key);
    });

    function makeWrapper(navEl, listEl, targetName) {
        if (!navEl) return;
        const headerRow = document.createElement('div');
        headerRow.className = 'nav-top-item';
        headerRow.style.display = 'flex';
        headerRow.style.alignItems = 'center';
        headerRow.style.justifyContent = 'space-between';
        headerRow.style.gap = '8px';
        navEl.style.display = 'inline-block';
        const toggleBtn = document.createElement('button');
        toggleBtn.className = 'nav-top-toggle';
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-controls', listEl.id || '');
        toggleBtn.innerHTML = '\u25B6';
        toggleBtn.title = `Toggle ${targetName} categories`;
        toggleBtn.setAttribute('aria-label', `Toggle ${targetName} categories`);
        toggleBtn.style.background = 'none';
        toggleBtn.style.border = 'none';
        toggleBtn.style.cursor = 'pointer';
        toggleBtn.style.color = '#b68d40';
        toggleBtn.style.fontSize = '0.95rem';
        const parent = navEl.parentNode;
        parent.insertBefore(headerRow, navEl);
        headerRow.appendChild(navEl);
        headerRow.appendChild(toggleBtn);
        const container = document.createElement('div');
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        container.style.marginLeft = '12px';
        listEl.className = 'top-cat-list';
        listEl.classList.add('collapsed');
        container.appendChild(listEl);
        parent.insertBefore(container, headerRow.nextSibling);
        toggleBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const collapsed = listEl.classList.toggle('collapsed');
            toggleBtn.innerHTML = collapsed ? '\u25B6' : '\u25BC';
            toggleBtn.setAttribute('aria-expanded', (!collapsed).toString());
        });
        toggleBtn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleBtn.click(); }
        });
        navEl.addEventListener('click', () => {
            const overlay = document.getElementById('menu-overlay'); if (overlay) overlay.remove();
            side.classList.remove('open'); document.body.style.overflow = '';
        });
    }

    makeWrapper(navCrafts, craftList, 'crafts');
    makeWrapper(navCloth, clothList, 'clothing');
}

// -------------------------
// Menu (side) and overlay handling
// -------------------------
function setupMenuButtons() {
    const menuToggle = document.getElementById('menu-toggle');
    const sideMenu = document.getElementById('side-menu');
    const closeMenu = document.getElementById('close-menu');

    function closeMenuFunc() {
        if (!sideMenu) return;
        sideMenu.classList.remove('open');
        document.body.style.overflow = '';
        const overlay = document.getElementById('menu-overlay');
        if (overlay) overlay.remove();
    }
    function openMenu() {
        if (!sideMenu) return;
        sideMenu.classList.add('open');
        document.body.style.overflow = 'hidden';
        if (!document.getElementById('menu-overlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'menu-overlay';
            overlay.style.position = 'fixed';
            overlay.style.top = 0;
            overlay.style.left = 0;
            overlay.style.width = '100vw';
            overlay.style.height = '100vh';
            overlay.style.background = 'rgba(0,0,0,0.15)';
            overlay.style.zIndex = 999;
            overlay.addEventListener('click', closeMenuFunc);
            document.body.appendChild(overlay);
        }
    }

    if (menuToggle) { menuToggle.onclick = null; menuToggle.addEventListener('click', openMenu); }
    if (closeMenu) { closeMenu.onclick = null; closeMenu.addEventListener('click', closeMenuFunc); }

    if (!window._menuEscapeListener) {
        document.addEventListener('keydown', (e) => {
            const sm = document.getElementById('side-menu');
            if (sm && e.key === 'Escape' && sm.classList.contains('open')) {
                const overlay = document.getElementById('menu-overlay');
                sm.classList.remove('open');
                if (overlay) overlay.remove();
            }
        });
        window._menuEscapeListener = true;
    }
}

// -------------------------
// Cart dropdown toggle
// -------------------------
function setupCartDropdown() {
    const cartToggle = document.getElementById('cart-toggle');
    const cartDropdown = document.getElementById('cart-dropdown');
    if (!cartToggle || !cartDropdown) return;
    cartToggle.onclick = null;
    cartToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        cartDropdown.classList.toggle('open');
    });
    document.addEventListener('click', (e) => {
        if (!cartDropdown.contains(e.target) && !cartToggle.contains(e.target)) cartDropdown.classList.remove('open');
    });
}

// -------------------------
// Authentication (client-side, localStorage)
// -------------------------
function loadUsers() {
    try { return JSON.parse(localStorage.getItem('users') || '{}'); } catch { return {}; }
}
function saveUsers(u) { saveJSON('users', u); }

function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
}
function setCurrentUser(user) { try { localStorage.setItem('currentUser', JSON.stringify(user)); } catch {} }
function clearCurrentUser() { try { localStorage.removeItem('currentUser'); } catch {} }

function getAuthElements() {
    return {
        accountToggle: document.getElementById('account-toggle'),
        accountLabel: document.getElementById('account-label'),
        accountModal: document.getElementById('account-modal'),
        accountModalClose: document.getElementById('account-modal-close'),
        signinForm: document.getElementById('signin-form'),
        signupForm: document.getElementById('signup-form'),
        signinEmail: document.getElementById('signin-email'),
        signinPassword: document.getElementById('signin-password'),
        signupName: document.getElementById('signup-name'),
        signupEmail: document.getElementById('signup-email'),
        signupPassword: document.getElementById('signup-password'),
        profileView: document.getElementById('profile-view'),
        profileName: document.getElementById('profile-name'),
        profileEmail: document.getElementById('profile-email'),
        signinBtn: document.getElementById('signin-btn'),
        signupBtn: document.getElementById('signup-btn'),
        signoutBtn: document.getElementById('signout-btn'),
        signupError: document.getElementById('signup-error'),
        signinError: document.getElementById('signin-error'),
        showSignup: document.getElementById('show-signup'),
        showSignin: document.getElementById('show-signin')
    };
}

function openAccountModal() {
    const { accountModal } = getAuthElements();
    if (!accountModal) return;
    accountModal.classList.add('open');
    accountModal.setAttribute('aria-hidden', 'false');
}
function closeAccountModal() {
    const { accountModal } = getAuthElements();
    if (!accountModal) return;
    accountModal.classList.remove('open');
    accountModal.setAttribute('aria-hidden', 'true');
}

function showSigninView() {
    const el = getAuthElements();
    if (!el.signinForm || !el.signupForm) return;
    el.signinForm.style.display = '';
    el.signupForm.style.display = 'none';
    if (el.profileView) el.profileView.style.display = 'none';
}
function showSignupView() {
    const el = getAuthElements();
    if (!el.signinForm || !el.signupForm) return;
    el.signinForm.style.display = 'none';
    el.signupForm.style.display = '';
    if (el.profileView) el.profileView.style.display = 'none';
}
function showProfileView(user) {
    const el = getAuthElements();
    if (!el.profileView) return;
    if (el.signinForm) el.signinForm.style.display = 'none';
    if (el.signupForm) el.signupForm.style.display = 'none';
    el.profileView.style.display = '';
    if (el.profileName) el.profileName.textContent = user.name ? user.name : '';
    if (el.profileEmail) el.profileEmail.textContent = user.email ? user.email : '';
}

function updateAccountUI() {
    const el = getAuthElements();
    const current = getCurrentUser();
    if (el.accountLabel) el.accountLabel.textContent = current ? `${current.name}` : 'Sign in';
    const avatar = document.getElementById('account-avatar');
    if (avatar) {
        if (current && current.name) {
            const parts = current.name.trim().split(/\s+/);
            let initials = parts[0].charAt(0).toUpperCase();
            if (parts.length > 1) initials += parts[1].charAt(0).toUpperCase();
            avatar.textContent = initials;
            avatar.title = current.name;
        } else {
            avatar.textContent = 'S';
            avatar.title = 'Sign in';
        }
    }
}

function setupAuth() {
    const el = getAuthElements();
    if (!el.accountToggle) return;
    el.accountToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        const current = getCurrentUser();
        openAccountModal();
        if (current) showProfileView(current);
        else showSigninView();
    });

    if (el.accountModalClose) el.accountModalClose.addEventListener('click', closeAccountModal);

    // click-outside to close
    document.addEventListener('click', (e) => {
        const am = document.getElementById('account-modal');
        if (!am) return;
        if (am.classList.contains('open') && !am.querySelector('.modal-content').contains(e.target) && !document.getElementById('account-toggle').contains(e.target)) {
            closeAccountModal();
        }
    });

    if (el.showSignup) el.showSignup.addEventListener('click', (e) => { e.preventDefault(); showSignupView(); });
    if (el.showSignin) el.showSignin.addEventListener('click', (e) => { e.preventDefault(); showSigninView(); });

    if (el.signupBtn) el.signupBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const name = (el.signupName.value || '').trim();
        const email = (el.signupEmail.value || '').trim().toLowerCase();
        const pass = (el.signupPassword.value || '');
        if (el.signupError) el.signupError.textContent = '';
        if (!email || !pass || !name) { if (el.signupError) el.signupError.textContent = 'Please fill out all fields.'; return; }
        const users = loadUsers();
        if (users[email]) { if (el.signupError) el.signupError.textContent = 'An account with that email already exists.'; return; }
        users[email] = { name, email, password: pass };
        saveUsers(users);
        setCurrentUser({ name, email });
        updateAccountUI();
        if (el.profileView) showProfileView({ name, email });
    });

    if (el.signinBtn) el.signinBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const email = (el.signinEmail.value || '').trim().toLowerCase();
        const pass = (el.signinPassword.value || '');
        if (el.signinError) el.signinError.textContent = '';
        if (!email || !pass) { if (el.signinError) el.signinError.textContent = 'Please enter email and password.'; return; }
        const users = loadUsers();
        const user = users[email];
        if (!user || user.password !== pass) { if (el.signinError) el.signinError.textContent = 'Invalid email or password.'; return; }
        setCurrentUser({ name: user.name, email: user.email });
        updateAccountUI();
        if (el.profileView) showProfileView(user);
    });

    if (el.signoutBtn) el.signoutBtn.addEventListener('click', (e) => {
        e.preventDefault();
        clearCurrentUser();
        updateAccountUI();
        closeAccountModal();
    });

    updateAccountUI();
}

// -------------------------
// Filters: apply/clear
// -------------------------
let _filterTimeout = null;
let _pendingFilterRun = false;
function scheduleApplyAllFilters(delay = 80) {
    if (_filterTimeout) clearTimeout(_filterTimeout);
    _filterTimeout = setTimeout(() => { _filterTimeout = null; applyAllFilters(); }, delay);
}

function applyAllFilters() {
    const norm = (s) => s && s.toString().trim().toLowerCase();
    const activeCategories = Array.from(document.querySelectorAll('.category-tab.active')).map(b => norm(b.getAttribute('data-category'))).filter(Boolean);
    const activeColours = Array.from(document.querySelectorAll('.colour-filter.active')).map(b => norm(b.getAttribute('data-colour'))).filter(Boolean);
    const activeSizes = Array.from(document.querySelectorAll('.size-filter.active')).map(b => norm(b.getAttribute('data-size'))).filter(Boolean);
    const activeMaterials = Array.from(document.querySelectorAll('.material-filter.active')).map(b => norm(b.getAttribute('data-material'))).filter(Boolean);
    const activeStyles = Array.from(document.querySelectorAll('.style-filter.active')).map(b => norm(b.getAttribute('data-style'))).filter(Boolean);

    const allCards = Array.from(document.querySelectorAll('.product-card'));
    if (_pendingFilterRun) return;
    _pendingFilterRun = true;
    window.requestAnimationFrame(() => {
        allCards.forEach(card => {
            const cardCategory = (card.getAttribute('data-category') || 'all').toString().trim().toLowerCase();
            // Category logic: if activeCategories exist and don't include 'all', require match
            let catMatches = true;
            if (activeCategories && activeCategories.length > 0 && !activeCategories.includes('all')) {
                catMatches = activeCategories.includes(cardCategory);
            }

            const testAny = (attrName, activeList) => {
                if (!activeList || activeList.length === 0) return true;
                const valList = (card.getAttribute('data-' + attrName) || '').split(',').map(s => s.toString().trim().toLowerCase()).filter(Boolean);
                return activeList.some(v => valList.includes(v));
            };

            const matches = catMatches && testAny('colours', activeColours) && testAny('sizes', activeSizes) && testAny('materials', activeMaterials) && testAny('styles', activeStyles);
            if (!matches) card.classList.add('filtered-out'); else card.classList.remove('filtered-out');
        });
        _pendingFilterRun = false;
    });
}

function clearAllFilters() {
    document.querySelectorAll('.colour-filter, .size-filter, .material-filter, .style-filter, .category-tab').forEach(b => b.classList.remove('active'));
    const allCat = Array.from(document.querySelectorAll('.category-tab')).find(t => (t.getAttribute('data-category') || '').toString().trim().toLowerCase() === 'all');
    if (allCat) allCat.classList.add('active');
    document.querySelectorAll('.product-card').forEach(c => c.classList.remove('filtered-out'));
}

// -------------------------
// Initialize on DOM ready
// -------------------------
document.addEventListener('DOMContentLoaded', () => {
    try { runOneTimeStorageMigration(); } catch (e) { console.warn(e); }
    // If there are no products stored (fresh deploy), seed a small demo catalog so pages render.
    try {
        const existing = loadJSON('products', []);
        if (!Array.isArray(existing) || existing.length === 0) {
            const demo = [
                { name: 'Cozy Hoodie', price: '$45.00', category: 'hoodies', target: 'clothing', img: getPlaceholderForCategory('hoodies'), _created: Date.now() - 100000, _popularity: 12 },
                { name: 'Striped Top', price: '$24.00', category: 'tops', target: 'clothing', img: getPlaceholderForCategory('tops'), _created: Date.now() - 200000, _popularity: 8 },
                { name: 'Handmade Pottery Bowl', price: '$32.00', category: 'pottery', target: 'crafts', img: getPlaceholderForCategory('pottery'), _created: Date.now() - 300000, _popularity: 20 },
                { name: 'Silver Necklace', price: '$78.00', category: 'necklaces', target: 'crafts', img: getPlaceholderForCategory('necklaces'), _created: Date.now() - 400000, _popularity: 5 },
                { name: 'Comfy Ring', price: '$12.00', category: 'rings', target: 'crafts', img: getPlaceholderForCategory('rings'), _created: Date.now() - 500000, _popularity: 3 },
                { name: 'Beaded Bracelet', price: '$18.00', category: 'bracelets', target: 'crafts', img: getPlaceholderForCategory('bracelets'), _created: Date.now() - 600000, _popularity: 7 }
            ];
            saveProducts(demo);
            console.info('Seeded demo products for first-time visitors.');
        }
    } catch (e) { console.warn('seeding demo products failed', e); }
    populateSideMenuCategories();
    setupMenuButtons();
    setupCartDropdown();
    setupDropdowns();
    setupAuth();
    updateCartUI();
    updateSortLabel();
    if (document.getElementById('category-sections')) renderProducts();
    if (document.getElementById('collection-content')) renderCollectionPage();
    // ensure the active sort-option reflects persisted preference on load
    try {
        if (sortBy && sortBy !== 'none') {
            document.querySelectorAll('.sort-option').forEach(b => b.classList.remove('active'));
            const active = document.querySelector(`.sort-option[data-sort="${sortBy}"]`);
            if (active) active.classList.add('active');
        }
        const sortDropdown = document.getElementById('sortDropdown');
        if (sortDropdown) sortDropdown.setAttribute('aria-hidden', 'false');
    } catch (e) { /* non-fatal */ }
});

// Expose some functions to global for debugging if needed (keeps original accessible names)
window._shop = window._shop || {};
window._shop.renderProducts = renderProducts;
window._shop.renderCollectionPage = renderCollectionPage;
window._shop.populateSideMenuCategories = populateSideMenuCategories;
window._shop.updateCartUI = updateCartUI;
window._shop.applyAllFilters = applyAllFilters;
window._shop.clearAllFilters = clearAllFilters;
