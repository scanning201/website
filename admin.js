// Simple admin dashboard (client-side guard)
const ADMIN_EMAIL = 'admin@store.com';

function loadProducts() {
    try { return JSON.parse(localStorage.getItem('products') || '[]'); } catch { return []; }
}
function saveProducts(p) { localStorage.setItem('products', JSON.stringify(p)); }

// Helper: normalize a price string to a numeric string with two decimals (e.g. '7.5' -> '7.50')
function normalizePriceString(s) {
    if (!s && s !== 0) return '';
    const cleaned = String(s).replace(/[^0-9,\.\-]/g, '').replace(/,/g, '.');
    // allow only one dot
    const parts = cleaned.split('.');
    const head = parts.shift();
    const tail = parts.join('');
    const numeric = head + (tail ? '.' + tail : '');
    const num = parseFloat(numeric);
    if (isNaN(num)) return '';
    return num.toFixed(2);
}

function getCurrentUser() {
    try { return JSON.parse(localStorage.getItem('currentUser') || 'null'); } catch { return null; }
}

function renderProductList() {
    const list = document.getElementById('product-list');
    // normalize stored products' category values to a canonical form (trim + lower)
    const prods = loadProducts();
    let prodsChanged = false;
    prods.forEach(p => {
        const raw = (p.category || '').toString();
        const norm = raw.trim().toLowerCase();
        if (raw !== norm) { p.category = norm; prodsChanged = true; }
    });
    if (prodsChanged) saveProducts(prods);
    list.innerHTML = '';

    // group by category
    const groups = {};
    prods.forEach((p, i) => {
        const cat = p.category || 'uncategorized';
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push({ p, i });
    });

    // load stored categories list (persisted by admin)
    function loadCategories() {
        try { return JSON.parse(localStorage.getItem('categories') || 'null'); } catch { return null; }
    }
    function saveCategories(cats) { localStorage.setItem('categories', JSON.stringify(cats)); }

    // ensure there is a categories array; build from product groups if not present
    let categories = loadCategories();
    if (!Array.isArray(categories)) {
        categories = Object.keys(groups).filter(k => k !== 'uncategorized');
        // keep uncategorized group last if present
        if (groups['uncategorized']) categories.push('uncategorized');
        saveCategories(categories);
    }

    // populate category select in admin form using stored categories
    const catSelect = document.getElementById('prod-category');
    if (catSelect) {
        // remove all options and recreate default + categories
        catSelect.innerHTML = '<option value="">(none)</option>';
        categories.forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat === 'uncategorized' ? '' : cat;
            // display nicely-capitalized label
            opt.textContent = cat === 'uncategorized' ? '(none)' : (cat.charAt(0).toUpperCase() + cat.slice(1));
            catSelect.appendChild(opt);
        });
    }
    // ensure prod-target exists and set options (keep as is, just ensure element present)
    const prodTargetEl = document.getElementById('prod-target');

    // For each category (use categories ordering) render an expandable section with products and an Add New button
    const orderedCats = categories.concat(Object.keys(groups).filter(k => !categories.includes(k)));
    orderedCats.forEach(cat => {
        const items = groups[cat] || [];
        const section = document.createElement('div');
        section.className = 'admin-cat-section expanded';

    const header = document.createElement('div');
    header.className = 'admin-cat-header';
    // include a chevron indicator for collapse/expand
    header.innerHTML = `<span class="admin-chev" aria-hidden="true">&#9656;</span><div class="admin-cat-title"><strong>${cat}</strong> <span class="admin-count">(${groups[cat].length})</span></div>`;
        const addBtn = document.createElement('button');
        addBtn.textContent = 'Add New';
        addBtn.className = 'admin-add-new';
        addBtn.addEventListener('click', (ev) => {
            ev.stopPropagation(); // prevent toggling
            // clear form and prefill category select
            document.getElementById('product-form').reset();
            document.getElementById('prod-idx').value = '';
            const sel = document.getElementById('prod-category');
            if (sel) sel.value = (cat === 'uncategorized' ? '' : cat);
            const prev = document.getElementById('prod-img-preview'); if (prev) prev.innerHTML = '';
            // switch to add panel
            const showAddPanel = () => {
                document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
                const ap = document.getElementById('add-panel'); if (ap) ap.style.display = '';
                // highlight menu
                document.querySelectorAll('.adm-menu-btn').forEach(b=>b.classList.remove('active'));
                const btn = document.querySelector('.adm-menu-btn[data-panel="add-panel"]'); if (btn) btn.classList.add('active');
                const nameIn = document.getElementById('prod-name'); if (nameIn) nameIn.focus();
            };
            showAddPanel();
        });
        header.appendChild(addBtn);
        section.appendChild(header);

        const body = document.createElement('div');
        body.className = 'admin-cat-body';

    items.forEach(({ p, i }) => {
            const row = document.createElement('div');
            row.className = 'admin-row';
            const thumbSrc = (p.img && p.img !== '') ? p.img : (typeof getPlaceholderForCategory === 'function' ? getPlaceholderForCategory(p.category) : 'img/placeholderTop.png');
            row.innerHTML = `
                <div class="admin-thumb"><img src="${thumbSrc}" alt="${p.name}"></div>
                <div class="admin-meta">
                    <div class="admin-title"><strong>${p.name}</strong></div>
                    <div class="admin-sub">${p.price} <span class="admin-cat-label">${p.category || ''}</span> <span class="admin-target-label">${p.target ? '['+p.target+']' : ''}</span></div>
                    <div class="admin-badges"></div>
                </div>
                <div class="admin-actions">
                    <button data-idx="${i}" class="edit-prod edit-btn" title="Edit product \u2014 opens form">✎ Edit</button>
                    <button data-idx="${i}" class="del-prod del-btn" title="Delete product \u2014 permanently removes">🗑 Delete</button>
                </div>
            `;
            body.appendChild(row);
        });

    section.appendChild(body);
    // show count even if 0
    const countSpan = header.querySelector('.admin-count');
    if (countSpan) countSpan.textContent = `(${items.length})`;
        list.appendChild(section);

        // toggle expand/collapse on header click
        header.style.cursor = 'pointer';
        header.addEventListener('click', (e) => {
            // ignore if Add New was clicked
            if (e.target && e.target.classList && e.target.classList.contains('admin-add-new')) return;
            section.classList.toggle('expanded');
        });
    });

    // wire edit/delete buttons (delegated)
    list.querySelectorAll('.edit-prod').forEach(b => b.addEventListener('click', () => {
        const idx = parseInt(b.getAttribute('data-idx'));
        const p = loadProducts()[idx];
        document.getElementById('prod-idx').value = idx;
        document.getElementById('prod-name').value = p.name;
        // populate price input without currency symbol
        document.getElementById('prod-price').value = (p.price || '').replace(/[^0-9,\.\-]/g, '');
    const sel = document.getElementById('prod-category');
    if (sel) sel.value = p.category || '';
        const tsel = document.getElementById('prod-target'); if (tsel) tsel.value = p.target || '';
    const coloursEl = document.getElementById('prod-colours'); if (coloursEl) coloursEl.value = (p.colours || []).join(', ');
    const sizesEl = document.getElementById('prod-sizes'); if (sizesEl) sizesEl.value = (p.sizes || []).join(', ');
    const materialsEl = document.getElementById('prod-materials'); if (materialsEl) materialsEl.value = (p.materials || []).join(', ');
    const stylesEl = document.getElementById('prod-styles'); if (stylesEl) stylesEl.value = (p.styles || []).join(', ');
        // populate preview with existing image (data URL or URL)
        const preview = document.getElementById('prod-img-preview');
        preview.innerHTML = '';
    const imgSrc = (p.img && p.img !== '') ? p.img : (typeof getPlaceholderForCategory === 'function' ? getPlaceholderForCategory(p.category) : 'img/placeholderTop.png');
        const imgEl = document.createElement('img');
        imgEl.src = imgSrc;
        imgEl.style.maxWidth = '120px';
        imgEl.style.maxHeight = '80px';
        imgEl.alt = p.name || '';
        preview.appendChild(imgEl);
        // clear file input
        const fileInput = document.getElementById('prod-img-file');
        if (fileInput) fileInput.value = '';
        // switch to add/edit panel so form is visible
        document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
        const ap = document.getElementById('add-panel'); if (ap) ap.style.display = '';
        document.querySelectorAll('.adm-menu-btn').forEach(b=>b.classList.remove('active'));
        const btn = document.querySelector('.adm-menu-btn[data-panel="add-panel"]'); if (btn) btn.classList.add('active');
    }));

    list.querySelectorAll('.del-prod').forEach(b => b.addEventListener('click', () => {
        const idx = parseInt(b.getAttribute('data-idx'));
        const p = loadProducts();
        p.splice(idx,1);
        saveProducts(p);
        renderProductList();
        // update store display
        if (typeof renderProducts === 'function') renderProducts();
    }));
}

// Category manager UI functions (exposed to setup)
function renderCategoryManager() {
    const mgr = document.getElementById('category-manager');
    if (!mgr) return;
    let cats = [];
    try { cats = JSON.parse(localStorage.getItem('categories') || '[]'); } catch { cats = []; }
    mgr.innerHTML = '';
    if (cats.length === 0) {
        mgr.textContent = 'No categories defined.';
        return;
    }
    cats.forEach((c, idx) => {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        row.style.gap = '8px';
        const label = document.createElement('span');
        label.textContent = c;
        // target select (crafts or clothing)
        const targetSel = document.createElement('select');
        targetSel.style.marginLeft = '8px';
        const optC = document.createElement('option'); optC.value = 'crafts'; optC.textContent = 'Crafts';
        const optL = document.createElement('option'); optL.value = 'clothing'; optL.textContent = 'Clothing';
        targetSel.appendChild(optC); targetSel.appendChild(optL);
        // load existing mapping
        let mappings = {};
        try { mappings = JSON.parse(localStorage.getItem('categoryTarget') || '{}'); } catch { mappings = {}; }
        targetSel.value = mappings[c] || (c && c.toLowerCase().includes('pottery') ? 'crafts' : 'clothing');
        targetSel.addEventListener('change', () => {
            mappings[c] = targetSel.value;
            localStorage.setItem('categoryTarget', JSON.stringify(mappings));
            // re-render side menu categories
            if (typeof populateSideMenuCategories === 'function') populateSideMenuCategories();
        });
        const del = document.createElement('button');
        del.textContent = 'Remove';
        del.style.marginLeft = '8px';
        del.addEventListener('click', () => {
            // remove category safely: reassign products to none and update categories
            const ok = confirm(`Remove category "${c}"? Products in this category will be moved to (none).`);
            if (!ok) return;
            const prods = loadProducts();
            prods.forEach(p => { if (p.category === c) p.category = ''; });
            saveProducts(prods);
            cats.splice(idx,1);
            localStorage.setItem('categories', JSON.stringify(cats));
            renderProductList();
            if (typeof renderProducts === 'function') renderProducts();
            renderCategoryManager();
        });
        row.appendChild(label);
        row.appendChild(targetSel);
        row.appendChild(del);
        mgr.appendChild(row);
    });
}

function setupAdmin() {
    const user = getCurrentUser();
    const msg = document.getElementById('admin-message');
    if (!user || user.email !== ADMIN_EMAIL) {
        if (msg) msg.textContent = 'Access denied. Please sign in as admin.';
        // disable form
        document.getElementById('product-form').style.display = 'none';
        return;
    }
    if (msg) msg.textContent = `Signed in as admin: ${user.email}`;
    renderProductList();
    // render category manager UI
    renderCategoryManager();

    // admin menu buttons: toggle panels
    document.querySelectorAll('.adm-menu-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const panelId = btn.getAttribute('data-panel');
            document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
            const p = document.getElementById(panelId);
            if (p) p.style.display = '';
            document.querySelectorAll('.adm-menu-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        });
    });

    // diagnostics button: show category mapping, majority counts and products
    const diagBtn = document.getElementById('admin-diagnostics');
    if (diagBtn) {
        diagBtn.addEventListener('click', () => {
            document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
            const dp = document.getElementById('diagnostics-panel'); if (dp) dp.style.display = '';
            document.querySelectorAll('.adm-menu-btn').forEach(b => b.classList.remove('active'));
            diagBtn.classList.add('active');
            // build output
            let out = '';
            const cats = (() => { try { return JSON.parse(localStorage.getItem('categories') || '[]'); } catch { return []; }})();
            // canonicalize mapping keys for display
            const rawMapping = (() => { try { return JSON.parse(localStorage.getItem('categoryTarget') || '{}'); } catch { return {}; }})();
            const mapping = {};
            Object.keys(rawMapping || {}).forEach(k => { if (k) mapping[k.trim().toLowerCase()] = rawMapping[k]; });
            const prods = loadProducts();
            out += 'Categories (stored): ' + JSON.stringify(cats) + '\n\n';
            out += 'categoryTarget mapping: ' + JSON.stringify(mapping) + '\n\n';
            out += 'Products:\n';
            prods.forEach((p, i) => {
                out += `  [${i}] name=${p.name} category=${p.category || ''} target=${p.target || ''}\n`;
            });
            out += '\nMajority target per category:\n';
            const set = new Set(prods.map(p=> (p.category||'').toString()).filter(Boolean));
            set.forEach(cat => {
                const list = prods.filter(p => (p.category||'') === cat);
                const counts = { crafts: 0, clothing: 0 };
                list.forEach(p => { if (p.target==='crafts') counts.crafts++; else if (p.target==='clothing') counts.clothing++; });
                out += `  ${cat}: crafts=${counts.crafts} clothing=${counts.clothing} => majority=${counts.crafts>=counts.clothing? 'crafts':'clothing'}\n`;
            });
            const el = document.getElementById('diagnostics-output'); if (el) el.textContent = out;
        });
    }

    // handle image file selection and convert to data URL
    const fileInput = document.getElementById('prod-img-file');
    let lastUploadedDataUrl = null;
    if (fileInput) {
        fileInput.addEventListener('change', (ev) => {
            const f = ev.target.files && ev.target.files[0];
            if (!f) return;
            const reader = new FileReader();
            reader.onload = function(evt) {
                lastUploadedDataUrl = evt.target.result;
                const preview = document.getElementById('prod-img-preview');
                preview.innerHTML = '';
                const imgEl = document.createElement('img');
                imgEl.src = lastUploadedDataUrl;
                imgEl.style.maxWidth = '120px';
                imgEl.style.maxHeight = '80px';
                imgEl.alt = document.getElementById('prod-name').value || '';
                preview.appendChild(imgEl);
            };
            reader.readAsDataURL(f);
        });
    }

    // Remove image button: clear preview and mark image as intentionally removed
    const removeBtn = document.getElementById('remove-img');
    if (removeBtn) {
        removeBtn.addEventListener('click', () => {
            lastUploadedDataUrl = ''; // empty string means remove existing image
            const preview = document.getElementById('prod-img-preview'); if (preview) preview.innerHTML = '';
            const fileIn = document.getElementById('prod-img-file'); if (fileIn) fileIn.value = '';
        });
    }

    // Add category button handler
    const addCatBtn = document.getElementById('add-category');
    if (addCatBtn) {
        addCatBtn.addEventListener('click', () => {
            const nameIn = document.getElementById('new-category');
            if (!nameIn) return;
            const raw = (nameIn.value || '').trim();
            if (!raw) return alert('Enter a category name');
            const norm = raw.toLowerCase();
            let cats = [];
            try { cats = JSON.parse(localStorage.getItem('categories') || '[]'); } catch { cats = []; }
            if (cats.includes(norm)) { alert('Category already exists'); return; }
            cats.push(norm);
            localStorage.setItem('categories', JSON.stringify(cats));
            nameIn.value = '';
            renderProductList();
            renderCategoryManager();
        });
    }

        // price input sanitization: disallow letters and format to numeric-like input on input
        const priceInput = document.getElementById('prod-price');
        if (priceInput) {
            // when editing existing product, ensure we populate a bare numeric value
            priceInput.addEventListener('input', (ev) => {
                // keep digits, dot and comma, remove letters
                const raw = ev.target.value;
                const cleaned = raw.replace(/[^0-9,\.\-]/g, '');
                if (cleaned !== raw) ev.target.value = cleaned;
            });
        }

    document.getElementById('save-prod').addEventListener('click', (e) => {
        e.preventDefault();
        const idxRaw = document.getElementById('prod-idx').value;
        const idxNum = idxRaw === '' ? NaN : parseInt(idxRaw, 10);
        let name = document.getElementById('prod-name').value.trim();
    const rawPrice = document.getElementById('prod-price').value.trim();
        // normalize price to numeric format with two decimals
        const normalized = normalizePriceString(rawPrice);
        const price = normalized ? '£' + normalized : '';
    const categoryRaw = document.getElementById('prod-category').value.trim();
    const category = categoryRaw ? categoryRaw.toLowerCase() : '';
    // Attribute inputs removed from admin UI — keep empty arrays for compatibility
    const colours = [];
    const sizes = [];
    const materials = [];
    const styles = [];
        const target = (document.getElementById('prod-target').value || '').trim();
        // prefer uploaded image (data URL) if present, else leave existing img
        let img = null;
        if (lastUploadedDataUrl) img = lastUploadedDataUrl;
        else {
            // if editing existing, try to keep current preview img
            const preview = document.getElementById('prod-img-preview');
            const existing = preview.querySelector('img');
            img = existing ? existing.src : '';
        }
        const p = loadProducts();
        // If editing, prompt for confirmation if any main fields changed
        let changed = false;
        if (!isNaN(idxNum) && p[idxNum]) {
            const existing = p[idxNum];
            if (existing.name !== name || existing.price !== price || existing.category !== category || existing.img !== img) changed = true;
        } else {
            changed = true;
        }
        if (changed) {
            const ok = confirm('You are about to save changes to the product. Are you sure?');
            if (!ok) return;
        }
        // If editing, keep existing name if name left blank
        if (!name && !isNaN(idxNum) && p[idxNum] && p[idxNum].name) {
            name = p[idxNum].name;
        }
        // If still no name, provide a fallback
        if (!name) name = 'Unnamed product';

        if (isNaN(idxNum)) {
            p.push({ name, price, category, target, colours, sizes, materials, styles, img });
        } else {
            p[idxNum] = { name, price, category, target, colours, sizes, materials, styles, img };
        }
        // ensure category exists in categories list so side menu can show it
        if (category) {
            try {
                let cats = JSON.parse(localStorage.getItem('categories') || '[]');
                if (!Array.isArray(cats)) cats = [];
                // categories should be stored in normalized form
                const norm = category.toString().trim().toLowerCase();
                if (!cats.includes(norm)) {
                    cats.push(norm);
                    localStorage.setItem('categories', JSON.stringify(cats));
                }
            } catch (e) { /* ignore */ }
        }
        // If admin wants to apply this product's target to the whole category, update categoryTarget mapping
        try {
            const apply = document.getElementById('apply-target-to-category');
            if (apply && apply.checked && category) {
                let mappings = {};
                try { mappings = JSON.parse(localStorage.getItem('categoryTarget') || '{}'); } catch { mappings = {}; }
                // canonicalize existing mapping keys
                const canon = {};
                Object.keys(mappings || {}).forEach(k => { if (k) canon[k.trim().toLowerCase()] = mappings[k]; });
                canon[category] = target || '';
                localStorage.setItem('categoryTarget', JSON.stringify(canon));
            }
        } catch (e) { /* ignore */ }
        saveProducts(p);
        renderProductList();
    if (typeof renderProducts === 'function') renderProducts();
    // re-populate side menu and refresh collection view (if present)
    if (typeof populateSideMenuCategories === 'function') populateSideMenuCategories();
    if (typeof renderCollectionPage === 'function') renderCollectionPage();
        document.getElementById('product-form').reset();
        // clear preview and lastUploadedDataUrl
        const prev = document.getElementById('prod-img-preview'); if (prev) prev.innerHTML = '';
        lastUploadedDataUrl = null;
        document.getElementById('prod-idx').value = '';
    });

    document.getElementById('clear-prod').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('product-form').reset();
        document.getElementById('prod-idx').value = '';
        const prev = document.getElementById('prod-img-preview'); if (prev) prev.innerHTML = '';
        lastUploadedDataUrl = null;
        const fileIn = document.getElementById('prod-img-file'); if (fileIn) fileIn.value = '';
    });
}

document.addEventListener('DOMContentLoaded', setupAdmin);
