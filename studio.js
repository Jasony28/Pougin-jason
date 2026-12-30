// Studio : dessine en direct la maquette du projet, puis prépare le message de contact.
// Les choix tiennent dans un lien (?m=…), rien n'est enregistré ni envoyé sans action du visiteur.
(() => {
    const form = document.getElementById('studio');
    if (!form) return;
    const $ = id => document.getElementById(id);
    const mock = $('mock'), f = form.elements;
    const esc = text => text.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const lines = n => Array.from({ length: n }, (_, i) => `<u style="width:${[92, 78, 60][i % 3]}%"></u>`).join('');

    /* ---------- Contenus d'exemple par domaine ---------- */
    const TRADES = {
        resto:    { label: 'Restaurant', name: 'Chez Lison', color: '#ff5c4d', title: 'La cuisine du jour, à deux pas de chez vous', sub: 'Des plats de saison préparés sur place.', cta: 'Réserver une table', offer: 'La carte', items: ['Soupe du jour', 'Tarte aux légumes', 'Mousse au chocolat'], client: 'Table de 4' },
        gite:     { label: 'Gîte', name: 'Gîte des Sources', color: '#12797d', title: 'Un week-end au calme, en pleine nature', sub: 'Une maison pour huit personnes, au bord des bois.', cta: 'Voir les dates libres', offer: 'Les logements', items: ['La grande maison', 'Le petit chalet', 'La chambre du jardin'], client: 'Famille Dubois' },
        artisan:  { label: 'Artisan', name: 'Atelier Noll', color: '#ffb224', title: 'Vos travaux en bois, du plan à la pose', sub: 'Escaliers, meubles et terrasses sur mesure.', cta: 'Demander un devis', offer: 'Les travaux', items: ['Escalier', 'Meuble sur mesure', 'Terrasse'], client: 'Chantier rue Haute' },
        beaute:   { label: 'Beauté', name: 'Studio Mélia', color: '#8a3ffc', title: 'Une heure rien que pour vous', sub: 'Soins du visage, massages et conseils.', cta: 'Prendre rendez-vous', offer: 'Les soins', items: ['Soin du visage', 'Massage', 'Manucure'], client: 'Soin de 14 h' },
        commerce: { label: 'Commerce', name: 'La Petite Épicerie', color: '#19b86a', title: 'Les bons produits du coin', sub: 'Fromages, pains et légumes de la région.', cta: 'Voir les produits', offer: 'Les produits', items: ['Pain au levain', 'Panier de légumes', 'Fromage fermier'], client: 'Commande 214' },
        asso:     { label: 'Association', name: 'Les Marcheurs', color: '#3457ff', title: 'On marche ensemble chaque dimanche', sub: 'Des balades pour tous les niveaux.', cta: 'Rejoindre le groupe', offer: 'Les activités', items: ['Balade du dimanche', 'Sortie en famille', 'Week-end rando'], client: 'Balade du 12' }
    };
    const LABELS = {};
    form.querySelectorAll('.chip input, .kind input').forEach(i => { LABELS[`${i.name}.${i.value}`] = (i.parentElement.querySelector('strong') || i.parentElement.querySelector('span')).textContent; });

    /* ---------- Illustrations : c1 foncé, c couleur, c2 clair ---------- */
    const ART = {
        resto: `<rect width="240" height="200" fill="var(--c2)"/><circle cx="186" cy="50" r="26" fill="var(--c)" opacity=".35"/><path d="M0 150h240v50H0z" fill="var(--c1)"/><path d="M88 58c-10-12 10-18 0-32M118 58c-10-12 10-18 0-32M148 58c-10-12 10-18 0-32" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><ellipse cx="118" cy="84" rx="78" ry="16" fill="var(--c1)"/><ellipse cx="118" cy="82" rx="66" ry="11" fill="#ffd98a"/><circle cx="92" cy="80" r="8" fill="#e8503a"/><circle cx="122" cy="84" r="9" fill="#4fae57"/><circle cx="150" cy="79" r="7" fill="#fff4dc"/><path d="M40 84c0 44 30 76 78 76s78-32 78-76c-20 18-136 18-156 0z" fill="var(--c)"/><path d="M118 160c48 0 78-32 78-76-7 6-22 10-42 12 2 28-8 50-36 64z" fill="var(--c1)" opacity=".45"/>`,
        gite: `<rect width="240" height="200" fill="var(--c2)"/><circle cx="190" cy="48" r="22" fill="#fff"/><path d="M0 128c40-40 82-40 122-8 38-30 84-26 118 4v76H0z" fill="var(--c)" opacity=".5"/><path d="M0 158c60-26 170-26 240 0v42H0z" fill="var(--c1)"/><path d="M74 104h92v62H74z" fill="#fff"/><path d="M120 104h46v62h-46z" fill="#e9ebf6"/><path d="M62 108l58-48 58 48z" fill="var(--c)"/><path d="M120 60l58 48h-58z" fill="var(--c1)" opacity=".4"/><rect x="108" y="130" width="24" height="36" rx="3" fill="var(--c1)"/><rect x="84" y="120" width="16" height="16" rx="2" fill="#ffd98a"/><rect x="142" y="120" width="16" height="16" rx="2" fill="#ffd98a"/><path d="M30 166v-20M30 98c16 14 18 48 0 52-18-4-16-38 0-52zM206 172v-18M206 112c14 12 16 42 0 46-16-4-14-34 0-46z" fill="var(--c1)" stroke="var(--c1)" stroke-width="5"/>`,
        artisan: `<rect width="240" height="200" fill="var(--c2)"/><path d="M0 148h240v52H0z" fill="var(--c1)"/><path d="M20 118h200v32H20z" fill="#d9995a"/><path d="M20 138h200v12H20z" fill="#b97a3e"/><path d="M34 126h60M112 130h70M52 134h34" stroke="#a96a33" stroke-width="3" stroke-linecap="round"/><path d="M112 40l12 8-46 72-14-9z" fill="#8a5a34"/><path d="M92 24l54 34-12 20-54-34c2-12 6-16 12-20z" fill="#5d6480"/><path d="M146 58l14 2 6 14-10 16-22-12z" fill="#454b66"/><path d="M176 66l34 0 0 52-34 0z" fill="var(--c)"/><path d="M182 74h10M182 84h16M182 94h10M182 104h16" stroke="#fff" stroke-width="4" stroke-linecap="round"/>`,
        beaute: `<rect width="240" height="200" fill="var(--c2)"/><circle cx="128" cy="92" r="70" fill="var(--c)" opacity=".28"/><path d="M0 160h240v40H0z" fill="var(--c1)"/><path d="M92 74h40c10 0 16 8 16 18v68H76V92c0-10 6-18 16-18z" fill="var(--c)"/><path d="M120 74h12c10 0 16 8 16 18v68h-28z" fill="var(--c1)" opacity=".35"/><rect x="98" y="42" width="28" height="32" rx="5" fill="#fff"/><rect x="88" y="104" width="48" height="30" rx="4" fill="#fff"/><path d="M168 160c-4-40 6-74 34-96 6 38-6 72-34 96z" fill="#3fa66b"/><path d="M168 160c4-34 14-60 28-82" fill="none" stroke="#2c7d4e" stroke-width="4" stroke-linecap="round"/><ellipse cx="48" cy="150" rx="24" ry="14" fill="#fff"/><ellipse cx="48" cy="146" rx="18" ry="8" fill="var(--c)" opacity=".5"/>`,
        commerce: `<rect width="240" height="200" fill="var(--c2)"/><path d="M0 172h240v28H0z" fill="var(--c1)"/><rect x="34" y="52" width="172" height="120" rx="6" fill="#fff"/><rect x="150" y="104" width="38" height="68" rx="4" fill="var(--c1)"/><rect x="50" y="104" width="86" height="48" rx="4" fill="#cfe6f2"/><circle cx="68" cy="140" r="11" fill="#e8503a"/><circle cx="90" cy="142" r="9" fill="#ffb224"/><path d="M104 152c0-18 24-18 24 0z" fill="#b97a3e"/><path d="M28 40h184l10 40H18z" fill="var(--c)"/><path d="M65 40h37l-3 40H56zM139 40h37l9 40h-43z" fill="#fff"/><path d="M18 80c0 18 38 18 38 0 0 18 43 18 43 0 0 18 43 18 43 0 0 18 43 18 43 0 0 18 37 18 37 0z" fill="var(--c1)" opacity=".55"/>`,
        asso: `<rect width="240" height="200" fill="var(--c2)"/><circle cx="52" cy="46" r="20" fill="#ffd257"/><path d="M0 140l58-62 44 42 48-66 90 86v60H0z" fill="var(--c)" opacity=".45"/><path d="M150 54l20 20-22 10-16-6z" fill="#fff"/><path d="M0 160c70-22 170-22 240 0v40H0z" fill="var(--c1)"/><g stroke-linecap="round" stroke-width="16" fill="none"><path d="M78 122v28" stroke="#ff7a59"/><path d="M120 114v34" stroke="#fff"/><path d="M162 124v26" stroke="var(--c)"/></g><g fill="#8a5a34"><circle cx="78" cy="102" r="11"/><circle cx="120" cy="93" r="12"/><circle cx="162" cy="105" r="10"/></g><path d="M72 160v14M84 160v14M114 158v16M126 158v16M157 160v14M168 160v14M138 112v60" stroke="#0b0c3a" stroke-width="5" stroke-linecap="round"/>`
    };
    const art = key => `<svg viewBox="0 0 240 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${ART[key]}</svg>`;
    const calendar = marks => `<div class="m-cal">${Array.from({ length: 21 }, (_, i) => `<i${marks.includes(i) ? ' class="on"' : ''}>${i + 1}</i>`).join('')}</div>`;

    /* ---------- Blocs du site ---------- */
    const SITE = {
        resa: t => `<h6>${t.cta}</h6><div class="m-two">${calendar([4, 11, 12])}<div class="m-form"><s>Vendredi 12</s><s>19 h 30</s><b>Confirmer</b></div></div>`,
        galerie: (t, d) => `<h6>En images</h6><div class="m-gal"><div>${art(d)}</div><div style="--zoom:1.9;--at:20% 30%">${art(d)}</div><div style="--zoom:1.7;--at:85% 70%">${art(d)}</div></div>`,
        horaires: () => `<h6>Horaires</h6><div class="m-rows"><p><span>Du mardi au vendredi</span><span>9 h à 18 h</span></p><p><span>Samedi</span><span>10 h à 16 h</span></p><p><span>Dimanche et lundi</span><span>Fermé</span></p></div>`,
        offre: t => `<h6>${t.offer}</h6><div class="m-three">${t.items.map(x => `<div class="m-card"><strong>${x}</strong>${lines(2)}</div>`).join('')}</div>`,
        avis: () => `<h6>Vos avis clients</h6><div class="m-three">${'<div class="m-card"><em>★★★★★</em>' + lines(3) + '</div>' + '<div class="m-card"><em>★★★★★</em>' + lines(2) + '</div>'}</div>`,
        devis: () => `<h6>Demander un devis</h6><div class="m-form m-form-wide"><s>Votre nom</s><s>Votre téléphone</s><s>Votre projet</s><b>Envoyer</b></div>`
    };
    /* ---------- Blocs de l'application ---------- */
    const APP = {
        planning: t => `<h6>Planning de la semaine</h6><div class="m-week">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((day, i) => `<div><small>${day}</small>${[[1, 0], [0, 1], [1, 1], [0, 0], [1, 0]][i].map((on, j) => `<i class="${on ? 'on' : ''}">${on ? (j ? '14 h' : '9 h') : ''}</i>`).join('')}</div>`).join('')}</div>`,
        pointage: t => `<h6>Pointage</h6><p class="m-clock">02:14:36</p><p>${t.client}</p><b class="m-btn">Terminer</b>`,
        clients: t => `<h6>Clients</h6><div class="m-rows">${[t.client, ...t.items.slice(0, 2)].map(x => `<p><span>${x}</span><span class="m-tag">Actif</span></p>`).join('')}</div>`,
        messages: () => `<h6>Messagerie</h6><div class="m-chat"><p>Tu passes au dépôt demain ?</p><p class="me">Oui, vers 8 h.</p></div>`,
        stats: () => `<h6>Heures par semaine</h6><div class="m-bars">${[46, 62, 54, 80, 70, 92].map((h, i) => `<i style="height:${h}%"${i === 5 ? ' class="on"' : ''}></i>`).join('')}</div>`,
        pdf: () => `<h6>Exports PDF</h6><div class="m-pdf"><span></span><span></span><b class="m-btn">Télécharger</b></div>`
    };

    /* ---------- Lecture des choix ---------- */
    let ownColor = null, lastMessage = '', shown = new Set();
    const picked = name => [...form.querySelectorAll(`input[name="${name}"]:checked`)].map(i => i.value);
    const read = () => {
        const domain = f.domaine.value;
        return { type: f.type.value, domain, trade: TRADES[domain], name: f.nom.value.trim(), style: f.style.value, color: ownColor || TRADES[domain].color, parts: picked(f.type.value) };
    };
    const luminance = hex => {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4);
        return .2126 * r + .7152 * g + .0722 * b;
    };

    const render = changed => {
        const s = read(), t = s.trade, name = esc(s.name || t.name), l = luminance(s.color);
        form.querySelectorAll('[data-for]').forEach(el => { el.hidden = el.dataset.for !== s.type; });
        f.nom.placeholder = t.name;
        const swatch = form.querySelector(`input[name="couleur"][value="${s.color}"]`);
        form.querySelectorAll('input[name="couleur"]').forEach(i => { i.checked = i === swatch; });
        $('studio-color').value = s.color;
        form.querySelector('.swatch-free').classList.toggle('is-on', !swatch);
        const slug = (s.name || t.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        $('mock-url').textContent = `${s.type === 'app' ? 'app.' : ''}${slug || 'mon-activite'}.be`;

        mock.style.setProperty('--c', s.color);
        mock.style.setProperty('--on', (l + .05) / .055 > 1.05 / (l + .05) ? '#0b0c2a' : '#fff');
        mock.className = `mock mock-${s.type} style-${s.style}`;
        const blocks = s.type === 'site' ? SITE : APP;
        const part = key => `<div class="m-part${shown.has(s.type + key) ? '' : ' is-new'}" data-part="${key}">${blocks[key](t, s.domain)}</div>`;
        mock.innerHTML = s.type === 'site'
            ? `<div class="m-nav"><strong>${name}</strong>${s.parts.slice(0, 3).map(p => `<span>${{ resa: 'Réserver', galerie: 'Photos', horaires: 'Horaires', offre: t.offer, avis: 'Avis', devis: 'Devis' }[p]}</span>`).join('')}<b class="m-btn">Contact</b></div>
               <div class="m-hero"><div><p class="m-title">${t.title}</p><p>${t.sub}</p><b class="m-btn">${t.cta}</b></div><div class="m-art">${art(s.domain)}</div></div>
               ${s.parts.map(part).join('')}<div class="m-foot">${name}</div>`
            : `<div class="m-side"><strong>${name}</strong><span class="on">Accueil</span>${s.parts.map(p => `<span>${LABELS[`app.${p}`]}</span>`).join('')}</div>
               <div class="m-main"><p class="m-title">Bonjour !</p><p>Voici votre journée.</p><div class="m-board">${s.parts.map(part).join('')}</div></div>`;
        shown = new Set(s.parts.map(p => s.type + p));
        window.Scene?.color(s.color);
        if (changed?.type === 'checkbox' && changed.checked) {
            const el = mock.querySelector(`[data-part="${changed.value}"]`);
            if (el) mock.scrollTo({ top: el.offsetTop - 60, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        }
        if (changed?.name === 'type' || changed?.name === 'domaine') mock.scrollTop = 0;
        clearTimeout(render.timer);
        render.timer = setTimeout(() => { $('mock-status').textContent = `Maquette : ${summary(s).slice(0, 4).join(', ')}`; }, 700);
    };

    /* ---------- Lien de partage : type.domaine.style.couleur.options ---------- */
    const link = s => {
        const url = new URL(document.querySelector('link[rel="canonical"]').href);
        url.searchParams.set('m', [s.type, s.domain, s.style, s.color.slice(1), s.parts.join('-')].join('.'));
        if (s.name) url.searchParams.set('nom', s.name);
        url.hash = 'services';
        return url.href;
    };
    const load = () => {
        const params = new URLSearchParams(location.search), [type, domain, style, color, parts] = (params.get('m') || '').split('.');
        if (!TRADES[domain] || !LABELS[`type.${type}`]) return;
        f.type.value = type; f.domaine.value = domain;
        if (LABELS[`style.${style}`]) f.style.value = style;
        if (/^[0-9a-f]{6}$/i.test(color)) ownColor = `#${color.toLowerCase()}`;
        const list = (parts || '').split('-');
        form.querySelectorAll(`input[name="${type}"]`).forEach(i => { i.checked = list.includes(i.value); });
        f.nom.value = (params.get('nom') || '').slice(0, 32);
    };
    const summary = s => [
        LABELS[`type.${s.type}`], s.trade.label, s.name && `« ${s.name} »`, `style ${LABELS[`style.${s.style}`].toLowerCase()}`,
        s.parts.length && s.parts.map(p => LABELS[`${s.type}.${p}`].toLowerCase()).join(', ')
    ].filter(Boolean);

    /* ---------- Actions ---------- */
    form.addEventListener('input', e => {
        if (e.target.name === 'couleur' || e.target.type === 'color') ownColor = e.target.value;
        render(e.target);
    });
    $('studio-random').addEventListener('click', () => {
        const pick = list => list[Math.floor(Math.random() * list.length)], now = read();
        f.type.value = pick(['site', 'site', 'app']);
        f.domaine.value = pick(Object.keys(TRADES).filter(k => k !== now.domain));
        f.style.value = pick(['doux', 'net', 'nuit']);
        ownColor = pick(Object.values(TRADES).map(t => t.color).filter(c => c !== now.color));
        const boxes = [...form.querySelectorAll(`input[name="${f.type.value}"]`)];
        boxes.forEach(i => { i.checked = Math.random() < .55; });
        if (!boxes.some(i => i.checked)) boxes[0].checked = true;
        shown.clear();
        mock.scrollTop = 0;
        render();
        window.Scene?.ripple();
    });
    $('studio-copy').addEventListener('click', () => window.Site.copy(link(read()), 'Lien de la maquette copié'));
    form.addEventListener('submit', e => {
        e.preventDefault();
        const s = read(), message = $('message');
        const text = `Bonjour, voici le projet que j'ai dessiné sur votre site.\n\nType : ${LABELS[`type.${s.type}`].toLowerCase()}\nDomaine : ${s.trade.label.toLowerCase()}${s.name ? `\nNom : ${s.name}` : ''}\nContenu : ${s.parts.map(p => LABELS[`${s.type}.${p}`].toLowerCase()).join(', ') || 'à définir'}\nStyle : ${LABELS[`style.${s.style}`].toLowerCase()}, couleur ${s.color}\nMaquette : ${link(s)}\n\nCe que je voudrais ajouter : `;
        // On ne perd jamais un texte déjà écrit par le visiteur
        const kept = message.value.replace(lastMessage, '').trim();
        message.value = kept ? `${kept}\n\n${text}` : text;
        lastMessage = text;
        message.dataset.auto = message.value; // pas d'avertissement en quittant si rien n'a été ajouté
        window.Site.showForm();
        document.getElementById('contact').scrollIntoView();
        $('email').focus({ preventScroll: true });
        window.Site.toast('Votre idée est prête dans le formulaire');
    });

    load();
    render();
    // La scène 3D se charge après : on lui donne la couleur dès qu'elle est prête
    addEventListener('load', () => window.Scene?.color(read().color));
})();
