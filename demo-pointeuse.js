/* Démo de la Pointeuse LPF : tout se passe dans le navigateur, aucune donnée n'est envoyée. */
(() => {
    const { pad, iso, day, plus, monday, today, ME, SKILLS, NEEDS, LEVELS, REASONS, MODELS, SUGGEST, THEMES, NEWS, DEPOT, roadKm, roadMin, history, seed } = window.DEMO;
    const KEY = 'demo-pointeuse-4';
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
    const app = $('#app');

    // --- FORMATS ---
    const fmtDay = (s, o = { weekday: 'long', day: 'numeric', month: 'long' }) => day(s).toLocaleDateString('fr-BE', o);
    const shortDay = s => fmtDay(s, { day: '2-digit', month: '2-digit', year: 'numeric' });
    const dm = s => fmtDay(s, { day: 'numeric', month: 'short' });
    const hhmm = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
    const fromMin = m => `${pad(Math.floor(m / 60) % 24)}:${pad(Math.round(m) % 60)}`;
    const dur = min => { const m = Math.round(Math.abs(min)); return `${min < -0.5 ? '-' : ''}${Math.floor(m / 60)} h ${pad(m % 60)}`; };
    const money = n => n.toLocaleString('fr-BE', { style: 'currency', currency: 'EUR' });
    const num = (n, digits = 1) => n.toLocaleString('fr-BE', { maximumFractionDigits: digits });
    const km = n => `${num(n)} km`;
    const chrono = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

    // --- ÉTAT ---
    let S, old;
    const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* stockage bloqué ou plein : la démo marche quand même */ } };
    try { localStorage.removeItem('demo-pointeuse'); S = JSON.parse(localStorage.getItem(KEY)); } catch { /* ignoré */ }
    // Après une journée, on repart de données fraîches pour garder un planning à jour
    if (!S || S.v !== 4 || Date.now() - S.made > 24 * 3600000) S = seed();
    old = history(S.base);

    const newUi = () => ({ week: monday(today()), month: today().slice(0, 7), picked: new Set(), search: '', sort: 'heures', filter: 'tous', tourDay: '', order: null, leave: 480, fiche: {}, tried: false, open: '', reply: '', draft: '', plan: null, unit: 'mois' });
    let ui = newUi();
    const emp = id => S.emps.find(e => e.id === id) || { name: 'Ancien employé', skills: {}, like: [] };
    const first = id => emp(id).name.split(' ')[0];
    const site = id => S.sites.find(s => s.id === id) || { name: 'Chantier supprimé', x: 0, y: 0, codes: [] };
    const staff = () => S.emps.filter(e => e.active);
    const openSites = () => S.sites.filter(s => !s.archived);
    const allLogs = () => [...old, ...S.logs];
    const net = g => Math.max(0, (g.end - g.start) / 60000 - g.pause);
    const logDate = g => iso(new Date(g.start));
    const sum = (list, fn) => list.reduce((total, x, i) => total + fn(x, i), 0);
    const groupSum = (list, key, fn) => { const m = new Map(); list.forEach(x => m.set(key(x), (m.get(key(x)) || 0) + fn(x))); return [...m].sort((a, b) => b[1] - a[1]); };
    const inWeek = date => date >= ui.week && date <= plus(ui.week, 6);
    const names = ids => ids.map(id => emp(id).name).join(', ') || 'Aucun';
    const onLeave = (id, date) => S.leaves.some(l => l.emp === id && l.status === 'ok' && date >= l.from && date <= l.to);
    const worked = a => (a.pausedAt || Date.now()) - a.start - (a.paused || 0);
    const live = () => [S.active && { ...S.active, emp: ME }, ...S.others.filter(o => emp(o.emp).active)].filter(Boolean);
    const secret = html => `<span class="${S.secret ? 'secret' : ''}"${S.secret ? ' aria-hidden="true"' : ''}>${html}</span>${S.secret ? '<span class="soft sm"> masqué</span>' : ''}`;

    // --- FICHES DE CONTRÔLE ---
    const points = f => MODELS[f.model][1];
    const checked = f => points(f).filter((_, i) => f.answers[i + 1]).length;
    const toReview = f => Object.values(f.answers).filter(v => v === 'R').length;
    const ficheOf = (siteId, date) => S.fiches.find(f => f.site === siteId && f.date === date);
    // À tour de rôle : la personne présente qui a rempli la fiche de ce chantier il y a le plus longtemps
    function onDuty(siteId, present) {
        const last = id => S.fiches.filter(f => f.site === siteId && f.emp === id).map(f => f.date).sort().pop() || '';
        return [...present].sort((a, b) => last(a).localeCompare(last(b)))[0];
    }
    const ficheState = () => {
        const a = S.active, s = a && site(a.site);
        if (!s?.model) return null;
        const done = ficheOf(s.id, iso(new Date(a.start)));
        return { site: s, done, duty: a.takeover ? ME : onDuty(s.id, [ME, ...a.mates]) };
    };

    // --- MESSAGERIE ---
    const chatName = c => c.group ? c.name : emp(c.members.find(m => m !== ME)).name;
    const unread = c => c.muted || c.blocked ? 0 : c.msgs.filter(m => m.from !== ME && m.at > c.seen).length;
    const unreadAll = () => sum(S.chats, unread);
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
    function download(name, text) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    // --- MORCEAUX D'INTERFACE ---
    const ICONS = {
        calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.700 17.700l1.4 1.4M2 12h2M20 12h2M6.300 17.700l-1.4 1.4M19.100 4.900l-1.4 1.4"/>',
        building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M8 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
        message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        feedback: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M12 7v4M12 14h.01"/>',
        history: '<path d="M3 12a9 9 0 1 0 3-6.700L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
        chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
        settings: '<circle cx="12" cy="12" r="3"/><path d="M4 6h10M18 6h2M4 12h3M17 12h3M4 18h4M12 18h8"/>',
        dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.500"/><rect x="14" y="3" width="7" height="5" rx="1.500"/><rect x="14" y="12" width="7" height="9" rx="1.500"/><rect x="3" y="16" width="7" height="5" rx="1.500"/>',
        live: '<circle cx="12" cy="12" r="2"/><path d="M16.200 7.800a6 6 0 0 1 0 8.500M7.800 16.200a6 6 0 0 1 0-8.500M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>',
        card: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.5-1.500 1.700-2 3-2s2.500.5 3 2M15 10h3M15 13h3"/>',
        route: '<circle cx="6" cy="19" r="3"/><circle cx="18" cy="5" r="3"/><path d="M9 19h8.500a3.500 3.500 0 0 0 0-7h-11a3.500 3.500 0 0 1 0-7H15"/>',
        clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.900M16 3.100a4 4 0 0 1 0 7.800"/>',
        alert: '<path d="M10.300 3.900 1.800 18a2 2 0 0 0 1.700 3h17a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z"/><path d="M12 9v4M12 17h.01"/>',
        fuel: '<path d="M3 22h12M4 22V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v17M4 10h10M14 13h2a2 2 0 0 1 2 2v2.500a1.500 1.500 0 0 0 3 0V9l-3-3"/>',
        fiche: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 3v2h6V3M8.500 12l2 2 4.500-4.500M8 18h8"/>',
        sparkle: '<path d="M12 3l1.900 5.100L19 10l-5.100 1.900L12 17l-1.900-5.100L5 10l5.100-1.900z"/><path d="M19 15l.8 2.200L22 18l-2.200.8L19 21l-.8-2.200L16 18l2.200-.8z"/>',
        more: '<circle cx="5" cy="12" r="1.200"/><circle cx="12" cy="12" r="1.200"/><circle cx="19" cy="12" r="1.200"/>'
    };
    const icon = name => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
    const title = (text, sub = '') => `<h1>${text}</h1>${sub ? `<p class="soft">${sub}</p>` : ''}`;
    const nav = (act, step, label, extra = '') => `<div class="card week"><button class="btn ghost small" data-act="${act}" data-n="-${step}" aria-label="Précédent">&lt;</button><div class="center"><strong>${label}</strong>${extra}</div><button class="btn ghost small" data-act="${act}" data-n="${step}" aria-label="Suivant">&gt;</button></div>`;
    const weekNav = extra => nav('week', 7, `${fmtDay(ui.week, { day: 'numeric', month: 'long' })} au ${fmtDay(plus(ui.week, 6), { day: 'numeric', month: 'long' })}`, extra);
    const monthLabel = m => fmtDay(`${m}-01`, { month: 'long', year: 'numeric' });
    const monthNav = extra => nav('month', 1, `<span class="cap">${monthLabel(ui.month)}</span>`, extra);
    const input = (label, name, attrs = '', value = '') => `<label class="field"><span>${label}</span><input name="${name}" ${attrs} value="${esc(value)}"></label>`;
    const select = (label, name, options, value = '', attrs = '') => `<label class="field"><span>${label}</span><select name="${name}" ${attrs}>${options.map(([v, t]) => `<option value="${esc(v)}"${v === value ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    const siteOptions = keep => S.sites.filter(s => !s.archived || s.id === keep).map(s => [s.id, s.name]);
    const mates = (checked = [], skip) => `<fieldset><legend>Collègues</legend>${staff().filter(e => e.id !== skip).map(e => `<label class="check"><input type="checkbox" name="mates" value="${e.id}"${checked.includes(e.id) ? ' checked' : ''}>${esc(e.name)}</label>`).join('')}</fieldset>`;
    const status = l => ({ ok: '<span class="tag ok">Accepté</span>', wait: '<span class="tag wait">En attente</span>', no: '<span class="tag no">Refusé</span>' })[l.status];
    const period = l => l.from === l.to ? fmtDay(l.from) : `Du ${fmtDay(l.from, { day: 'numeric', month: 'long' })} au ${fmtDay(l.to, { day: 'numeric', month: 'long' })}`;
    const stat = (label, value, sub = '') => `<div class="card"><span class="label">${label}</span><b class="num">${value}</b>${sub ? `<span class="soft sm">${sub}</span>` : ''}</div>`;
    const banner = (ico, head, text, btn = '', tone = '') => `<div class="card banner ${tone}">${icon(ico)}<div><strong>${head}</strong><p class="soft sm">${text}</p></div>${btn}</div>`;
    const link = (href, text, cls = 'btn small') => `<a class="${cls}" href="#${href}">${text}</a>`;
    const tabs = (act, list, value) => `<div class="tabs" role="group">${list.map(([v, t]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === value}">${t}</button>`).join('')}</div>`;
    const bar = (value, max, label) => `<span class="bar" role="img" aria-label="${esc(label)}"><i style="width:${max ? Math.min(100, value / max * 100) : 0}%"></i></span>`;
    // Liste de barres horizontales : une seule série, valeurs écrites en clair
    const bars = (rows, fmt) => { const max = Math.max(...rows.map(r => r[1]), 0); return rows.map(([name, v]) => `<div class="hbar" title="${esc(name)} : ${fmt(v)}"><span>${esc(name)}</span><span class="num">${fmt(v)}</span>${bar(v, max, `${name} : ${fmt(v)}`)}</div>`).join('') || '<p class="soft">Rien sur cette période.</p>'; };
    // Colonnes par période : seule la plus haute porte sa valeur, les autres au survol
    const columns = (rows, fmt) => { const max = Math.max(...rows.map(r => r[1]), 1); return `<div class="columns" role="img" aria-label="${esc(rows.map(([n, v]) => `${n} : ${fmt(v)}`).join(', '))}">${rows.map(([n, v]) => `<div class="colbar" data-tip="${esc(`${n} : ${fmt(v)}`)}"><em class="num">${v === max ? fmt(v) : ''}</em><i style="height:${Math.round(v / max * 110)}px"></i><span>${esc(n)}</span></div>`).join('')}</div>`; };
    const search = label => `<input type="search" data-search placeholder="${label}" aria-label="${label}" value="${esc(ui.search)}">`;
    const found = s => plain(`${s.name} ${s.type} ${s.addr}`).includes(plain(ui.search.trim()));
    const pill = level => `<span class="tag ${LEVELS[level][1]}">${LEVELS[level][0]}</span>`;
    const back = (href, text) => `<p class="mt"><a class="back" href="#${href}">&larr; ${text}</a></p>`;

    // --- TOURNÉE : ordre le plus court, dépôt compris ---
    function tour(order, start) {
        let from = DEPOT, t = start, total = 0;
        const steps = order.map(p => {
            const s = site(p.site), d = roadKm(from, s), trip = roadMin(d);
            total += d; t += trip; from = s;
            const step = { p, s, d, trip, start: t, end: t + p.h * 60 };
            t = step.end;
            return step;
        });
        const d = roadKm(from, DEPOT);
        return { steps, back: { d, trip: roadMin(d), end: t + roadMin(d) }, km: total + d };
    }
    const orders = list => list.length < 2 ? [list] : list.flatMap((x, i) => orders([...list.slice(0, i), ...list.slice(i + 1)]).map(o => [x, ...o]));
    const bestOrder = list => (list.length > 6 ? [list] : orders(list)).reduce((a, b) => tour(b, 0).km < tour(a, 0).km - 0.01 ? b : a);
    const myPlans = date => S.plans.filter(p => p.date === date && p.emps.includes(ME)).sort((a, b) => a.time.localeCompare(b.time));

    // --- PLANNING AUTOMATIQUE : plusieurs essais, on garde le meilleur, puis on revérifie les règles ---
    const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const overlap = (a, b) => a.date === b.date && mins(a.time) < mins(b.time) + b.h * 60 && mins(b.time) < mins(a.time) + a.h * 60;
    const DAYS_OFF = (id, week) => [0, 1, 2, 3, 4].filter(d => onLeave(id, plus(week, d))).length;
    function autoPlan(week, opts) {
        const lines = S.plans.filter(p => p.date >= week && p.date <= plus(week, 6));
        const people = staff();
        const known = new Map();
        allLogs().forEach(g => { const k = g.emp + g.site; known.set(k, (known.get(k) || 0) + 1); });
        const need = l => Math.max(1, l.need || site(l.site).team || 2);
        const work = sum(lines, l => l.h * need(l));
        const contract = e => e.hours * (1 - DAYS_OFF(e.id, week) / 5);
        const rate = Math.min(1, work / Math.max(1, sum(people, contract)));
        const target = Object.fromEntries(people.map(e => [e.id, contract(e) * rate]));
        const kept = l => opts.keep ? l.emps.filter(id => emp(id).active && !onLeave(id, l.date)) : [];
        const skill = (e, s) => { const n = Object.entries(NEEDS[s.type] || {}); return n.length ? sum(n, ([k, w]) => w * (e.skills[k] || 3)) / sum(n, ([, w]) => w) : 3; };
        const W = opts.w;
        const hours = team => { const h = Object.fromEntries(people.map(e => [e.id, 0])); lines.forEach((l, i) => team[i].forEach(id => { h[id] += l.h; })); return h; };
        const lineCost = (l, team) => {
            const s = site(l.site);
            let c = team.some(id => emp(id).driver) || !team.length ? 0 : 500;
            team.forEach(id => {
                c -= W.skills * skill(emp(id), s);
                c -= W.continuity * Math.min(1, (known.get(id + s.id) || 0) / 10);
                c -= W.affinity * team.filter(o => o !== id && emp(id).like.includes(o)).length;
            });
            return c + 1000 * Math.max(0, need(l) - team.length);
        };
        const hourCost = h => sum(people, e => W.hours * ((h[e.id] - target[e.id]) / 4) ** 2);
        const free = (id, i, team) => !onLeave(id, lines[i].date) && !team[i].includes(id) && !lines.some((l, j) => j !== i && team[j].includes(id) && overlap(l, lines[i]))
            && sum(lines, (l, j) => l.date === lines[i].date && team[j].includes(id) ? l.h : 0) + lines[i].h <= 9;
        const cost = team => sum(lines, l => lineCost(l, team[lines.indexOf(l)])) + hourCost(hours(team));
        let best = null, bestCost = Infinity;
        for (let run = 0; run < 8; run++) {
            const team = lines.map(l => [...new Set(kept(l))].slice(0, Math.max(need(l), kept(l).length)));
            const locked = team.map(t => t.length);
            const luck = lines.map(() => Math.random());
            lines.map((_, i) => i).sort((a, b) => (lines[a].date + lines[a].time).localeCompare(lines[b].date + lines[b].time) || luck[a] - luck[b]).forEach(i => {
                while (team[i].length < need(lines[i])) {
                    const h = hours(team);
                    const pick = people.filter(e => free(e.id, i, team)).sort((a, b) => (h[a.id] / (target[a.id] || 1) - h[b.id] / (target[b.id] || 1)) + (Math.random() - 0.5) * 0.2)[0];
                    if (!pick) break;
                    team[i].push(pick.id);
                }
            });
            // Amélioration : remplacer ou échanger des personnes tant que cela fait mieux
            for (let better = true, turn = 0; better && turn < 12; turn++) {
                better = false;
                let now = cost(team);
                lines.forEach((l, i) => { for (let k = locked[i]; k < team[i].length; k++) people.forEach(e => {
                    if (!free(e.id, i, team)) return;
                    const before = team[i][k];
                    team[i][k] = e.id;
                    const next = cost(team);
                    if (next < now - 1e-6) { now = next; better = true; } else team[i][k] = before;
                }); });
                // Échanger toute la journée de deux personnes
                [...new Set(lines.map(l => l.date))].forEach(date => people.forEach((p, n) => people.slice(n + 1).forEach(q => {
                    const a = p.id, b = q.id, today = lines.map((l, i) => i).filter(i => lines[i].date === date);
                    if (onLeave(a, date) || onLeave(b, date) || today.some(i => team[i].slice(0, locked[i]).some(id => id === a || id === b))) return;
                    const swap = () => today.forEach(i => { team[i] = team[i].map(id => id === a ? b : id === b ? a : id); });
                    swap();
                    const next = cost(team);
                    if (next < now - 1e-6) { now = next; better = true; } else swap();
                })));
                // Échanger deux personnes de deux chantiers du même jour
                lines.forEach((l, i) => lines.forEach((m, j) => {
                    if (j <= i || l.date !== m.date) return;
                    for (let x = locked[i]; x < team[i].length; x++) for (let y = locked[j]; y < team[j].length; y++) {
                        const a = team[i][x], b = team[j][y];
                        if (a === b) continue;
                        team[i][x] = team[j][y] = null;
                        const fits = free(b, i, team) && (team[i][x] = b, free(a, j, team));
                        if (fits) team[j][y] = a;
                        const next = fits ? cost(team) : Infinity;
                        if (next < now - 1e-6) { now = next; better = true; } else { team[i][x] = a; team[j][y] = b; }
                    }
                }));
            }
            const c = cost(team);
            if (c < bestCost) { best = team; bestCost = c; }
        }
        const h = hours(best || []);
        const result = lines.map((l, i) => {
            const issues = [];
            if (best[i].length < need(l)) issues.push(`il manque ${plural(need(l) - best[i].length, 'personne')}`);
            if (best[i].length && !best[i].some(id => emp(id).driver)) issues.push('aucun conducteur');
            const reasons = best[i].filter(id => (known.get(id + l.site) || 0) >= 5).map(id => `${first(id)} connaît le chantier`);
            return { id: l.id, l, team: best[i], issues, reasons, changed: [...best[i]].sort().join() !== [...l.emps].sort().join() };
        });
        // Contrôle indépendant : on relit le résultat sans réutiliser le calcul ci-dessus
        const broken = sum(result, r => r.issues.length) + sum(result, (r, i) => sum(r.team, id => (onLeave(id, r.l.date) ? 1 : 0) + result.slice(i + 1).filter(o => o.team.includes(id) && overlap(o.l, r.l)).length));
        return { result, broken, work, rate, people: people.map(e => ({ e, h: h[e.id], target: target[e.id] })) };
    }

    // --- PAGES --- [nom, icône, contenu, nom court pour la barre du bas]
    const pages = {
        employe: {
            planning: ['Planning', 'calendar', planningPage, 'Planning'],
            chantiers: ['Infos chantiers', 'building', () => `${title('Infos chantiers', 'Adresses, accès et consignes.')}<div class="card">${search('Rechercher un chantier')}</div>${openSites().filter(found).map(s => `<div class="item row between"><div><strong>${esc(s.name)}</strong><div class="soft sm">${esc(s.type)}, ${esc(s.addr)}</div></div><button class="btn small" data-act="site-info" data-id="${s.id}">Détails</button></div>`).join('') || '<p class="mt">Aucun chantier ne correspond.</p>'}`, 'Chantiers'],
            historique: ['Mon historique', 'history', historyPage, 'Historique'],
            tournee: ['Ma tournée', 'route', tourPage, 'Tournée'],
            parametres: ['Paramètres', 'settings', settingsPage],
            conges: ['Mes congés', 'sun', () => `${title('Mes congés', "Consultez les congés de l'équipe et envoyez vos demandes.")}
                <form class="card" data-form="leave"><h2>Nouvelle demande de congé</h2><div class="cols">${input('Date de début', 'from', 'type="date" required')}${input('Date de fin (optionnel)', 'to', 'type="date"')}</div>
                ${select('Raison', 'reason', ['Vacances', 'Rendez-vous médical', 'Raison familiale', 'Autre'].map(r => [r, r]))}<p class="error" role="alert" hidden></p><button class="btn">Envoyer la demande</button></form>
                <div class="card"><h2>Demandes</h2>${leaveList(false)}</div>`],
            messagerie: ['Messagerie', 'message', chatPage],
            statistiques: ['Mes statistiques', 'chart', statsPage],
            retrospective: ['Rétrospective', 'sparkle', () => retroPage([ME])],
            retours: ['Retours clients', 'feedback', () => `${title('Retours clients', "Quand un client n'est pas satisfait, vous lisez son message et pouvez donner votre version.")}${S.retours.filter(r => r.emp === ME && !r.cancelled).map(r => ui.open === r.id || !r.read ? retourCard(r) : retourRow(r)).join('') || '<p class="mt">Aucun retour client. Continuez comme ça !</p>'}`],
            carburant: ['Carburant', 'fuel', fuelPage],
            fiche: ['Fiche de contrôle', null, fichePage]
        },
        admin: {
            tableau: ['Tableau de bord', 'dashboard', dashboardPage, 'Accueil'],
            direct: ['En direct', 'live', () => `${title('En direct', 'Les pointages en cours, seconde par seconde.')}${live().map(a => `<div class="card row between"><div><strong>${esc(emp(a.emp).name)}</strong><div class="soft sm">${esc(site(a.site).name)}, depuis ${hhmm(a.start)}</div>${a.pausedAt ? '<span class="tag wait">En pause</span>' : '<span class="tag ok">En cours</span>'}</div><b class="num big-num" data-clock="${a.emp}">${chrono(worked(a))}</b></div>`).join('') || '<p class="mt">Personne ne pointe en ce moment.</p>'}
                ${S.active ? '' : "<p class=\"soft mt\">Passez en vue employé et démarrez un pointage : il apparaîtra ici.</p>"}`, 'Direct'],
            planification: ['Planification', 'calendar', planPage, 'Planning'],
            heures: ['Heures chantiers', 'chart', hoursPage],
            fiches: ['Fiches équipe', 'card', teamCards],
            chantiers: ['Chantiers', 'building', () => `${title('Chantiers', 'Fiche de contrôle, équipe, accès et client de chaque lieu.')}<div class="card">${search('Rechercher un chantier')}<p class="mt"><button class="btn" data-act="site-new">Ajouter un chantier</button></p></div>
                <div class="card"><h2>Chantiers actifs</h2>${openSites().filter(found).map(siteRow).join('') || '<p>Aucun chantier.</p>'}</div>
                ${S.sites.some(s => s.archived) ? `<div class="card"><h2>Archives</h2>${S.sites.filter(s => s.archived).map(siteRow).join('')}</div>` : ''}`],
            controle: ['Fiches de contrôle', 'fiche', controlPage],
            retours: ['Retours clients', 'feedback', () => `${title('Retours clients', "Transmettez le message d'un client à la personne concernée. Elle le lit et peut répondre une fois.")}<p class="mt"><button class="btn" data-act="retour-new">Nouveau retour</button></p>${S.retours.map(r => `<div class="item${r.cancelled ? ' faded' : ''}"><div class="row between"><strong>${esc(site(r.site).name)}</strong>${pill(r.level)}</div><div class="soft sm">${esc(emp(r.emp).name)}, passage du ${dm(r.date)}</div><p class="mt-s">${esc(r.client)}</p>${r.reply ? `<blockquote><strong>Réponse de ${esc(first(r.emp))} :</strong> ${esc(r.reply)}</blockquote>` : ''}
                <div class="row between mt-s"><span class="tag ${r.cancelled ? '' : r.read ? 'ok' : 'wait'}">${r.cancelled ? 'Annulé' : r.read ? `Lu le ${dm(iso(new Date(r.read)))}` : 'Pas encore lu'}</span><button class="btn ghost small" data-act="retour-cancel" data-id="${r.id}">${r.cancelled ? 'Rétablir' : 'Annuler le retour'}</button></div></div>`).join('') || '<p class="mt">Aucun retour.</p>'}`],
            conges: ['Congés', 'sun', () => `${title('Congés', "Un congé accepté libère l'employé dans le planning.")}<div class="card">${leaveList(true)}</div>`],
            trajets: ['Rapport trajets', 'route', () => `${title('Rapport trajets', 'Kilomètres et temps de route calculés automatiquement.')}${weekNav()}${report(['Employé', 'Trajets', 'Distance', 'Temps'], l => [l.length, km(sum(l, g => g.km)), dur(sum(l, g => g.trip))])}
                <div class="card"><h2>Carburant</h2>${S.fuel.length ? `<div class="table"><table><thead><tr><th>Date</th><th>Plaque</th><th>Employé</th><th class="r">Litres</th><th class="r">Prix</th></tr></thead><tbody>${S.fuel.map(f => `<tr><td>${dm(f.date)}</td><td>${esc(f.plate)}</td><td>${esc(emp(f.emp).name)}</td><td class="r">${num(f.litres)}</td><td class="r">${secret(money(f.price))}</td></tr>`).join('')}</tbody></table></div>` : '<p>Aucun plein noté.</p>'}</div>`],
            rapport: ['Rapport heures', 'clock', () => `${title('Rapport heures')}${weekNav()}${report(['Employé', 'Pointages', 'Pauses', 'Heures'], l => [l.length, dur(sum(l, g => g.pause)), dur(sum(l, net))])}`],
            equipe: ['Équipe', 'users', () => `${title('Équipe', 'Comptes et accès.')}${S.pending.map(p => `<div class="card banner warn">${icon('users')}<div><strong>${esc(p.name)}</strong><p class="soft sm">Nouveau compte en attente de validation.</p></div><span class="row"><button class="btn small" data-act="approve" data-id="${p.id}">Approuver</button><button class="btn danger small" data-act="reject" data-id="${p.id}">Refuser</button></span></div>`).join('')}
                <form class="card" data-form="member"><h2>Ajouter un employé</h2><div class="cols">${input('Nom', 'name', 'required maxlength="40"')}${input('Heures par semaine', 'hours', 'type="number" min="1" max="50" required', 38)}</div><p class="error" role="alert" hidden></p><button class="btn">Ajouter</button></form>
                <div class="card"><h2>Membres</h2>${staff().map(e => `<div class="item row between"><div><strong>${esc(e.name)}</strong><div class="soft sm">${e.hours} h par semaine${e.id === ME ? ', votre compte de démo' : ''}</div></div>${e.id === ME ? '' : `<button class="btn danger small" data-act="member-del" data-id="${e.id}" aria-label="Retirer ${esc(e.name)}">Retirer</button>`}</div>`).join('')}</div>`, 'Équipe'],
            ecarts: ["Écarts d'heures", 'alert', gapsPage],
            retrospective: ["Rétrospective de l'équipe", null, () => retroPage(staff().map(e => e.id))]
        }
    };

    // Accueil de l'employé
    function planningPage() {
        const a = S.active, f = ficheState();
        const dates = [0, 1, 2, 3, 4, 5, 6].map(n => plus(ui.week, n));
        const todayLogs = S.logs.filter(g => g.emp === ME && logDate(g) === today());
        const message = S.chats.filter(unread).sort((x, y) => y.msgs.at(-1).at - x.msgs.at(-1).at)[0];
        const missed = S.plans.filter(p => p.emps.includes(ME) && p.date < today() && p.date >= plus(today(), -7) && !S.dismissed.includes(p.id) && !S.logs.some(g => g.emp === ME && g.site === p.site && logDate(g) === p.date))[0];
        const retour = S.retours.find(r => r.emp === ME && !r.read && !r.cancelled);
        const hour = new Date().getHours();
        return `${retour ? banner('feedback', 'Un client a laissé un retour', `${esc(site(retour.site).name)}, passage du ${dm(retour.date)}`, link('employe/retours', 'Lire'), 'warn') : ''}
            <div class="card tracker ${a ? a.pausedAt ? 'paused' : 'running' : ''}">
                <div class="row between"><h1 class="flat">${a ? esc(site(a.site).name) : `${hour < 18 ? 'Bonjour' : 'Bonsoir'} ${esc(first(ME))}`}</h1><span class="state">${a ? a.pausedAt ? 'En pause' : 'Pointage en cours' : "À l'arrêt"}</span></div>
                <div class="clock" data-clock="${ME}">${a ? chrono(worked(a)) : '00:00:00'}</div>
                <p class="soft sm">${a ? `Démarré à ${hhmm(a.start)}. Équipe : ${esc(names(a.mates))}` : `${fmtDay(today())}${todayLogs.length ? `, ${dur(sum(todayLogs, net))} pointées et ${km(sum(todayLogs, g => g.km))}` : ''}`}</p>
                ${a ? `<div class="two"><button class="btn ghost" data-act="pause">${a.pausedAt ? 'Reprendre' : 'Pause'}</button><button class="btn stop" data-act="stop">Arrêter</button></div>
                <div class="row mt-s center-row"><button class="btn ghost small" data-act="notif">Voir la notification Android</button><button class="btn ghost small" data-act="skip" ${a.pausedAt ? 'disabled' : ''}>Démo : avancer d'1 heure</button></div>` : '<button class="btn big" data-act="start">Démarrer un pointage</button>'}
            </div>
            ${!f ? '' : f.done ? banner('fiche', 'Fiche de contrôle validée', `${f.done.model}, remplie par ${esc(emp(f.done.emp).name)} à ${f.done.time}`, link('employe/fiche', 'Voir', 'btn ghost small'), 'good') : f.duty === ME ? banner('fiche', 'Fiche de contrôle à remplir', "C'est votre tour. Elle est obligatoire avant d'arrêter le pointage.", link('employe/fiche', 'Remplir la fiche'), 'warn') : banner('fiche', `${esc(first(f.duty))} remplit la fiche de contrôle`, "Vous pouvez la reprendre si cette personne n'est pas là.", '<button class="btn ghost small" data-act="takeover">Je la remplis</button>')}
            ${missed ? banner('alert', 'Pointage manqué ?', `${esc(site(missed.site).name)}, ${fmtDay(missed.date)} à ${missed.time}`, `<span class="row"><button class="btn small" data-act="missed" data-id="${missed.id}">Compléter</button><button class="btn ghost small" data-act="dismiss" data-id="${missed.id}">Ignorer</button></span>`, 'warn') : ''}
            ${message ? banner('message', esc(chatName(message)), esc(message.msgs.at(-1).text), link(`employe/messagerie/${message.id}`, 'Ouvrir')) : ''}
            <h2 class="mt-l">Mon planning de la semaine</h2>${weekNav(`<div class="sm soft">${dur(sum(S.plans.filter(p => p.emps.includes(ME) && inWeek(p.date)), p => p.h * 60))} prévues, publié le ${dm(iso(new Date(S.published)))}</div>`)}
            <div class="days">${dates.map(date => { const list = myPlans(date); return `<div class="col${date === today() ? ' is-today' : ''}"><h3 class="row between"><span class="cap">${fmtDay(date, { weekday: 'long', day: 'numeric' })}</span>${list.length ? `<span class="soft sm num">${dur(sum(list, p => p.h * 60))}</span>` : ''}</h3>
                ${list.map(p => `<button class="item shift tap" data-act="site-info" data-id="${p.site}"><strong>${esc(site(p.site).name)}</strong><span class="sm"><b>${p.time}</b>, ${dur(p.h * 60)}</span><span class="soft sm">${esc(p.emps.filter(e => e !== ME).map(first).join(', ') || 'Seul·e')}</span></button>`).join('') || `<p class="soft sm mt-s">${onLeave(ME, date) ? 'En congé' : 'Rien de prévu'}</p>`}
                <button class="add" data-act="plan-new" data-date="${date}">+ Ajouter un chantier</button></div>`; }).join('')}</div>
            <div class="plan-two mt">
            ${S.retroSeen ? '' : banner('sparkle', 'Votre rétrospective est prête', 'Votre année de travail en quelques images.', link('employe/retrospective', 'Découvrir'))}
            ${emp(ME).driver ? banner('fuel', "J'ai fait le plein", 'Noter les litres, le prix et la photo du ticket.', link('employe/carburant', 'Noter', 'btn ghost small')) : ''}
            ${Object.keys(emp(ME).skills).length < Object.keys(SKILLS).length ? banner('chart', 'Complétez votre profil de travail', 'Il sert à composer les équipes.', link('employe/statistiques', 'Compléter', 'btn ghost small')) : ''}
            </div>`;
    }

    function fichePage(id) {
        const f = ficheState();
        const seen = id ? S.fiches.find(x => x.id === id) : f?.done;
        if (!seen && (!f || f.duty !== ME)) return `${back('employe/planning', 'Retour au planning')}${title('Fiche de contrôle')}<p>Démarrez un pointage sur un chantier qui a une fiche (Villa des Tilleuls, Bureaux Horizon…).</p>`;
        if (seen) return `${back('employe/planning', 'Retour au planning')}${ficheView(seen)}`;
        const s = f.site, form = ui.fiche.site === s.id && ui.fiche.model === s.model ? ui.fiche : (ui.tried = false, ui.fiche = { site: s.id, model: s.model, answers: {}, obs: '', lost: '', damage: '', photos: [] });
        const list = MODELS[s.model][1], done = checked(form);
        const extra = ['G1', 'M1', 'C1'].includes(s.model);
        return `${back('employe/planning', 'Retour au planning')}<p class="label mt">Fiche de contrôle ${s.model}</p><h1 class="flat">${MODELS[s.model][0]}</h1><p class="soft">${esc(s.name)}, ${fmtDay(today())}, par ${esc(emp(ME).name)}</p>
            <div class="card"><div class="row between"><strong class="num">${done}/${list.length} points cochés</strong><button class="btn ghost small" data-act="fiche-all">Démo : tout cocher « Fait »</button></div>${bar(done, list.length, `${done} points sur ${list.length}`)}</div>
            ${list.map((name, i) => `<div class="item point${ui.tried && !form.answers[i + 1] ? ' missing' : ''}" id="pt-${i + 1}"><span><b class="num soft">${pad(i + 1)}</b> <strong>${name}</strong>${ui.tried && !form.answers[i + 1] ? ' <span class="tag no">À cocher</span>' : ''}</span><div class="tabs" role="group" aria-label="${name}">${[['F', 'Fait'], ['R', 'À revoir'], ['S', 'S.O.']].map(([v, t]) => `<button type="button" data-act="fiche-set" data-n="${i + 1}" data-v="${v}" aria-pressed="${form.answers[i + 1] === v}">${t}</button>`).join('')}</div></div>`).join('')}
            <form class="card" data-form="fiche">${s.model === 'G1' ? input('Objets oubliés (facultatif)', 'lost', 'data-fiche maxlength="120" placeholder="Ex. chargeur, laissé sur la table"', form.lost) : ''}${extra ? input('Dégâts constatés (facultatif)', 'damage', 'data-fiche maxlength="120" placeholder="Ex. verre cassé"', form.damage) : ''}
            <label class="field"><span>Observations (facultatif)</span><textarea name="obs" rows="3" maxlength="300" data-fiche>${esc(form.obs)}</textarea></label>
            <div class="field"><span>Photos (${form.photos.length}/6, gardées dans votre navigateur)</span><div class="photos">${photos(form.photos, true)}${form.photos.length < 6 ? '<label class="btn ghost small upload">Ajouter une photo<input type="file" accept="image/*" data-photo="fiche"></label>' : ''}</div></div>
            <p class="error" role="alert" hidden></p><button class="btn big">Valider la fiche</button></form>`;
    }
    const photos = (list, edit) => list.map((src, i) => `<span class="photo"><img src="${src}" alt="Photo ${i + 1}">${edit ? `<button type="button" class="x" data-act="photo-del" data-n="${i}" aria-label="Retirer la photo ${i + 1}">×</button>` : ''}</span>`).join('');
    const ficheView = f => `<p class="label mt">Fiche ${f.model}, ${MODELS[f.model][0]}</p><h1 class="flat">${esc(site(f.site).name)}</h1><p class="soft">${fmtDay(f.date)} à ${f.time}, par ${esc(emp(f.emp).name)}</p>
        <div class="card" id="fiche-doc"><table><thead><tr><th>Point</th><th class="r">Résultat</th></tr></thead><tbody>${points(f).map((n, i) => `<tr><td>${pad(i + 1)}. ${n}</td><td class="r"><span class="tag ${{ F: 'ok', R: 'wait' }[f.answers[i + 1]] || ''}">${{ F: 'Fait', R: 'À revoir', S: 'S.O.' }[f.answers[i + 1]]}</span></td></tr>`).join('')}</tbody></table>
        ${[['Objets oubliés', f.lost], ['Dégâts constatés', f.damage], ['Observations', f.obs]].filter(x => x[1]).map(([k, v]) => `<p class="mt-s"><strong>${k} :</strong> ${esc(v)}</p>`).join('')}</div>${f.photos.length ? `<div class="photos mt">${photos(f.photos)}</div>` : ''}
        <p class="mt"><button class="btn small" data-act="fiche-pdf">Télécharger le PDF</button></p>`;

    function historyPage() {
        const logs = allLogs().filter(g => g.emp === ME && inWeek(logDate(g))).sort((a, b) => b.start - a.start);
        const flagged = g => S.retours.some(r => r.emp === ME && !r.cancelled && r.site === g.site && r.date === logDate(g));
        return `${title('Mon historique')}${weekNav()}
            <div class="stats">${stat('Heures de la semaine', dur(sum(logs, net)))}${stat('Trajets de la semaine', km(sum(logs, g => g.km)), `${dur(sum(logs, g => g.trip))} de route`)}</div>
            <div class="row mt"><button class="btn small" data-act="log-new">Ajouter un pointage</button><button class="btn ghost small" data-act="history-pdf">Télécharger en PDF</button></div>
            ${[...new Set(logs.map(logDate))].map(date => {
                const list = logs.filter(g => logDate(g) === date);
                return `<h3 class="day row between"><span>${fmtDay(date)}</span><span class="num">${dur(sum(list, net))}</span></h3>${list.map(g => `<div class="item"><div class="row between"><strong>${esc(site(g.site).name)}</strong><span class="tag num">${dur(net(g))}</span></div>
                    <div class="soft sm">De ${hhmm(g.start)} à ${hhmm(g.end)}${Math.round(g.pause) ? `, pause ${dur(g.pause)}` : ''}<br>Trajet : ${km(g.km)}, ${dur(g.trip)}<br>Collègues : ${esc(names(g.mates))}${g.note ? `<br>Note : ${esc(g.note)}` : ''}</div>${flagged(g) ? `<p class="mt-s">${link('employe/retours', 'Retour client', 'tag wait')}</p>` : ''}
                    ${date >= plus(today(), -7) ? `<div class="row mt-s"><button class="btn ghost small" data-act="log-edit" data-id="${g.id}">Modifier</button><button class="btn danger small" data-act="log-del" data-id="${g.id}">Supprimer</button></div>` : ''}</div>`).join('')}`;
            }).join('') || '<p class="mt">Aucun pointage cette semaine. Regardez la semaine précédente ou démarrez un pointage.</p>'}
            <p class="soft sm mt">Un pointage peut être corrigé pendant 7 jours.</p>`;
    }

    function tourPage() {
        const days = [...new Set(S.plans.filter(p => p.emps.includes(ME) && p.date >= monday(today())).map(p => p.date))].sort().slice(0, 7);
        if (!days.includes(ui.tourDay)) { ui.tourDay = days.find(d => d >= today()) || days.at(-1) || ''; ui.order = null; }
        const plans = ui.tourDay ? myPlans(ui.tourDay) : [];
        const head = title('Ma tournée', "L'ordre idéal de vos chantiers, avec les heures et les kilomètres.");
        if (!plans.length) return `${head}<p class="mt">Aucun chantier prévu pour vous en ce moment.</p>`;
        const best = bestOrder(plans);
        const custom = ui.order?.length === plans.length && ui.order.every(id => plans.some(p => p.id === id));
        const order = custom ? ui.order.map(id => plans.find(p => p.id === id)) : best;
        const t = tour(order, ui.leave), ideal = tour(best, 0).km, planned = tour(plans, 0).km;
        const all = [DEPOT, ...order.map(p => site(p.site))];
        const X = v => 150 + v * 11, Y = v => 110 - v * 9;
        return `${head}<div class="card"><div class="tabs">${days.map(d => `<button data-act="tour-day" data-v="${d}" aria-pressed="${d === ui.tourDay}">${fmtDay(d, { weekday: 'short', day: 'numeric' })}</button>`).join('')}</div>
            <label class="field mt"><span>Départ du dépôt</span><input type="time" data-leave value="${fromMin(ui.leave)}"></label>
            <div class="stats">${stat('Distance', km(t.km))}${stat('Retour au dépôt', fromMin(t.back.end))}</div>
            <p class="mt-s ${t.km > ideal + 0.05 ? 'tag wait' : 'soft sm'}">${t.km > ideal + 0.05 ? `Votre ordre fait ${km(t.km - ideal)} de plus que l'ordre idéal.` : planned > ideal + 0.05 ? `${km(planned - ideal)} de moins que l'ordre du planning.` : "C'est l'ordre le plus court."}</p></div>
            <div class="card"><svg class="map" viewBox="0 0 300 220" role="img" aria-label="Plan fictif de la tournée"><path d="M${[...all, DEPOT].map(p => `${X(p.x)} ${Y(p.y)}`).join('L')}"/>${all.map((p, i) => `<g><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="11"/><text x="${X(p.x)}" y="${Y(p.y) + 4}">${i || 'D'}</text></g>`).join('')}</svg></div>
            <ol class="tour"><li class="item"><strong>Dépôt</strong><span class="soft sm">Départ à ${fromMin(ui.leave)}</span></li>${t.steps.map((x, i) => `<li><span class="leg soft sm">${km(x.d)}, ${x.trip} min</span><div class="item row between"><div><strong>${i + 1}. ${esc(x.s.name)}</strong><div class="soft sm">${fromMin(x.start)} à ${fromMin(x.end)} (${dur(x.p.h * 60)})</div></div><span class="row"><button class="btn ghost small" data-act="tour-move" data-i="${i}" data-n="-1" ${i ? '' : 'disabled'} aria-label="Monter ${esc(x.s.name)}">↑</button><button class="btn ghost small" data-act="tour-move" data-i="${i}" data-n="1" ${i < t.steps.length - 1 ? '' : 'disabled'} aria-label="Descendre ${esc(x.s.name)}">↓</button></span></div></li>`).join('')}
            <li><span class="leg soft sm">${km(t.back.d)}, ${t.back.trip} min</span><div class="item"><strong>Dépôt</strong><span class="soft sm">Retour à ${fromMin(t.back.end)}</span></div></li></ol>${custom ? '<p class="mt"><button class="btn small" data-act="tour-best">Ordre optimal</button></p>' : ''}`;
    }

    function chatPage(id) {
        const c = S.chats.find(x => x.id === id);
        if (!c) return `${title('Messagerie', 'Discussions privées et groupes. Ici, vos collègues fictifs vous répondent.')}<p class="mt"><button class="btn" data-act="chat-new">Nouvelle discussion</button></p>
            <div class="card">${search('Rechercher une discussion')}${[...S.chats].filter(x => plain(chatName(x)).includes(plain(ui.search.trim()))).sort((a, b) => b.pin - a.pin || (b.msgs.at(-1)?.at || 0) - (a.msgs.at(-1)?.at || 0)).map(x => { const m = x.msgs.at(-1), n = unread(x); return `<a class="item chat-row" href="#employe/messagerie/${x.id}"><span class="avatar">${esc(chatName(x)[0])}</span><span><strong>${esc(chatName(x))}${x.pin ? ' <span class="soft sm">Épinglée</span>' : ''}${x.muted ? ' <span class="soft sm">En sourdine</span>' : ''}</strong><span class="soft sm clip">${m ? `${m.from === ME ? 'Vous' : esc(first(m.from))} : ${esc(m.text)}` : 'Aucun message'}</span></span>${n ? `<span class="count">${n}<span class="hide"> non lu${n > 1 ? 's' : ''}</span></span>` : ''}</a>`; }).join('')}</div>`;
        const reply = c.msgs.find(m => m.id === ui.reply);
        const mention = text => esc(text).replace(/@[\p{L}]+/gu, m => `<b>${m}</b>`);
        let last = '';
        return `${back('employe/messagerie', 'Toutes les discussions')}<div class="row between"><h1 class="flat">${esc(chatName(c))}</h1><span class="row"><button class="btn ghost small" data-act="chat-pin" data-id="${c.id}">${c.pin ? 'Désépingler' : 'Épingler'}</button><button class="btn ghost small" data-act="chat-mute" data-id="${c.id}">${c.muted ? 'Réactiver' : 'Sourdine'}</button>${c.group ? '' : `<button class="btn ghost small" data-act="chat-block" data-id="${c.id}">${c.blocked ? 'Débloquer' : 'Bloquer'}</button>`}</span></div>
            ${c.group ? `<p class="soft sm">${esc(names(c.members))}</p>` : ''}
            <div class="card thread" id="thread">${c.msgs.map(m => { const d = iso(new Date(m.at)), sep = d === last ? '' : `<p class="sep soft sm">${d === today() ? "Aujourd'hui" : fmtDay(d)}</p>`; last = d; const q = c.msgs.find(x => x.id === m.re); return `${sep}<div class="msg${m.from === ME ? ' me' : ''}">${c.group && m.from !== ME ? `<span class="soft sm">${esc(first(m.from))}</span>` : ''}<button class="bubble" data-act="msg" data-id="${m.id}">${q ? `<span class="quote">${esc(q.text)}</span>` : ''}${mention(m.text)}</button><span class="soft sm">${hhmm(m.at)} ${Object.entries(m.react || {}).filter(([, l]) => l.length).map(([k, l]) => `<span class="react">${k}${l.length > 1 ? ` ${l.length}` : ''}</span>`).join('')}</span></div>`; }).join('') || '<p class="soft">Écrivez le premier message.</p>'}
            ${c.msgs.at(-1)?.from === ME && c.vu ? `<p class="soft sm right">${c.group ? `Vu par ${esc(c.vu.map(first).join(', '))}` : 'Vu'}</p>` : ''}${c.typing ? `<p class="soft sm">${esc(first(c.typing))} écrit…</p>` : ''}</div>
            ${c.blocked ? '<p class="mt">Vous avez bloqué cette personne.</p>' : `<form class="card" data-form="chat">${reply ? `<p class="quote row between"><span>Réponse à : ${esc(reply.text)}</span><button type="button" class="x" data-act="reply-cancel" aria-label="Ne plus répondre à ce message">×</button></p>` : ''}<div class="send"><input name="text" id="msg" maxlength="400" autocomplete="off" aria-label="Votre message" placeholder="${c.group ? 'Message, @ pour citer' : 'Votre message'}" value="${esc(ui.draft)}"><button class="btn">Envoyer</button></div><p class="error" role="alert" hidden></p></form>`}`;
    }

    function statsPage() {
        const logs = allLogs().filter(g => g.emp === ME && logDate(g).startsWith(ui.month));
        const total = sum(logs, net), e = emp(ME);
        // Jours ouvrables du mois, jusqu'à hier si le mois est en cours
        let work = 0;
        for (let d = `${ui.month}-01`; d.startsWith(ui.month) && d < today(); d = plus(d, 1)) if (day(d).getDay() % 6) work++;
        const target = work * e.hours / 5 * 60;
        return `${title('Mes statistiques')}${monthNav()}<div class="stats">${stat('Heures du mois', dur(total))}${stat('Prévu au contrat', dur(target), `${e.hours} h par semaine`)}${stat('Solde du mois', `${total >= target ? '+' : ''}${dur(total - target)}`)}</div>
            <div class="card"><h2>Top 5 des chantiers du mois</h2>${bars(groupSum(logs, g => site(g.site).name, net).slice(0, 5), dur)}</div>
            <div class="card"><h2>Mon profil de travail</h2><p class="soft sm">Il aide l'algorithme à composer les équipes.</p>
            <h3 class="mt">Conduite</h3>${tabs('driver', [['1', 'Je conduis'], ['', 'Je ne conduis pas']], e.driver ? '1' : '')}
            <h3 class="mt">Mes compétences</h3><p class="soft sm">1 : pas à l'aise, 5 : très à l'aise.</p>${Object.entries(SKILLS).map(([k, n]) => `<div class="skill"><span>${n}</span><div class="tabs" role="group" aria-label="${n}">${[1, 2, 3, 4, 5].map(v => `<button data-act="skill" data-k="${k}" data-v="${v}" aria-pressed="${e.skills[k] === v}">${v}</button>`).join('')}</div></div>`).join('')}
            <h3 class="mt">Avec qui j'aime travailler</h3><p class="soft sm">Visible uniquement par l'administrateur.</p><div class="row mt-s">${staff().filter(x => x.id !== ME).map(x => `<button class="btn ghost small" data-act="like" data-id="${x.id}" aria-pressed="${e.like.includes(x.id)}">${esc(x.name)}</button>`).join('')}</div></div>`;
    }

    const retourRow = r => `<button class="item tap" data-act="retour-open" data-id="${r.id}"><span class="row between"><strong>${esc(site(r.site).name)}</strong>${pill(r.level)}</span><span class="soft sm">Passage du ${dm(r.date)}</span></button>`;
    const retourCard = r => `<div class="card"><div class="row between"><h2 class="flat">${esc(site(r.site).name)}</h2>${pill(r.level)}</div><p class="soft sm">Votre passage du ${fmtDay(r.date)}. ${esc(r.reasons.join(', '))}</p><p class="label mt">Message du client</p><blockquote>${esc(r.client)}</blockquote>${r.admin ? `<p class="label mt">Le mot de la responsable</p><p>${esc(r.admin)}</p>` : ''}
        ${!r.read ? `<button class="btn mt" data-act="retour-read" data-id="${r.id}">J'ai pris connaissance</button>` : r.reply ? `<p class="label mt">Votre version</p><blockquote>${esc(r.reply)}</blockquote>` : `<form class="mt" data-form="reply" data-id="${r.id}"><label class="field"><span>Pas d'accord ? Donnez votre version (une seule fois)</span><textarea name="text" rows="3" maxlength="600"></textarea></label><p class="error" role="alert" hidden></p><button class="btn small">Envoyer ma version</button></form>`}</div>`;

    function fuelPage() {
        const mine = S.fuel.filter(f => f.emp === ME).sort((a, b) => b.date.localeCompare(a.date));
        return `${title('Carburant', 'Notez chaque plein de la voiture, avec la photo du ticket si vous voulez.')}<form class="card" data-form="fuel"><div class="cols">${input('Date du plein', 'date', `type="date" required max="${today()}"`, today())}${select('Plaque de la voiture', 'plate', [['DEMO-001', 'DEMO-001'], ['DEMO-002', 'DEMO-002']])}</div>
            <div class="cols">${input('Litres', 'litres', 'type="number" min="1" max="200" step="0.01" required data-litre')}${input('Prix payé (€)', 'price', 'type="number" min="1" max="500" step="0.01" required data-litre')}</div><p class="soft sm" id="per-litre" aria-live="polite"></p>
            <div class="photos mt-s">${photos(ui.ticket ? [ui.ticket] : [])}<label class="btn ghost small upload">${ui.ticket ? 'Changer la photo' : 'Photo du ticket'}<input type="file" accept="image/*" data-photo="fuel"></label></div><p class="error" role="alert" hidden></p><button class="btn mt">Enregistrer le plein</button></form>
            <div class="card"><h2>Mes pleins</h2>${mine.map(f => `<div class="item row between"><div><strong>${fmtDay(f.date)}</strong><div class="soft sm">${esc(f.plate)}, ${num(f.litres, 2)} L, ${money(f.price)} (${num(f.price / f.litres, 3)} €/L)</div></div>${f.photo ? `<span class="photo"><img src="${f.photo}" alt="Ticket"></span>` : ''}<button class="btn danger small" data-act="fuel-del" data-id="${f.id}">Supprimer</button></div>`).join('') || '<p>Aucun plein noté.</p>'}</div>`;
    }

    function settingsPage() {
        const install = '<p>Sur Android : menu du navigateur, puis « Installer l\'application ». Sur iPhone : « Partager », puis « Sur l\'écran d\'accueil ».</p>';
        return `${title('Paramètres')}<form class="card" data-form="profile"><h2>Mon profil</h2>${input("Nom d'affichage", 'name', 'required maxlength="40"', emp(ME).name)}<p class="error" role="alert" hidden></p><button class="btn">Enregistrer le nom</button></form>
            <div class="card"><h2>Thème de l'application</h2>${tabs('mode', [['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Automatique']], S.mode)}<p class="soft sm mt-s">Les ambiances et le thème « Sombre » gardent leurs propres couleurs.</p>
            ${Object.entries(THEMES).map(([group, list]) => `<h3 class="mt">${group}</h3><div class="themes">${Object.entries(list).map(([id, name]) => `<button class="theme" data-theme="${id}" data-act="theme" data-id="${id}" aria-pressed="${S.theme === id}"><span class="dot"></span>${name}</button>`).join('')}</div>`).join('')}</div>
            <div class="card"><h2>Installer l'application</h2>${install}</div>
            <div class="card"><h2>Nouveautés</h2>${NEWS.map(([v, list], i) => `<details${i ? '' : ' open'}><summary>${v}</summary><ul>${list.map(x => `<li>${x}</li>`).join('')}</ul></details>`).join('')}</div>`;
    }

    // Rétrospective : une personne ou toute l'équipe
    function retroData(ids) {
        const logs = allLogs().filter(g => ids.includes(g.emp)).sort((a, b) => a.start - b.start);
        const byDay = groupSum(logs, logDate, net);
        const months = [];
        for (let i = 11; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); const k = iso(d).slice(0, 7); months.push([k, sum(logs.filter(g => logDate(g).startsWith(k)), net)]); }
        const week = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((n, i) => [n, sum(logs.filter(g => (new Date(g.start).getDay() + 6) % 7 === i), net)]);
        return { logs, total: sum(logs, net), days: byDay.length, km: sum(logs, g => g.km), sites: groupSum(logs, g => site(g.site).name, net), months, best: [...months].sort((a, b) => b[1] - a[1])[0], record: byDay[0], week, mates: groupSum(logs.flatMap(g => g.mates.map(m => ({ m, t: net(g) }))), x => emp(x.m).name, x => x.t), people: groupSum(logs, g => emp(g.emp).name, net) };
    }
    const monthShort = k => fmtDay(`${k}-01`, { month: 'short' }).replace('.', '');
    function retroPage(ids) {
        const r = retroData(ids), me = ids.length === 1;
        return `${me ? '' : back('admin/tableau', 'Tableau de bord')}${title(me ? 'Rétrospective' : "Rétrospective de l'équipe", 'Les 12 derniers mois de travail (chiffres fictifs).')}<p class="mt"><button class="btn" data-act="story">Lancer la story</button></p>
            <div class="stats">${stat('Heures', num(r.total / 60, 0))}${stat('Jours travaillés', r.days)}${stat('Chantiers', r.sites.length)}${stat('Kilomètres', num(r.km, 0))}</div>
            <div class="card"><h2>Heures par mois</h2>${columns(r.months.map(([k, v]) => [monthShort(k), v / 60]), v => `${num(v, 0)} h`)}</div>
            <div class="plan-two"><div class="card"><h2>Top chantiers</h2>${bars(r.sites.slice(0, 5), dur)}</div><div class="card"><h2>${me ? 'Mes collègues' : "Heures par personne"}</h2>${bars(me ? r.mates : r.people, dur)}</div></div>
            <div class="card"><h2>Jours de la semaine</h2>${columns(r.week.map(([n, v]) => [n, v / 60]), v => `${num(v, 0)} h`)}</div>
            <div class="card"><h2>Records</h2><p>Plus grosse journée : <strong>${dur(r.record[1])}</strong> le ${fmtDay(r.record[0])}.</p><p>Mois le plus chargé : <strong>${monthLabel(r.best[0])}</strong>, ${dur(r.best[1])}.</p></div>`;
    }
    function story(ids) {
        const r = retroData(ids), me = ids.length === 1;
        const slides = [
            ['Rétrospective', me ? `Bravo ${esc(first(ME))} !` : "Bravo l'équipe !", '12 mois de travail en quelques images.'],
            [me ? 'Vous avez travaillé' : 'Ensemble, vous avez travaillé', `${num(r.total / 60, 0)} h`, `sur ${r.days} journées.`],
            ['Le mois le plus chargé', monthLabel(r.best[0]), `${dur(r.best[1])} de travail.`],
            ['Le chantier n° 1', esc(r.sites[0][0]), `${dur(r.sites[0][1])} passées sur place.`],
            me ? ['Votre binôme', esc(r.mates[0][0]), `${dur(r.mates[0][1])} de travail ensemble.`] : ["L'équipe", `${r.people.length} personnes`, 'et beaucoup de cafés.'],
            ['Sur la route', km(Math.round(r.km)), `soit ${plural(Math.max(1, Math.round(r.km / 1150)), 'trajet')} Bruxelles-Nice.`],
            ['Record', dur(r.record[1]), `en une seule journée, le ${fmtDay(r.record[0])}.`],
            ['Merci', 'À l\'année prochaine !', 'Le détail complet est sur la page.']
        ];
        const d = document.createElement('dialog');
        d.className = 'story';
        d.setAttribute('aria-label', 'Rétrospective');
        d.innerHTML = `<div class="story-bars">${slides.map(() => '<i></i>').join('')}</div><button class="x" data-s="close" aria-label="Fermer">×</button><div class="story-body" aria-live="polite"></div><div class="row story-nav"><button class="btn ghost small" data-s="-1">Précédent</button><button class="btn ghost small" data-s="play">Pause</button><button class="btn ghost small" data-s="1">Suivant</button></div>`;
        document.body.append(d);
        let i = 0, timer, play = !matchMedia('(prefers-reduced-motion: reduce)').matches;
        const show = () => {
            clearTimeout(timer);
            const [a, b, c] = slides[i];
            $('.story-body', d).innerHTML = `<p>${a}</p><strong>${b}</strong><p>${c}</p>`;
            d.style.setProperty('--h', 230 + i * 35);
            $$('.story-bars i', d).forEach((el, n) => { el.className = n <= i ? 'on' : ''; });
            $('[data-s="play"]', d).textContent = play ? 'Pause' : 'Lecture';
            if (play && i < slides.length - 1) timer = setTimeout(() => { i++; show(); }, 4500);
        };
        const go = n => { if (i + n >= slides.length) return d.close(); i = Math.max(0, i + n); show(); };
        d.addEventListener('click', e => { const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return; if (s === 'close') d.close(); else if (s === 'play') { play = !play; show(); } else go(+s); });
        d.addEventListener('keydown', e => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); });
        d.addEventListener('close', () => { clearTimeout(timer); d.remove(); });
        d.showModal();
        show();
        if (me) { S.retroSeen = true; save(); }
    }

    // --- PAGES DE L'ADMINISTRATION ---
    function dashboardPage() {
        const week = allLogs().filter(g => { const d = logDate(g); return d >= monday(today()) && d <= today(); });
        const month = allLogs().filter(g => logDate(g).startsWith(today().slice(0, 7)));
        const waiting = S.leaves.filter(l => l.status === 'wait').length;
        const now = new Date().getHours() * 60 + new Date().getMinutes();
        const absent = S.plans.filter(p => p.date === today() && mins(p.time) < now).flatMap(p => p.emps.filter(e => !live().some(a => a.emp === e) && !S.logs.some(g => g.emp === e && logDate(g) === today()))).filter((e, i, l) => l.indexOf(e) === i).length;
        const tile = (href, label, value, tone) => `<a class="card tile${value ? ` ${tone}` : ''}" href="#admin/${href}"><span class="label">${label}</span><b class="num">${value}</b></a>`;
        const noFiche = openSites().filter(s => !s.model).length;
        const review = S.fiches.filter(f => toReview(f)).sort((a, b) => b.date.localeCompare(a.date))[0];
        const recent = [...S.logs].sort((a, b) => b.end - a.end).slice(0, 5);
        return `${title('Tableau de bord')}<h2 class="label mt">Aujourd'hui, à traiter</h2><div class="stats">${tile('direct', 'En cours', live().length, 'good')}${tile('direct', 'Prévus sans pointage', absent, 'warn')}${tile('conges', 'Congés à valider', waiting, 'warn')}${tile('equipe', 'Comptes à approuver', S.pending.length, 'warn')}</div>
            ${noFiche ? banner('fiche', `${plural(noFiche, 'chantier')} sans fiche de contrôle`, "L'équipe n'y remplit rien pour l'instant.", link('admin/controle/classer', 'Choisir les fiches'), 'warn') : ''}
            ${review ? banner('alert', 'Point à revoir', `${esc(site(review.site).name)}, le ${dm(review.date)} (${esc(emp(review.emp).name)})`, link(`admin/controle/${review.id}`, 'Voir la fiche', 'btn ghost small')) : ''}
            <div class="stats">${stat('Heures de la semaine', dur(sum(week, net)))}${stat('Heures du mois', dur(sum(month, net)))}${stat('Chantiers actifs', openSites().length)}</div>
            <div class="plan-two"><div class="card"><h2>Heures par employé, ce mois</h2>${bars(groupSum(month, g => emp(g.emp).name, net), dur)}</div><div class="card"><h2>Heures par chantier, ce mois</h2>${bars(groupSum(month, g => site(g.site).name, net), dur)}</div></div>
            ${banner('sparkle', "Rétrospective de l'équipe", 'Les 12 derniers mois en story.', link('admin/retrospective', 'Ouvrir', 'btn ghost small'))}
            <div class="card"><h2>Activité récente</h2>${recent.map(g => `<div class="item row between"><div><strong>${esc(emp(g.emp).name)}</strong><div class="soft sm">${esc(site(g.site).name)}, ${dm(logDate(g))} à ${hhmm(g.end)}</div></div><span class="num">${dur(net(g))}</span></div>`).join('')}</div>
            <div class="card row between"><div><strong>Mode confidentiel</strong><div class="soft sm">Masque les coordonnées et les montants.</div></div><button class="btn small" data-act="secret" aria-pressed="${S.secret}">${S.secret ? 'Désactiver' : 'Activer'}</button></div>`;
    }

    function planPage() {
        return `${title('Planification', 'Glissez un employé sur un chantier, ou un chantier sur un autre jour. Sur mobile : cochez des employés, puis touchez « Affecter ».')}${weekNav(`<div class="sm soft">Publié le ${dm(iso(new Date(S.published)))} à ${hhmm(S.published)}</div>`)}
            <div class="row mt"><button class="btn" data-act="auto">Proposer le planning</button><button class="btn ${S.dirty ? '' : 'ghost'}" data-act="publish">${S.dirty ? 'Publier les changements' : 'Publier'}</button><button class="btn ghost" data-act="plan-pdf">PDF</button></div>
            <div class="plan"><div class="card"><h2>Équipe</h2><div class="people">${staff().map(e => { const h = sum(S.plans.filter(p => inWeek(p.date) && p.emps.includes(e.id)), p => p.h); return `<label class="person" draggable="true" data-drag="emp:${e.id}"><input type="checkbox" data-pick="${e.id}"${ui.picked.has(e.id) ? ' checked' : ''}><span>${esc(e.name)}<small class="soft num">${num(h)} h / ${e.hours} h</small></span></label>`; }).join('')}</div></div>
            <div class="days">${[0, 1, 2, 3, 4, 5, 6].map(n => {
                const date = plus(ui.week, n);
                const off = staff().filter(e => onLeave(e.id, date));
                return `<div class="col${date === today() ? ' is-today' : ''}" data-drop="day:${date}"><h3 class="cap">${fmtDay(date, { weekday: 'long', day: 'numeric' })}</h3>${off.length ? `<p class="tag wait">En congé : ${esc(names(off.map(e => e.id)))}</p>` : ''}
                    ${S.plans.filter(p => p.date === date).sort((a, b) => a.time.localeCompare(b.time)).map(p => `<div class="item shift" draggable="true" data-drag="plan:${p.id}" data-drop="plan:${p.id}"><div class="row between nowrap"><strong>${esc(site(p.site).name)}</strong><button class="x" data-act="plan-del" data-id="${p.id}" aria-label="Retirer ${esc(site(p.site).name)}">×</button></div>
                    <div class="soft sm">${p.time}, ${dur(p.h * 60)}</div>${p.emps.map(id => `<span class="chip">${esc(first(id))}<button data-act="unassign" data-id="${p.id}" data-emp="${id}" aria-label="Retirer ${esc(emp(id).name)}">×</button></span>`).join('') || '<span class="tag no">À pourvoir</span>'}
                    ${ui.picked.size ? `<div class="mt-s"><button class="btn small" data-act="assign" data-id="${p.id}">Affecter (${ui.picked.size})</button></div>` : ''}</div>`).join('')}
                    <button class="add" data-act="plan-new" data-date="${date}">+ Ajouter un chantier</button></div>`;
            }).join('')}</div></div>`;
    }
    // Fenêtre « Proposition de planning »
    const WEIGHTS = { hours: ['Heures selon les contrats', 10], skills: ['Compétences', 4], continuity: ['Connaît déjà le chantier', 6], affinity: ['Affinités', 4] };
    function proposal() {
        const p = ui.plan || { keep: true, w: Object.fromEntries(Object.entries(WEIGHTS).map(([k, v]) => [k, v[1]])) };
        ui.plan = p;
        const out = autoPlan(ui.week, p);
        const n = out.result.filter(r => r.changed).length;
        const dates = [...new Set(out.result.map(r => r.l.date))].sort();
        const d = modal('Proposition de planning', !out.result.length ? '<p>Aucun chantier cette semaine : ajoutez-en d\'abord.</p>' : `<p>${num(out.work)} h de travail. Chacun reçoit environ <strong>${Math.round(out.rate * 100)} % de son contrat</strong>.</p>
            <p class="tag ${out.broken ? 'no' : 'ok'}">${out.broken ? `Contrôle : ${plural(out.broken, 'point')} à vérifier.` : 'Contrôle : aucune règle enfreinte.'}</p>
            <label class="check"><input type="checkbox" data-auto="keep"${p.keep ? ' checked' : ''}>Garder les personnes déjà placées</label>
            <details><summary>Réglages des priorités</summary>${Object.entries(WEIGHTS).map(([k, [label]]) => `<label class="field"><span>${label}</span><input type="range" min="0" max="20" value="${p.w[k]}" data-auto="${k}"></label>`).join('')}</details>
            <h3 class="mt">Heures de la semaine</h3>${out.people.map(x => `<div class="hbar"><span>${esc(x.e.name)}${x.e.driver ? ' <span class="soft sm">conduit</span>' : ''}</span><span class="num">${num(x.h)} / ${num(x.target)} h</span>${bar(x.h, Math.max(x.target, x.h), `${x.e.name} : ${num(x.h)} h`)}</div>`).join('')}
            ${dates.map(date => `<h3 class="mt cap">${fmtDay(date)}</h3>${out.result.filter(r => r.l.date === date).sort((a, b) => a.l.time.localeCompare(b.l.time)).map(r => `<div class="item${r.changed ? ' shift' : ''}"><div class="row between"><strong>${esc(site(r.l.site).name)}</strong><span class="soft sm">${r.l.time}, ${num(r.l.h)} h</span></div><div>${esc(r.team.map(first).join(', ')) || 'Personne'}</div>${r.issues.length ? `<div class="tag no">${r.issues.join(', ')}</div>` : r.reasons.length ? `<div class="soft sm">${esc(r.reasons.join(', '))}</div>` : ''}</div>`).join('')}`).join('')}`, n ? `Appliquer (${plural(n, 'chantier')})` : '', () => {
            out.result.forEach(r => { S.plans.find(x => x.id === r.id).emps = r.team; });
            S.dirty = true;
            commit('Planning appliqué. Il reste à le publier.');
        }, n ? 'Annuler' : 'Fermer');
        d.classList.add('wide');
        const again = () => { d.close(); proposal(); };
        if (out.result.length) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'btn ghost'; b.textContent = 'Autre proposition'; b.onclick = again;
            $('.actions', d).prepend(b);
        }
        d.addEventListener('change', e => { const k = e.target.dataset.auto; if (!k) return; if (k === 'keep') p.keep = e.target.checked; else p.w[k] = +e.target.value; again(); });
    }

    function hoursPage(id) {
        const m = today().slice(0, 7);
        const s = S.sites.find(x => x.id === id);
        if (!s) {
            const logs = allLogs(), rows = S.sites.filter(found).map(x => { const l = logs.filter(g => g.site === x.id); return { x, month: sum(l.filter(g => logDate(g).startsWith(m)), net), last: l.length ? Math.max(...l.map(g => g.end)) : 0 }; });
            const by = { heures: (a, b) => b.month - a.month, recent: (a, b) => b.last - a.last, nom: (a, b) => a.x.name.localeCompare(b.x.name) }[ui.sort];
            return `${title('Heures par chantier', 'Touchez un chantier pour voir le détail et exporter les heures.')}<div class="card">${search('Rechercher un chantier')}<div class="mt">${tabs('sort', [['heures', 'Heures du mois'], ['recent', 'Dernier passage'], ['nom', 'A à Z']], ui.sort)}</div></div>
                ${rows.sort(by).map(r => `<a class="item row between tap" href="#admin/heures/${r.x.id}"><span><strong>${esc(r.x.name)}</strong><span class="soft sm">${r.last ? `Dernier passage le ${dm(iso(new Date(r.last)))}` : 'Jamais pointé'}</span></span><b class="num">${dur(r.month)}</b></a>`).join('') || '<p class="mt">Aucun chantier ne correspond.</p>'}`;
        }
        const logs = allLogs().filter(g => g.site === s.id).sort((a, b) => b.start - a.start);
        const spans = [...Array(ui.unit === 'mois' ? 12 : 10)].map((_, i) => { if (ui.unit === 'mois') { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 11 + i); const k = iso(d).slice(0, 7); return [monthShort(k), sum(logs.filter(g => logDate(g).startsWith(k)), net) / 60]; } const w = plus(monday(today()), (i - 9) * 7); return [fmtDay(w, { day: 'numeric', month: 'numeric' }), sum(logs.filter(g => monday(logDate(g)) === w), net) / 60]; });
        const list = logs.filter(g => logDate(g).startsWith(ui.month));
        return `${back('admin/heures', 'Tous les chantiers')}${title(esc(s.name), esc(s.addr))}<div class="card">${tabs('unit', [['semaine', 'Par semaine'], ['mois', 'Par mois']], ui.unit)}${columns(spans, v => `${num(v, 0)} h`)}</div>
            ${monthNav(`<div class="sm soft">${dur(sum(list, net))}</div>`)}<div class="row mt"><button class="btn small" data-act="hours-pdf" data-id="${s.id}">PDF</button><button class="btn ghost small" data-act="hours-csv" data-id="${s.id}">Excel (CSV)</button></div>
            <div class="card" id="report"><div class="table"><table><thead><tr><th>Date</th><th>Employé</th><th>Horaire</th><th class="r">Heures</th></tr></thead><tbody>${list.map(g => `<tr><td>${dm(logDate(g))}</td><td>${esc(emp(g.emp).name)}</td><td class="num">${hhmm(g.start)} - ${hhmm(g.end)}</td><td class="r">${dur(net(g))}</td></tr>`).join('') || '<tr><td colspan="4">Aucune heure ce mois-ci.</td></tr>'}<tr><th colspan="3">Total</th><th class="r">${dur(sum(list, net))}</th></tr></tbody></table></div></div>`;
    }

    function teamCards() {
        return `${title("Fiches de l'équipe", 'Coordonnées, contrat, permis et compétences.')}${weekNav()}<div class="cards">${staff().map(e => {
            const done = sum(allLogs().filter(g => g.emp === e.id && inWeek(logDate(g))), net), liked = staff().filter(x => x.like.includes(e.id));
            const n = Object.keys(e.skills).length;
            return `<div class="card"><div class="row"><span class="avatar">${esc(e.name[0])}</span><div><h2 class="flat">${esc(e.name)}</h2><p class="soft sm">${e.driver ? 'Conduit la voiture' : 'Ne conduit pas'}</p></div></div>
                <p class="mt-s sm">GSM : ${secret(esc(e.phone || 'à compléter'))}</p><p class="label mt">Contrat</p><p class="sm num">${dur(done)} sur ${e.hours} h cette semaine</p>${bar(done, e.hours * 60, `${e.name} : ${dur(done)} sur ${e.hours} h`)}
                <p class="label mt">Compétences</p>${n ? `<div class="levels">${Object.entries(e.skills).map(([k, v]) => `<span class="sm"><span>${SKILLS[k]}</span><b class="num">${v}/5</b></span>`).join('')}</div>` : '<p class="tag wait">Profil à compléter</p>'}
                <p class="soft sm mt-s">Aime travailler avec : ${esc(e.like.map(first).join(', ') || 'non indiqué')}<br>Choisi·e par : ${esc(liked.map(x => first(x.id)).join(', ') || 'personne')}</p>
                <div class="row mt"><button class="btn ghost small" data-act="contract" data-id="${e.id}" aria-label="Modifier le contrat de ${esc(e.name)}">Contrat</button><button class="btn ghost small" data-act="profile-edit" data-id="${e.id}" aria-label="Permis et notes de ${esc(e.name)}">Permis et notes</button></div></div>`;
        }).join('')}</div>`;
    }

    function controlPage(arg) {
        if (arg === 'classer') {
            const list = openSites().filter(s => found(s) && (ui.filter === 'tous' || (s.model || 'aucune') === ui.filter));
            const guess = openSites().filter(s => !s.model && SUGGEST[s.type]).length;
            return `${back('admin/controle', 'Fiches de contrôle')}${title('Classer les chantiers', 'Touchez le bon modèle pour chaque chantier.')}<div class="card">${search('Rechercher un chantier')}<div class="mt">${tabs('filter', [['tous', 'Tous'], ...Object.keys(MODELS).map(m => [m, m]), ['aucune', 'Sans fiche']], ui.filter)}</div><p class="soft sm mt-s">${Object.entries(MODELS).map(([k, v]) => `<b>${k}</b> ${v[0].toLowerCase()}`).join(', ')}.</p></div>
                ${guess ? banner('sparkle', `Une fiche est proposée pour ${plural(guess, 'chantier')}`, "D'après le type de lieu.", '<button class="btn small" data-act="suggest">Voir et appliquer</button>') : ''}
                ${list.map(s => `<div class="item"><strong>${esc(s.name)}</strong> <span class="soft sm">${esc(s.type)}${!s.model && SUGGEST[s.type] ? `, proposition : ${SUGGEST[s.type]}` : ''}</span><div class="tabs mt-s" role="group" aria-label="Fiche de ${esc(s.name)}">${[...Object.keys(MODELS), ''].map(m => `<button data-act="classify" data-id="${s.id}" data-v="${m}" aria-pressed="${(s.model || '') === m}">${m || 'Aucune'}</button>`).join('')}</div></div>`).join('') || '<p class="mt">Aucun chantier ne correspond.</p>'}`;
        }
        const f = S.fiches.find(x => x.id === arg);
        if (f) return `${back(`admin/controle/${f.site}`, 'Fiches du chantier')}${ficheView(f)}`;
        const s = S.sites.find(x => x.id === arg);
        const row = x => `<a class="item row between tap" href="#admin/controle/${x.id}"><span><strong>${s ? cap(fmtDay(x.date)) : esc(site(x.site).name)}</strong><span class="soft sm">${esc(emp(x.emp).name)} à ${x.time}, ${checked(x)}/${points(x).length} points</span></span><span class="tag ${toReview(x) ? 'wait' : 'ok'}">${toReview(x) ? `${toReview(x)} à revoir` : 'Validée'}</span></a>`;
        if (s) return `${back('admin/controle', 'Fiches de contrôle')}${title(esc(s.name), s.model ? `${s.model}, ${MODELS[s.model][0]}` : 'Sans fiche')}${S.fiches.filter(x => x.site === s.id).sort((a, b) => b.date.localeCompare(a.date)).map(row).join('') || '<p class="mt">Aucune fiche remplie pour le moment.</p>'}`;
        const missing = openSites().filter(x => !x.model).length;
        const planned = [...new Set(S.plans.filter(p => p.date === today() && site(p.site).model).map(p => p.site))];
        return `${title('Fiches de contrôle', "Remplies sur place, à tour de rôle. Dans l'application réelle, la fiche validée part au client en PDF le soir.")}
            ${missing ? banner('alert', `${plural(missing, 'chantier')} sans fiche`, 'Choisissez un modèle pour chacun.', link('admin/controle/classer', 'Classer les chantiers'), 'warn') : `<p class="mt">${link('admin/controle/classer', 'Classer les chantiers', 'btn ghost small')}</p>`}
            <h2 class="mt-l">Aujourd'hui</h2>${planned.map(id => { const x = ficheOf(id, today()); return x ? row(x) : `<div class="item row between"><strong>${esc(site(id).name)}</strong><span class="tag wait">Attendue</span></div>`; }).join('') || (S.fiches.filter(x => x.date === today()).map(row).join('') || "<p>Aucune fiche prévue aujourd'hui.</p>")}
            <h2 class="mt-l">Par chantier</h2>${openSites().filter(x => x.model).map(x => { const l = S.fiches.filter(y => y.site === x.id); return `<a class="item row between tap" href="#admin/controle/${x.id}"><span><strong>${esc(x.name)}</strong><span class="soft sm">${x.model}, ${MODELS[x.model][0]}</span></span><span class="soft sm">${plural(l.length, 'fiche')}</span></a>`; }).join('')}`;
    }
    const cap = t => t[0].toUpperCase() + t.slice(1);

    function gapsPage() {
        const rows = openSites().map(s => {
            const plans = S.plans.filter(p => p.site === s.id && inWeek(p.date) && p.date < today());
            const want = sum(plans, p => p.h * 60 * p.emps.length);
            const got = sum(S.logs.filter(g => g.site === s.id && inWeek(logDate(g)) && logDate(g) < today()), net) + sum(S.fix.filter(f => f.site === s.id && f.week === ui.week), f => f.min);
            return { s, want, got, gap: want - got };
        }).filter(r => r.want || r.got);
        return `${title("Écarts d'heures", 'Heures prévues au planning et heures réellement pointées (jours terminés).')}${weekNav()}<div class="stats">${stat('Heures manquantes', dur(sum(rows, r => Math.max(0, r.gap))))}${stat('Heures réalisées', dur(sum(rows, r => r.got)))}${stat('Heures prévues', dur(sum(rows, r => r.want)))}</div>
            <div class="card"><h2>Détail par chantier</h2>${rows.sort((a, b) => b.gap - a.gap).map(r => `<div class="item row between"><div><strong>${esc(r.s.name)}</strong><div class="soft sm num">${dur(r.got)} sur ${dur(r.want)} prévues</div></div><span class="row">${r.gap > 0.5 ? `<span class="tag no num">Manque ${dur(r.gap)}</span><button class="btn ghost small" data-act="gap" data-id="${r.s.id}" data-n="${Math.round(r.gap)}">Compenser</button>` : `<span class="tag ok num">${r.gap < -0.5 ? `+${dur(-r.gap)}` : 'Aucun écart'}</span>`}</span></div>`).join('') || '<p>Rien à comparer sur cette semaine. Essayez la semaine précédente.</p>'}</div>`;
    }

    const siteRow = s => `<div class="item row between"><div><strong>${esc(s.name)}</strong><div class="soft sm">${esc(s.type)}, ${plural(s.team, 'personne')}${s.vat ? ', TVA' : ''}, ${s.model ? `fiche ${s.model}` : '<span class="tag wait">sans fiche</span>'}</div></div><span class="row"><button class="btn small" data-act="site-info" data-id="${s.id}">Détails</button><button class="btn ghost small" data-act="archive" data-id="${s.id}">${s.archived ? 'Réactiver' : 'Archiver'}</button></span></div>`;
    const leaveList = admin => [...S.leaves].sort((a, b) => a.from.localeCompare(b.from)).map(l => `<div class="item"><div class="row between"><div><strong>${esc(emp(l.emp).name)}</strong><div class="soft sm">${esc(l.reason)}<br>${period(l)}</div></div>${status(l)}</div>${admin && l.status === 'wait' ? `<div class="row mt"><button class="btn small" data-act="leave" data-id="${l.id}" data-to="ok">Accepter</button><button class="btn danger small" data-act="leave" data-id="${l.id}" data-to="no">Refuser</button></div>` : ''}${!admin && l.emp === ME && l.status === 'wait' ? `<div class="mt"><button class="btn danger small" data-act="leave-del" data-id="${l.id}">Annuler la demande</button></div>` : ''}</div>`).join('') || '<p>Aucune demande.</p>';
    const report = (heads, cells) => {
        const rows = S.emps.map(e => [e, allLogs().filter(g => g.emp === e.id && inWeek(logDate(g)))]).filter(([e, l]) => e.active || l.length);
        const tr = (name, list, tag) => `<tr><${tag}>${name}</${tag}>${cells(list).map(c => `<${tag === 'th' ? 'th' : 'td'} class="r">${c}</${tag === 'th' ? 'th' : 'td'}>`).join('')}</tr>`;
        return `<div class="card" id="report"><div class="table"><table><thead><tr>${heads.map((h, i) => `<th${i ? ' class="r"' : ''}>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(([e, l]) => tr(esc(e.name), l, 'td')).join('')}${tr('Total', rows.flatMap(r => r[1]), 'th')}</tbody></table></div></div>
            <p class="mt"><button class="btn small" data-act="report-pdf">Télécharger en PDF</button></p>`;
    };

    // --- AFFICHAGE ---
    const OWN = ['sombre', ...Object.keys(THEMES.Ambiances)];
    const darkMedia = matchMedia('(prefers-color-scheme: dark)');
    function paint() {
        const root = document.documentElement.dataset;
        root.theme = S.theme;
        root.mode = S.theme === 'carnet' || S.theme === 'sakura' ? 'clair' : OWN.includes(S.theme) || S.mode === 'sombre' || (S.mode === 'auto' && darkMedia.matches) ? 'sombre' : 'clair';
    }
    darkMedia.addEventListener('change', paint);
    const route = () => {
        const [view, page, arg] = location.hash.slice(1).split('/');
        const v = Object.hasOwn(pages, view) ? view : 'employe';
        return [v, Object.hasOwn(pages[v], page ?? '') ? page : Object.keys(pages[v])[0], arg];
    };
    function render() {
        const [view, page, arg] = route(), list = Object.entries(pages[view]);
        paint();
        const open = page === 'messagerie' && S.chats.find(c => c.id === arg);
        if (open && unread(open)) { open.seen = Date.now(); save(); }
        app.innerHTML = pages[view][page][2](arg);
        document.title = `${pages[view][page][0]} - Démo Pointeuse LPF`;
        $('#page-name').textContent = pages[view][page][0];
        $$('#switch button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === view));
        const count = { messagerie: unreadAll(), retours: view === 'employe' ? S.retours.filter(r => r.emp === ME && !r.read && !r.cancelled).length : 0, conges: view === 'admin' ? S.leaves.filter(l => l.status === 'wait').length : 0, equipe: S.pending.length };
        const badge = id => count[id] ? `<span class="count">${count[id]}</span>` : '';
        const on = id => id === page ? ' aria-current="page"' : '';
        $('#menu').innerHTML = list.filter(([, p]) => p[1]).map(([id, p]) => `<a href="#${view}/${id}"${on(id)}>${icon(p[1])}<span>${p[0]}</span>${badge(id)}</a>`).join('');
        const main = list.filter(([, p]) => p[3]);
        $('#tabs').innerHTML = `${main.map(([id, p]) => `<a href="#${view}/${id}"${on(id)}>${icon(p[1])}<span>${p[3]}</span></a>`).join('')}<button type="button" data-act="menu" aria-expanded="false" aria-controls="side">${icon('more')}<span>Plus</span></button>`;
        $('#who').innerHTML = `<span class="avatar">${esc(emp(ME).name[0])}</span><span><strong>${esc(emp(ME).name)}</strong><small>${view === 'admin' ? 'Administrateur' : 'Employé'} (démo)</small></span>`;
        const thread = $('#thread');
        if (thread) thread.scrollTop = thread.scrollHeight;
    }
    const setMenu = open => {
        document.body.classList.toggle('menu-open', open);
        $$('[aria-controls="side"]').forEach(b => b.setAttribute('aria-expanded', open));
        if (open) $('#switch button').focus();
    };
    addEventListener('hashchange', () => { setMenu(false); Object.assign(ui, { search: '', reply: '', draft: '' }); render(); scrollTo(0, 0); app.focus({ preventScroll: true }); });
    setInterval(() => {
        $$('[data-clock]').forEach(el => { const a = live().find(x => x.emp === el.dataset.clock); if (a) el.textContent = chrono(worked(a)); });
    }, 1000);
    // Une saisie en cours ne doit pas être perdue quand la page se redessine
    function keepFocus(fn) {
        const el = document.activeElement, sel = el?.id === 'msg' ? '#msg' : el?.matches?.('[data-search]') ? '[data-search]' : '';
        const pos = sel && el.selectionStart;
        fn();
        const next = sel && $(sel, app);
        if (next) { next.focus({ preventScroll: true }); next.setSelectionRange(pos, pos); }
    }
    app.addEventListener('input', e => {
        const t = e.target;
        if (t.matches('[data-search]')) { ui.search = t.value; keepFocus(render); }
        else if (t.id === 'msg') ui.draft = t.value;
        else if (t.matches('[data-fiche]')) ui.fiche[t.name] = t.value;
        else if (t.matches('[data-litre]')) { const f = t.form, l = +f.litres.value, p = +f.price.value; $('#per-litre').textContent = l && p ? `Soit ${num(p / l, 3)} € par litre.` : ''; }
    });

    // --- PHOTOS --- réduites, gardées dans le navigateur
    const readPhoto = file => new Promise((ok, no) => {
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, 480 / Math.max(img.width, img.height)), c = document.createElement('canvas');
            c.width = Math.max(1, img.width * k); c.height = Math.max(1, img.height * k);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            URL.revokeObjectURL(img.src);
            ok(c.toDataURL('image/jpeg', 0.6));
        };
        img.onerror = no;
        img.src = URL.createObjectURL(file);
    });
    app.addEventListener('change', async e => {
        const t = e.target;
        if (t.dataset.photo && t.files[0]) {
            const form = t.form && [...new FormData(t.form)].filter(([, v]) => typeof v === 'string');
            try {
                const src = await readPhoto(t.files[0]);
                if (t.dataset.photo === 'fiche') ui.fiche.photos.push(src); else ui.ticket = src;
                render();
                form?.forEach(([k, v]) => { const f = $(`form [name="${k}"]`, app); if (f) f.value = v; });
                toast('Photo ajoutée');
            } catch { toast('Cette photo ne peut pas être lue.'); }
        } else if (t.matches('[data-leave]') && t.value) { ui.leave = mins(t.value); render(); }
    });

    // --- FORMULAIRES ---
    function siteForm(s) {
        modal(s ? 'Modifier le chantier' : 'Ajouter un nouveau chantier', `${input('Nom du chantier', 'name', 'required maxlength="60"', s?.name)}<div class="cols">${select('Type de lieu', 'type', Object.keys(NEEDS).map(t => [t, t]), s?.type)}${input('Personnes à envoyer', 'team', 'type="number" min="1" max="5" required', s?.team ?? 2)}</div>
            ${select('Fiche de contrôle', 'model', [...(s ? [] : [['?', 'À choisir']]), ...Object.entries(MODELS).map(([k, v]) => [k, `${k}, ${v[0]}`]), ['', 'Pas de fiche']], s ? s.model : '?')}
            ${input('Adresse', 'addr', '', s?.addr)}${input('Codes et accès (séparés par des virgules)', 'codes', '', s?.codes.join(', '))}<label class="field"><span>Informations supplémentaires</span><textarea name="info" rows="3">${esc(s?.info)}</textarea></label><label class="check"><input type="checkbox" name="vat"${s?.vat ? ' checked' : ''}>Assujetti à la TVA</label>`, 'Enregistrer', f => {
            const name = f.get('name').trim();
            if (!name) return 'Indiquez un nom.';
            if (f.get('model') === '?') return 'Choisissez une fiche de contrôle, ou « Pas de fiche ».';
            const data = { name, type: f.get('type'), team: +f.get('team'), model: f.get('model'), addr: f.get('addr').trim(), info: f.get('info').trim(), vat: !!f.get('vat'), codes: f.get('codes').split(',').map(c => c.trim()).filter(Boolean) };
            if (s) Object.assign(s, data); else S.sites.push({ id: uid(), archived: false, x: Math.round(Math.random() * 16) - 8, y: Math.round(Math.random() * 16) - 8, ...data });
            commit('Chantier enregistré');
        });
    }
    // Trajet automatique : depuis le chantier précédent du jour, sinon depuis le dépôt
    function autoTrip(siteId, start, skip) {
        const prev = S.logs.filter(g => g.emp === ME && g.id !== skip && logDate(g) === iso(new Date(start)) && g.start < start).sort((a, b) => b.start - a.start)[0];
        const d = roadKm(prev ? site(prev.site) : DEPOT, site(siteId));
        return { km: d, trip: roadMin(d) };
    }
    function logForm(g, plan) {
        modal(g ? 'Modifier le pointage' : 'Ajouter un pointage', `${select('Chantier', 'site', siteOptions(g?.site), g?.site || plan?.site)}${input('Date', 'date', `type="date" required min="${plus(today(), -7)}" max="${today()}"`, g ? logDate(g) : plan?.date || today())}
            <div class="cols">${input('Début', 'start', 'type="time" required', g ? hhmm(g.start) : plan?.time || '08:00')}${input('Fin', 'end', 'type="time" required', g ? hhmm(g.end) : plan ? fromMin(mins(plan.time) + plan.h * 60) : '12:00')}${input('Pause (min)', 'pause', 'type="number" min="0"', Math.round(g?.pause ?? 0))}</div>
            <p class="soft sm">Les kilomètres sont calculés automatiquement.</p>${mates(g?.mates || plan?.emps, ME)}`, 'Enregistrer', f => {
            const start = new Date(`${f.get('date')}T${f.get('start')}`).getTime();
            let end = new Date(`${f.get('date')}T${f.get('end')}`).getTime();
            // Un pointage existant qui passe minuit garde sa fin le lendemain
            if (g && iso(new Date(g.end)) > logDate(g) && end <= start) end = new Date(`${plus(f.get('date'), 1)}T${f.get('end')}`).getTime();
            if (end <= start) return "L'heure de fin doit être après l'heure de début.";
            if (+f.get('pause') * 60000 >= end - start) return 'La pause est plus longue que le pointage.';
            const data = { emp: ME, site: f.get('site'), start, end, pause: +f.get('pause'), mates: f.getAll('mates'), ...autoTrip(f.get('site'), start, g?.id) };
            if (g) Object.assign(g, data); else S.logs.push({ id: uid(), ...data });
            ui.week = monday(f.get('date'));
            commit('Pointage enregistré');
        });
    }
    // Un collègue fictif répond après quelques secondes
    const ANSWERS = ["D'accord, merci !", 'Bien reçu.', "Je regarde ça et je te dis.", 'Parfait, à demain !', "Pas de souci, je m'en occupe.", 'Je suis encore sur le chantier, je te réponds après.'];
    function answer(c) {
        const others = c.members.filter(m => m !== ME && emp(m).active);
        if (!others.length) return;
        const who = others[Math.floor(Math.random() * others.length)];
        const refresh = () => { save(); const [, page] = route(); if (['messagerie', 'planning'].includes(page) && !$('dialog')) keepFocus(render); };
        setTimeout(() => { c.vu = others; c.typing = who; refresh(); }, 1200);
        setTimeout(() => {
            delete c.typing;
            if (!c.blocked && S.chats.includes(c)) c.msgs.push({ id: uid(), from: who, text: ANSWERS[Math.floor(Math.random() * ANSWERS.length)], at: Date.now(), react: {} });
            refresh();
        }, 3200);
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
            S.emps.push({ id: uid(), name, hours: +f.get('hours'), active: true, driver: false, skills: {}, like: [] });
            commit(`${name} a rejoint l'équipe`);
        },
        fiche() {
            const f = ui.fiche, list = MODELS[f.model][1];
            const missing = list.findIndex((_, i) => !f.answers[i + 1]) + 1;
            if (missing) {
                ui.tried = true;
                render();
                $(`#pt-${missing}`).scrollIntoView({ block: 'center' });
                toast('Il reste des points à cocher.');
                return;
            }
            S.fiches.push({ id: uid(), ...f, obs: f.obs.trim(), lost: f.lost.trim(), damage: f.damage.trim(), emp: ME, date: iso(new Date(S.active.start)), time: hhmm(Date.now()) });
            ui.fiche = {};
            save();
            location.hash = 'employe/planning';
            toast('Fiche validée. Vous pouvez arrêter votre pointage.');
        },
        chat(f) {
            const text = f.get('text').trim(), c = S.chats.find(x => x.id === route()[2]);
            if (!text) return 'Écrivez un message.';
            c.msgs.push({ id: uid(), from: ME, text, at: Date.now(), re: ui.reply, react: {} });
            c.seen = Date.now();
            delete c.vu;
            ui.reply = ui.draft = '';
            commit();
            $('#msg').focus({ preventScroll: true });
            answer(c);
        },
        reply(f, form) {
            const text = f.get('text').trim();
            if (!text) return "Écrivez votre version avant de l'envoyer.";
            S.retours.find(r => r.id === form.dataset.id).reply = text;
            commit('Votre version a été envoyée');
        },
        fuel(f) {
            S.fuel.push({ id: uid(), emp: ME, date: f.get('date'), plate: f.get('plate'), litres: +f.get('litres'), price: +f.get('price'), photo: ui.ticket || '' });
            ui.ticket = '';
            commit('Plein enregistré');
        }
    };
    app.addEventListener('submit', e => {
        e.preventDefault();
        const box = $('.error', e.target);
        const error = forms[e.target.dataset.form](new FormData(e.target), e.target);
        box.hidden = !error;
        box.textContent = error || '';
    });

    // --- PLANIFICATION ---
    function assign(plan, ids) {
        const away = ids.filter(id => onLeave(id, plan.date));
        const added = ids.filter(id => !away.includes(id) && !plan.emps.includes(id));
        plan.emps.push(...added);
        ui.picked.clear();
        S.dirty = true;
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
        S.dirty = true;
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
    const chat = d => S.chats.find(c => c.id === d.id);
    const again = (d, sel) => { render(); $(sel)?.focus({ preventScroll: true }); };
    const choose = key => d => { ui[key] = d.v; again(d, `[data-act="${key}"][data-v="${d.v}"]`); };
    const toggle = (list, id) => list.includes(id) ? list.filter(x => x !== id) : [...list, id];
    const skillFields = e => `${select('Permis de conduire', 'driver', [['1', "Conduit la voiture de l'équipe"], ['', 'Ne conduit pas']], e.driver ? '1' : '')}<div class="cols">${Object.entries(SKILLS).map(([k, n]) => select(n, k, [['', 'Non noté'], ...[1, 2, 3, 4, 5].map(v => [String(v), String(v)])], String(e.skills[k] || ''))).join('')}</div>`;
    const actions = {
        menu: () => setMenu(!document.body.classList.contains('menu-open')),
        switch: d => { location.hash = d.v === 'admin' ? 'admin/tableau' : 'employe/planning'; },
        reset: () => confirmBox('Réinitialiser la démo ?', 'Toutes vos modifications seront effacées.', 'Réinitialiser', () => { S = seed(); old = history(S.base); ui = newUi(); commit('Démo réinitialisée'); }),
        week: d => { ui.week = plus(ui.week, +d.n); again(d, `[data-act="week"][data-n="${d.n}"]`); },
        month: d => { const x = day(`${ui.month}-01`); x.setMonth(x.getMonth() + +d.n); ui.month = iso(x).slice(0, 7); again(d, `[data-act="month"][data-n="${d.n}"]`); },
        sort: choose('sort'), filter: choose('filter'), unit: choose('unit'),
        theme: d => { S.theme = d.id; commit(); $(`[data-act="theme"][data-id="${d.id}"]`).focus({ preventScroll: true }); },
        mode: d => { S.mode = d.v; if (OWN.includes(S.theme)) S.theme = 'indigo'; commit(); $(`[data-act="mode"][data-v="${d.v}"]`).focus({ preventScroll: true }); },
        secret: () => { S.secret = !S.secret; commit(S.secret ? 'Mode confidentiel activé' : 'Mode confidentiel désactivé'); },

        // Pointage
        start: () => {
            if (!openSites().length) return toast("Ajoutez d'abord un chantier dans la vue admin.");
            const mine = S.plans.filter(p => p.emps.includes(ME));
            const planned = mine.filter(p => p.date === today()).sort((a, b) => a.time.localeCompare(b.time)).find(p => !S.logs.some(g => g.emp === ME && g.site === p.site && logDate(g) === today()));
            // Les chantiers du jour d'abord, puis ceux de la semaine, puis les autres
            const rank = s => mine.some(p => p.site === s.id && p.date === today()) ? 0 : mine.some(p => p.site === s.id && p.date >= monday(today()) && p.date <= plus(monday(today()), 6)) ? 1 : 2;
            const list = openSites().sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name)).map(s => [s.id, `${s.name}${rank(s) === 0 ? " (aujourd'hui)" : ''}`]);
            modal('Démarrer un pointage', `${select('Chantier', 'site', list, planned?.site)}${mates(planned?.emps, ME)}<p class="soft sm">Les kilomètres et le temps de route sont calculés automatiquement.</p>`, 'Démarrer', f => {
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
        takeover: () => { S.active.takeover = true; save(); location.hash = 'employe/fiche'; },
        stop: () => {
            const f = ficheState();
            if (f && !f.done && f.duty === ME) return modal('Fiche de contrôle à remplir', "<p>C'est votre tour de remplir la fiche de ce chantier. Validez-la avant d'arrêter le pointage.</p>", 'Remplir la fiche', () => { location.hash = 'employe/fiche'; }, 'Plus tard');
            modal('Finaliser le pointage', `<p>Temps travaillé : <strong>${dur(Math.floor(worked(S.active) / 60000))}</strong></p><label class="field mt"><span>Note (facultatif)</span><textarea name="note" rows="3" maxlength="300" placeholder="Ex. matériel manquant"></textarea></label>`, 'Arrêter et enregistrer', f => {
                const a = S.active, end = Date.now(), paused = a.paused + (a.pausedAt ? end - a.pausedAt : 0);
                S.logs.push({ id: uid(), emp: ME, site: a.site, start: a.start, end, pause: paused / 60000, mates: a.mates, note: f.get('note').trim(), ...autoTrip(a.site, a.start) });
                S.active = null;
                commit('Pointage enregistré dans votre historique');
            });
        },
        // Aperçu de la notification et du widget : les boutons agissent vraiment sur le pointage
        notif: () => {
            const d = modal('Notification et widget Android', '<p class="soft sm">Le pointage se commande sans ouvrir l\'application.</p><div id="notif"></div>', '', null, 'Fermer');
            const draw = () => {
                const a = S.active, btns = `<button type="button" class="btn small ghost" data-w="pause">${a.pausedAt ? 'Reprendre' : 'Pause'}</button><button type="button" class="btn small ghost" data-w="stop">Terminer</button>`;
                $('#notif').innerHTML = `<div class="android"><p class="sm"><b>Pointeuse LPF</b>, maintenant</p><strong>${esc(site(a.site).name)}</strong><p class="sm">${a.pausedAt ? 'En pause' : 'Pointage en cours'}, <span class="num" data-clock="${ME}">${chrono(worked(a))}</span></p><div class="row">${btns}</div></div>
                    <div class="android widget"><span class="num clock" data-clock="${ME}">${chrono(worked(a))}</span><span class="sm">${esc(site(a.site).name)}</span><div class="row center-row">${btns}</div></div>`;
            };
            draw();
            d.addEventListener('click', e => { const w = e.target.closest('[data-w]')?.dataset.w; if (w === 'pause') { actions.pause(); draw(); } if (w === 'stop') { d.close(); actions.stop(); } });
        },
        missed: d => logForm(null, S.plans.find(p => p.id === d.id)),
        dismiss: d => { S.dismissed.push(d.id); commit('Suggestion ignorée'); },

        // Fiches de contrôle
        'fiche-set': d => { const a = ui.fiche.answers; if (a[d.n] === d.v) delete a[d.n]; else a[d.n] = d.v; again(d, `[data-act="fiche-set"][data-n="${d.n}"][data-v="${d.v}"]`); },
        'fiche-all': () => { MODELS[ui.fiche.model][1].forEach((_, i) => { ui.fiche.answers[i + 1] ||= 'F'; }); render(); },
        'photo-del': d => { ui.fiche.photos.splice(+d.n, 1); render(); },
        'fiche-pdf': () => printDoc(`<h2>Fiche de contrôle (démo)</h2><p>${esc($('h1', app).textContent)}</p>${$('#fiche-doc').innerHTML}`),
        classify: d => { site(d.id).model = d.v; save(); again(d, `[data-act="classify"][data-id="${d.id}"][data-v="${d.v}"]`); toast(d.v ? `Fiche ${d.v} choisie` : 'Fiche retirée'); },
        suggest: () => { const l = openSites().filter(s => !s.model && SUGGEST[s.type]); modal('Appliquer ces fiches ?', `<ul>${l.map(s => `<li>${esc(s.name)} : ${SUGGEST[s.type]}</li>`).join('')}</ul>`, 'Appliquer', () => { l.forEach(s => { s.model = SUGGEST[s.type]; }); commit(`${plural(l.length, 'chantier')} classé${l.length > 1 ? 's' : ''}`); }); },

        // Tournée
        'tour-day': d => { ui.tourDay = d.v; ui.order = null; again(d, `[data-act="tour-day"][data-v="${d.v}"]`); },
        'tour-move': d => { const plans = myPlans(ui.tourDay), o = ui.order || bestOrder(plans).map(p => p.id), i = +d.i, j = i + +d.n; [o[i], o[j]] = [o[j], o[i]]; ui.order = o; again(d, `[data-act="tour-move"][data-i="${j}"][data-n="${d.n}"]:not(:disabled)`); },
        'tour-best': () => { ui.order = null; render(); },

        // Messagerie
        'chat-new': () => modal('Nouvelle discussion', `<p class="soft sm">Une personne : discussion privée. Plusieurs : un groupe.</p>${mates([], ME)}${input('Nom du groupe', 'name', 'maxlength="40" placeholder="Pour un groupe"')}`, 'Créer', f => {
            const who = f.getAll('mates');
            if (!who.length) return 'Choisissez au moins une personne.';
            let c = who.length === 1 && S.chats.find(x => !x.group && x.members.includes(who[0]));
            if (!c) { c = { id: uid(), group: who.length > 1, name: f.get('name').trim() || who.map(first).join(', '), members: [ME, ...who], pin: false, seen: Date.now(), msgs: [] }; S.chats.push(c); }
            save();
            location.hash = `employe/messagerie/${c.id}`;
        }),
        'chat-pin': d => { chat(d).pin = !chat(d).pin; commit(chat(d).pin ? 'Discussion épinglée' : 'Discussion désépinglée'); },
        'chat-mute': d => { chat(d).muted = !chat(d).muted; commit(chat(d).muted ? 'Discussion en sourdine' : 'Notifications réactivées'); },
        'chat-block': d => { chat(d).blocked = !chat(d).blocked; commit(chat(d).blocked ? 'Personne bloquée' : 'Personne débloquée'); },
        'reply-cancel': () => { ui.reply = ''; render(); },
        msg: d => {
            const c = S.chats.find(x => x.id === route()[2]), m = c.msgs.find(x => x.id === d.id);
            const box = modal('Message', `<blockquote>${esc(m.text)}</blockquote><div class="row mt">${['👍', '❤️', '😂', '🙏', '✅'].map(r => `<button type="button" class="btn ghost" data-r="${r}" aria-pressed="${(m.react[r] || []).includes(ME)}">${r}</button>`).join('')}</div><div class="row mt"><button type="button" class="btn small" data-r="re">Répondre</button>${m.from === ME ? '<button type="button" class="btn danger small" data-r="del">Supprimer</button>' : ''}</div>`, '', null, 'Fermer');
            box.addEventListener('click', e => {
                const r = e.target.closest('[data-r]')?.dataset.r;
                if (!r) return;
                box.close();
                if (r === 're') { ui.reply = m.id; render(); $('#msg')?.focus(); return; }
                if (r === 'del') c.msgs = c.msgs.filter(x => x !== m); else m.react[r] = toggle(m.react[r] || [], ME);
                commit();
            });
        },

        // Profil, retours, carburant, rétrospective
        driver: d => { emp(ME).driver = !!d.v; commit('Profil enregistré'); },
        skill: d => { emp(ME).skills[d.k] = +d.v; save(); again(d, `[data-act="skill"][data-k="${d.k}"][data-v="${d.v}"]`); },
        like: d => { emp(ME).like = toggle(emp(ME).like, d.id); save(); again(d, `[data-act="like"][data-id="${d.id}"]`); },
        'retour-open': d => { ui.open = d.id; render(); },
        'retour-read': d => { S.retours.find(r => r.id === d.id).read = Date.now(); ui.open = d.id; commit("C'est noté"); },
        'retour-cancel': d => { const r = S.retours.find(x => x.id === d.id); r.cancelled = !r.cancelled; commit(r.cancelled ? 'Retour annulé' : 'Retour rétabli'); },
        'retour-new': () => modal('Nouveau retour client', `${select('Employé', 'emp', staff().map(e => [e.id, e.name]))}<div class="cols">${select('Chantier', 'site', siteOptions())}${input('Date du passage', 'date', `type="date" required max="${today()}"`, plus(today(), -1))}</div><div class="cols">${select('Niveau', 'level', Object.entries(LEVELS).map(([k, v]) => [k, v[0]]), '2')}${select('Ce qui n\'allait pas', 'reason', REASONS.map(r => [r, r]))}</div>
            <label class="field"><span>Message du client</span><textarea name="client" rows="3" maxlength="600" required></textarea></label>${input('Votre mot (facultatif)', 'admin', 'maxlength="200"')}`, 'Transmettre', f => {
            if (!f.get('client').trim()) return 'Collez le message du client.';
            S.retours.unshift({ id: uid(), emp: f.get('emp'), site: f.get('site'), date: f.get('date'), level: +f.get('level'), reasons: [f.get('reason')], client: f.get('client').trim(), admin: f.get('admin').trim(), read: null, reply: '' });
            commit('Retour transmis');
        }),
        'fuel-del': d => confirmBox('Supprimer ce plein ?', 'Il sera aussi retiré du rapport trajets.', 'Supprimer', () => { S.fuel = S.fuel.filter(f => f.id !== d.id); commit('Plein supprimé'); }),
        story: () => story(route()[0] === 'admin' ? staff().map(e => e.id) : [ME]),

        // Historique et rapports
        'log-new': () => logForm(),
        'log-edit': d => logForm(S.logs.find(g => g.id === d.id)),
        'log-del': d => confirmBox('Supprimer ce pointage ?', 'Les heures seront retirées des rapports.', 'Supprimer', () => { S.logs = S.logs.filter(g => g.id !== d.id); commit('Pointage supprimé'); }),
        'history-pdf': () => {
            const logs = allLogs().filter(g => g.emp === ME && inWeek(logDate(g))).sort((a, b) => a.start - b.start);
            if (!logs.length) return toast('Aucun pointage à exporter cette semaine.');
            printDoc(`<h2>Historique de ${esc(emp(ME).name)}</h2><p>Semaine du ${shortDay(ui.week)} (données fictives)</p><table><tr><th>Date</th><th>Chantier</th><th>Horaire</th><th class="r">Heures</th></tr>${logs.map(g => `<tr><td>${shortDay(logDate(g))}</td><td>${esc(site(g.site).name)}</td><td>${hhmm(g.start)} - ${hhmm(g.end)}</td><td class="r">${dur(net(g))}</td></tr>`).join('')}<tr><th colspan="3">Total</th><th class="r">${dur(sum(logs, net))}</th></tr></table>`);
        },
        'report-pdf': () => printDoc(`<h2>${pages.admin[route()[1]][0]}</h2><p>Semaine du ${shortDay(ui.week)} (données fictives)</p>${$('#report').innerHTML}`),
        'hours-pdf': d => printDoc(`<h2>Heures : ${esc(site(d.id).name)}</h2><p>${monthLabel(ui.month)} (données fictives)</p>${$('#report').innerHTML}`),
        'hours-csv': d => {
            const cell = v => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
            const rows = allLogs().filter(g => g.site === d.id && logDate(g).startsWith(ui.month)).sort((a, b) => a.start - b.start).map(g => [shortDay(logDate(g)), emp(g.emp).name, hhmm(g.start), hhmm(g.end), num(net(g) / 60, 2)]);
            download(`heures-${ui.month}.csv`, [['Date', 'Employé', 'Début', 'Fin', 'Heures'], ...rows].map(r => r.map(cell).join(';')).join('\r\n'));
            toast('Fichier CSV téléchargé');
        },
        gap: d => modal('Compenser un écart', `<p>${esc(site(d.id).name)}</p>${input('Minutes à ajouter', 'min', 'type="number" min="1" max="6000" required', d.n)}`, 'Valider', f => { S.fix.push({ site: d.id, week: ui.week, min: +f.get('min') }); commit('Écart compensé'); }),

        // Chantiers et équipe
        'site-info': d => {
            const s = site(d.id), admin = route()[0] === 'admin';
            modal(s.name, `<p class="label">Adresse</p><p>${esc(s.addr) || 'Non spécifiée'}</p><p class="label mt">Codes et accès</p><p>${s.codes.map(esc).join('<br>') || 'Non spécifié'}</p><p class="label mt">Infos supplémentaires</p><p>${esc(s.info) || 'Aucune'}</p><p class="label mt">Fiche de contrôle</p><p>${s.model ? `${s.model}, ${MODELS[s.model][0]}` : 'Aucune'}</p>${admin ? '' : '<div class="row mt"><button type="button" class="btn ghost small" data-act="fake" data-v="l\'itinéraire dans Waze ou Google Maps">Itinéraire</button><button type="button" class="btn ghost small" data-act="fake" data-v="un e-mail déjà adressé au client">Écrire au client</button></div>'}`, admin ? 'Modifier' : '', () => { setTimeout(() => siteForm(s)); }, 'Fermer');
        },
        fake: d => { $('dialog')?.close(); toast(`Dans l'application réelle, ce bouton ouvre ${d.v}.`); },
        'site-new': () => siteForm(),
        archive: d => { const s = site(d.id); s.archived = !s.archived; commit(s.archived ? 'Chantier archivé' : 'Chantier réactivé'); },
        contract: d => modal(`Contrat de ${emp(d.id).name}`, input('Heures par semaine', 'hours', 'type="number" min="1" max="50" required', emp(d.id).hours), 'Enregistrer', f => { emp(d.id).hours = +f.get('hours'); commit('Contrat enregistré'); }),
        'profile-edit': d => { const e = emp(d.id); modal(`Permis et notes de ${e.name}`, skillFields(e), 'Enregistrer', f => { e.driver = !!f.get('driver'); e.skills = Object.fromEntries(Object.keys(SKILLS).filter(k => f.get(k)).map(k => [k, +f.get(k)])); commit('Profil enregistré'); }); },
        approve: d => { const p = S.pending.find(x => x.id === d.id); S.pending = S.pending.filter(x => x !== p); S.emps.push({ id: uid(), name: p.name, hours: 38, active: true, driver: false, skills: {}, like: [] }); commit(`${p.name} peut se connecter`); },
        reject: d => { S.pending = S.pending.filter(x => x.id !== d.id); commit('Compte refusé'); },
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
            S.others = S.others.filter(o => o.emp !== d.id);
            commit('Employé retiré');
        }),

        // Planification
        auto: () => proposal(),
        publish: () => { S.published = Date.now(); S.dirty = false; commit("Planning publié. Dans l'application réelle, l'équipe reçoit une notification."); },
        'plan-pdf': () => printDoc(`<h2>Planning du ${shortDay(ui.week)} au ${shortDay(plus(ui.week, 6))}</h2><p>Données fictives</p><table><tr><th>Jour</th><th>Heure</th><th>Chantier</th><th>Équipe</th></tr>${S.plans.filter(p => inWeek(p.date)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map(p => `<tr><td>${fmtDay(p.date, { weekday: 'long', day: 'numeric' })}</td><td>${p.time}</td><td>${esc(site(p.site).name)}</td><td>${esc(names(p.emps))}</td></tr>`).join('')}</table>`),
        assign: d => assign(S.plans.find(p => p.id === d.id), [...ui.picked]),
        unassign: d => { const p = S.plans.find(x => x.id === d.id); p.emps = p.emps.filter(x => x !== d.emp); S.dirty = true; commit('Équipe mise à jour'); },
        'plan-del': d => confirmBox('Retirer ce chantier du planning ?', 'Le chantier lui-même est conservé.', 'Retirer', () => { S.plans = S.plans.filter(p => p.id !== d.id); S.dirty = true; commit('Planning mis à jour'); }),
        // Même bouton des deux côtés : l'employé ajoute un chantier reçu sur papier, à son nom
        'plan-new': d => {
            if (!openSites().length) return toast("Ajoutez d'abord un chantier.");
            const admin = route()[0] === 'admin';
            modal(`Ajouter au ${fmtDay(d.date)}`, `${select('Chantier', 'site', siteOptions())}<div class="cols">${input('Heure', 'time', 'type="time" required', '08:00')}${input('Durée (heures)', 'h', 'type="number" min="0.5" max="12" step="0.5" required', 3.5)}</div>`, 'Ajouter', f => {
                const emps = (admin ? [...ui.picked] : [ME]).filter(id => !onLeave(id, d.date));
                S.plans.push({ id: uid(), date: d.date, site: f.get('site'), time: f.get('time'), h: +f.get('h'), emps });
                if (admin) { ui.picked.clear(); S.dirty = true; }
                commit('Chantier ajouté au planning');
            });
        }
    };
    document.addEventListener('click', e => {
        const btn = e.target.closest('[data-act]');
        if (btn) actions[btn.dataset.act](btn.dataset);
        else if (e.target.closest('#menu a, .backdrop')) setMenu(false);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('menu-open')) { setMenu(false); $('#tabs button').focus(); } });
    render();
})();
