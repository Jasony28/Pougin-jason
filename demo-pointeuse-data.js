/* Démo de la Pointeuse LPF : données fictives et listes (chargé avant demo-pointeuse.js). */
window.DEMO = (() => {
    const pad = n => String(n).padStart(2, '0');
    const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const day = s => new Date(`${s}T00:00`);
    const plus = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
    const monday = s => plus(s, -((day(s).getDay() + 6) % 7));
    const today = () => iso(new Date());

    const ME = 'e1';
    const SKILLS = { lits: 'Lits et linge', sdb: 'Salles de bain', cuisine: 'Cuisine', sols: 'Sols', poussiere: 'Poussière', vitres: 'Vitres', repassage: 'Repassage', gros: 'Gros nettoyage' };
    const NEEDS = { 'Gîte': { lits: 3, sdb: 3, cuisine: 2, sols: 2, poussiere: 1 }, 'Maison': { lits: 1, sdb: 2, cuisine: 2, sols: 2, poussiere: 2, vitres: 1 }, 'Bureau': { sols: 3, poussiere: 3, sdb: 1, vitres: 1 }, 'Commerce': { sols: 3, vitres: 3 }, 'Espaces communs': { sols: 3, poussiere: 2, vitres: 1 }, 'Fin de chantier': { gros: 3, sols: 2, vitres: 2, poussiere: 2 } };
    const LEVELS = { 1: ['À noter', 'ok'], 2: ['À corriger', 'wait'], 3: ['Important', 'no'] };
    const REASONS = ['Poussière oubliée', 'Traces sur les vitres', 'Sols à refaire', 'Lits ou linge', 'Retard', 'Consignes du client', 'Autre'];

    // Fiches de contrôle : un modèle par type de lieu
    const COMMON = ['Entrées et accès', 'Circulations et escaliers', 'Sols', 'Surfaces et mobilier', 'Points de contact', 'Vitres et cloisons', 'Vestiaires', 'Salle de pause', 'Sanitaires', 'Consommables', 'Poubelles et tri', 'Odeurs et aération', 'Produits et matériel', 'Mobilier et fermeture', 'Contrôle final'];
    const MODELS = {
        A1: ['Autres locaux professionnels', COMMON],
        A2: ['Espaces communs', COMMON],
        B1: ['Bureaux', ['Entrée et accueil', 'Sols durs', 'Sols textiles', 'Bureaux et plans de travail', 'Écrans et matériel', 'Points de contact', 'Chaises et fauteuils', 'Tables de réunion', 'Étagères et rebords', 'Vitres et cloisons', 'Poubelles et tri', 'Sanitaires', 'Salle de pause', 'Finition et signalement']],
        G1: ['Gîtes et locations', ['Entrée et accès', 'Sols', 'Chambres et lits', 'Linge', 'Cuisine', 'Électroménager', 'Vaisselle et ustensiles', 'Salle de bain', 'WC', 'Surfaces et mobilier', 'Vitres et miroirs', 'Consommables', 'Poubelles et tri', 'Extérieur et terrasse', 'Contrôle final et fermeture']],
        M1: ['Maisons et appartements', ['Entrée et accès', 'Sols', 'Séjour et salle à manger', 'Poussières', 'Chambres', 'Linge et repassage', 'Cuisine', 'Électroménager', 'Salle de bain', 'WC', 'Points de contact', 'Vitres et miroirs', 'Poubelles et tri', 'Objets fragiles', 'Contrôle final et fermeture']],
        C1: ['Fin de chantier', ['État des lieux', 'Déchets et gravats', 'Poussière fine', 'Traces de chantier', 'Vitres', 'Châssis et rebords', 'Portes et plinthes', 'Prises et interrupteurs', 'Radiateurs et aérations', 'Placards et rangements', 'Cuisine', 'Sanitaires', 'Escaliers et rampes', 'Sols', 'Contrôle final']]
    };
    // Modèle proposé d'après le type de lieu (rien n'est appliqué sans l'accord de l'admin)
    const SUGGEST = { 'Gîte': 'G1', 'Maison': 'M1', 'Bureau': 'B1', 'Espaces communs': 'A2', 'Commerce': 'A1', 'Fin de chantier': 'C1' };

    const THEMES = {
        'Couleurs': { indigo: 'Indigo', ocean: 'Océan', emeraude: 'Émeraude', violet: 'Violet', prune: 'Prune', rubis: 'Rubis', ambre: 'Ambre', sombre: 'Sombre' },
        'Ambiances': { cyber: 'Cyber', nuit: 'Nuit étoilée', arcade: 'Arcade 8-bit', carnet: 'Carnet', aurore: 'Aurore boréale', sakura: 'Sakura', noel: 'Esprit de Noël', rgb: 'Super RGB' }
    };

    const NEWS = [
        ['v4.22', ['Deux nouvelles fiches de contrôle : maisons et fin de chantier.', 'Jusqu\'à 6 photos par fiche, objets oubliés et dégâts constatés.', 'Une alerte signale les chantiers sans fiche.']],
        ['v4.21', ['Pause, reprise et fin du pointage depuis la notification Android ou le widget.']],
        ['v4.19', ['Nouveau thème « Super RGB ».']],
        ['v4.18', ['Rétrospective : votre année de travail en story, puis en détail.']],
        ['v4.17', ['Fiches de contrôle remplies à tour de rôle, obligatoires avant de terminer.']],
        ['v4.9', ['Retours clients : lire le message, en prendre connaissance, donner sa version.']],
        ['v4.6', ['Messagerie : groupes, réponses, réactions, mentions et « Vu ».']],
        ['v4.0', ['« Proposer le planning » compose les équipes de la semaine.']]
    ];

    // --- TRAJETS --- (positions fictives en km autour du dépôt)
    const DEPOT = { name: 'Dépôt', x: 0, y: 0 };
    const roadKm = (a, b) => Math.round(Math.hypot(a.x - b.x, a.y - b.y) * 13) / 10;
    const roadMin = km => Math.round(km / 45 * 60);

    const SITES = [
        ['Villa des Tilleuls', 'Maison', 'Nettoyage complet, repassage le jeudi', 6, 4, 'M1', false],
        ['Bureaux Horizon', 'Bureau', 'Bureaux et sanitaires', -5, 7, 'B1', true],
        ['Boulangerie du Moulin', 'Commerce', 'Vitres et sol du magasin', 2, -3, '', true],
        ['Résidence Bellevue', 'Espaces communs', 'Entrée, escaliers et couloirs', -8, -2, 'A2', true],
        ['Gîte du Vieux Chêne', 'Gîte', 'Linge à changer à chaque départ', 11, -6, 'G1', false],
        ['Gîte des Myrtilles', 'Gîte', 'Terrasse et barbecue compris', 9, 8, '', false],
        ['Maison Lavande', 'Maison', 'Attention au chat', -3, -9, '', false]
    ].map(([name, type, info, x, y, model, vat], i) => ({ id: `s${i + 1}`, name, type, info, x, y, model, vat, team: 2, addr: `Rue de l'Exemple ${i * 7 + 3}, Ville-Démo`, codes: i === 1 ? ['Alarme : 0000 (fictif)'] : i > 3 && i < 6 ? ['Boîte à clés : 0000 (fictif)'] : [], archived: false }));

    const TEAMS = [[['08:00', 2.5], ['11:00', 2.5], ['14:00', 2.5]], [['08:00', 3.5], ['12:15', 3.5]], [['08:30', 3.5]]];
    // Semaine type w (0 = semaine de départ) : chantiers prévus et équipes
    function weekPlans(start, w, away) {
        const plans = [];
        const swap = ((w % 3) + 3) % 3 === 1; // les équipes tournent
        const teams = swap ? [['e1', 'e4'], ['e3', 'e2'], ['e5']] : [['e1', 'e2'], ['e3', 'e4'], ['e5']];
        for (let d = 0; d < 5; d++) TEAMS.forEach((slots, t) => slots.forEach(([time, h], i) => {
            const date = plus(start, w * 7 + d);
            const site = SITES[(d * 2 + t * 3 + i + w + 700) % 7].id;
            plans.push({ id: `p${w}_${d}${t}${i}`, date, site, time, h, need: teams[t].length, emps: teams[t].filter(e => !away(e, date)) });
        }));
        return plans;
    }
    function planLogs(p, n) {
        const s = SITES.find(x => x.id === p.site);
        const noise = (n * 37 + p.date.charCodeAt(9) * 11 + p.date.charCodeAt(6) * 5) % 23;
        const begin = new Date(`${p.date}T${p.time}`).getTime() + (noise % 8) * 60000;
        const km = roadKm(DEPOT, s) || 3;
        return p.emps.map((emp, i) => ({ id: `g${p.id}${i}`, emp, site: p.site, start: begin, end: begin + (p.h * 60 - 12 + noise) * 60000, pause: 0, km, trip: roadMin(km), mates: p.emps.filter(e => e !== emp) }));
    }
    // Un an d'anciens pointages, recalculés à chaque ouverture (jamais enregistrés)
    function history(base) {
        const logs = [];
        for (let w = -52; w < -2; w++) {
            const holiday = (e, date) => { const k = Math.floor((day(date) - day(plus(base, -364))) / 604800000); return k % 13 === Number(e[1]) || k === 29; };
            weekPlans(base, w, holiday).forEach((p, n) => { if ((n + w + 95) % 17) logs.push(...planLogs(p, n)); });
        }
        return logs;
    }

    function seed() {
        const base = monday(today()), now = Date.now();
        const sk = v => Object.fromEntries(Object.keys(SKILLS).map((k, i) => [k, +v[i]]));
        const emps = [['e1', 'Alex Exemple', 38, true, '', []], ['e2', 'Camille Fictive', 38, false, '45433325', ['e1', 'e4']], ['e3', 'Lucas Modèle', 38, true, '23354425', ['e5']], ['e4', 'Inès Démo', 30, false, '55542243', ['e2']], ['e5', 'Noah Test', 20, true, '33245513', ['e3', 'e1']]]
            .map(([id, name, hours, driver, skills, like], i) => ({ id, name, hours, driver, skills: skills ? sk(skills) : {}, like, phone: `0400 00 00 0${i + 1} (fictif)`, active: true }));
        const leaves = [
            { id: 'l1', emp: 'e3', from: plus(base, 10), to: plus(base, 11), reason: 'Vacances', status: 'ok' },
            { id: 'l2', emp: 'e4', from: plus(base, 14), to: plus(base, 14), reason: 'Rendez-vous médical', status: 'wait' }
        ];
        const away = (e, date) => leaves.some(l => l.status === 'ok' && l.emp === e && date >= l.from && date <= l.to);
        const plans = [], logs = [], fiches = [];
        for (let w = -2; w <= 1; w++) weekPlans(base, w, away).forEach((p, n) => {
            // La fin de la semaine prochaine reste à composer : à essayer avec « Proposer le planning »
            if (w === 1 && p.date >= plus(base, 9)) p.emps = [];
            if (w === 1 && p.need === 1 && away('e3', p.date)) return; // jour allégé pendant les congés de Lucas
            plans.push(p);
            if (p.date >= today()) return;
            logs.push(...planLogs(p, n));
            const s = SITES.find(x => x.id === p.site);
            const who = p.emps.filter(e => e !== ME)[0] || p.emps[0];
            if (s.model && !fiches.some(f => f.site === s.id && f.date === p.date)) {
                const answers = Object.fromEntries(MODELS[s.model][1].map((_, i) => [i + 1, 'F']));
                if (n === 4) answers[8] = 'R';
                fiches.push({ id: `f${p.id}`, site: s.id, date: p.date, model: s.model, emp: who, answers, obs: n === 4 ? 'N° 8 : robinet qui goutte, à signaler.' : '', lost: '', damage: '', photos: [], time: '10:20' });
            }
        });
        // Un pointage oublié, proposé sur l'accueil
        const missed = logs.filter(g => g.emp === ME).pop();
        const at = (d, t) => new Date(`${plus(today(), d)}T${t}`).getTime();
        const msg = (from, text, when, react = {}) => ({ id: `m${from}${when}`, from, text, at: when, react });
        const mine = logs.filter(g => g.emp === ME && g !== missed);
        const old = mine[Math.max(0, mine.length - 5)] || planLogs(plans[0], 0)[0];
        return {
            v: 4, made: now, base, emps, sites: SITES.map(s => ({ ...s, codes: [...s.codes] })), plans, logs: logs.filter(g => g !== missed), leaves, fiches,
            active: null,
            others: [{ emp: 'e2', site: 's2', start: now - 107 * 60000, paused: 0 }, { emp: 'e5', site: 's4', start: now - 52 * 60000, paused: 0, pausedAt: now - 9 * 60000 }],
            pending: [{ id: 'x1', name: 'Robin Essai' }],
            fuel: [{ id: 'u1', emp: ME, date: plus(today(), -6), plate: 'DEMO-001', litres: 41.2, price: 69.8 }, { id: 'u2', emp: 'e3', date: plus(today(), -3), plate: 'DEMO-002', litres: 36.5, price: 62.4 }],
            retours: [
                { id: 'r1', emp: ME, site: old.site, date: iso(new Date(old.start)), level: 2, reasons: ['Traces sur les vitres'], client: 'Bonjour, il restait des traces sur la baie vitrée du salon. Pouvez-vous y faire attention la prochaine fois ?', admin: 'Pense à finir les vitres avec un chiffon sec. Merci !', read: null, reply: '' },
                { id: 'r2', emp: 'e3', site: 's3', date: plus(today(), -9), level: 1, reasons: ['Autre'], client: 'Le panneau « ouvert » a été déplacé.', admin: 'Pour info.', read: at(-8, '09:12'), reply: "Je l'avais remis à sa place en partant." }
            ],
            chats: [
                { id: 'c1', name: "Toute l'équipe", group: true, members: ['e1', 'e2', 'e3', 'e4', 'e5'], pin: true, seen: at(-1, '18:00'), msgs: [msg('e3', 'Il reste des sacs poubelle au dépôt ?', at(-1, '16:10')), msg('e1', 'Oui, deux rouleaux sur l\'étagère.', at(-1, '16:22'), { '👍': ['e3'] }), msg('e2', '@Alex tu passes au dépôt demain matin ?', now - 38 * 60000)] },
                { id: 'c2', name: '', group: false, members: ['e1', 'e4'], pin: false, seen: now, msgs: [msg('e4', 'Merci pour ton aide hier !', at(-2, '17:45'), { '❤️': ['e1'] }), msg('e1', 'Avec plaisir', at(-2, '17:51'))] }
            ],
            fix: [], dismissed: [], published: at(-3, '17:30'), dirty: false, theme: 'indigo', mode: 'auto', secret: false, retroSeen: false
        };
    }
    return { pad, iso, day, plus, monday, today, ME, SKILLS, NEEDS, LEVELS, REASONS, MODELS, SUGGEST, THEMES, NEWS, DEPOT, roadKm, roadMin, history, seed };
})();
