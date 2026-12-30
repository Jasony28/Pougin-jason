/* Démo du planning Les Petites Fées : tout se passe dans le navigateur, aucune donnée n'est envoyée. */
(() => {
    const KEY = 'demo-petites-fees';
    const $ = (sel, root = document) => root.querySelector(sel);
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const app = $('#app');

    // --- DATES ---
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const day = s => new Date(`${s}T00:00`);
    const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
    const today = () => iso(new Date());
    const shift = (month, n) => { const d = day(`${month}-01`); d.setMonth(d.getMonth() + n); return iso(d).slice(0, 7); };
    const fmt = (s, o = { weekday: 'short', day: 'numeric', month: 'long' }) => day(s).toLocaleDateString('fr-BE', o);
    const monthName = m => fmt(`${m}-01`, { month: 'long', year: 'numeric' });
    const weekday = s => (day(s).getDay() + 6) % 7;
    const monthDays = m => Array.from({ length: +plus(`${shift(m, 1)}-01`, -1).slice(8) }, (_, i) => `${m}-${pad(i + 1)}`);
    const when = m => m.to ? `Entre le ${fmt(m.date, { day: 'numeric', month: 'long' })} et le ${fmt(m.to, { day: 'numeric', month: 'long' })}` : `${fmt(m.date)}, ${m.time}`;
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

    // --- DONNÉES FICTIVES ---
    const ME = 'Marie Dupont';
    function seed() {
        const sites = [
            ['g1', 'Gîte du Moulin', ME, '#0ea5e9', 3, 6], ['g2', 'Le Petit Verger', ME, '#10b981', 2, 4],
            ['g3', 'Les Berges fleuries', 'Luc Lambert', '#8b5cf6', 5, 10], ['g4', 'Chalet des Pins', 'Luc Lambert', '#f59e0b', 4, 8],
            ['g5', 'Cabinet Exemple', 'Anne Renard', '#f43f5e', 0, 0]
        ].map(([id, name, owner, color, beds, towels], i) => ({ id, name, owner, color, beds, towels, addr: `Rue de la Démo ${i * 4 + 2}, Ville-Exemple`, access: i ? '' : 'Boîte à clés à gauche de la porte', time: id === 'g5' ? '18:30' : '11:00' }));
        const missions = [
            ['g1', -20, 'done'], ['g1', -13, 'done'], ['g2', -9, 'done'], ['g3', -16, 'done'], ['g3', -6, 'done'], ['g4', -11, 'done'], ['g5', -7, 'done'], ['g4', -2, 'ok'],
            ['g1', 0, 'ok', { note: 'Arrivée des prochains voyageurs à 16 h' }], ['g5', 0, 'ok'], ['g3', 1, 'ok', { src: 'Airbnb' }], ['g2', 3, 'ok'], ['g4', 5, 'ok', { linen: true }],
            ['g1', 6, 'wait', { urgent: true, note: '6 voyageurs et un lit bébé' }], ['g3', 8, 'wait'], ['g2', 12, 'wait'], ['g4', 14, 'wait', { to: plus(today(), 17) }], ['g5', 7, 'ok']
        ].map(([site, n, status, extra], i) => ({ id: `m${i}`, site, date: plus(today(), n), to: null, time: site === 'g5' ? '18:30' : '11:00', status, src: '', urgent: false, linen: false, note: '', reason: '', ...extra }));
        const stock = [['Parures 2 personnes', 24, 10, 'Linge'], ['Serviettes de bain', 18, 20, 'Linge'], ['Nettoyant multi-surfaces', 6, 3, 'Produit'], ['Produit vitres', 2, 3, 'Produit'], ['Sacs poubelle', 12, 4, 'Produit']]
            .map(([name, qty, min, kind], i) => ({ id: `k${i}`, name, qty, min, kind }));
        return { made: Date.now(), sites, missions, stock, mails: [], empty: [], dark: false };
    }
    let S;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* stockage bloqué : la démo marche quand même */ } };
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignoré */ }
    // Après une journée, on repart de données fraîches pour garder un planning à jour
    if (!S || !S.missions || Date.now() - S.made > 24 * 3600000) S = seed();

    const newDraft = () => ({ mode: 'dates', dates: {}, from: null, to: null, note: '' });
    const ui = { month: today().slice(0, 7), cal: today().slice(0, 7), site: 'g1', tab: 'wait', list: 'next', picked: new Set(), draft: newDraft() };
    const site = id => S.sites.find(s => s.id === id);
    const mission = id => S.missions.find(m => m.id === id);
    const mySites = () => S.sites.filter(s => s.owner === ME);
    const byDate = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
    const mine = () => S.missions.filter(m => site(m.site).owner === ME).sort(byDate);
    const live = m => m.status === 'wait' || m.status === 'ok';
    const last = m => m.to || m.date;
    const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
    const mail = (m, subject) => S.mails.unshift({ to: site(m.site).owner, subject: `${subject} : ${site(m.site).name}, ${when(m)}`, at: Date.now() });

    // --- MESSAGES ET FENÊTRES ---
    let toastTimer;
    const toast = text => {
        $('#toast').textContent = text;
        $('#toast').classList.add('on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 2800);
    };
    // onOk reçoit les données du formulaire ; s'il renvoie un texte, c'est une erreur à afficher
    function modal(title, body, okLabel, onOk, extra = '') {
        const d = document.createElement('dialog');
        d.setAttribute('aria-label', title);
        d.innerHTML = `<form><h2>${esc(title)}</h2>${body}<p class="error" role="alert" hidden></p><div class="actions">${extra}
            <button type="button" class="btn alt" data-close>${okLabel ? 'Annuler' : 'Fermer'}</button>${okLabel ? `<button class="btn">${okLabel}</button>` : ''}</div></form>`;
        d.addEventListener('close', () => d.remove());
        d.addEventListener('click', e => { if (e.target.closest('[data-close], [data-act]')) d.close(); });
        $('form', d).addEventListener('submit', e => {
            e.preventDefault();
            const error = onOk?.(new FormData(e.target));
            if (error) { $('.error', d).textContent = error; $('.error', d).hidden = false; return; }
            d.close();
        });
        document.body.append(d);
        d.showModal();
    }
    const commit = text => { save(); render(); if (text) toast(text); };
    const input = (label, name, attrs = '', value = '') => `<label class="field"><span>${label}</span><input name="${name}" ${attrs} value="${esc(value)}"></label>`;
    const check = (label, name, on) => `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''}>${label}</label>`;
    const area = (label, name, value = '') => `<label class="field"><span>${label}</span><textarea name="${name}" rows="2" maxlength="300">${esc(value)}</textarea></label>`;
    const siteSelect = (list, value) => `<label class="field"><span>Lieu</span><select name="site">${list.map(s => `<option value="${s.id}"${s.id === value ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;

    // --- MORCEAUX D'INTERFACE ---
    const LABEL = { wait: 'En attente', ok: 'Confirmé', done: 'Effectué', no: 'Refusé', cancel: 'Annulé' };
    const tag = m => `<span class="tag ${m.status}">${LABEL[m.status]}</span>`;
    const line = (m, right = tag(m), owner = false, left = '') => `<div class="line">${left}<span class="dot" style="background:${site(m.site).color}"></span><div class="grow"><strong>${esc(site(m.site).name)}</strong>${m.urgent ? ' <span class="tag urgent">Urgent</span>' : ''}
        <div class="soft sm">${when(m)}${owner ? `, ${esc(site(m.site).owner)}` : ''}${m.src ? `, via ${m.src}` : ''}${m.linen ? ', linge supplémentaire' : ''}</div>${m.note ? `<div class="sm">« ${esc(m.note)} »</div>` : ''}${m.reason ? `<div class="sm">Motif : ${esc(m.reason)}</div>` : ''}</div>${right}</div>`;
    const none = text => `<p class="soft mt">${text}</p>`;
    const monthNav = (key, month) => `<div class="row between"><button class="icon" data-act="month" data-key="${key}" data-n="-1" aria-label="Mois précédent">‹</button><h2 style="text-transform:capitalize">${monthName(month)}</h2><button class="icon" data-act="month" data-key="${key}" data-n="1" aria-label="Mois suivant">›</button></div>`;
    const heads = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map(d => `<span>${d}</span>`).join('');
    const legend = '<p class="legend row soft sm mt"><span><i class="wait"></i>En attente</span><span><i class="ok"></i>Confirmé</span><span><i class="done"></i>Effectué</span></p>';
    const laundry = days => {
        const list = S.missions.filter(m => live(m) && m.date >= today() && m.date <= plus(today(), days));
        const total = key => list.reduce((n, m) => n + site(m.site)[key] + (m.linen ? 2 : 0), 0);
        return { visits: list.length, beds: total('beds'), towels: total('towels') };
    };

    // --- PAGES ---
    const pages = {
        client: {
            accueil: ['Accueil', () => {
                const next = shift(today().slice(0, 7), 1);
                const todo = mySites().filter(s => !S.empty.includes(`${s.id}/${next}`) && !S.missions.some(m => m.site === s.id && live(m) && m.date.startsWith(next)));
                const list = mine().filter(m => live(m) && last(m) >= today()).slice(0, 5);
                return `<p class="soft">${fmt(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>Bonjour Marie</h1>
                    <div class="card hero"><h2>${todo.length ? `Pensez à ${monthName(next)}` : `Tout est en ordre pour ${monthName(next)}`}</h2><p>${todo.length ? `Pas encore de date pour : ${todo.map(s => esc(s.name)).join(', ')}.` : 'Votre planning est transmis.'}</p><a class="btn" href="#client/encoder">${todo.length ? 'Encoder mes dates' : 'Ajouter des dates'}</a></div>
                    <div class="card"><div class="row between"><h2>Prochains passages</h2><a class="link" href="#client/passages">Tout voir</a></div>${list.map(m => line(m)).join('') || none('Aucun passage prévu.')}</div>`;
            }],
            encoder: ['Encoder', () => {
                const d = ui.draft, picked = Object.keys(d.dates).sort();
                const marks = S.missions.filter(m => m.site === ui.site && (live(m) || m.status === 'done'));
                const isOn = date => d.mode === 'dates' ? date in d.dates : d.from && date >= d.from && date <= (d.to || d.from);
                const ready = d.mode === 'dates' ? picked.length : d.from && d.to;
                return `<h1>Encoder mes dates</h1><p class="soft">Touchez les jours où un nettoyage est nécessaire.</p>
                    <div class="tabs" role="group" aria-label="Lieu">${mySites().map(s => `<button data-act="draft-site" data-id="${s.id}" aria-pressed="${s.id === ui.site}">${esc(s.name)}</button>`).join('')}</div>
                    <div class="grid2"><div class="card"><div class="tabs" style="margin:0 0 0.8rem" role="group" aria-label="Type de demande"><button data-act="mode" data-id="dates" aria-pressed="${d.mode === 'dates'}">Dates précises</button><button data-act="mode" data-id="period" aria-pressed="${d.mode === 'period'}">Une période</button></div>
                        ${monthNav('month', ui.month)}<div class="cal">${heads}${monthDays(ui.month).map((date, i) => {
                            const m = marks.find(x => x.date === date);
                            return `<button class="pick" data-act="pick" data-date="${date}" aria-pressed="${Boolean(isOn(date))}" aria-label="${fmt(date)}${m ? `, ${LABEL[m.status].toLowerCase()}` : ''}"${i ? '' : ` style="grid-column-start:${weekday(date) + 1}"`}${date <= today() || (d.mode === 'dates' && m) ? ' disabled' : ''}>${+date.slice(8)}${m ? `<i class="${m.status}"></i>` : ''}</button>`;
                        }).join('')}</div>${legend}</div>
                    <div><div class="card"><h2>Votre demande</h2>${d.mode === 'dates' ? (picked.map(date => `<div class="line"><div class="grow"><strong>${fmt(date)}</strong><div class="soft sm">${d.dates[date].time}${d.dates[date].urgent ? ', urgent' : ''}${d.dates[date].linen ? ', linge supplémentaire' : ''}${d.dates[date].note ? `<br>« ${esc(d.dates[date].note)} »` : ''}</div></div><button class="btn alt small" data-act="options" data-date="${date}" aria-label="Options du ${fmt(date)}">Options</button></div>`).join('') || none('Aucune date choisie.'))
                            : `<p class="mt">${d.from ? (d.to ? `Un passage entre le ${fmt(d.from)} et le ${fmt(d.to)}. Nous vous confirmons le jour.` : `Début : ${fmt(d.from)}. Touchez le dernier jour.`) : 'Touchez le premier puis le dernier jour. Nous passerons à une date de cette période.'}</p>`}
                        <button class="btn wide mt" data-act="send"${ready ? '' : ' disabled'}>${d.mode === 'dates' && picked.length ? `Envoyer ${plural(picked.length, 'date')}` : 'Envoyer'}</button></div>
                    <div class="card row"><button class="btn alt small" data-act="copy-month">Comme le mois précédent</button><button class="btn alt small" data-act="no-visit">Pas de nettoyage ce mois-ci</button></div></div></div>`;
            }],
            passages: ['Passages', () => {
                const next = ui.list === 'next';
                const list = mine().filter(m => (live(m) && last(m) >= today()) === next);
                if (!next) list.reverse();
                return `<h1>Mes passages</h1><div class="tabs"><button data-act="list" data-id="next" aria-pressed="${next}">À venir</button><button data-act="list" data-id="past" aria-pressed="${!next}">Passés et annulés</button></div>
                    <div class="card">${list.map(m => line(m, `<div class="row">${tag(m)}${next && last(m) > today() ? `<button class="btn alt small" data-act="open" data-id="${m.id}" aria-label="Gérer ${esc(site(m.site).name)}, ${fmt(m.date)}">Gérer</button>` : ''}</div>`)).join('') || none('Aucun passage.')}</div>`;
            }],
            lieux: ['Mes lieux', () => `<div class="row between"><h1>Mes lieux</h1><button class="btn" data-act="site-form">Ajouter</button></div><div class="card">${mySites().map(s => siteLine(s)).join('')}</div>`]
        },
        gestion: {
            tableau: ['Accueil', () => {
                const waiting = S.missions.filter(m => m.status === 'wait').sort(byDate);
                const soon = S.missions.filter(m => m.status === 'ok' && (m.date === today() || m.date === plus(today(), 1))).sort(byDate);
                const month = today().slice(0, 7), l = laundry(7);
                const stat = (t, v) => `<div class="card"><span class="soft sm">${t}</span><b>${v}</b></div>`;
                return `<div class="row between"><h1>Tableau de bord</h1><div class="row"><button class="btn alt" data-act="airbnb">Simuler un départ Airbnb</button><button class="btn" data-act="add">Ajouter un passage</button></div></div>
                    <div class="stats">${stat('Demandes à traiter', waiting.length)}${stat("Aujourd'hui et demain", soon.length)}${stat('Effectués ce mois', S.missions.filter(m => m.status === 'done' && m.date.startsWith(month)).length)}${stat('Articles à recommander', S.stock.filter(k => k.qty < k.min).length)}</div>
                    <div class="grid2"><div class="card"><div class="row between"><h2>Nouvelles demandes</h2>${waiting.length > 1 ? `<button class="btn small" data-act="ok-all">Tout confirmer (${waiting.length})</button>` : ''}</div>${waiting.map(m => line(m, `<button class="btn alt small" data-act="ok" data-id="${m.id}" aria-label="Confirmer ${esc(site(m.site).name)}, ${fmt(m.date)}">Confirmer</button>`, true)).join('') || none('Tout est traité.')}</div>
                    <div><div class="card"><h2>Aujourd'hui et demain</h2>${soon.map(m => line(m, tag(m), true)).join('') || none('Aucun passage.')}</div>
                    <div class="card"><h2>Linge des 7 prochains jours</h2><p class="mt">${plural(l.visits, 'passage')} : ${plural(l.beds, 'parure')} et ${plural(l.towels, 'serviette')} à préparer.</p></div></div></div>`;
            }],
            calendrier: ['Calendrier', () => {
                const list = S.missions.filter(m => live(m) || m.status === 'done').sort(byDate);
                return `<div class="row between"><h1>Calendrier</h1><button class="btn" data-act="add">Ajouter un passage</button></div><div class="card">${monthNav('cal', ui.cal)}
                    <div class="cal month">${heads}${monthDays(ui.cal).map((date, i) => `<div class="cell${date === today() ? ' today' : ''}"${i ? '' : ` style="grid-column-start:${weekday(date) + 1}"`}><b>${+date.slice(8)}</b>${list.filter(m => m.date === date).map(m => `<button class="event ${m.status}" data-act="open" data-id="${m.id}" aria-label="${esc(site(m.site).name)}, ${fmt(date)}, ${LABEL[m.status].toLowerCase()}">${esc(site(m.site).name)}</button>`).join('')}</div>`).join('')}</div>${legend}<p class="soft sm">Touchez un passage pour le gérer.</p></div>`;
            }],
            demandes: ['Demandes', () => {
                const tabs = {
                    wait: ['En attente', m => m.status === 'wait'], close: ['À clôturer', m => m.status === 'ok' && m.date < today()],
                    next: ['À venir', m => m.status === 'ok' && m.date >= today()], old: ['Historique', m => ['done', 'no', 'cancel'].includes(m.status)]
                };
                const list = S.missions.filter(tabs[ui.tab][1]).sort(byDate), wait = ui.tab === 'wait';
                if (ui.tab === 'old') list.reverse();
                const n = ui.picked.size;
                return `<h1>Demandes et passages</h1><div class="tabs">${Object.entries(tabs).map(([id, [name, fn]]) => `<button data-act="tab" data-id="${id}" aria-pressed="${id === ui.tab}">${name}${id === 'old' ? '' : ` (${S.missions.filter(fn).length})`}</button>`).join('')}</div>
                    <div class="card">${wait && list.length ? `<div class="row between"><label class="check"><input type="checkbox" data-pick="all"${n === list.length ? ' checked' : ''}>Tout sélectionner</label><div class="row"><button class="btn small" data-act="ok-picked"${n ? '' : ' disabled'}>Confirmer (${n})</button><button class="btn no small" data-act="no-picked"${n ? '' : ' disabled'}>Refuser (${n})</button></div></div>` : ''}
                    ${list.map(m => line(m, ui.tab === 'close' ? `<button class="btn small" data-act="done" data-id="${m.id}">Clôturer</button>` : `<div class="row">${tag(m)}${live(m) ? `<button class="btn alt small" data-act="open" data-id="${m.id}" aria-label="Gérer ${esc(site(m.site).name)}, ${fmt(m.date)}">Gérer</button>` : ''}</div>`, true, wait ? `<input type="checkbox" data-pick="${m.id}" aria-label="Sélectionner ${esc(site(m.site).name)}, ${fmt(m.date)}"${ui.picked.has(m.id) ? ' checked' : ''}>` : '')).join('') || none('Rien à afficher ici.')}</div>`;
            }],
            stock: ['Stock', () => {
                const low = S.stock.filter(k => k.qty < k.min), l = laundry(28);
                return `<h1>Linge et stock</h1>${low.length ? `<div class="card alert"><strong>À recommander :</strong> ${low.map(k => esc(k.name)).join(', ')}</div>` : ''}
                    <div class="card"><h2>Linge à prévoir sur 4 semaines</h2><p class="mt">${plural(l.visits, 'passage')} : ${plural(l.beds, 'parure')} et ${plural(l.towels, 'serviette')}.</p></div>
                    <div class="card">${S.stock.map(k => `<div class="line"><div class="grow"><strong>${esc(k.name)}</strong><div class="soft sm">${k.kind}, seuil ${k.min}</div></div>${k.qty < k.min ? '<span class="tag wait">Stock bas</span>' : ''}<button class="icon" data-act="qty" data-id="${k.id}" data-n="-1" aria-label="Retirer : ${esc(k.name)}"${k.qty ? '' : ' disabled'}>−</button><span class="qty">${k.qty}</span><button class="icon" data-act="qty" data-id="${k.id}" data-n="1" aria-label="Ajouter : ${esc(k.name)}">+</button></div>`).join('')}</div>`;
            }],
            journal: ['E-mails', () => `<h1>Journal des e-mails</h1><p class="soft">Dans l'application réelle, ces e-mails partent automatiquement. Ici, rien n'est envoyé.</p><div class="card">${S.mails.map(x => `<div class="line"><div class="grow"><strong>${esc(x.subject)}</strong><div class="soft sm">À ${esc(x.to)}, ${new Date(x.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}</div></div></div>`).join('') || none('Aucun e-mail. Confirmez une demande pour en voir un.')}</div>`]
        }
    };
    const siteLine = s => `<div class="line"><span class="dot" style="background:${s.color}"></span><div class="grow"><strong>${esc(s.name)}</strong><div class="soft sm">${esc(s.addr)}<br>${plural(s.beds, 'parure')}, ${plural(s.towels, 'serviette')}, passage à ${s.time}${s.access ? `<br>Accès : ${esc(s.access)}` : ''}</div></div><button class="btn alt small" data-act="site-form" data-id="${s.id}" aria-label="Modifier ${esc(s.name)}">Modifier</button></div>`;

    // --- AFFICHAGE ---
    const route = () => {
        const [view, page] = location.hash.slice(1).split('/');
        const v = Object.hasOwn(pages, view) ? view : 'client';
        return [v, Object.hasOwn(pages[v], page ?? '') ? page : Object.keys(pages[v])[0]];
    };
    function render() {
        const [view, page] = route();
        // Le bouton utilisé garde le focus après la mise à jour de la page
        const f = document.activeElement?.closest?.('#app [data-act], #app [data-pick]')?.dataset;
        const waiting = S.missions.filter(m => m.status === 'wait').length;
        document.documentElement.classList.toggle('dark', S.dark);
        $('#dark').setAttribute('aria-pressed', S.dark);
        app.innerHTML = pages[view][page][1]();
        $('#menu').innerHTML = Object.entries(pages[view]).map(([id, [name]]) => `<a href="#${view}/${id}"${id === page ? ' aria-current="page"' : ''}>${name}${id === 'demandes' && waiting ? `<span class="count">${waiting}</span>` : ''}</a>`).join('');
        document.querySelectorAll('[data-view]').forEach(a => a.toggleAttribute('aria-current', a.dataset.view === view));
        if (f) app.querySelector(Object.entries(f).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join(''))?.focus({ preventScroll: true });
    }
    addEventListener('hashchange', () => { ui.picked.clear(); render(); scrollTo(0, 0); app.focus({ preventScroll: true }); });

    // --- ACTIONS ---
    const busy = (siteId, date, skip) => S.missions.some(m => m.id !== skip && m.site === siteId && m.date === date && !m.to && live(m));
    const create = data => { const m = { id: uid(), to: null, time: site(data.site).time, status: 'wait', src: '', urgent: false, linen: false, note: '', reason: '', ...data }; S.missions.push(m); return m; };
    const confirm = m => { m.status = 'ok'; if (m.to) { m.to = null; } mail(m, 'Passage confirmé'); };
    function refuse(ids) {
        modal(ids.length > 1 ? `Refuser ${ids.length} demandes ?` : 'Refuser la demande ?', input('Motif, visible par le client', 'reason', 'required maxlength="120"', 'Équipe complète ce jour-là'), 'Refuser', f => {
            const reason = f.get('reason').trim();
            if (!reason) return 'Indiquez un motif.';
            ids.map(mission).forEach(m => { m.status = 'no'; m.reason = reason; mail(m, 'Demande refusée'); });
            ui.picked.clear();
            commit(ids.length > 1 ? 'Demandes refusées' : 'Demande refusée');
        });
    }
    const actions = {
        reset: () => modal('Réinitialiser la démo ?', '<p>Toutes vos modifications seront effacées.</p>', 'Réinitialiser', () => { S = seed(); ui.draft = newDraft(); ui.site = 'g1'; ui.picked.clear(); commit('Démo réinitialisée'); }),
        dark: () => { S.dark = !S.dark; commit(); },
        month: d => { ui[d.key] = shift(ui[d.key], +d.n); render(); },
        'draft-site': d => { ui.site = d.id; ui.draft = { ...newDraft(), mode: ui.draft.mode }; render(); },
        mode: d => { ui.draft = { ...newDraft(), mode: d.id }; render(); },
        pick: ({ date }) => {
            const d = ui.draft;
            if (d.mode === 'dates') {
                if (date in d.dates) delete d.dates[date]; else d.dates[date] = { time: site(ui.site).time, note: '', urgent: false, linen: false };
            } else if (!d.from || d.to || date <= d.from) { d.from = date; d.to = null; } else d.to = date;
            render();
        },
        options: ({ date }) => {
            const o = ui.draft.dates[date];
            modal(`Options du ${fmt(date)}`, `${input('Heure souhaitée', 'time', 'type="time" required', o.time)}${area("Message pour l'équipe", 'note', o.note)}${check('Urgent, arrivée le jour même', 'urgent', o.urgent)}${check('Linge supplémentaire', 'linen', o.linen)}`, 'Enregistrer', f => {
                ui.draft.dates[date] = { time: f.get('time'), note: f.get('note').trim(), urgent: f.has('urgent'), linen: f.has('linen') };
                render();
            });
        },
        send: () => {
            const d = ui.draft;
            const sent = d.mode === 'dates' ? Object.entries(d.dates).map(([date, o]) => create({ site: ui.site, date, ...o })) : [create({ site: ui.site, date: d.from, to: d.to })];
            S.empty = S.empty.filter(key => !sent.some(m => key === `${m.site}/${m.date.slice(0, 7)}`));
            ui.draft = newDraft();
            commit('Demande envoyée. Validez-la dans la vue gestionnaire.');
        },
        'copy-month': () => {
            // Reprend les dates du mois précédent aux mêmes jours de la semaine (4 semaines plus tard)
            const before = shift(ui.month, -1);
            let n = 0;
            S.missions.filter(m => m.site === ui.site && !m.to && (live(m) || m.status === 'done') && m.date.startsWith(before)).forEach(m => {
                let date = plus(m.date, 28);
                if (!date.startsWith(ui.month)) date = plus(date, 7);
                if (date.startsWith(ui.month) && date > today() && !busy(ui.site, date) && !(date in ui.draft.dates)) {
                    if (ui.draft.mode !== 'dates') ui.draft = newDraft();
                    ui.draft.dates[date] = { time: m.time, note: '', urgent: false, linen: false };
                    n++;
                }
            });
            render();
            toast(n ? `${plural(n, 'date')} reprise${n > 1 ? 's' : ''}. Vérifiez puis envoyez.` : `Aucune date à reprendre pour ${monthName(ui.month)}.`);
        },
        'no-visit': () => {
            if (S.missions.some(m => m.site === ui.site && live(m) && m.date.startsWith(ui.month))) return toast('Des passages sont déjà prévus ce mois-ci.');
            const key = `${ui.site}/${ui.month}`;
            if (!S.empty.includes(key)) S.empty.push(key);
            commit(`Noté : pas de nettoyage en ${monthName(ui.month)}.`);
        },
        list: d => { ui.list = d.id; render(); },
        tab: d => { ui.tab = d.id; ui.picked.clear(); render(); },
        open: ({ id }) => {
            const m = mission(id), admin = route()[0] === 'gestion';
            const head = `<p class="mb">${esc(site(m.site).name)}, ${when(m)} ${tag(m)}</p>`;
            if (!live(m)) return modal('Passage', head);
            const buttons = admin && m.status === 'wait' ? `<button type="button" class="btn no" data-act="no" data-id="${id}">Refuser</button><button type="button" class="btn alt" data-act="ok" data-id="${id}">Confirmer</button>`
                : admin && m.date <= today() ? `<button type="button" class="btn alt" data-act="done" data-id="${id}">Clôturer</button>` : `<button type="button" class="btn no" data-act="cancel" data-id="${id}">Annuler le passage</button>`;
            modal('Gérer le passage', `${head}<div class="cols mt">${admin ? input('Date', 'date', 'type="date" required', m.date) : ''}${input('Heure', 'time', 'type="time" required', m.time)}</div>${area('Message', 'note', m.note)}${check('Urgent', 'urgent', m.urgent)}${check('Linge supplémentaire', 'linen', m.linen)}`, 'Enregistrer', f => {
                const date = f.get('date') || m.date, moved = date !== m.date;
                if (moved && date < today()) return 'Cette date est déjà passée.';
                if (moved && busy(m.site, date, m.id)) return 'Un passage est déjà prévu ce jour-là pour ce lieu.';
                Object.assign(m, { date, time: f.get('time'), note: f.get('note').trim(), urgent: f.has('urgent'), linen: f.has('linen') });
                if (moved) { m.to = null; mail(m, 'Date modifiée'); }
                commit('Passage enregistré');
            }, buttons);
        },
        cancel: ({ id }) => modal('Annuler ce passage ?', '<p>Il restera visible dans l\'historique.</p>', 'Oui, annuler', () => { const m = mission(id); m.status = 'cancel'; mail(m, 'Passage annulé'); commit('Passage annulé'); }),
        ok: ({ id }) => { ui.picked.delete(id); confirm(mission(id)); commit('Passage confirmé'); },
        'ok-all': () => { S.missions.filter(m => m.status === 'wait').forEach(confirm); commit('Toutes les demandes sont confirmées'); },
        'ok-picked': () => { const n = ui.picked.size; [...ui.picked].map(mission).forEach(confirm); ui.picked.clear(); commit(`${plural(n, 'demande')} confirmée${n > 1 ? 's' : ''}`); },
        no: ({ id }) => refuse([id]),
        'no-picked': () => refuse([...ui.picked]),
        done: ({ id }) => { const m = mission(id); m.status = 'done'; mail(m, 'Nettoyage effectué'); commit('Passage clôturé'); },
        add: () => modal('Ajouter un passage', `${siteSelect(S.sites)}<div class="cols">${input('Date', 'date', `type="date" required min="${today()}"`, plus(today(), 1))}${input('Heure', 'time', 'type="time" required', '11:00')}</div>`, 'Ajouter', f => {
            if (busy(f.get('site'), f.get('date'))) return 'Un passage est déjà prévu ce jour-là pour ce lieu.';
            mail(create({ site: f.get('site'), date: f.get('date'), time: f.get('time'), status: 'ok' }), 'Passage confirmé');
            ui.cal = f.get('date').slice(0, 7);
            commit('Passage ajouté');
        }),
        airbnb: () => {
            let date = plus(today(), 2);
            while (busy('g3', date)) date = plus(date, 1);
            create({ site: 'g3', date, src: 'Airbnb', note: 'Départ des voyageurs' });
            commit(`Départ Airbnb reçu : demande créée pour le ${fmt(date)}`);
        },
        qty: d => { const k = S.stock.find(x => x.id === d.id); k.qty = Math.max(0, k.qty + +d.n); commit(); },
        'site-form': ({ id }) => {
            const s = id && site(id);
            modal(s ? 'Modifier le lieu' : 'Ajouter un lieu', `${input('Nom', 'name', 'required maxlength="50"', s?.name)}${input('Adresse', 'addr', 'required maxlength="100"', s?.addr)}<div class="cols">${input('Parures', 'beds', 'type="number" min="0" max="50" required', s ? s.beds : 2)}${input('Serviettes', 'towels', 'type="number" min="0" max="99" required', s ? s.towels : 4)}${input('Heure habituelle', 'time', 'type="time" required', s?.time || '11:00')}</div>${input('Accès (code, clés, parking)', 'access', 'maxlength="100"', s?.access)}`, 'Enregistrer', f => {
                const data = { name: f.get('name').trim(), addr: f.get('addr').trim(), beds: +f.get('beds'), towels: +f.get('towels'), time: f.get('time'), access: f.get('access').trim() };
                if (!data.name || !data.addr) return "Indiquez un nom et une adresse.";
                if (s) Object.assign(s, data); else S.sites.push({ id: uid(), owner: ME, color: ['#ec4899', '#14b8a6', '#6366f1', '#ef4444'][S.sites.length % 4], ...data });
                commit('Lieu enregistré');
            });
        }
    };
    document.addEventListener('click', e => {
        const btn = e.target.closest('[data-act]');
        if (btn && !btn.disabled) actions[btn.dataset.act]({ ...btn.dataset });
    });
    app.addEventListener('change', e => {
        const id = e.target.dataset.pick;
        if (!id) return;
        const ids = id === 'all' ? S.missions.filter(m => m.status === 'wait').map(m => m.id) : [id];
        ids.forEach(x => e.target.checked ? ui.picked.add(x) : ui.picked.delete(x));
        render();
    });
    render();
})();
