/* Démo de la Pointeuse LPF : tout se passe dans le navigateur, aucune donnée n'est envoyée. */
(() => {
    const KEY = 'demo-pointeuse';
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const app = $('#app');

    // --- DATES ET FORMATS ---
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const day = s => new Date(`${s}T00:00`);
    const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
    const monday = s => plus(s, -((day(s).getDay() + 6) % 7));
    const today = () => iso(new Date());
    const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => day(s).toLocaleDateString('fr-BE', o);
    const shortDay = s => fmtDay(s, { day: '2-digit', month: '2-digit', year: 'numeric' });
    const hhmm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const dur = min => `${Math.floor(Math.round(min) / 60)}h ${Math.round(min) % 60}min`;
    const money = n => n.toLocaleString('fr-BE', { style: 'currency', currency: 'EUR' });
    const km = n => `${n.toLocaleString('fr-BE', { maximumFractionDigits: 1 })} km`;
    const chrono = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

    // --- DONNÉES FICTIVES (toujours autour de la semaine en cours) ---
    const ME = 'e1';
    function seed() {
        const emps = [['e1', 'Alex Exemple', 38], ['e2', 'Camille Fictive', 38], ['e3', 'Lucas Modèle', 38], ['e4', 'Inès Démo', 30], ['e5', 'Noah Test', 20]]
            .map(([id, name, hours]) => ({ id, name, hours, active: true }));
        const sites = [['Villa des Tilleuls', 'Nettoyage complet', 32], ['Bureaux Horizon', 'Bureaux et sanitaires', 35], ['Boulangerie du Moulin', 'Vitres et sol du magasin', 30], ['Résidence Bellevue', 'Communs et escaliers', 33], ['École des Érables', 'Classes du rez-de-chaussée', 31], ['Garage Central', 'Lavage de vitres', 36]]
            .map(([name, info, rate], i) => ({ id: `s${i + 1}`, name, info, rate, addr: `Rue de l'Exemple ${i * 7 + 3}, Ville-Démo`, codes: i === 1 ? ['Alarme : 0000 (fictif)'] : [], hours: 40 + i * 5, archived: false }));
        const start = monday(today());
        const leaves = [
            { id: 'l1', emp: 'e3', from: plus(start, 10), to: plus(start, 11), reason: 'Vacances', status: 'ok' },
            { id: 'l2', emp: 'e4', from: plus(start, 7), to: plus(start, 7), reason: 'Rendez-vous médical', status: 'wait' }
        ];
        const plans = [], logs = [];
        const teams = [['e1', 'e2'], ['e3', 'e4'], ['e5']];
        for (let w = -2; w <= 1; w++) for (let d = 0; d < 5; d++) teams.forEach((team, t) => {
            for (let slot = 0; slot < (t === 2 ? 1 : 2); slot++) {
                const date = plus(start, w * 7 + d);
                const people = team.filter(e => !leaves.some(l => l.status === 'ok' && l.emp === e && date >= l.from && date <= l.to));
                const site = sites[(d + t * 2 + slot * 3 + w + 6) % 6].id;
                const time = slot ? '12:45' : '08:00';
                plans.push({ id: `p${w}${d}${t}${slot}`, date, site, time, h: 3.5, emps: people });
                if (date >= today()) continue;
                people.forEach((emp, i) => {
                    const begin = new Date(`${date}T${time}`).getTime() + ((d * 3 + t * 2) % 9) * 60000;
                    const trip = 4 + (d * 7 + t * 5 + slot * 3) % 26;
                    logs.push({ id: `g${w}${d}${t}${slot}${i}`, emp, site, start: begin, end: begin + (205 + (d * 11 + t * 7 + slot * 5) % 25) * 60000, pause: slot ? 10 : 0, km: trip, trip: Math.round(trip * 1.4), mates: people.filter(p => p !== emp) });
                });
            }
        });
        return { made: Date.now(), emps, sites, plans, logs, leaves, active: null, other: { emp: 'e2', site: 's2', start: Date.now() - 107 * 60000 }, theme: 'nuit', secret: false };
    }

    let S;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* stockage bloqué : la démo marche quand même */ } };
    try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignoré */ }
    // Après une journée, on repart de données fraîches pour garder un planning à jour
    if (!S || !S.emps || Date.now() - S.made > 24 * 3600000) S = seed();

    const ui = { week: monday(today()), picked: new Set(), from: monday(today()), to: today(), client: '' };
    const emp = id => S.emps.find(e => e.id === id) || { name: 'Ancien employé' };
    const site = id => S.sites.find(s => s.id === id) || { name: 'Chantier supprimé', rate: 0 };
    const staff = () => S.emps.filter(e => e.active);
    const openSites = () => S.sites.filter(s => !s.archived);
    const net = g => Math.max(0, (g.end - g.start) / 60000 - g.pause);
    const logDate = g => iso(new Date(g.start));
    const sum = (list, fn) => list.reduce((total, x) => total + fn(x), 0);
    const inWeek = date => date >= ui.week && date <= plus(ui.week, 6);
    const names = ids => ids.map(id => emp(id).name).join(', ') || 'Aucun';
    const onLeave = (id, date) => S.leaves.some(l => l.emp === id && l.status === 'ok' && date >= l.from && date <= l.to);
    const worked = a => (a.pausedAt || Date.now()) - a.start - (a.paused || 0);
    const secret = html => `<span class="${S.secret ? 'secret' : ''}"${S.secret ? ' aria-hidden="true"' : ''}>${html}</span>${S.secret ? '<span class="soft sm"> masqué</span>' : ''}`;

    // --- MESSAGES ET FENÊTRES ---
    let toastTimer;
    const toast = text => {
        $('#toast').textContent = text;
        $('#toast').classList.add('on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => $('#toast').classList.remove('on'), 2800);
    };
    // onOk reçoit les données du formulaire ; s'il renvoie un texte, c'est une erreur à afficher
    function modal(title, body, okLabel, onOk, cancelLabel = 'Annuler') {
        const d = document.createElement('dialog');
        d.setAttribute('aria-label', title);
        d.innerHTML = `<form><h2>${esc(title)}</h2>${body}<p class="error" role="alert" hidden></p><div class="actions">
            <button type="button" class="btn ghost" data-close>${cancelLabel}</button>${okLabel ? `<button class="btn">${okLabel}</button>` : ''}</div></form>`;
        d.addEventListener('close', () => d.remove());
        $('[data-close]', d).addEventListener('click', () => d.close());
        $('form', d).addEventListener('submit', e => {
            e.preventDefault();
            const error = onOk?.(new FormData(e.target));
            if (error) { $('.error', d).textContent = error; $('.error', d).hidden = false; return; }
            d.close();
        });
        document.body.append(d);
        d.showModal();
        return d;
    }
    const confirmBox = (title, text, label, fn) => modal(title, `<p>${esc(text)}</p>`, label, () => { fn(); });
    const commit = text => { save(); render(); if (text) toast(text); };
    const printDoc = html => { $('#print-doc').innerHTML = `<div class="paper">${html}</div>`; print(); };

    // --- MORCEAUX D'INTERFACE ---
    const title = (icon, text, sub = '') => `<h1><span aria-hidden="true">${icon}</span> ${text}</h1>${sub ? `<p class="soft">${sub}</p>` : ''}`;
    const weekNav = () => `<div class="card week"><button class="btn ghost small" data-act="week" data-n="-7" aria-label="Semaine précédente">&lt;</button>
        <strong>Semaine du ${fmtDay(ui.week, { day: 'numeric', month: 'long' })} au ${fmtDay(plus(ui.week, 6), { day: 'numeric', month: 'long' })}</strong>
        <button class="btn ghost small" data-act="week" data-n="7" aria-label="Semaine suivante">&gt;</button></div>`;
    const input = (label, name, attrs = '', value = '') => `<label class="field"><span>${label}</span><input name="${name}" ${attrs} value="${esc(value)}"></label>`;
    const select = (label, name, options, value = '', attrs = '') => `<label class="field"><span>${label}</span><select name="${name}" ${attrs}>${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const siteOptions = keep => S.sites.filter(s => !s.archived || s.id === keep).map(s => [s.id, s.name]);
    const mates = (checked = [], skip) => `<fieldset><legend>Collègues</legend>${staff().filter(e => e.id !== skip).map(e => `<label class="check"><input type="checkbox" name="mates" value="${e.id}"${checked.includes(e.id) ? ' checked' : ''}>${esc(e.name)}</label>`).join('')}</fieldset>`;
    const status = l => ({ ok: '<span class="tag ok">Accepté</span>', wait: '<span class="tag wait">En attente</span>', no: '<span class="tag no">Refusé</span>' })[l.status];
    const period = l => l.from === l.to ? fmtDay(l.from) : `Du ${fmtDay(l.from, { day: 'numeric', month: 'long' })} au ${fmtDay(l.to, { day: 'numeric', month: 'long' })}`;
    const stat = (label, value) => `<div class="card"><span class="soft sm">${label}</span><b class="num">${value}</b></div>`;

    // --- PAGES ---
    const pages = {
        employe: {
            planning: ['Planning', () => {
                const a = S.active;
                const mine = S.plans.filter(p => p.emps.includes(ME) && inWeek(p.date)).sort((x, y) => (x.date + x.time).localeCompare(y.date + y.time));
                const dates = [...new Set(mine.map(p => p.date))];
                return `<div class="card center">${a ? `
                    <p class="soft">${a.pausedAt ? 'En pause' : 'Pointage en cours'}</p><h1 style="margin:0">${esc(site(a.site).name)}</h1>
                    <div class="clock" data-clock="me">${chrono(worked(a))}</div>
                    <p class="soft sm">Débuté à ${hhmm(a.start)}. Collègues : ${esc(names(a.mates))}</p>
                    <div class="row mt" style="justify-content:center"><button class="btn ghost" data-act="pause">${a.pausedAt ? 'Reprendre' : 'Pause'}</button><button class="btn" data-act="stop">Terminer</button></div>
                    <p class="mt"><button class="btn ghost small" data-act="skip" ${a.pausedAt ? 'disabled' : ''}>Démo : avancer d'1 heure</button></p>` : `
                    <h2>Prêt à commencer votre journée ?</h2><button class="btn big" data-act="start">Démarrer un nouveau pointage</button>`}</div>
                    ${title('🗓️', 'Mon planning de la semaine')}${weekNav()}
                    ${dates.map(date => `<h3 class="day">${fmtDay(date)}</h3>${mine.filter(p => p.date === date).map(p => `<div class="item shift"><strong>${esc(site(p.site).name)}</strong><div class="sm"><b>${p.time}</b> - ${dur(p.h * 60)} prévues</div><div class="soft sm">Équipe : ${esc(names(p.emps))}</div></div>`).join('')}`).join('') || '<p class="mt">Aucun chantier prévu cette semaine.</p>'}`;
            }],
            conges: ['Mes congés', () => `${title('🗓️', "Congés de l'équipe", "Consultez les congés de l'équipe et soumettez vos propres demandes.")}
                <form class="card" data-form="leave"><h2>Nouvelle demande de congé</h2><div class="cols">${input('Date de début', 'from', 'type="date" required')}${input('Date de fin (optionnel)', 'to', 'type="date"')}</div>
                ${select('Raison', 'reason', ['Vacances', 'Rendez-vous médical', 'Raison familiale', 'Autre'].map(r => [r, r]))}<p class="error" role="alert" hidden></p><button class="btn">Envoyer la demande</button></form>
                <div class="card"><h2>Demandes</h2>${leaveList(false)}</div>`],
            chantiers: ['Infos chantiers', () => `${title('📄', 'Liste des chantiers actifs')}${openSites().map(s => `<div class="item row between"><strong>${esc(s.name)}</strong><button class="btn small" data-act="site-info" data-id="${s.id}">Détails</button></div>`).join('')}`],
            historique: ['Mon historique', () => {
                const logs = S.logs.filter(g => g.emp === ME && inWeek(logDate(g))).sort((a, b) => b.start - a.start);
                return `${title('🗓️', 'Mon historique')}${weekNav()}
                    <div class="stats">${stat('Total heures semaine', dur(sum(logs, net)))}${stat('Total trajets semaine', `${km(sum(logs, g => g.km))} / ${dur(sum(logs, g => g.trip))}`)}</div>
                    <div class="row mt"><button class="btn small" data-act="log-new">Ajouter un pointage</button><button class="btn ghost small" data-act="history-pdf">Télécharger en PDF</button></div>
                    ${[...new Set(logs.map(logDate))].map(date => {
                        const list = logs.filter(g => logDate(g) === date);
                        return `<h3 class="day row between"><span>${fmtDay(date)}</span><span class="num">${dur(sum(list, net))}</span></h3>${list.map(g => `<div class="item"><div class="row between"><strong>${esc(site(g.site).name)}</strong><span class="tag num">${dur(net(g))}</span></div>
                            <div class="soft sm">De ${hhmm(g.start)} à ${hhmm(g.end)}${g.pause ? `, pause ${dur(g.pause)}` : ''}<br>Trajet : ${km(g.km)}, ${dur(g.trip)}<br>Collègues : ${esc(names(g.mates))}</div>
                            <div class="row mt"><button class="btn ghost small" data-act="log-edit" data-id="${g.id}">Modifier</button><button class="btn danger small" data-act="log-del" data-id="${g.id}">Supprimer</button></div></div>`).join('')}`;
                    }).join('') || '<p class="mt">Aucun pointage cette semaine. Regardez la semaine précédente ou démarrez un pointage.</p>'}`;
            }],
            parametres: ['Paramètres', () => `${title('⚙️', 'Paramètres', "Gérez votre profil et les réglages de l'application.")}
                <form class="card" data-form="profile"><h2>Mon profil</h2>${input("Nom d'affichage", 'name', 'required maxlength="40"', emp(ME).name)}<p class="error" role="alert" hidden></p><button class="btn">Enregistrer le nom</button></form>
                <div class="card"><h2>Thème de l'application</h2><div class="themes">${[['neutre', 'Neutre'], ['or', 'Or'], ['emeraude', 'Émeraude'], ['royal', 'Royal'], ['rubis', 'Rubis'], ['magenta', 'Magenta'], ['nuit', 'Nuit']].map(([id, name]) => `<button class="theme" data-theme="${id}" data-act="theme" data-id="${id}" aria-pressed="${S.theme === id}">${name}</button>`).join('')}</div></div>`]
        },
        admin: {
            tableau: ['Tableau de bord', () => {
                const week = S.logs.filter(g => { const d = logDate(g); return d >= monday(today()) && d <= today(); });
                const waiting = S.leaves.filter(l => l.status === 'wait').length;
                const plans = S.plans.filter(p => p.date === today()).sort((a, b) => a.time.localeCompare(b.time));
                return `${title('📊', 'Tableau de bord')}<div class="stats">${stat('Heures cette semaine', dur(sum(week, net)))}${stat('Pointages en cours', live().length)}${stat('Congés à valider', waiting)}${stat('Chantiers actifs', openSites().length)}</div>
                    ${waiting ? '<p class="mt"><a class="btn small" style="display:inline-block;text-decoration:none" href="#admin/conges">Voir les demandes de congé</a></p>' : ''}
                    <div class="card"><h2>Aujourd'hui</h2>${plans.map(p => `<div class="item shift"><strong>${esc(site(p.site).name)}</strong><div class="soft sm">${p.time}, équipe : ${esc(names(p.emps))}</div></div>`).join('') || '<p>Aucun chantier prévu aujourd\'hui.</p>'}</div>
                    <div class="card row between"><div><strong>Mode confidentiel</strong><div class="soft sm">Masque les tarifs et les montants.</div></div><button class="btn small" data-act="secret" aria-pressed="${S.secret}">${S.secret ? 'Désactiver' : 'Activer'}</button></div>`;
            }],
            direct: ['Direct', () => `${title('📡', 'Pointages en temps réel')}${live().map(a => `<div class="card row between"><div><strong>${esc(emp(a.emp).name)}</strong><div class="soft sm">${esc(site(a.site).name)}, depuis ${hhmm(a.start)}${a.pausedAt ? ' (en pause)' : ''}</div></div><b class="num" style="font-size:1.4rem" data-clock="${a.emp === ME ? 'me' : 'other'}">${chrono(worked(a))}</b></div>`).join('') || '<p class="mt">Aucun employé n\'est en train de pointer.</p>'}
                ${S.active ? '' : '<p class="soft mt">Passez en vue employé et démarrez un pointage : il apparaîtra ici.</p>'}`],
            planification: ['Planification', () => `${title('🗓️', 'Planification de la semaine', 'Glissez un employé sur un chantier, ou un chantier sur un autre jour. Sur mobile : cochez des employés, puis touchez « Affecter ».')}${weekNav()}
                <div class="plan"><div class="card"><div class="row between"><h2>Équipe</h2><button class="btn small" data-act="notify">Notifier les changements</button></div><div class="people">${staff().map(e => `<label class="person" draggable="true" data-drag="emp:${e.id}"><input type="checkbox" data-pick="${e.id}"${ui.picked.has(e.id) ? ' checked' : ''}>${esc(e.name)}</label>`).join('')}</div></div>
                <div class="days">${[0, 1, 2, 3, 4, 5, 6].map(n => {
                    const date = plus(ui.week, n);
                    const away = staff().filter(e => onLeave(e.id, date));
                    return `<div class="col" data-drop="day:${date}"><h3>${fmtDay(date, { weekday: 'long', day: 'numeric' })}</h3>${away.length ? `<p class="soft sm">En congé : ${esc(names(away.map(e => e.id)))}</p>` : ''}
                        ${S.plans.filter(p => p.date === date).sort((a, b) => a.time.localeCompare(b.time)).map(p => `<div class="item shift" draggable="true" data-drag="plan:${p.id}" data-drop="plan:${p.id}"><div class="row between" style="flex-wrap:nowrap"><strong>${esc(site(p.site).name)}</strong><button class="x" data-act="plan-del" data-id="${p.id}" aria-label="Retirer ${esc(site(p.site).name)}">×</button></div>
                        <div class="soft sm">${p.time}, ${dur(p.h * 60)}</div>${p.emps.map(id => `<span class="chip">${esc(emp(id).name)}<button data-act="unassign" data-id="${p.id}" data-emp="${id}" aria-label="Retirer ${esc(emp(id).name)}">×</button></span>`).join('')}
                        ${ui.picked.size ? `<div class="mt"><button class="btn small" data-act="assign" data-id="${p.id}">Affecter (${ui.picked.size})</button></div>` : ''}</div>`).join('')}
                        <button class="btn ghost small mt" data-act="plan-new" data-date="${date}">+ Chantier</button></div>`;
                }).join('')}</div></div>`],
            facturation: ['Facturation', () => `${title('🧾', 'Facturation client')}<form class="card" data-form="invoice">
                ${select('1. Sélectionnez un client (chantier)', 'site', [['', '-- Choisissez un client --'], ...S.sites.map(s => [s.id, s.name])], ui.client, 'required')}
                <div class="cols">${input('2. Du', 'from', 'type="date" required', plus(ui.from, -14))}${input('Au', 'to', 'type="date" required', ui.to)}</div><p class="error" role="alert" hidden></p><button class="btn">Générer la facture</button></form>`],
            contrats: ['Contrats', () => `${title('📑', 'Contrats et tarifs')}${weekNav()}<div class="card"><h2>Heures par contrat</h2>${staff().map(e => {
                const done = sum(S.logs.filter(g => g.emp === e.id && inWeek(logDate(g))), net);
                return `<div class="item"><div class="row between"><strong>${esc(e.name)}</strong><button class="btn ghost small" data-act="contract" data-id="${e.id}" aria-label="Modifier le contrat de ${esc(e.name)}">Modifier</button></div><div class="soft sm num">${dur(done)} sur ${e.hours}h par semaine</div><progress max="${e.hours * 60}" value="${done}" aria-label="Heures de ${esc(e.name)}"></progress></div>`;
            }).join('')}</div><div class="card"><h2>Tarifs des chantiers</h2>${openSites().map(s => `<div class="item row between"><strong>${esc(s.name)}</strong><span class="row">${secret(`${money(s.rate)} / h`)}<button class="btn ghost small" data-act="site-edit" data-id="${s.id}" aria-label="Modifier ${esc(s.name)}">Modifier</button></span></div>`).join('')}</div>`],
            chantiers: ['Chantiers', () => `${title('⚙️', 'Gestion des chantiers')}<div class="mt"><button class="btn" data-act="site-new">Ajouter un chantier</button></div>
                <div class="card"><h2>Chantiers actifs</h2>${openSites().map(s => siteRow(s)).join('') || '<p>Aucun chantier actif.</p>'}</div>
                ${S.sites.some(s => s.archived) ? `<div class="card"><h2>Archives</h2>${S.sites.filter(s => s.archived).map(s => siteRow(s)).join('')}</div>` : ''}`],
            conges: ['Congés', () => `${title('🗓️', 'Gestion des congés')}<div class="card">${leaveList(true)}</div>`],
            trajets: ['Rapports trajets', () => `${title('🚗', 'Rapports trajets')}${weekNav()}${report(['Employé', 'Trajets', 'Distance', 'Temps'], l => [l.length, km(sum(l, g => g.km)), dur(sum(l, g => g.trip))])}`],
            heures: ['Rapports heures', () => `${title('⏱️', 'Rapports heures')}${weekNav()}${report(['Employé', 'Pointages', 'Pauses', 'Heures'], l => [l.length, dur(sum(l, g => g.pause)), dur(sum(l, net))])}`],
            equipe: ['Équipe', () => `${title('👥', 'Équipe')}<form class="card" data-form="member"><h2>Ajouter un employé</h2><div class="cols">${input('Nom', 'name', 'required maxlength="40"')}${input('Heures par semaine', 'hours', 'type="number" min="1" max="50" required', 38)}</div><p class="error" role="alert" hidden></p><button class="btn">Ajouter</button></form>
                <div class="card">${staff().map(e => `<div class="item row between"><div><strong>${esc(e.name)}</strong><div class="soft sm">${e.hours}h par semaine${e.id === ME ? ', votre compte de démo' : ''}</div></div>${e.id === ME ? '' : `<button class="btn danger small" data-act="member-del" data-id="${e.id}" aria-label="Retirer ${esc(e.name)}">Retirer</button>`}</div>`).join('')}</div>`]
        }
    };
    const live = () => [S.active && { ...S.active, emp: ME }, S.other && emp(S.other.emp).active && S.other].filter(Boolean);
    const siteRow = s => `<div class="item row between"><strong>${esc(s.name)}</strong><span class="row"><button class="btn small" data-act="site-info" data-id="${s.id}">Détails</button><button class="btn ghost small" data-act="archive" data-id="${s.id}">${s.archived ? 'Réactiver' : 'Archiver'}</button></span></div>`;
    const leaveList = admin => [...S.leaves].sort((a, b) => a.from.localeCompare(b.from)).map(l => `<div class="item"><div class="row between"><div><strong>${esc(emp(l.emp).name)}</strong><div class="soft sm">${esc(l.reason)}<br>${period(l)}</div></div>${status(l)}</div>${admin && l.status === 'wait' ? `<div class="row mt"><button class="btn small" data-act="leave" data-id="${l.id}" data-to="ok">Accepter</button><button class="btn danger small" data-act="leave" data-id="${l.id}" data-to="no">Refuser</button></div>` : ''}${!admin && l.emp === ME && l.status === 'wait' ? `<div class="mt"><button class="btn danger small" data-act="leave-del" data-id="${l.id}">Annuler la demande</button></div>` : ''}</div>`).join('') || '<p>Aucune demande.</p>';
    const report = (heads, cells) => {
        const rows = S.emps.map(e => [e, S.logs.filter(g => g.emp === e.id && inWeek(logDate(g)))]).filter(([e, l]) => e.active || l.length);
        const tr = (name, list, tag) => `<tr><${tag}>${name}</${tag}>${cells(list).map(c => `<${tag === 'th' ? 'th' : 'td'} class="r">${c}</${tag === 'th' ? 'th' : 'td'}>`).join('')}</tr>`;
        return `<div class="card" id="report"><div class="table"><table><thead><tr>${heads.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([e, l]) => tr(esc(e.name), l, 'td')).join('')}${tr('Total', rows.flatMap(r => r[1]), 'th')}</tbody></table></div></div>
            <p class="mt"><button class="btn small" data-act="report-pdf">Télécharger en PDF</button></p>`;
    };

    // --- AFFICHAGE ---
    const route = () => {
        const [view, page] = location.hash.slice(1).split('/');
        const v = pages[view] ? view : 'employe';
        return [v, pages[v][page] ? page : Object.keys(pages[v])[0]];
    };
    function render() {
        const [view, page] = route();
        document.documentElement.dataset.theme = S.theme;
        app.innerHTML = pages[view][page][1]();
        $('#switch-view').textContent = view === 'admin' ? 'Vue Employé' : 'Vue Admin';
        $('#menu').innerHTML = Object.entries(pages[view]).map(([id, [name]]) => `<a href="#${view}/${id}"${id === page ? ' aria-current="page"' : ''}>${name}</a>`).join('');
    }
    const setMenu = open => { $('#menu').hidden = !open; $('#burger').setAttribute('aria-expanded', open); };
    addEventListener('hashchange', () => { setMenu(false); render(); scrollTo(0, 0); app.focus({ preventScroll: true }); });
    setInterval(() => {
        $$('[data-clock]').forEach(el => { const a = el.dataset.clock === 'me' ? S.active : S.other; if (a) el.textContent = chrono(worked(a)); });
    }, 1000);

    // --- FORMULAIRES ---
    function siteForm(s) {
        modal(s ? 'Modifier le chantier' : 'Ajouter un nouveau chantier', `${input('Nom du chantier', 'name', 'required maxlength="60"', s?.name)}<div class="cols">${input('Heures totales prévues', 'hours', 'type="number" min="0"', s?.hours)}${input('Tarif horaire (€)', 'rate', 'type="number" min="0" step="0.5" required', s?.rate ?? 30)}</div>
            ${input('Adresse', 'addr', '', s?.addr)}${input('Codes et accès (séparés par des virgules)', 'codes', '', s?.codes.join(', '))}<label class="field"><span>Informations supplémentaires</span><textarea name="info" rows="3">${esc(s?.info)}</textarea></label>`, 'Enregistrer', f => {
            const name = f.get('name').trim();
            if (!name) return 'Indiquez un nom.';
            const data = { name, hours: +f.get('hours'), rate: +f.get('rate'), addr: f.get('addr').trim(), info: f.get('info').trim(), codes: f.get('codes').split(',').map(c => c.trim()).filter(Boolean) };
            if (s) Object.assign(s, data); else S.sites.push({ id: uid(), archived: false, ...data });
            commit('Chantier enregistré');
        });
    }
    function logForm(g) {
        modal(g ? 'Modifier le pointage' : 'Ajouter un pointage', `${select('Chantier', 'site', siteOptions(g?.site), g?.site)}${input('Date', 'date', `type="date" required max="${today()}"`, g ? logDate(g) : today())}
            <div class="cols">${input('Début', 'start', 'type="time" required', g ? hhmm(g.start) : '08:00')}${input('Fin', 'end', 'type="time" required', g ? hhmm(g.end) : '12:00')}${input('Pause (min)', 'pause', 'type="number" min="0"', Math.round(g?.pause ?? 0))}</div>
            <div class="cols">${input('Trajet (km)', 'km', 'type="number" min="0" step="0.1"', g?.km ?? 0)}${input('Trajet (min)', 'trip', 'type="number" min="0"', g?.trip ?? 0)}</div>${mates(g?.mates, ME)}`, 'Enregistrer', f => {
            const start = new Date(`${f.get('date')}T${f.get('start')}`).getTime();
            let end = new Date(`${f.get('date')}T${f.get('end')}`).getTime();
            // Un pointage existant qui passe minuit garde sa fin le lendemain
            if (g && iso(new Date(g.end)) > logDate(g) && end <= start) end = new Date(`${plus(f.get('date'), 1)}T${f.get('end')}`).getTime();
            if (end <= start) return "L'heure de fin doit être après l'heure de début.";
            if (+f.get('pause') * 60000 >= end - start) return 'La pause est plus longue que le pointage.';
            const data = { emp: ME, site: f.get('site'), start, end, pause: +f.get('pause'), km: +f.get('km'), trip: +f.get('trip'), mates: f.getAll('mates') };
            if (g) Object.assign(g, data); else S.logs.push({ id: uid(), ...data });
            ui.week = monday(f.get('date'));
            commit('Pointage enregistré');
        });
    }
    function invoice(siteId, from, to) {
        const s = site(siteId);
        const logs = S.logs.filter(g => g.site === siteId && logDate(g) >= from && logDate(g) <= to);
        if (!logs.length) return "Aucune heure pointée pour ce client sur cette période.";
        const lines = [...new Set(logs.map(logDate))].sort().map(date => {
            const hours = Math.round(sum(logs.filter(g => logDate(g) === date), net) / 60 * 100) / 100;
            return { date, hours, total: Math.round(hours * s.rate * 100) / 100 };
        });
        const ht = sum(lines, l => l.total), tva = Math.round(ht * 21) / 100;
        const html = `<h2>Facture fictive</h2><p><strong>${esc(s.name)}</strong><br>${esc(s.addr)}</p><p class="soft sm">Du ${shortDay(from)} au ${shortDay(to)}. Document de démonstration, sans valeur.</p>
            <div class="table"><table><thead><tr><th>Date</th><th class="r">Heures</th><th class="r">Tarif</th><th class="r">Total</th></tr></thead><tbody>${lines.map(l => `<tr><td>${shortDay(l.date)}</td><td class="r">${l.hours.toLocaleString('fr-BE')}</td><td class="r">${money(s.rate)}</td><td class="r">${money(l.total)}</td></tr>`).join('')}
            <tr><td colspan="3">Total HT</td><td class="r">${money(ht)}</td></tr><tr><td colspan="3">TVA 21 %</td><td class="r">${money(tva)}</td></tr><tr><th colspan="3">Total TTC</th><th class="r">${money(ht + tva)}</th></tr></tbody></table></div>`;
        const wait = modal('Génération en cours…', '<p>La facture est en cours de préparation.</p>', '', null);
        setTimeout(() => {
            if (!wait.open) return; // annulé
            wait.close();
            const d = modal('Facture prête', `<div class="paper mt">${html}</div>`, 'Télécharger en PDF', () => { printDoc(html); }, 'Fermer');
            d.style.width = 'min(680px, calc(100% - 2rem))';
        }, 900);
    }
    const forms = {
        leave(f) {
            const from = f.get('from'), to = f.get('to') || from;
            if (from < today()) return 'La date de début est déjà passée.';
            if (to < from) return 'La date de fin doit être après la date de début.';
            if (S.leaves.some(l => l.emp === ME && l.status !== 'no' && l.from <= to && l.to >= from)) return 'Vous avez déjà une demande sur ces dates.';
            S.leaves.push({ id: uid(), emp: ME, from, to, reason: f.get('reason'), status: 'wait' });
            commit('Demande envoyée. Validez-la dans la vue admin.');
        },
        profile(f) {
            const name = f.get('name').trim();
            if (!name) return 'Indiquez un nom.';
            emp(ME).name = name;
            commit('Nom enregistré');
        },
        member(f) {
            const name = f.get('name').trim();
            if (!name) return 'Indiquez un nom.';
            S.emps.push({ id: uid(), name, hours: +f.get('hours'), active: true });
            commit(`${name} a rejoint l'équipe`);
        },
        invoice(f) {
            if (f.get('to') < f.get('from')) return 'La date de fin doit être après la date de début.';
            return invoice(f.get('site'), f.get('from'), f.get('to'));
        }
    };
    app.addEventListener('submit', e => {
        e.preventDefault();
        const box = $('.error', e.target);
        const error = forms[e.target.dataset.form](new FormData(e.target));
        box.hidden = !error;
        box.textContent = error || '';
    });

    // --- PLANIFICATION ---
    function assign(plan, ids) {
        const away = ids.filter(id => onLeave(id, plan.date));
        const added = ids.filter(id => !away.includes(id) && !plan.emps.includes(id));
        plan.emps.push(...added);
        ui.picked.clear();
        commit(away.length ? `En congé ce jour-là : ${names(away)}` : added.length ? 'Équipe mise à jour' : 'Déjà affecté à ce chantier');
    }
    let dragged = null;
    app.addEventListener('dragstart', e => {
        const el = e.target.closest('[data-drag]');
        if (!el) return;
        dragged = el.dataset.drag;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragged);
    });
    const dropTarget = e => dragged && e.target.closest(dragged.startsWith('emp:') ? '[data-drop^="plan:"]' : '[data-drop^="day:"]');
    const clearOver = () => $$('.over').forEach(el => el.classList.remove('over'));
    app.addEventListener('dragover', e => { clearOver(); const el = dropTarget(e); if (el) { e.preventDefault(); el.classList.add('over'); } });
    app.addEventListener('dragend', () => { dragged = null; clearOver(); });
    app.addEventListener('drop', e => {
        const el = dropTarget(e);
        if (!el) return;
        e.preventDefault();
        const id = dragged.split(':')[1], target = el.dataset.drop.split(':')[1];
        dragged = null;
        if (el.dataset.drop.startsWith('plan:')) return assign(S.plans.find(p => p.id === target), [id]);
        const plan = S.plans.find(p => p.id === id);
        if (plan.date === target) return clearOver();
        const away = plan.emps.filter(x => onLeave(x, target));
        plan.date = target;
        plan.emps = plan.emps.filter(x => !away.includes(x));
        commit(away.length ? `Chantier déplacé. Retiré car en congé : ${names(away)}` : 'Chantier déplacé');
    });
    app.addEventListener('change', e => {
        const id = e.target.dataset.pick;
        if (!id) return;
        if (e.target.checked) ui.picked.add(id); else ui.picked.delete(id);
        render();
        $(`[data-pick="${id}"]`).focus();
    });

    // --- ACTIONS DES BOUTONS ---
    const actions = {
        menu: () => setMenu($('#menu').hidden),
        switch: () => { location.hash = route()[0] === 'admin' ? 'employe/planning' : 'admin/tableau'; },
        reset: () => confirmBox('Réinitialiser la démo ?', 'Toutes vos modifications seront effacées.', 'Réinitialiser', () => { S = seed(); ui.week = monday(today()); ui.picked.clear(); commit('Démo réinitialisée'); }),
        week: d => { ui.week = plus(ui.week, +d.n); render(); $(`[data-act="week"][data-n="${d.n}"]`)?.focus(); },
        theme: d => { S.theme = d.id; commit(); $(`[data-act="theme"][data-id="${d.id}"]`).focus(); },
        secret: () => { S.secret = !S.secret; commit(S.secret ? 'Mode confidentiel activé' : 'Mode confidentiel désactivé'); },
        start: () => {
            const planned = S.plans.filter(p => p.date === today() && p.emps.includes(ME)).sort((a, b) => a.time.localeCompare(b.time))[0];
            if (!openSites().length) return toast('Ajoutez d\'abord un chantier dans la vue admin.');
            modal('Nouveau pointage', `${select('Chantier', 'site', siteOptions(), planned?.site)}${mates(planned?.emps, ME)}`, 'Démarrer', f => {
                S.active = { site: f.get('site'), mates: f.getAll('mates'), start: Date.now(), paused: 0, pausedAt: null };
                commit('Pointage démarré');
            });
        },
        pause: () => {
            const a = S.active;
            if (a.pausedAt) { a.paused += Date.now() - a.pausedAt; a.pausedAt = null; } else a.pausedAt = Date.now();
            commit(a.pausedAt ? 'Pause commencée' : 'Pointage repris');
        },
        skip: () => { S.active.start -= 3600000; commit(); },
        stop: () => modal('Terminer le pointage', `<p>Temps travaillé : <strong>${dur(Math.floor(worked(S.active) / 60000))}</strong></p><div class="cols mt">${input('Trajet (km)', 'km', 'type="number" min="0" step="0.1"', 0)}${input('Trajet (min)', 'trip', 'type="number" min="0"', 0)}</div>`, 'Terminer', f => {
            const a = S.active, end = Date.now(), paused = a.paused + (a.pausedAt ? end - a.pausedAt : 0);
            S.logs.push({ id: uid(), emp: ME, site: a.site, start: a.start, end, pause: paused / 60000, km: +f.get('km'), trip: +f.get('trip'), mates: a.mates });
            S.active = null;
            commit('Pointage enregistré dans votre historique');
        }),
        'log-new': () => logForm(),
        'log-edit': d => logForm(S.logs.find(g => g.id === d.id)),
        'log-del': d => confirmBox('Supprimer ce pointage ?', 'Les heures seront retirées des rapports.', 'Supprimer', () => { S.logs = S.logs.filter(g => g.id !== d.id); commit('Pointage supprimé'); }),
        'history-pdf': () => {
            const logs = S.logs.filter(g => g.emp === ME && inWeek(logDate(g))).sort((a, b) => a.start - b.start);
            if (!logs.length) return toast('Aucun pointage à exporter cette semaine.');
            printDoc(`<h2>Historique de ${esc(emp(ME).name)}</h2><p>Semaine du ${shortDay(ui.week)} (données fictives)</p><table><tr><th>Date</th><th>Chantier</th><th>Horaire</th><th class="r">Heures</th></tr>${logs.map(g => `<tr><td>${shortDay(logDate(g))}</td><td>${esc(site(g.site).name)}</td><td>${hhmm(g.start)} - ${hhmm(g.end)}</td><td class="r">${dur(net(g))}</td></tr>`).join('')}<tr><th colspan="3">Total</th><th class="r">${dur(sum(logs, net))}</th></tr></table>`);
        },
        'report-pdf': () => printDoc(`<h2>${pages.admin[route()[1]][0]}</h2><p>Semaine du ${shortDay(ui.week)} (données fictives)</p>${$('#report').innerHTML}`),
        'site-info': d => {
            const s = site(d.id), admin = route()[0] === 'admin';
            const done = sum(S.logs.filter(g => g.site === s.id), net);
            modal(s.name, `<p class="soft sm">Adresse</p><p>${esc(s.addr) || 'Non spécifiée'}</p><p class="soft sm mt">Codes et accès</p><p>${s.codes.map(esc).join('<br>') || 'Non spécifié'}</p><p class="soft sm mt">Infos supplémentaires</p><p>${esc(s.info) || 'Aucune'}</p>${admin ? `<p class="soft sm mt">Heures pointées</p><p>${dur(done)} sur ${s.hours}h prévues</p>` : ''}`, admin ? 'Modifier' : '', () => { setTimeout(() => siteForm(s)); }, 'Fermer');
        },
        'site-new': () => siteForm(),
        'site-edit': d => siteForm(site(d.id)),
        archive: d => { const s = site(d.id); s.archived = !s.archived; commit(s.archived ? 'Chantier archivé' : 'Chantier réactivé'); },
        contract: d => modal(`Contrat de ${emp(d.id).name}`, input('Heures par semaine', 'hours', 'type="number" min="1" max="50" required', emp(d.id).hours), 'Enregistrer', f => { emp(d.id).hours = +f.get('hours'); commit('Contrat enregistré'); }),
        leave: d => {
            const l = S.leaves.find(x => x.id === d.id);
            l.status = d.to;
            // Un congé accepté libère l'employé des chantiers prévus
            if (d.to === 'ok') S.plans.forEach(p => { if (p.date >= l.from && p.date <= l.to) p.emps = p.emps.filter(x => x !== l.emp); });
            commit(d.to === 'ok' ? 'Congé accepté, planning mis à jour' : 'Congé refusé');
        },
        'leave-del': d => { S.leaves = S.leaves.filter(l => l.id !== d.id); commit('Demande annulée'); },
        'member-del': d => confirmBox(`Retirer ${emp(d.id).name} ?`, 'Ses heures passées restent dans les rapports.', 'Retirer', () => {
            emp(d.id).active = false;
            ui.picked.delete(d.id);
            S.plans.forEach(p => { if (p.date >= today()) p.emps = p.emps.filter(x => x !== d.id); });
            commit('Employé retiré');
        }),
        notify: () => toast("Démo : l'équipe recevrait une notification."),
        assign: d => assign(S.plans.find(p => p.id === d.id), [...ui.picked]),
        unassign: d => { const p = S.plans.find(x => x.id === d.id); p.emps = p.emps.filter(x => x !== d.emp); commit('Équipe mise à jour'); },
        'plan-del': d => confirmBox('Retirer ce chantier du planning ?', 'Le chantier lui-même est conservé.', 'Retirer', () => { S.plans = S.plans.filter(p => p.id !== d.id); commit('Planning mis à jour'); }),
        'plan-new': d => {
            if (!openSites().length) return toast("Ajoutez d'abord un chantier.");
            modal(`Ajouter au ${fmtDay(d.date)}`, `${select('Chantier', 'site', siteOptions())}<div class="cols">${input('Heure', 'time', 'type="time" required', '08:00')}${input('Durée (heures)', 'h', 'type="number" min="0.5" max="12" step="0.5" required', 3.5)}</div>`, 'Ajouter', f => {
                S.plans.push({ id: uid(), date: d.date, site: f.get('site'), time: f.get('time'), h: +f.get('h'), emps: [...ui.picked].filter(id => !onLeave(id, d.date)) });
                ui.picked.clear();
                commit('Chantier ajouté au planning');
            });
        }
    };
    document.addEventListener('click', e => {
        const btn = e.target.closest('[data-act]');
        if (btn) actions[btn.dataset.act](btn.dataset);
        else if (e.target.closest('#menu a')) setMenu(false);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#menu').hidden) { setMenu(false); $('#burger').focus(); } });
    render();
})();
