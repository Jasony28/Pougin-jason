document.addEventListener('DOMContentLoaded', () => {
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Dossier du site, valable aussi depuis la page 404 affichée sur une adresse quelconque
    const siteRoot = new URL('.', $('script[src$="script.js"]').src).href;

    // Le stockage peut être bloqué par le navigateur : on ne doit jamais planter pour ça
    const store = {
        get(area, key) { try { return window[area].getItem(key); } catch { return null; } },
        set(area, key, value) { try { window[area].setItem(key, value); } catch { /* ignoré */ } },
        remove(area, key) { try { window[area].removeItem(key); } catch { /* ignoré */ } }
    };

    // --- MESSAGE D'ACCUEIL SELON L'HEURE ---
    const greeting = $('#greeting');
    if (greeting) {
        const hour = new Date().getHours();
        greeting.textContent = hour < 12 ? 'Bonjour !' : hour < 18 ? 'Bon après-midi !' : 'Bonsoir !';
    }

    // --- THÈME SOMBRE ---
    const themeToggle = $('#theme-toggle');
    const setTheme = dark => {
        document.documentElement.classList.toggle('dark-mode', dark);
        themeToggle.setAttribute('aria-pressed', dark);
    };
    setTheme(document.documentElement.classList.contains('dark-mode'));
    themeToggle.addEventListener('click', () => {
        const root = document.documentElement;
        const dark = !root.classList.contains('dark-mode');
        store.set('localStorage', 'theme', dark ? 'dark-mode' : 'light-mode');
        if (!document.startViewTransition || reduceMotion) { setTheme(dark); return; }
        // Le nouveau thème s'ouvre en cercle depuis le bouton
        const box = themeToggle.getBoundingClientRect(), x = box.left + box.width / 2, y = box.top + box.height / 2;
        root.classList.add('theme-wave');
        const change = document.startViewTransition(() => setTheme(dark));
        change.ready.then(() => root.animate(
            { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${Math.hypot(Math.max(x, innerWidth - x), innerHeight)}px at ${x}px ${y}px)`] },
            { duration: 650, easing: 'cubic-bezier(.3, 0, .2, 1)', pseudoElement: '::view-transition-new(root)' }
        )).catch(() => { /* changement interrompu : le thème est déjà appliqué */ });
        change.finished.finally(() => root.classList.remove('theme-wave'));
    });

    // --- MENU MOBILE ---
    const hamburger = $('.hamburger');
    const navMenu = $('#nav-menu');
    const setMenu = open => {
        hamburger.classList.toggle('active', open);
        navMenu.classList.toggle('active', open);
        hamburger.setAttribute('aria-expanded', open);
    };
    hamburger.addEventListener('click', () => setMenu(!navMenu.classList.contains('active')));
    navMenu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
    document.addEventListener('click', e => { if (!e.target.closest('.navbar')) setMenu(false); });
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && navMenu.classList.contains('active')) {
            setMenu(false);
            hamburger.focus();
        }
    });

    // --- BARRE DE PROGRESSION, HEADER ET RETOUR EN HAUT ---
    const progress = $('.reading-progress');
    const topBtn = $('.scroll-to-top-btn');
    const onScroll = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        progress.style.transform = `scaleX(${max > 0 ? Math.min(scrollY / max, 1) : 0})`;
        $('.navbar').classList.toggle('scrolled', scrollY > 20);
        topBtn.classList.toggle('visible', scrollY > 500);
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    onScroll();
    topBtn.addEventListener('click', e => {
        e.preventDefault();
        scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
        $('.nav-brand').focus({ preventScroll: true });
    });

    // Le bouton de contact flottant s'efface quand un autre bouton de contact ou le formulaire est à l'écran
    const onScreen = new Set();
    const contactObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => onScreen[entry.isIntersecting ? 'add' : 'delete'](entry.target));
        $('.floating-contact').classList.toggle('is-hidden', onScreen.size > 0);
    });
    $$('.hero, .film-stage, .studio-grid, #contact').forEach(el => contactObserver.observe(el));

    // --- ANIMATIONS D'APPARITION ---
    // Découpe un titre en mots, pour les faire monter l'un après l'autre
    const split = el => {
        const words = el.textContent.trim().split(/\s+/);
        el.replaceChildren(...words.flatMap((word, i) => {
            const mask = document.createElement('span'), inner = document.createElement('span');
            mask.className = 'w';
            inner.style.setProperty('--i', i);
            inner.textContent = word;
            mask.append(inner);
            return i ? [' ', mask] : [mask];
        }));
        el.classList.add('split');
    };
    if (!reduceMotion) $$('.hero h1, main h2, .act h3').filter(el => !el.children.length).forEach(split);

    const revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
                revealObserver.unobserve(entry.target);
            }
        });
    }, { threshold: 0.1 });
    $$('main h2, .section-intro, .project-head, .kinds, .studio-view, .about-lead, .about-text, .faq-list, .contact-main, .project-meta, .gallery-container').forEach(el => {
        el.classList.add('reveal');
        revealObserver.observe(el);
    });

    // --- EFFETS SOUS LE POINTEUR ---
    const wordmark = $('.wordmark');
    if (wordmark && !reduceMotion) {
        const letters = [...wordmark.textContent].map((char, i) => {
            const letter = document.createElement('span');
            letter.style.setProperty('--i', i);
            letter.textContent = char === ' ' ? '\u00a0' : char;
            return letter;
        });
        wordmark.replaceChildren(...letters);
        revealObserver.observe(wordmark);
        // La lettre sous le pointeur devient la plus épaisse, ses voisines la suivent
        wordmark.addEventListener('pointermove', e => {
            const reach = wordmark.clientWidth * .14, boxes = letters.map(letter => letter.getBoundingClientRect());
            wordmark.classList.add('is-touched');
            letters.forEach((letter, i) => { letter.style.fontWeight = Math.round(260 + 640 * Math.exp(-(((e.clientX - boxes[i].left - boxes[i].width / 2) / reach) ** 2))); });
        });
        wordmark.addEventListener('pointerleave', () => letters.forEach(letter => { letter.style.fontWeight = ''; }));
    }
    if (!reduceMotion && matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const follow = (el, x, y, move) => {
            el.addEventListener('pointermove', e => {
                const box = el.getBoundingClientRect();
                move(x, (e.clientX - box.left) / box.width - .5, box.width);
                move(y, (e.clientY - box.top) / box.height - .5, box.height);
            });
            el.addEventListener('pointerleave', () => { el.style.removeProperty(x); el.style.removeProperty(y); });
        };
        // Les boutons importants sont légèrement attirés par le pointeur
        $$('.hero-actions .btn, .stage-play, .studio-actions .btn-primary, .contact-form [type="submit"], .floating-contact').forEach(btn => {
            follow(btn, '--mx', '--my', (name, ratio, size) => btn.style.setProperty(name, `${(ratio * Math.min(size, 90) * .3).toFixed(1)}px`));
        });
        // Les captures des projets bougent en profondeur
        $$('.stage').forEach(stage => {
            follow(stage, '--px', '--py', (name, ratio) => { if (!stage.classList.contains('is-live')) stage.style.setProperty(name, ratio.toFixed(3)); });
        });
    }

    // Effet de chargement sur les images qui ne sont pas encore arrivées
    $$('main img').forEach(img => {
        if (img.complete) return;
        img.classList.add('is-loading');
        const done = () => img.classList.remove('is-loading');
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
    });

    // --- LIEN ACTIF DANS LA NAVIGATION ---
    const navLinks = $$('.nav-menu a');
    const linkedSections = $$('.hero[id], main section[id]');
    if (linkedSections.length) {
        const sectionObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                navLinks.forEach(link => link.classList.toggle('active-link', link.hash === `#${entry.target.id}`));
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        linkedSections.forEach(section => sectionObserver.observe(section));
    }

    // --- PETIT MESSAGE TEMPORAIRE ---
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    document.body.append(toast);
    let toastTimer;
    const showToast = text => {
        toast.textContent = text;
        toast.classList.add('visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => toast.classList.remove('visible'), 2500);
    };

    // --- BOUTONS COPIER ET IMPRIMER ---
    const copy = async (text, success) => {
        try {
            await navigator.clipboard.writeText(text);
            showToast(success);
        } catch {
            showToast('La copie a échoué. Sélectionnez le texte pour le copier.');
        }
    };
    $$('[data-copy-link]').forEach(btn => btn.addEventListener('click', () => {
        copy($('link[rel="canonical"]')?.href || location.href, 'Lien copié');
    }));
    $$('[data-print]').forEach(btn => btn.addEventListener('click', () => print()));

    // --- DÉMOS DANS LA PAGE ---
    // La démo n'est chargée qu'au clic. Sur petit écran, le lien ouvre la démo en plein écran.
    $$('[data-stage]').forEach(stage => {
        const screen = $('.stage-screen', stage), play = $('.stage-play', stage), stop = $('[data-stage-stop]', stage), views = $('[data-stage-views]', stage);
        const close = () => {
            $('iframe', stage)?.remove();
            $('.stage-load', stage)?.remove();
            stage.classList.remove('is-live');
            stop.hidden = views.hidden = true;
        };
        play.addEventListener('click', e => {
            if (innerWidth < 800 || e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            const frame = document.createElement('iframe'), loading = document.createElement('div');
            frame.title = `Démo ${stage.dataset.name}`;
            frame.src = stage.dataset.demo;
            loading.className = 'stage-load';
            frame.addEventListener('load', () => { loading.remove(); frame.focus(); }, { once: true });
            screen.append(frame, loading);
            stage.classList.add('is-live');
            stop.hidden = views.hidden = false;
            stage.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
        });
        stop.addEventListener('click', () => { close(); play.focus({ preventScroll: true }); });
        views.addEventListener('click', e => {
            const { view } = e.target.dataset;
            if (!view) return;
            stage.dataset.mode = view;
            $$('button', views).forEach(btn => btn.setAttribute('aria-pressed', btn.dataset.view === view));
        });
    });

    // --- FENÊTRE DE CONFIRMATION ---
    const askConfirm = (title, text, action) => new Promise(resolve => {
        const dialog = document.createElement('dialog');
        dialog.className = 'dialog';
        dialog.setAttribute('aria-labelledby', 'confirm-title');
        dialog.innerHTML = `
            <form method="dialog">
                <h2 id="confirm-title"></h2>
                <p></p>
                <div class="dialog-actions">
                    <button class="btn btn-secondary btn-small" value="">Annuler</button>
                    <button class="btn btn-primary btn-small" value="ok"></button>
                </div>
            </form>`;
        $('h2', dialog).textContent = title;
        $('p', dialog).textContent = text;
        $('[value="ok"]', dialog).textContent = action;
        dialog.addEventListener('close', () => {
            dialog.remove();
            resolve(dialog.returnValue === 'ok');
        });
        document.body.append(dialog);
        dialog.showModal();
    });

    // --- COOKIES ET SUIVI UTM ---
    // La provenance (utm_source, etc.) n'est gardée et transmise qu'avec l'accord du visiteur.
    const consent = () => store.get('localStorage', 'consent');
    const urlUtm = {};
    new URLSearchParams(location.search).forEach((value, key) => {
        if (/^utm_(source|medium|campaign|term|content)$/.test(key)) urlUtm[key] = value.slice(0, 200);
    });
    const saveUtm = () => {
        if (consent() === 'accepted' && Object.keys(urlUtm).length) {
            store.set('sessionStorage', 'utm', JSON.stringify(urlUtm));
        }
    };
    const getUtm = () => {
        if (consent() !== 'accepted') return {};
        try { return JSON.parse(store.get('sessionStorage', 'utm')) || urlUtm; } catch { return urlUtm; }
    };
    const showCookieBanner = () => {
        if ($('.cookie-banner')) return;
        const banner = document.createElement('section');
        banner.className = 'cookie-banner';
        banner.setAttribute('aria-label', 'Choix des cookies');
        banner.innerHTML = `
            <p>Puis-je retenir le lien qui vous a amené ici, pour savoir d'où viennent mes visiteurs ? Aucune publicité. <a href="${siteRoot}confidentialite.html#cookies">En savoir plus</a></p>
            <div class="cookie-actions">
                <button type="button" class="btn btn-secondary btn-small" data-choice="refused">Refuser</button>
                <button type="button" class="btn btn-secondary btn-small" data-choice="accepted">Accepter</button>
            </div>`;
        banner.addEventListener('click', e => {
            const choice = e.target.dataset.choice;
            if (!choice) return;
            store.set('localStorage', 'consent', choice);
            if (choice === 'accepted') saveUtm();
            else store.remove('sessionStorage', 'utm');
            document.body.classList.remove('has-cookie-banner');
            banner.remove();
            showToast('Choix enregistré');
        });
        document.body.classList.add('has-cookie-banner');
        $('.skip-link').after(banner);
    };
    saveUtm();
    // Sans provenance dans le lien, il n'y a rien à retenir : on ne demande rien.
    // Sinon on attend le premier défilement, pour ne pas cacher le titre à l'arrivée sur un téléphone.
    if (!consent() && Object.keys(urlUtm).length) {
        addEventListener('scroll', () => { if (!consent()) showCookieBanner(); }, { once: true, passive: true });
    }
    $$('[data-cookie-settings]').forEach(btn => btn.addEventListener('click', () => {
        showCookieBanner();
        $('.cookie-banner button').focus();
    }));

    // --- RECHERCHE SUR LE SITE ---
    // L'index est construit à partir des titres des pages : il reste à jour tout seul.
    // Pour rendre un nouveau projet trouvable, ajoutez sa page ici.
    const searchPages = ['index.html', 'projet-petites-fees.html', 'projet-pointeuse.html', 'confidentialite.html', 'mentions-legales.html'];
    const normalize = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’]/g, "'").toLowerCase();
    let indexPromise;
    const loadIndex = async () => {
        const results = await Promise.allSettled(searchPages.map(async page => {
            const response = await fetch(siteRoot + page);
            if (!response.ok) throw new Error(page);
            const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
            const pageName = page === 'index.html' ? 'Accueil' : $('h1', doc).textContent;
            // L'accueil a deux adresses (« / » et « /index.html ») : on garde celle où l'on est, pour y défiler sans recharger la page
            const address = siteRoot + (page === 'index.html' && location.pathname.endsWith('/') ? '' : page);
            return $$('main h1, main h2, main h3, main summary', doc)
                .filter(el => !el.closest('[hidden]'))
                .map(el => {
                    const anchor = el.id || el.closest('section[id], div[id]')?.id;
                    const next = el.nextElementSibling;
                    const text = next && next.matches('p, ul') ? next.textContent.replace(/\s+/g, ' ').trim() : '';
                    return { title: el.textContent.trim(), text, pageName, url: address + (anchor ? `#${anchor}` : '') };
                });
        }));
        const entries = results.filter(r => r.status === 'fulfilled').flatMap(r => r.value);
        if (!entries.length) throw new Error('index vide');
        return entries.map(entry => ({ ...entry, titleKey: normalize(entry.title), key: normalize(`${entry.title} ${entry.text} ${entry.pageName}`) }));
    };

    const searchDialog = document.createElement('dialog');
    searchDialog.className = 'dialog search-dialog';
    searchDialog.setAttribute('aria-label', 'Recherche sur le site');
    searchDialog.innerHTML = `
        <div class="search-head">
            <input type="search" aria-label="Rechercher" placeholder="Rechercher un projet, un service…" autocomplete="off">
            <button type="button" class="btn btn-secondary btn-small">Fermer</button>
        </div>
        <p class="search-status" role="status"></p>
        <ul class="search-results"></ul>`;
    document.body.append(searchDialog);
    const searchInput = $('input', searchDialog);
    const searchStatus = $('.search-status', searchDialog);
    const searchResults = $('.search-results', searchDialog);

    const runSearch = async () => {
        const query = searchInput.value;
        const words = normalize(query).split(/\s+/).filter(Boolean);
        let entries;
        try {
            indexPromise ??= loadIndex();
            entries = await indexPromise;
        } catch {
            indexPromise = undefined;
            searchStatus.textContent = 'La recherche est indisponible. Vérifiez votre connexion puis réessayez.';
            return;
        }
        if (query !== searchInput.value) return; // une frappe plus récente a pris le relais
        searchResults.replaceChildren();
        if (!words.length) { searchStatus.textContent = ''; return; }
        const inTitle = entry => words.every(word => entry.titleKey.includes(word));
        const found = entries
            .filter(entry => words.every(word => entry.key.includes(word)))
            .sort((a, b) => inTitle(b) - inTitle(a))
            .slice(0, 8);
        searchStatus.textContent = found.length
            ? `${found.length} résultat${found.length > 1 ? 's' : ''}`
            : `Aucun résultat pour « ${query.trim()} »`;
        found.forEach(entry => {
            const link = document.createElement('a');
            link.href = entry.url;
            const title = document.createElement('strong');
            title.textContent = entry.title;
            const detail = document.createElement('span');
            const text = entry.text.length > 90 ? `${entry.text.slice(0, 90)}…` : entry.text;
            detail.textContent = [entry.pageName, text].filter(Boolean).join(' : ');
            link.append(title, detail);
            const item = document.createElement('li');
            item.append(link);
            searchResults.append(item);
        });
    };
    const openSearch = () => {
        if ($('dialog[open]')) return;
        setMenu(false);
        searchDialog.showModal();
        searchInput.select();
        runSearch();
    };
    $('#search-open').addEventListener('click', openSearch);
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
    });
    searchInput.addEventListener('input', runSearch);
    searchInput.addEventListener('keydown', e => { if (e.key === 'Enter') $('a', searchResults)?.click(); });
    $('button', searchDialog).addEventListener('click', () => searchDialog.close());
    searchDialog.addEventListener('click', e => {
        if (e.target === searchDialog || e.target.closest('a')) searchDialog.close();
    });

    // --- FORMULAIRE DE CONTACT ---
    const form = $('#contact-form');
    if (form) {
        const { email, message } = form.elements;
        const submitBtn = $('[type="submit"]', form);
        const errorBox = $('#form-error');
        const successBox = $('#form-success');
        form.noValidate = true; // nos messages remplacent ceux du navigateur

        const check = field => {
            let text = '';
            if (!field.value.trim()) text = field === email ? 'Indiquez votre email.' : 'Écrivez votre message.';
            else if (!field.validity.valid) text = 'Cet email semble incomplet. Exemple : nom@exemple.be';
            const error = $(`#${field.id}-error`);
            error.textContent = text;
            error.hidden = !text;
            field.setAttribute('aria-invalid', Boolean(text));
            return !text;
        };
        [email, message].forEach(field => {
            field.addEventListener('blur', () => { if (field.value) check(field); });
            field.addEventListener('input', () => {
                window.Scene?.ripple(); // la matière réagit à chaque lettre
                if (field.getAttribute('aria-invalid') === 'true') check(field);
            });
        });

        let sending = false;
        form.addEventListener('submit', async e => {
            e.preventDefault();
            if (sending) return;
            const invalid = [email, message].filter(field => !check(field));
            if (invalid.length) { invalid[0].focus(); return; }

            const data = new FormData(form);
            Object.entries(getUtm()).forEach(([key, value]) => data.append(key, value));
            sending = true;
            errorBox.hidden = true;
            submitBtn.classList.add('is-sending');
            submitBtn.textContent = 'Envoi en cours…';
            try {
                const response = await fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } });
                if (!response.ok) throw new Error(`Formspree ${response.status}`);
                form.reset();
                form.hidden = true;
                successBox.hidden = false;
                successBox.focus();
                window.Scene?.celebrate();
            } catch {
                $('p', errorBox).textContent = "Votre message n'a pas pu être envoyé. Vérifiez votre connexion et réessayez, ou écrivez-moi à jasonpouginpro@gmail.com. Votre texte est conservé.";
                errorBox.hidden = false;
            } finally {
                sending = false;
                submitBtn.classList.remove('is-sending');
                submitBtn.textContent = 'Envoyer';
            }
        });

        $('#copy-message').addEventListener('click', () => copy(message.value, 'Message copié'));
        const showForm = () => { successBox.hidden = true; form.hidden = false; };
        $('#form-again').addEventListener('click', () => { showForm(); email.focus(); });
        // Utilisé par le studio (studio.js)
        window.Site = { copy, toast: showToast, showForm };
        $('#form-clear').addEventListener('click', async () => {
            if (!email.value && !message.value) return;
            if (!await askConfirm('Effacer le formulaire ?', 'Votre email et votre message seront perdus.', 'Effacer')) return;
            form.reset();
            errorBox.hidden = true;
            [email, message].forEach(field => {
                field.removeAttribute('aria-invalid');
                $(`#${field.id}-error`).hidden = true;
            });
            email.focus();
        });
        // Le navigateur demande confirmation avant de quitter avec un message non envoyé
        addEventListener('beforeunload', e => { if (message.value.trim() && message.value !== message.dataset.auto) e.preventDefault(); });
    }

    // --- DATE DE MISE À JOUR ---
    // GitHub Pages indique la date de publication ; sinon la date écrite dans la page reste affichée.
    const updated = $('#last-updated');
    const modified = new Date(document.lastModified);
    if (location.hostname.endsWith('pouginjason.be') && !isNaN(modified) && Date.now() - modified > 60000) {
        updated.textContent = modified.toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
        updated.dateTime = modified.toISOString().slice(0, 10);
    }

    // --- GALERIE DE PROJET AVEC MINIATURES ---
    const gallery = $('#project-gallery');
    if (gallery) {
        const mainImage = $('.gallery-main-image img', gallery);
        const strip = $('.gallery-thumbnails', gallery);
        const thumbnails = $$('.thumbnail', gallery);
        const count = $('.gallery-count', gallery);
        let current = 0;
        const showImage = index => {
            current = (index + thumbnails.length) % thumbnails.length;
            const thumb = thumbnails[current];
            mainImage.src = $('img', thumb).src;
            mainImage.alt = thumb.dataset.alt || `Capture ${current + 1} de l'application ${gallery.dataset.name}`;
            count.textContent = `${current + 1} / ${thumbnails.length}`;
            thumbnails.forEach(t => {
                t.classList.toggle('active-thumbnail', t === thumb);
                t.setAttribute('aria-pressed', t === thumb);
            });
            // On ne fait défiler que la bande de miniatures, pas la page
            strip.scrollTo({ left: thumb.offsetLeft - (strip.clientWidth - thumb.clientWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
        };
        thumbnails.forEach((thumb, index) => thumb.addEventListener('click', () => showImage(index)));
        $('.next-btn', gallery).addEventListener('click', () => showImage(current + 1));
        $('.prev-btn', gallery).addEventListener('click', () => showImage(current - 1));
        showImage(0);

        // Agrandir la capture, avec les flèches du clavier pour passer à la suivante
        const lightbox = document.createElement('dialog');
        lightbox.className = 'lightbox';
        lightbox.setAttribute('aria-label', 'Capture agrandie');
        lightbox.innerHTML = `
            <img alt="">
            <button type="button" class="btn btn-small lightbox-close">Fermer</button>
            <button type="button" class="gallery-btn prev-btn" aria-label="Image précédente">&#10094;</button>
            <button type="button" class="gallery-btn next-btn" aria-label="Image suivante">&#10095;</button>`;
        document.body.append(lightbox);
        const move = step => {
            showImage(current + step);
            $('img', lightbox).src = mainImage.src;
            $('img', lightbox).alt = mainImage.alt;
        };
        $('.gallery-zoom', gallery).addEventListener('click', () => { move(0); lightbox.showModal(); });
        $('.lightbox-close', lightbox).addEventListener('click', () => lightbox.close());
        $('.next-btn', lightbox).addEventListener('click', () => move(1));
        $('.prev-btn', lightbox).addEventListener('click', () => move(-1));
        lightbox.addEventListener('click', e => { if (e.target.matches('img')) lightbox.close(); });
        lightbox.addEventListener('keydown', e => {
            if (e.key === 'ArrowRight') move(1);
            if (e.key === 'ArrowLeft') move(-1);
        });
    }
});
