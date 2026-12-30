/* ==========================================================================
   MAIN.JS - DR PRESSION
   Navigation mobile, formulaire d'intervention + localisation GPS,
   envoi sécurisé vers Supabase Edge Function & galerie dynamique
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    // ------------------------------------------------------------------
    // 1. MENU MOBILE BURGER (icône fa-bars / fa-xmark + touche Échap)
    // ------------------------------------------------------------------
    const navToggle = document.getElementById('navToggle');
    const navMenu = document.getElementById('navMenu');

    function closeMobileMenu() {
        if (!navToggle || !navMenu) return;
        navMenu.classList.remove('is-active');
        navToggle.setAttribute('aria-expanded', 'false');
        const icon = navToggle.querySelector('i');
        if (icon) {
            icon.classList.remove('fa-xmark');
            icon.classList.add('fa-bars');
        }
    }

    function openMobileMenu() {
        if (!navToggle || !navMenu) return;
        navMenu.classList.add('is-active');
        navToggle.setAttribute('aria-expanded', 'true');
        const icon = navToggle.querySelector('i');
        if (icon) {
            icon.classList.remove('fa-bars');
            icon.classList.add('fa-xmark');
        }
    }

    if (navToggle && navMenu) {
        navToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            const isExpanded = navToggle.getAttribute('aria-expanded') === 'true';
            if (isExpanded) {
                closeMobileMenu();
            } else {
                openMobileMenu();
            }
        });

        navMenu.querySelectorAll('.nav-link').forEach((link) => {
            link.addEventListener('click', closeMobileMenu);
        });

        document.addEventListener('click', (e) => {
            if (navMenu.classList.contains('is-active') && !navMenu.contains(e.target) && !navToggle.contains(e.target)) {
                closeMobileMenu();
            }
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && navMenu.classList.contains('is-active')) {
                closeMobileMenu();
                navToggle.focus();
            }
        });
    }

    // ------------------------------------------------------------------
    // 2. PARTAGE VOLONTAIRE DE LOCALISATION (GPS OPT-IN)
    // ------------------------------------------------------------------
    const shareLocationBtn = document.getElementById('shareLocationBtn');
    const clearLocationBtn = document.getElementById('clearLocationBtn');
    const locationStatus = document.getElementById('locationStatus');
    const clientLatInput = document.getElementById('clientLat');
    const clientLngInput = document.getElementById('clientLng');

    function setLocationStatus(text, stateClass = '') {
        if (!locationStatus) return;
        locationStatus.textContent = text;
        locationStatus.className = 'location-status' + (stateClass ? ` ${stateClass}` : '');
    }

    function clearGpsPosition(showMessage = false) {
        if (clientLatInput) clientLatInput.value = '';
        if (clientLngInput) clientLngInput.value = '';
        if (clearLocationBtn) clearLocationBtn.style.display = 'none';
        if (shareLocationBtn) {
            shareLocationBtn.disabled = false;
            const span = shareLocationBtn.querySelector('span');
            if (span) span.textContent = 'Partager ma position GPS';
        }
        setLocationStatus(showMessage ? 'Position GPS retirée. Elle ne sera pas transmise.' : '');
    }

    if (shareLocationBtn && clientLatInput && clientLngInput) {
        shareLocationBtn.addEventListener('click', () => {
            if (!navigator.geolocation) {
                setLocationStatus("La géolocalisation n'est pas disponible sur cet appareil. Indiquez votre quartier ci-dessous.", 'is-error');
                return;
            }

            shareLocationBtn.disabled = true;
            setLocationStatus('Recherche de votre position en cours...');

            navigator.geolocation.getCurrentPosition(
                (position) => {
                    const lat = Number(position.coords.latitude.toFixed(6));
                    const lng = Number(position.coords.longitude.toFixed(6));
                    clientLatInput.value = String(lat);
                    clientLngInput.value = String(lng);

                    shareLocationBtn.disabled = false;
                    const span = shareLocationBtn.querySelector('span');
                    if (span) span.textContent = 'Mettre à jour ma position';
                    if (clearLocationBtn) clearLocationBtn.style.display = 'inline-flex';

                    setLocationStatus(`Position GPS prête à être transmise (${lat}, ${lng}).`, 'is-ok');
                },
                (err) => {
                    shareLocationBtn.disabled = false;
                    if (err.code === err.PERMISSION_DENIED) {
                        setLocationStatus("Autorisation refusée. Vous pouvez renseigner votre ville et quartier ci-dessous.", 'is-error');
                    } else if (err.code === err.TIMEOUT) {
                        setLocationStatus("Délai dépassé pour obtenir la position. Réessayez ou indiquez votre quartier.", 'is-error');
                    } else {
                        setLocationStatus("Position indisponible actuellement. Indiquez votre ville et quartier ci-dessous.", 'is-error');
                    }
                },
                {
                    enableHighAccuracy: true,
                    timeout: 12000,
                    maximumAge: 60000
                }
            );
        });
    }

    if (clearLocationBtn) {
        clearLocationBtn.addEventListener('click', () => clearGpsPosition(true));
    }

    // ------------------------------------------------------------------
    // 3. FORMULAIRE DE DEMANDE D'INTERVENTION (ENVOI SUPABASE)
    // ------------------------------------------------------------------
    const form = document.getElementById('contactForm');
    const alertBox = document.getElementById('formAlert');
    const submitBtn = document.getElementById('submitBtn');
    const btnText = document.getElementById('btnText');
    let isSubmitting = false;

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (isSubmitting) return;

            clearErrors();

            const name = document.getElementById('clientName').value.trim();
            const phone = document.getElementById('clientPhone').value.trim();
            const email = document.getElementById('clientEmail').value.trim();
            const service = document.getElementById('serviceSelect').value;
            const message = document.getElementById('messageText').value.trim();

            const honeypot = document.getElementById('websiteHoneypot')?.value.trim() || '';
            const city = document.getElementById('locationCity')?.value.trim() || '';
            const district = document.getElementById('locationDistrict')?.value.trim() || '';
            const landmark = document.getElementById('locationLandmark')?.value.trim() || '';
            const rawMapsUrl = document.getElementById('locationMapsUrl')?.value.trim() || '';
            const latVal = clientLatInput?.value.trim() || '';
            const lngVal = clientLngInput?.value.trim() || '';

            let isValid = true;

            if (name.length < 2) {
                showError('nameError', 'Veuillez saisir votre nom complet.');
                document.getElementById('clientName').classList.add('is-invalid');
                isValid = false;
            }

            const cleanPhone = phone.replace(/[\s().-]/g, '');
            if (!/^\+?[0-9]{8,15}$/.test(cleanPhone)) {
                showError('phoneError', 'Numéro de téléphone invalide (ex: 97 77 98 24 ou +228 97 77 98 24).');
                document.getElementById('clientPhone').classList.add('is-invalid');
                isValid = false;
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (email && !emailRegex.test(email)) {
                showError('emailError', 'Veuillez saisir une adresse e-mail valide.');
                document.getElementById('clientEmail').classList.add('is-invalid');
                isValid = false;
            }

            if (!service) {
                showError('serviceError', 'Veuillez sélectionner un type de service.');
                document.getElementById('serviceSelect').classList.add('is-invalid');
                isValid = false;
            }

            if (message.length < 8) {
                showError('messageError', 'Veuillez préciser votre demande (au moins 8 caractères).');
                document.getElementById('messageText').classList.add('is-invalid');
                isValid = false;
            }

            if (rawMapsUrl && !/^https?:\/\//i.test(rawMapsUrl)) {
                showAlert('Le lien Google Maps doit commencer par https:// ou http://', 'danger');
                document.getElementById('locationMapsUrl')?.classList.add('is-invalid');
                isValid = false;
            }

            if (!isValid) return;

            if (!window.DR_SUPABASE_URL || !window.DR_SUPABASE_KEY) {
                showAlert("La connexion au serveur n'est pas configurée. Merci d'appeler directement au +228 97 77 98 24.", 'danger');
                return;
            }

            // Construction propre du texte de localisation
            const locationParts = [];
            if (city) locationParts.push(`Ville : ${city}`);
            if (district) locationParts.push(`Quartier : ${district}`);
            if (landmark) locationParts.push(`Repère : ${landmark}`);
            const locationText = locationParts.length > 0 ? locationParts.join(' | ') : null;

            const payload = {
                customer_name: name,
                phone,
                email: email || null,
                service_category: service,
                subject: service,
                message,
                location_text: locationText,
                latitude: latVal !== '' ? Number(latVal) : null,
                longitude: lngVal !== '' ? Number(lngVal) : null,
                maps_url: rawMapsUrl || null,
                website: honeypot
            };

            isSubmitting = true;
            setLoading(true);

            try {
                const response = await fetch(`${window.DR_SUPABASE_URL}/functions/v1/submit-request`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'apikey': window.DR_SUPABASE_KEY
                    },
                    body: JSON.stringify(payload)
                });

                const result = await response.json().catch(() => ({}));

                if (!response.ok || !result.ok) {
                    const errorMsg = result.error || "Votre demande n'a pas pu être enregistrée. Merci de réessayer ou d'appeler directement.";
                    showAlert(errorMsg, 'danger');
                    return;
                }

                form.reset();
                clearGpsPosition(false);
                showAlert("Merci ! Votre demande d'intervention a bien été transmise à HOUNZE JUSTIN. Vous serez recontacté rapidement.", 'success');
            } catch (err) {
                showAlert("Erreur réseau : vérifiez votre connexion internet et réessayez, ou contactez-nous par téléphone / WhatsApp.", 'danger');
            } finally {
                isSubmitting = false;
                setLoading(false);
            }
        });
    }

    function clearErrors() {
        document.querySelectorAll('.field-error').forEach((el) => {
            el.textContent = '';
        });
        document.querySelectorAll('.is-invalid').forEach((el) => {
            el.classList.remove('is-invalid');
        });
        if (alertBox) {
            alertBox.style.display = 'none';
            alertBox.textContent = '';
        }
    }

    function showError(elementId, msg) {
        const el = document.getElementById(elementId);
        if (el) el.textContent = msg;
    }

    function showAlert(text, type) {
        if (!alertBox) return;
        alertBox.textContent = text;
        alertBox.className = `alert-box ${type}`;
        alertBox.style.display = 'block';
        alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function setLoading(isLoading) {
        if (!submitBtn || !btnText) return;
        submitBtn.disabled = isLoading;
        btnText.textContent = isLoading ? 'Envoi en cours...' : "Envoyer ma demande d'intervention";
    }

    // ------------------------------------------------------------------
    // 4. GALERIE DYNAMIQUE PHOTO & VIDÉO (SUPABASE STORAGE)
    // ------------------------------------------------------------------
    const galleryGrid = document.getElementById('galleryGrid');
    const galleryFilters = document.getElementById('galleryFilters');
    const galleryEmpty = document.getElementById('galleryEmpty');
    const lightbox = document.getElementById('galleryLightbox');
    const lightboxContent = document.getElementById('lightboxContent');
    const lightboxCaption = document.getElementById('lightboxCaption');
    const lightboxClose = document.getElementById('lightboxClose');

    let allGalleryItems = [];
    let currentCategory = 'Toutes';

    function getMediaUrl(storagePath) {
        if (!storagePath) return '';
        if (/^https?:\/\//i.test(storagePath)) return storagePath;
        if (!window.drSupabase) return '';
        const bucket = window.DR_STORAGE_BUCKET || 'gallery-media';
        const { data } = window.drSupabase.storage.from(bucket).getPublicUrl(storagePath);
        return data?.publicUrl || '';
    }

    function openLightbox(item, mediaUrl) {
        if (!lightbox || !lightboxContent) return;
        lightboxContent.innerHTML = '';

        if (item.media_type === 'video') {
            const video = document.createElement('video');
            video.src = mediaUrl;
            video.controls = true;
            video.playsInline = true;
            video.autoplay = true;
            lightboxContent.appendChild(video);
        } else {
            const img = document.createElement('img');
            img.src = mediaUrl;
            img.alt = item.title || 'Réalisation Dr PRESSION';
            lightboxContent.appendChild(img);
        }

        if (lightboxCaption) {
            lightboxCaption.innerHTML = '';
            const titleEl = document.createElement('strong');
            titleEl.textContent = item.title || '';
            lightboxCaption.appendChild(titleEl);

            if (item.description) {
                const descEl = document.createElement('p');
                descEl.textContent = item.description;
                lightboxCaption.appendChild(descEl);
            }
        }

        lightbox.classList.add('is-open');
        lightbox.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        if (lightboxClose) lightboxClose.focus();
    }

    function closeLightbox() {
        if (!lightbox || !lightboxContent) return;
        lightboxContent.querySelectorAll('video').forEach((v) => v.pause());
        lightboxContent.innerHTML = '';
        lightbox.classList.remove('is-open');
        lightbox.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    if (lightbox && lightboxClose) {
        lightboxClose.addEventListener('click', closeLightbox);
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && lightbox.classList.contains('is-open')) {
                closeLightbox();
            }
        });
    }

    function renderGalleryFilters(items) {
        if (!galleryFilters) return;
        const categories = ['Toutes', ...new Set(items.map((item) => item.category).filter(Boolean))];
        galleryFilters.innerHTML = '';

        if (categories.length <= 1) return;

        categories.forEach((category) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-btn' + (category === currentCategory ? ' is-active' : '');
            btn.textContent = category;
            btn.addEventListener('click', () => {
                currentCategory = category;
                galleryFilters.querySelectorAll('.filter-btn').forEach((b) => b.classList.remove('is-active'));
                btn.classList.add('is-active');
                renderGalleryGrid();
            });
            galleryFilters.appendChild(btn);
        });
    }

    function renderGalleryGrid() {
        if (!galleryGrid) return;
        const filtered = currentCategory === 'Toutes'
            ? allGalleryItems
            : allGalleryItems.filter((item) => item.category === currentCategory);

        galleryGrid.innerHTML = '';

        if (filtered.length === 0) {
            if (galleryEmpty) {
                galleryEmpty.style.display = 'block';
                galleryEmpty.textContent = 'Aucune réalisation publiée dans cette catégorie pour le moment.';
            }
            return;
        }

        if (galleryEmpty) galleryEmpty.style.display = 'none';

        filtered.forEach((item) => {
            const mediaUrl = getMediaUrl(item.storage_path);
            if (!mediaUrl) return;

            const card = document.createElement('figure');
            card.className = 'portfolio-card gallery-card';

            const mediaWrap = document.createElement('div');
            mediaWrap.className = 'gallery-media-wrap';

            if (item.media_type === 'video') {
                const video = document.createElement('video');
                video.src = mediaUrl;
                video.controls = true;
                video.preload = 'none';
                video.playsInline = true;
                video.setAttribute('aria-label', item.title || 'Vidéo de réalisation');
                mediaWrap.appendChild(video);

                const badge = document.createElement('span');
                badge.className = 'media-type-badge';
                badge.innerHTML = '<i class="fa-solid fa-play"></i> Vidéo';
                mediaWrap.appendChild(badge);
            } else {
                const imgBtn = document.createElement('button');
                imgBtn.type = 'button';
                imgBtn.className = 'gallery-img-btn';
                imgBtn.setAttribute('aria-label', `Agrandir : ${item.title || 'Photo'}`);

                const img = document.createElement('img');
                img.src = mediaUrl;
                img.alt = item.title || 'Réalisation Dr PRESSION';
                img.loading = 'lazy';
                imgBtn.appendChild(img);

                imgBtn.addEventListener('click', () => openLightbox(item, mediaUrl));
                mediaWrap.appendChild(imgBtn);
            }

            const caption = document.createElement('figcaption');
            const titleEl = document.createElement('h3');
            titleEl.textContent = item.title || 'Réalisation';
            caption.appendChild(titleEl);

            const catEl = document.createElement('span');
            catEl.className = 'gallery-category-label';
            catEl.textContent = item.category || 'Plomberie';
            caption.appendChild(catEl);

            if (item.description) {
                const descEl = document.createElement('p');
                descEl.className = 'gallery-desc';
                descEl.textContent = item.description;
                caption.appendChild(descEl);
            }

            card.appendChild(mediaWrap);
            card.appendChild(caption);
            galleryGrid.appendChild(card);
        });
    }

    async function loadPublicGallery() {
        if (!galleryGrid || !window.drSupabase) return;

        try {
            const { data, error } = await window.drSupabase
                .from('gallery_items')
                .select('id, title, description, media_type, category, storage_path, created_at')
                .eq('published', true)
                .order('created_at', { ascending: false });

            if (error) {
                if (galleryEmpty) {
                    galleryEmpty.style.display = 'block';
                    galleryEmpty.textContent = 'Impossible de charger la galerie pour le moment.';
                }
                return;
            }

            allGalleryItems = Array.isArray(data) ? data : [];
            renderGalleryFilters(allGalleryItems);
            renderGalleryGrid();
        } catch (err) {
            if (galleryEmpty) {
                galleryEmpty.style.display = 'block';
                galleryEmpty.textContent = 'Connexion impossible pour afficher la galerie.';
            }
        }
    }

    loadPublicGallery();

    // ------------------------------------------------------------------
    // 5. EFFET VERRE FLOUTÉ SUR LA BARRE DE MENU AU DÉFILEMENT
    // ------------------------------------------------------------------
    const siteHeader = document.querySelector('.header');
    if (siteHeader) {
        const updateHeaderScroll = () => {
            siteHeader.classList.toggle('is-scrolled', window.scrollY > 40);
        };
        updateHeaderScroll();
        window.addEventListener('scroll', updateHeaderScroll, { passive: true });
    }

    // ------------------------------------------------------------------
    // 6. CARTE GPS INTERACTIVE (LEAFLET + OPENSTREETMAP, STYLE CLAIR)
    // ------------------------------------------------------------------
    const mapContainer = document.getElementById('clientGpsMap');
    const mapCoordsBadge = document.getElementById('mapCoordsBadge');
    const mapLocateBtn = document.getElementById('mapLocateBtn');
    const mapResetBtn = document.getElementById('mapResetBtn');
    const mapOpenGoogleBtn = document.getElementById('mapOpenGoogleBtn');
    const mapCopyBtn = document.getElementById('mapCopyBtn');
    const mapClearBtn = document.getElementById('mapClearBtn');
    const mapActionStatus = document.getElementById('mapActionStatus');

    const LOME_CENTER = [6.1319, 1.2228];
    const LOME_ZOOM = 13;

    function setMapStatus(text, stateClass = '') {
        if (!mapActionStatus) return;
        mapActionStatus.textContent = text;
        mapActionStatus.className = 'map-action-status' + (stateClass ? ` ${stateClass}` : '');
    }

    if (mapContainer && typeof window.L !== 'undefined') {
        const map = window.L.map('clientGpsMap', {
            center: LOME_CENTER,
            zoom: LOME_ZOOM,
            scrollWheelZoom: false
        });

        window.L.tileLayer('https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png', {
            maxZoom: 20,
            referrerPolicy: 'strict-origin-when-cross-origin',
            attribution: '&copy; OpenStreetMap France'
        }).addTo(map);

        const redPinIcon = window.L.divIcon({
            className: 'dr-red-pin',
            html: '<svg width="32" height="44" viewBox="0 0 32 44" xmlns="http://www.w3.org/2000/svg"><path d="M16 1C7.7 1 1 7.7 1 16c0 10.7 15 26.8 15 26.8S31 26.7 31 16C31 7.7 24.3 1 16 1z" fill="#ea4335" stroke="#ffffff" stroke-width="2"/><circle cx="16" cy="16" r="6" fill="#7f1d1d"/></svg>',
            iconSize: [32, 44],
            iconAnchor: [16, 43],
            popupAnchor: [0, -38]
        });

        let selectedMarker = null;
        let selectedLat = null;
        let selectedLng = null;

        function applySelectedPosition(lat, lng, statusMsg = 'Repère placé : cette position sera transmise avec votre demande.', pan = true, zoomLevel = null) {
            const fixedLat = Number(lat.toFixed(6));
            const fixedLng = Number(lng.toFixed(6));
            selectedLat = fixedLat;
            selectedLng = fixedLng;

            if (clientLatInput) clientLatInput.value = String(fixedLat);
            if (clientLngInput) clientLngInput.value = String(fixedLng);
            if (clearLocationBtn) clearLocationBtn.style.display = 'inline-flex';
            setLocationStatus(`Position GPS prête à être transmise (${fixedLat}, ${fixedLng}).`, 'is-ok');

            if (selectedMarker) {
                selectedMarker.setLatLng([fixedLat, fixedLng]);
            } else {
                selectedMarker = window.L.marker([fixedLat, fixedLng], {
                    icon: redPinIcon,
                    draggable: true
                }).addTo(map);

                selectedMarker.on('dragend', () => {
                    const pos = selectedMarker.getLatLng();
                    applySelectedPosition(pos.lat, pos.lng, 'Repère déplacé : nouvelle position prête.', false);
                });
            }

            selectedMarker.bindPopup(`<strong>Lieu d'intervention</strong><br>${fixedLat}, ${fixedLng}`);

            if (pan) {
                if (zoomLevel) {
                    map.setView([fixedLat, fixedLng], zoomLevel);
                } else {
                    map.panTo([fixedLat, fixedLng]);
                }
            }

            if (mapCoordsBadge) mapCoordsBadge.textContent = `${fixedLat}, ${fixedLng}`;
            if (mapOpenGoogleBtn) mapOpenGoogleBtn.href = `https://www.google.com/maps?q=${fixedLat},${fixedLng}`;
            if (mapClearBtn) mapClearBtn.style.display = 'inline-flex';
            setMapStatus(statusMsg, 'is-ok');
        }

        function resetMapSelection(showMsg = false) {
            selectedLat = null;
            selectedLng = null;
            if (selectedMarker) {
                map.removeLayer(selectedMarker);
                selectedMarker = null;
            }
            if (mapCoordsBadge) mapCoordsBadge.textContent = 'Lomé, Togo';
            if (mapOpenGoogleBtn) mapOpenGoogleBtn.href = `https://www.google.com/maps?q=${LOME_CENTER[0]},${LOME_CENTER[1]}`;
            if (mapClearBtn) mapClearBtn.style.display = 'none';
            setMapStatus(showMsg ? 'Position retirée. Elle ne sera pas transmise.' : '');
        }

        // Cliquer sur la carte pour placer ou déplacer le repère rouge
        map.on('click', (e) => {
            applySelectedPosition(e.latlng.lat, e.latlng.lng, 'Position choisie sur la carte et ajoutée au formulaire.', true);
        });

        // Bouton "Ma position"
        if (mapLocateBtn) {
            mapLocateBtn.addEventListener('click', () => {
                if (!navigator.geolocation) {
                    setMapStatus("La géolocalisation n'est pas disponible sur cet appareil. Touchez la carte pour placer le repère.", 'is-error');
                    return;
                }

                mapLocateBtn.disabled = true;
                setMapStatus('Recherche de votre position GPS...');

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        mapLocateBtn.disabled = false;
                        applySelectedPosition(
                            position.coords.latitude,
                            position.coords.longitude,
                            'Votre position GPS est affichée et prête à être transmise.',
                            true,
                            16
                        );
                    },
                    (err) => {
                        mapLocateBtn.disabled = false;
                        if (err.code === err.PERMISSION_DENIED) {
                            setMapStatus("Autorisation GPS refusée. Vous pouvez toucher directement la carte pour placer le repère.", 'is-error');
                        } else if (err.code === err.TIMEOUT) {
                            setMapStatus("Délai GPS dépassé. Réessayez ou touchez directement la carte.", 'is-error');
                        } else {
                            setMapStatus("Position GPS indisponible actuellement. Touchez la carte pour placer le repère.", 'is-error');
                        }
                    },
                    { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
                );
            });
        }

        // Bouton "Recentrer Lomé"
        if (mapResetBtn) {
            mapResetBtn.addEventListener('click', () => {
                map.setView(LOME_CENTER, LOME_ZOOM);
                setMapStatus('Carte recentrée sur Lomé, Togo.');
            });
        }

        // Bouton "Copier"
        if (mapCopyBtn) {
            mapCopyBtn.addEventListener('click', async () => {
                const latToCopy = selectedLat !== null ? selectedLat : LOME_CENTER[0];
                const lngToCopy = selectedLng !== null ? selectedLng : LOME_CENTER[1];
                const textToCopy = `${latToCopy}, ${lngToCopy} — https://www.google.com/maps?q=${latToCopy},${lngToCopy}`;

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
                    setMapStatus('Coordonnées et lien Google Maps copiés !', 'is-ok');
                } catch {
                    setMapStatus(`Coordonnées : ${latToCopy}, ${lngToCopy}`, 'is-error');
                }
            });
        }

        // Bouton "Retirer" sous la carte
        if (mapClearBtn) {
            mapClearBtn.addEventListener('click', () => {
                clearGpsPosition(true);
                resetMapSelection(true);
            });
        }

        // Synchroniser si le client retire sa position depuis le formulaire ou envoie le formulaire
        if (clearLocationBtn) {
            clearLocationBtn.addEventListener('click', () => resetMapSelection(true));
        }
        if (form) {
            form.addEventListener('reset', () => resetMapSelection(false));
        }

        // Assurer un affichage net des tuiles
        setTimeout(() => map.invalidateSize(), 250);
    } else if (mapContainer) {
        setMapStatus("La carte nécessite une connexion internet pour se charger.", 'is-error');
    }
});