/* ==========================================================================
   ADMIN.JS - DR PRESSION
   Authentification Supabase Auth + vérification table admin_users,
   Tableau de bord, gestion des demandes (statuts, appel, WhatsApp, carte),
   gestion galerie photos/vidéos (Supabase Storage) & paramètres.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    const supabase = window.drSupabase;
    const BUCKET = window.DR_STORAGE_BUCKET || 'gallery-media';
    const MAX_FILE_BYTES = 45 * 1024 * 1024; // 45 Mo
    const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

    // Éléments généraux
    const loginScreen = document.getElementById('loginScreen');
    const dashboardScreen = document.getElementById('dashboardScreen');
    const loginForm = document.getElementById('adminLoginForm');
    const loginError = document.getElementById('loginError');
    const loginBtn = document.getElementById('loginBtn');
    const adminUserEmail = document.getElementById('adminUserEmail');
    const settingsAdminEmail = document.getElementById('settingsAdminEmail');
    const logoutBtn = document.getElementById('logoutBtn');
    const adminToast = document.getElementById('adminToast');

    // Navigation & mobile
    const adminMenuBtn = document.getElementById('adminMenuBtn');
    const adminSidebar = document.getElementById('adminSidebar');
    const adminSidebarClose = document.getElementById('adminSidebarClose');
    const adminSidebarOverlay = document.getElementById('adminSidebarOverlay');
    const navItems = document.querySelectorAll('.admin-nav-item');
    const tabPanels = document.querySelectorAll('.admin-tab-panel');
    const navNewCount = document.getElementById('navNewCount');

    // Demandes & stats
    const statTotal = document.getElementById('statTotal');
    const statNew = document.getElementById('statNew');
    const statProgress = document.getElementById('statProgress');
    const statDone = document.getElementById('statDone');
    const recentRequestsList = document.getElementById('recentRequestsList');
    const allRequestsList = document.getElementById('allRequestsList');
    const statusFilterBar = document.getElementById('statusFilterBar');
    const dashboardRefreshBtn = document.getElementById('dashboardRefreshBtn');
    const requestsRefreshBtn = document.getElementById('requestsRefreshBtn');
    const goToRequestsBtn = document.getElementById('goToRequestsBtn');

    // Modale détails demande
    const requestDetailModal = document.getElementById('requestDetailModal');
    const requestModalBody = document.getElementById('requestModalBody');
    const closeRequestModal = document.getElementById('closeRequestModal');

    // Galerie
    const galleryUploadForm = document.getElementById('galleryUploadForm');
    const uploadMediaBtn = document.getElementById('uploadMediaBtn');
    const uploadBtnText = document.getElementById('uploadBtnText');
    const galleryRefreshBtn = document.getElementById('galleryRefreshBtn');
    const adminGalleryGrid = document.getElementById('adminGalleryGrid');

    // Modale édition média
    const galleryEditModal = document.getElementById('galleryEditModal');
    const galleryEditForm = document.getElementById('galleryEditForm');
    const closeEditModal = document.getElementById('closeEditModal');
    const cancelEditModal = document.getElementById('cancelEditModal');

    // Paramètres
    const changePasswordForm = document.getElementById('changePasswordForm');
    const changePwdBtn = document.getElementById('changePwdBtn');

    // État en mémoire
    let allRequests = [];
    let allMedia = [];
    let currentStatusFilter = 'Toutes';
    let toastTimer = null;
    let isUploading = false;

    // ------------------------------------------------------------------
    // UTILITAIRES
    // ------------------------------------------------------------------
    function showToast(message, type = 'success') {
        if (!adminToast) return;
        adminToast.textContent = message;
        adminToast.className = `alert-box ${type}`;
        adminToast.style.display = 'block';
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            adminToast.style.display = 'none';
        }, 5000);
    }

    function showLoginError(message) {
        if (!loginError) return;
        loginError.textContent = message;
        loginError.style.display = 'block';
    }

    function hideLoginError() {
        if (!loginError) return;
        loginError.style.display = 'none';
        loginError.textContent = '';
    }

    function isSafeHttpUrl(url) {
        if (typeof url !== 'string') return false;
        return /^https?:\/\//i.test(url.trim());
    }

    function normalizeWhatsAppNumber(rawPhone) {
        let digits = String(rawPhone || '').replace(/\D/g, '');
        if (digits.startsWith('00')) digits = digits.slice(2);
        if (digits.length === 8) digits = '228' + digits;
        return digits;
    }

    function normalizeTelHref(rawPhone) {
        const cleaned = String(rawPhone || '').replace(/[\s().-]/g, '');
        if (/^[0-9]{8}$/.test(cleaned)) return `tel:+228${cleaned}`;
        return `tel:${cleaned}`;
    }

    function formatDate(iso) {
        if (!iso) return '—';
        try {
            return new Date(iso).toLocaleString('fr-FR', {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch {
            return iso;
        }
    }

    function statusClass(status) {
        if (status === 'En cours') return 'status-progress';
        if (status === 'Traitée') return 'status-done';
        return 'status-new';
    }

    function getMapsUrl(req) {
        if (req.maps_url && isSafeHttpUrl(req.maps_url)) return req.maps_url.trim();
        if (req.latitude !== null && req.latitude !== undefined && req.longitude !== null && req.longitude !== undefined) {
            return `https://www.google.com/maps?q=${encodeURIComponent(req.latitude)},${encodeURIComponent(req.longitude)}`;
        }
        return null;
    }

    function getPublicMediaUrl(storagePath) {
        if (!storagePath) return '';
        if (isSafeHttpUrl(storagePath)) return storagePath;
        if (!supabase) return '';
        const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
        return data?.publicUrl || '';
    }

    function getSafeExtension(file) {
        const map = {
            'image/jpeg': 'jpg',
            'image/png': 'png',
            'image/webp': 'webp',
            'image/gif': 'gif',
            'video/mp4': 'mp4',
            'video/webm': 'webm',
            'video/quicktime': 'mov'
        };
        return map[file.type] || 'bin';
    }

    // ------------------------------------------------------------------
    // NAVIGATION MOBILE & ONGLETS
    // ------------------------------------------------------------------
    function openSidebar() {
        adminSidebar?.classList.add('is-open');
        adminSidebarOverlay?.classList.add('is-open');
        adminMenuBtn?.setAttribute('aria-expanded', 'true');
    }

    function closeSidebar() {
        adminSidebar?.classList.remove('is-open');
        adminSidebarOverlay?.classList.remove('is-open');
        adminMenuBtn?.setAttribute('aria-expanded', 'false');
    }

    function switchTab(tabName) {
        navItems.forEach((btn) => {
            btn.classList.toggle('is-active', btn.dataset.tab === tabName);
        });
        tabPanels.forEach((panel) => {
            panel.classList.toggle('is-active', panel.id === `tab-${tabName}`);
        });
        closeSidebar();
    }

    adminMenuBtn?.addEventListener('click', openSidebar);
    adminSidebarClose?.addEventListener('click', closeSidebar);
    adminSidebarOverlay?.addEventListener('click', closeSidebar);
    navItems.forEach((btn) => {
        btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    goToRequestsBtn?.addEventListener('click', () => switchTab('demandes'));

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeSidebar();
            closeModal(requestDetailModal);
            closeModal(galleryEditModal);
        }
    });

    function openModal(modalEl) {
        if (!modalEl) return;
        modalEl.classList.add('is-open');
        modalEl.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeModal(modalEl) {
        if (!modalEl) return;
        modalEl.classList.remove('is-open');
        modalEl.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    closeRequestModal?.addEventListener('click', () => closeModal(requestDetailModal));
    requestDetailModal?.addEventListener('click', (e) => {
        if (e.target === requestDetailModal) closeModal(requestDetailModal);
    });

    closeEditModal?.addEventListener('click', () => closeModal(galleryEditModal));
    cancelEditModal?.addEventListener('click', () => closeModal(galleryEditModal));
    galleryEditModal?.addEventListener('click', (e) => {
        if (e.target === galleryEditModal) closeModal(galleryEditModal);
    });

    // ------------------------------------------------------------------
    // AUTHENTIFICATION SUPABASE & VÉRIFICATION ADMIN
    // ------------------------------------------------------------------
    async function verifyIsAdmin(user) {
        if (!supabase || !user) return false;
        const { data, error } = await supabase
            .from('admin_users')
            .select('user_id')
            .eq('user_id', user.id)
            .maybeSingle();

        return !error && Boolean(data);
    }

    function showLoginView() {
        loginScreen.style.display = 'flex';
        dashboardScreen.style.display = 'none';
        allRequests = [];
        allMedia = [];
        if (toastTimer) {
            clearTimeout(toastTimer);
            toastTimer = null;
        }
    }

    async function showDashboardView(user) {
        loginScreen.style.display = 'none';
        dashboardScreen.style.display = 'flex';
        if (adminUserEmail) adminUserEmail.textContent = user.email || '';
        if (settingsAdminEmail) settingsAdminEmail.textContent = user.email || '';
        await Promise.all([loadRequests(), loadGallery()]);
    }

    async function initAuth() {
        if (!supabase) {
            showLoginError("Configuration Supabase absente. Vérifiez que supabase-config.js est bien présent.");
            return;
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
            const allowed = await verifyIsAdmin(session.user);
            if (allowed) {
                await showDashboardView(session.user);
            } else {
                await supabase.auth.signOut();
                showLoginView();
                showLoginError("Ce compte n'est pas autorisé à accéder à l'administration.");
            }
        } else {
            showLoginView();
        }
    }

    loginForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        hideLoginError();

        if (!supabase) {
            showLoginError("Connexion Supabase non disponible.");
            return;
        }

        const email = document.getElementById('adminEmail').value.trim();
        const password = document.getElementById('adminPassword').value;

        if (!email || !password) {
            showLoginError("Veuillez saisir votre e-mail et votre mot de passe.");
            return;
        }

        loginBtn.disabled = true;
        try {
            const { data, error } = await supabase.auth.signInWithPassword({ email, password });
            if (error || !data.user) {
                showLoginError("E-mail ou mot de passe incorrect.");
                return;
            }

            const allowed = await verifyIsAdmin(data.user);
            if (!allowed) {
                await supabase.auth.signOut();
                showLoginError("Accès refusé : ce compte n'est pas administrateur.");
                return;
            }

            loginForm.reset();
            await showDashboardView(data.user);
        } catch {
            showLoginError("Erreur réseau lors de la connexion. Vérifiez votre connexion internet.");
        } finally {
            loginBtn.disabled = false;
        }
    });

    logoutBtn?.addEventListener('click', async () => {
        if (supabase) {
            await supabase.auth.signOut();
        }
        closeSidebar();
        closeModal(requestDetailModal);
        closeModal(galleryEditModal);
        showLoginView();
    });

    // ------------------------------------------------------------------
    // GESTION DES DEMANDES D'INTERVENTION
    // ------------------------------------------------------------------
    async function loadRequests() {
        if (!supabase) return;
        try {
            const { data, error } = await supabase
                .from('intervention_requests')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                showToast("Impossible de charger les demandes : " + error.message, 'danger');
                return;
            }

            allRequests = Array.isArray(data) ? data : [];
            renderStats();
            renderRequestsList(recentRequestsList, allRequests.slice(0, 5), "Aucune demande reçue pour le moment.");
            renderFilteredRequests();
        } catch {
            showToast("Erreur réseau lors du chargement des demandes.", 'danger');
        }
    }

    function renderStats() {
        const total = allRequests.length;
        const countNew = allRequests.filter((r) => r.status === 'Nouvelle').length;
        const countProgress = allRequests.filter((r) => r.status === 'En cours').length;
        const countDone = allRequests.filter((r) => r.status === 'Traitée').length;

        if (statTotal) statTotal.textContent = String(total);
        if (statNew) statNew.textContent = String(countNew);
        if (statProgress) statProgress.textContent = String(countProgress);
        if (statDone) statDone.textContent = String(countDone);
        if (navNewCount) {
            navNewCount.textContent = String(countNew);
            navNewCount.style.display = countNew > 0 ? 'inline-flex' : 'none';
        }
    }

    function renderFilteredRequests() {
        const filtered = currentStatusFilter === 'Toutes'
            ? allRequests
            : allRequests.filter((r) => r.status === currentStatusFilter);
        renderRequestsList(allRequestsList, filtered, "Aucune demande dans cette catégorie.");
    }

    function renderRequestsList(container, items, emptyText) {
        if (!container) return;
        container.innerHTML = '';

        if (!items.length) {
            const p = document.createElement('p');
            p.className = 'empty-state';
            p.textContent = emptyText;
            container.appendChild(p);
            return;
        }

        items.forEach((req) => {
            const row = document.createElement('article');
            row.className = 'request-row';

            const info = document.createElement('div');
            info.className = 'request-row-info';

            const top = document.createElement('div');
            top.className = 'request-row-top';

            const nameEl = document.createElement('strong');
            nameEl.textContent = req.customer_name;
            top.appendChild(nameEl);

            const badge = document.createElement('span');
            badge.className = `status-badge ${statusClass(req.status)}`;
            badge.textContent = req.status;
            top.appendChild(badge);

            const serviceEl = document.createElement('div');
            serviceEl.className = 'request-row-service';
            serviceEl.textContent = req.service_category;

            const metaEl = document.createElement('div');
            metaEl.className = 'request-row-meta';
            metaEl.textContent = `${req.phone} • ${formatDate(req.created_at)}`;

            info.appendChild(top);
            info.appendChild(serviceEl);
            info.appendChild(metaEl);

            const actions = document.createElement('div');
            actions.className = 'request-row-actions';

            const detailBtn = document.createElement('button');
            detailBtn.type = 'button';
            detailBtn.className = 'btn btn-outline btn-sm';
            detailBtn.innerHTML = '<i class="fa-solid fa-eye"></i><span>Détails</span>';
            detailBtn.addEventListener('click', () => openRequestDetail(req));
            actions.appendChild(detailBtn);

            const callLink = document.createElement('a');
            callLink.href = normalizeTelHref(req.phone);
            callLink.className = 'btn btn-primary btn-sm';
            callLink.innerHTML = '<i class="fa-solid fa-phone"></i>';
            callLink.setAttribute('aria-label', `Appeler ${req.customer_name}`);
            actions.appendChild(callLink);

            const waDigits = normalizeWhatsAppNumber(req.phone);
            if (waDigits.length >= 8) {
                const waLink = document.createElement('a');
                const waText = encodeURIComponent(`Bonjour ${req.customer_name}, ici HOUNZE JUSTIN (Dr PRESSION) suite à votre demande pour : ${req.service_category}.`);
                waLink.href = `https://wa.me/${waDigits}?text=${waText}`;
                waLink.target = '_blank';
                waLink.rel = 'noopener noreferrer';
                waLink.className = 'btn btn-whatsapp btn-sm';
                waLink.innerHTML = '<i class="fa-brands fa-whatsapp"></i>';
                waLink.setAttribute('aria-label', `WhatsApp ${req.customer_name}`);
                actions.appendChild(waLink);
            }

            row.appendChild(info);
            row.appendChild(actions);
            container.appendChild(row);
        });
    }

    function openRequestDetail(req) {
        if (!requestModalBody) return;
        requestModalBody.innerHTML = '';

        const grid = document.createElement('div');
        grid.className = 'detail-list';

        function addDetail(label, value) {
            if (!value) return;
            const item = document.createElement('div');
            item.className = 'detail-item';
            const lbl = document.createElement('span');
            lbl.className = 'detail-label';
            lbl.textContent = label;
            const val = document.createElement('p');
            val.className = 'detail-value';
            val.textContent = value;
            item.appendChild(lbl);
            item.appendChild(val);
            grid.appendChild(item);
        }

        addDetail('Client', req.customer_name);
        addDetail('Téléphone', req.phone);
        addDetail('E-mail', req.email);
        addDetail('Service demandé', req.service_category);
        addDetail('Date de réception', formatDate(req.created_at));
        addDetail('Description', req.message);
        addDetail('Localisation indiquée', req.location_text);

        const hasCoords =
            req.latitude !== null && req.latitude !== undefined && req.latitude !== '' &&
            req.longitude !== null && req.longitude !== undefined && req.longitude !== '' &&
            Number.isFinite(Number(req.latitude)) && Number.isFinite(Number(req.longitude));

        const lat = hasCoords ? Number(req.latitude) : null;
        const lng = hasCoords ? Number(req.longitude) : null;

        if (hasCoords) {
            addDetail('Coordonnées GPS', `${lat}, ${lng}`);
        }

        requestModalBody.appendChild(grid);

        // Nettoyage d'une ancienne mini-carte si elle existe
        if (requestDetailModal && requestDetailModal._adminMap) {
            requestDetailModal._adminMap.remove();
            requestDetailModal._adminMap = null;
        }

        // Bloc mini-carte + boutons d'action GPS (si coords ou lien Maps)
        const savedMapsUrl = getMapsUrl(req);
        if (hasCoords || savedMapsUrl) {
            const mapBlock = document.createElement('div');
            mapBlock.className = 'admin-map-block';

            const mapTitle = document.createElement('div');
            mapTitle.className = 'admin-map-title';
            mapTitle.innerHTML = '<i class="fa-solid fa-location-dot"></i><span>Localisation & Itinéraire</span>';
            mapBlock.appendChild(mapTitle);

            let mapDiv = null;
            if (hasCoords && typeof window.L !== 'undefined') {
                mapDiv = document.createElement('div');
                mapDiv.className = 'admin-request-map';
                mapBlock.appendChild(mapDiv);
            }

            const mapActions = document.createElement('div');
            mapActions.className = 'admin-map-actions';

            const routeLink = document.createElement('a');
            routeLink.href = hasCoords
                ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`
                : savedMapsUrl;
            routeLink.target = '_blank';
            routeLink.rel = 'noopener noreferrer';
            routeLink.className = 'btn btn-orange btn-sm';
            routeLink.innerHTML = '<i class="fa-solid fa-diamond-turn-right"></i><span>Itinéraire Google Maps</span>';
            mapActions.appendChild(routeLink);

            if (hasCoords) {
                const wazeLink = document.createElement('a');
                wazeLink.href = `https://waze.com/ul?ll=${encodeURIComponent(lat)},${encodeURIComponent(lng)}&navigate=yes`;
                wazeLink.target = '_blank';
                wazeLink.rel = 'noopener noreferrer';
                wazeLink.className = 'btn btn-waze btn-sm';
                wazeLink.innerHTML = '<i class="fa-solid fa-route"></i><span>Waze</span>';
                mapActions.appendChild(wazeLink);
            }

            const shareUrl = hasCoords
                ? `https://www.google.com/maps?q=${lat},${lng}`
                : savedMapsUrl;
            const shareTextParts = [
                `Intervention Dr PRESSION : ${req.customer_name}`,
                `Service : ${req.service_category}`,
                `Tél : ${req.phone}`
            ];
            if (req.location_text) shareTextParts.push(`Lieu : ${req.location_text}`);
            if (shareUrl) shareTextParts.push(`Carte : ${shareUrl}`);

            const shareWaBtn = document.createElement('a');
            shareWaBtn.href = `https://wa.me/?text=${encodeURIComponent(shareTextParts.join('\n'))}`;
            shareWaBtn.target = '_blank';
            shareWaBtn.rel = 'noopener noreferrer';
            shareWaBtn.className = 'btn btn-whatsapp btn-sm';
            shareWaBtn.innerHTML = '<i class="fa-brands fa-whatsapp"></i><span>Partager</span>';
            mapActions.appendChild(shareWaBtn);

            const copyPosBtn = document.createElement('button');
            copyPosBtn.type = 'button';
            copyPosBtn.className = 'btn btn-outline btn-sm';
            copyPosBtn.innerHTML = '<i class="fa-regular fa-copy"></i><span>Copier</span>';
            copyPosBtn.addEventListener('click', async () => {
                const textToCopy = hasCoords ? `${lat}, ${lng} — ${shareUrl}` : shareUrl;
                try {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        await navigator.clipboard.writeText(textToCopy);
                    } else {
                        const tmp = document.createElement('textarea');
                        tmp.value = textToCopy;
                        document.body.appendChild(tmp);
                        tmp.select();
                        document.execCommand('copy');
                        document.body.removeChild(tmp);
                    }
                    showToast('Position copiée !', 'success');
                } catch {
                    showToast(`Position : ${textToCopy}`, 'success');
                }
            });
            mapActions.appendChild(copyPosBtn);

            mapBlock.appendChild(mapActions);
            requestModalBody.appendChild(mapBlock);

            if (mapDiv) {
                setTimeout(() => {
                    if (!mapDiv.isConnected) return;
                    const miniMap = window.L.map(mapDiv, {
                        center: [lat, lng],
                        zoom: 16,
                        scrollWheelZoom: false
                    });

                    window.L.tileLayer('https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', {
                        maxZoom: 20,
                        referrerPolicy: 'strict-origin-when-cross-origin',
                        attribution: '&copy; OpenStreetMap France'
                    }).addTo(miniMap);

                    const redPinIcon = window.L.divIcon({
                        className: 'dr-red-pin',
                        html: '<svg width="32" height="44" viewBox="0 0 32 44" xmlns="http://www.w3.org/2000/svg"><path d="M16 1C7.7 1 1 7.7 1 16c0 10.7 15 26.8 15 26.8S31 26.7 31 16C31 7.7 24.3 1 16 1z" fill="#ea4335" stroke="#ffffff" stroke-width="2"/><circle cx="16" cy="16" r="6" fill="#7f1d1d"/></svg>',
                        iconSize: [32, 44],
                        iconAnchor: [16, 43],
                        popupAnchor: [0, -38]
                    });

                    const marker = window.L.marker([lat, lng], { icon: redPinIcon }).addTo(miniMap);
                    const popupContent = document.createElement('div');
                    const popupName = document.createElement('strong');
                    popupName.textContent = req.customer_name;
                    popupContent.appendChild(popupName);
                    popupContent.appendChild(document.createElement('br'));
                    popupContent.appendChild(document.createTextNode(`${lat}, ${lng}`));
                    marker.bindPopup(popupContent).openPopup();

                    requestDetailModal._adminMap = miniMap;
                    setTimeout(() => miniMap.invalidateSize(), 150);
                }, 120);
            }
        }

        // Changement de statut
        const statusWrap = document.createElement('div');
        statusWrap.className = 'form-group detail-status-wrap';
        const statusLabel = document.createElement('label');
        statusLabel.htmlFor = 'detailStatusSelect';
        statusLabel.textContent = 'Statut de la demande';

        const statusSelect = document.createElement('select');
        statusSelect.id = 'detailStatusSelect';
        ['Nouvelle', 'En cours', 'Traitée'].forEach((st) => {
            const opt = document.createElement('option');
            opt.value = st;
            opt.textContent = st;
            opt.selected = req.status === st;
            statusSelect.appendChild(opt);
        });

        statusSelect.addEventListener('change', async () => {
            const newStatus = statusSelect.value;
            statusSelect.disabled = true;
            const { error } = await supabase
                .from('intervention_requests')
                .update({ status: newStatus })
                .eq('id', req.id);
            statusSelect.disabled = false;

            if (error) {
                showToast("Erreur lors de la mise à jour du statut.", 'danger');
                statusSelect.value = req.status;
                return;
            }

            req.status = newStatus;
            showToast(`Statut mis à jour : ${newStatus}`, 'success');
            renderStats();
            renderRequestsList(recentRequestsList, allRequests.slice(0, 5), "Aucune demande reçue pour le moment.");
            renderFilteredRequests();
        });

        statusWrap.appendChild(statusLabel);
        statusWrap.appendChild(statusSelect);
        requestModalBody.appendChild(statusWrap);

        // Actions
        const actions = document.createElement('div');
        actions.className = 'detail-actions';

        const callBtn = document.createElement('a');
        callBtn.href = normalizeTelHref(req.phone);
        callBtn.className = 'btn btn-primary';
        callBtn.innerHTML = '<i class="fa-solid fa-phone"></i><span>Appeler</span>';
        actions.appendChild(callBtn);

        const waDigits = normalizeWhatsAppNumber(req.phone);
        if (waDigits.length >= 8) {
            const waBtn = document.createElement('a');
            const waText = encodeURIComponent(`Bonjour ${req.customer_name}, ici HOUNZE JUSTIN (Dr PRESSION) suite à votre demande : ${req.service_category}.`);
            waBtn.href = `https://wa.me/${waDigits}?text=${waText}`;
            waBtn.target = '_blank';
            waBtn.rel = 'noopener noreferrer';
            waBtn.className = 'btn btn-whatsapp';
            waBtn.innerHTML = '<i class="fa-brands fa-whatsapp"></i><span>WhatsApp</span>';
            actions.appendChild(waBtn);
        }

        const mapsUrl = getMapsUrl(req);
        if (mapsUrl) {
            const mapBtn = document.createElement('a');
            mapBtn.href = mapsUrl;
            mapBtn.target = '_blank';
            mapBtn.rel = 'noopener noreferrer';
            mapBtn.className = 'btn btn-outline';
            mapBtn.innerHTML = '<i class="fa-solid fa-map-location-dot"></i><span>Voir sur la carte</span>';
            actions.appendChild(mapBtn);
        }

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn-danger-outline';
        deleteBtn.innerHTML = '<i class="fa-solid fa-trash"></i><span>Supprimer</span>';
        deleteBtn.addEventListener('click', async () => {
            if (!window.confirm(`Supprimer définitivement la demande de "${req.customer_name}" ?`)) return;
            const { error } = await supabase
                .from('intervention_requests')
                .delete()
                .eq('id', req.id);

            if (error) {
                showToast("Impossible de supprimer cette demande.", 'danger');
                return;
            }

            allRequests = allRequests.filter((r) => r.id !== req.id);
            closeModal(requestDetailModal);
            renderStats();
            renderRequestsList(recentRequestsList, allRequests.slice(0, 5), "Aucune demande reçue pour le moment.");
            renderFilteredRequests();
            showToast("Demande supprimée.", 'success');
        });
        actions.appendChild(deleteBtn);

        requestModalBody.appendChild(actions);
        openModal(requestDetailModal);
    }

    statusFilterBar?.querySelectorAll('.filter-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            currentStatusFilter = btn.dataset.status || 'Toutes';
            statusFilterBar.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('is-active'));
            btn.classList.add('is-active');
            renderFilteredRequests();
        });
    });

    dashboardRefreshBtn?.addEventListener('click', loadRequests);
    requestsRefreshBtn?.addEventListener('click', loadRequests);

    // ------------------------------------------------------------------
    // GESTION DE LA GALERIE (PHOTOS & VIDÉOS)
    // ------------------------------------------------------------------
    async function loadGallery() {
        if (!supabase) return;
        try {
            const { data, error } = await supabase
                .from('gallery_items')
                .select('*')
                .order('created_at', { ascending: false });

            if (error) {
                showToast("Impossible de charger la galerie : " + error.message, 'danger');
                return;
            }

            allMedia = Array.isArray(data) ? data : [];
            renderAdminGallery();
        } catch {
            showToast("Erreur réseau lors du chargement de la galerie.", 'danger');
        }
    }

    function renderAdminGallery() {
        if (!adminGalleryGrid) return;
        adminGalleryGrid.innerHTML = '';

        if (!allMedia.length) {
            const p = document.createElement('p');
            p.className = 'empty-state';
            p.textContent = "Aucun média dans la galerie pour le moment. Utilisez le formulaire ci-dessus pour ajouter vos vraies photos ou vidéos.";
            adminGalleryGrid.appendChild(p);
            return;
        }

        allMedia.forEach((item) => {
            const card = document.createElement('article');
            card.className = 'admin-media-card';

            const preview = document.createElement('div');
            preview.className = 'admin-media-preview';
            const url = getPublicMediaUrl(item.storage_path);

            if (item.media_type === 'video') {
                const video = document.createElement('video');
                video.src = url;
                video.controls = true;
                video.preload = 'none';
                video.playsInline = true;
                preview.appendChild(video);
            } else {
                const img = document.createElement('img');
                img.src = url;
                img.alt = item.title || 'Média galerie';
                img.loading = 'lazy';
                preview.appendChild(img);
            }

            const body = document.createElement('div');
            body.className = 'admin-media-body';

            const badges = document.createElement('div');
            badges.className = 'admin-media-badges';

            const typeBadge = document.createElement('span');
            typeBadge.className = 'mini-badge';
            typeBadge.textContent = item.media_type === 'video' ? 'Vidéo' : 'Photo';
            badges.appendChild(typeBadge);

            const pubBadge = document.createElement('span');
            pubBadge.className = `mini-badge ${item.published ? 'is-published' : 'is-draft'}`;
            pubBadge.textContent = item.published ? 'Publié' : 'Brouillon';
            badges.appendChild(pubBadge);

            const title = document.createElement('h3');
            title.textContent = item.title;

            const cat = document.createElement('p');
            cat.className = 'admin-media-cat';
            cat.textContent = item.category;

            const actions = document.createElement('div');
            actions.className = 'admin-media-actions';

            const editBtn = document.createElement('button');
            editBtn.type = 'button';
            editBtn.className = 'btn btn-outline btn-sm';
            editBtn.textContent = 'Modifier';
            editBtn.addEventListener('click', () => openEditMedia(item));

            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'btn btn-outline btn-sm';
            toggleBtn.textContent = item.published ? 'Dépublier' : 'Publier';
            toggleBtn.addEventListener('click', async () => {
                const nextPublished = !item.published;
                const { error } = await supabase
                    .from('gallery_items')
                    .update({ published: nextPublished })
                    .eq('id', item.id);

                if (error) {
                    showToast("Impossible de changer la visibilité.", 'danger');
                    return;
                }

                item.published = nextPublished;
                renderAdminGallery();
                showToast(nextPublished ? 'Média publié sur le site.' : 'Média masqué (brouillon).', 'success');
            });

            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'btn btn-danger-outline btn-sm';
            delBtn.textContent = 'Supprimer';
            delBtn.addEventListener('click', async () => {
                if (!window.confirm(`Supprimer définitivement « ${item.title} » de la galerie ?`)) return;

                const { error: dbErr } = await supabase
                    .from('gallery_items')
                    .delete()
                    .eq('id', item.id);

                if (dbErr) {
                    showToast("Impossible de supprimer le média.", 'danger');
                    return;
                }

                if (item.storage_path && !isSafeHttpUrl(item.storage_path)) {
                    await supabase.storage.from(BUCKET).remove([item.storage_path]);
                }

                allMedia = allMedia.filter((m) => m.id !== item.id);
                renderAdminGallery();
                showToast("Média supprimé.", 'success');
            });

            actions.appendChild(editBtn);
            actions.appendChild(toggleBtn);
            actions.appendChild(delBtn);

            body.appendChild(badges);
            body.appendChild(title);
            body.appendChild(cat);
            body.appendChild(actions);

            card.appendChild(preview);
            card.appendChild(body);
            adminGalleryGrid.appendChild(card);
        });
    }

    galleryUploadForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (isUploading || !supabase) return;

        const title = document.getElementById('mediaTitle').value.trim();
        const category = document.getElementById('mediaCategory').value;
        const description = document.getElementById('mediaDescription').value.trim();
        const published = document.getElementById('mediaPublished').checked;
        const fileInput = document.getElementById('mediaFile');
        const file = fileInput?.files?.[0];

        if (title.length < 2) {
            showToast("Veuillez saisir un titre (au moins 2 caractères).", 'danger');
            return;
        }

        if (!file) {
            showToast("Veuillez sélectionner une photo ou une vidéo.", 'danger');
            return;
        }

        const isImage = ALLOWED_IMAGE_TYPES.includes(file.type);
        const isVideo = ALLOWED_VIDEO_TYPES.includes(file.type);

        if (!isImage && !isVideo) {
            showToast("Format non autorisé. Utilisez JPG, PNG, WebP, GIF, MP4, WebM ou MOV.", 'danger');
            return;
        }

        if (file.size > MAX_FILE_BYTES) {
            showToast("Fichier trop volumineux (maximum 45 Mo). Compressez la vidéo ou coupez-la avant l'envoi.", 'danger');
            return;
        }

        const mediaType = isVideo ? 'video' : 'image';
        const ext = getSafeExtension(file);
        const rand = Math.random().toString(36).slice(2, 10);
        const storagePath = `${mediaType}s/${Date.now()}_${rand}.${ext}`;

        isUploading = true;
        uploadMediaBtn.disabled = true;
        uploadBtnText.textContent = 'Envoi en cours...';

        try {
            const { error: uploadErr } = await supabase.storage
                .from(BUCKET)
                .upload(storagePath, file, {
                    contentType: file.type,
                    upsert: false
                });

            if (uploadErr) {
                showToast("Erreur lors de l'envoi du fichier : " + uploadErr.message, 'danger');
                return;
            }

            const { error: insertErr } = await supabase
                .from('gallery_items')
                .insert({
                    title,
                    description: description || null,
                    media_type: mediaType,
                    category,
                    storage_path: storagePath,
                    published
                });

            if (insertErr) {
                // Nettoyage si l'enregistrement base de données échoue
                await supabase.storage.from(BUCKET).remove([storagePath]);
                showToast("Erreur lors de l'enregistrement : " + insertErr.message, 'danger');
                return;
            }

            galleryUploadForm.reset();
            document.getElementById('mediaPublished').checked = true;
            await loadGallery();
            showToast("Média ajouté avec succès !", 'success');
        } catch {
            showToast("Erreur réseau pendant l'envoi du fichier.", 'danger');
        } finally {
            isUploading = false;
            uploadMediaBtn.disabled = false;
            uploadBtnText.textContent = 'Envoyer dans la galerie';
        }
    });

    function openEditMedia(item) {
        document.getElementById('editMediaId').value = item.id;
        document.getElementById('editMediaTitle').value = item.title || '';
        document.getElementById('editMediaCategory').value = item.category || 'Autres';
        document.getElementById('editMediaDescription').value = item.description || '';
        document.getElementById('editMediaPublished').checked = Boolean(item.published);
        openModal(galleryEditModal);
    }

    galleryEditForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const id = document.getElementById('editMediaId').value;
        const title = document.getElementById('editMediaTitle').value.trim();
        const category = document.getElementById('editMediaCategory').value;
        const description = document.getElementById('editMediaDescription').value.trim();
        const published = document.getElementById('editMediaPublished').checked;

        if (title.length < 2) {
            showToast("Le titre doit contenir au moins 2 caractères.", 'danger');
            return;
        }

        const { error } = await supabase
            .from('gallery_items')
            .update({
                title,
                category,
                description: description || null,
                published
            })
            .eq('id', id);

        if (error) {
            showToast("Erreur lors de la modification : " + error.message, 'danger');
            return;
        }

        closeModal(galleryEditModal);
        await loadGallery();
        showToast("Média modifié avec succès.", 'success');
    });

    galleryRefreshBtn?.addEventListener('click', loadGallery);

    // ------------------------------------------------------------------
    // PARAMÈTRES : CHANGEMENT DE MOT DE PASSE
    // ------------------------------------------------------------------
    changePasswordForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmNewPassword').value;

        if (newPassword.length < 8) {
            showToast("Le mot de passe doit contenir au moins 8 caractères.", 'danger');
            return;
        }

        if (newPassword !== confirmPassword) {
            showToast("Les deux mots de passe ne correspondent pas.", 'danger');
            return;
        }

        changePwdBtn.disabled = true;
        try {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if (error) {
                showToast("Impossible de mettre à jour le mot de passe : " + error.message, 'danger');
                return;
            }
            changePasswordForm.reset();
            showToast("Mot de passe mis à jour avec succès.", 'success');
        } catch {
            showToast("Erreur réseau lors du changement de mot de passe.", 'danger');
        } finally {
            changePwdBtn.disabled = false;
        }
    });

    // Lancement
    initAuth();
});