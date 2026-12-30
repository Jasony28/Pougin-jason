// Grains de lumière : des dizaines de milliers de points simulés par la carte graphique (WebGL 2, sans bibliothèque).
// Le portrait est fait de ces grains. En défilant il éclate, puis les mêmes grains racontent
// la création d'un projet (section « méthode ») et dessinent chaque outil (section « compétences »).
// Ce fichier est piloté par scene.js, qui partage avec lui sa surface de dessin.
window.Grains = (gl, compile, refresh) => {
    const root = document.documentElement;
    const portal = document.querySelector('[data-portal]'), photo = portal?.querySelector('img');
    const film = document.querySelector('[data-film]'), stage = film?.querySelector('.film-stage'), view = film?.querySelector('.film-view');
    const acts = film ? [...film.querySelectorAll('.act')] : [];
    const board = document.querySelector('[data-grains="outils"]'), tools = board ? [...document.querySelectorAll('.skills-list li')] : [];
    if (!portal && !film && !board) return null;

    const N = innerWidth < 760 ? 22000 : (navigator.hardwareConcurrency || 4) > 4 ? 64000 : 42000;
    const STEP = 7919;                                                     // mélange l'ordre : on peut n'en dessiner qu'une partie
    const TAU = Math.PI * 2, rnd = Math.random;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
    const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));

    /* ==================== Programmes de la carte graphique ==================== */
    const COMMON = `
    const float D=3.2;
    float hash(int k){ uint h=uint(GRAIN*4+k)*747796405u+2891336453u; h=((h>>((h>>28u)+4u))^h)*277803737u; return float((h>>22u)^h)/4294967295.; }
    vec3 flow(vec3 p){ return vec3(sin(p.z)+cos(p.y),sin(p.x)+cos(p.z),sin(p.y)+cos(p.x)); }`;

    // Chaque grain est attiré par sa place dans la forme, avec un peu de vent et de désordre
    const SIM_VS = `#version 300 es
    #define GRAIN gl_VertexID
    precision highp float; precision highp int;
    in vec4 aPos,aVel,aFrom,aTo; out vec4 oPos,oVel;
    uniform mat4 uFrom,uTo; uniform float uMix,uDt,uTime,uPull,uWind,uSwirl,uSnap; uniform vec2 uShift,uDrag; uniform vec4 uPointer,uBurst; ${COMMON}
    void main(){
        float h=hash(0), h2=hash(1); vec3 r=vec3(h,h2,hash(2))*2.-1.;
        float s=aTo.w*.72+h*.28, t=clamp(uMix*1.75-s*.75,0.,1.); t=t*t*(3.-2.*t);
        vec3 goal=mix((uFrom*vec4(aFrom.xyz,1.)).xyz,(uTo*vec4(aTo.xyz,1.)).xyz,t);
        goal+=t*(1.-t)*4.*uSwirl*(flow(goal*2.2+uTime*.25)*.32+r*.3+vec3(0.,0.,.5*h2));
        vec3 p=aPos.xyz, v=aVel.xyz;
        if(uSnap>0.){ p=goal+normalize(r+1e-4)*(uSnap-1.)*(.25+h2); v=vec3(0.); }
        float k=uPull*(.5+h2);
        v+=((goal-p)*k-v*1.7*sqrt(k))*uDt;
        v+=(flow(p*2.6+vec3(uTime*.3,0.,h*2.))+flow(p*6.1-uTime*.4)*.5)*uWind*(.4+h)*uDt;
        vec2 q=p.xy*D/(D-p.z)-uPointer.xy; float d=exp(-dot(q,q)/(uPointer.z*uPointer.z));       // le pointeur écarte les grains
        v+=vec3(q/(length(q)+.05)*uPointer.w+vec2(-q.y,q.x)*uPointer.w*3.+uDrag*2.4,uPointer.w*(.3+r.z*.5))*d*(.4+h2)*uDt;
        if(uBurst.w>0.){ vec3 e=p-uBurst.xyz; v+=(normalize(e+r*.2)+r*.6)*uBurst.w*(.3+h*h*1.7); }
        p+=v*uDt; p.xy+=uShift*(D-p.z)/D;
        oPos=vec4(p,t); oVel=vec4(v,0.); gl_Position=vec4(0.);
    }`;
    const SIM_FS = `#version 300 es
    precision mediump float; out vec4 o; void main(){ o=vec4(0.); }`;

    // Même dessin pour les grains (points) et pour les traînées de lumière derrière les plus rapides (traits)
    const drawVS = trail => `#version 300 es
    ${trail ? '#define TRAIL' : ''}
    #define GRAIN ${trail ? 'gl_InstanceID' : 'gl_VertexID'}
    precision highp float; precision highp int;
    in vec4 aPos,aVel,aFrom,aTo; out vec4 vC; out float vGlow;
    uniform float uRatio,uPix,uTime,uDark,uAlpha,uRing,uHeat,uFire,uDim; uniform vec4 uLookFrom,uLookTo,uBall,uTouch; uniform vec2 uGrain; ${COMMON}
    void main(){
        float t=aPos.w, h=hash(3); vec4 look=mix(uLookFrom,uLookTo,t), c=mix(aFrom,aTo,t);         // look : taille, flou, face cachée, photo
        vec3 p=aPos.xyz; float speed=length(aVel.xyz), tail=1.;
        #ifdef TRAIL
        tail=float(1-(gl_VertexID&1))*clamp(speed*.55-.12,0.,1.)*.6; p-=aVel.xyz*.05*float(gl_VertexID&1);
        #endif
        float w=D-p.z;
        if(w<.12){ gl_Position=vec4(9.,9.,9.,1.); gl_PointSize=1.; return; }
        gl_Position=vec4(p.x*D/uRatio,p.y*D,clamp(-p.z/uRing*.24,-.98,.98)*w,w);
        float blur=min(look.y*abs(p.z),4.), size=mix(uPix*(.35+c.a*1.5)*look.x,uGrain.x,look.w)*D/w*(1.+blur);
        gl_PointSize=clamp(size,1.,uPix*26.);
        float a=mix(.92*uDim,1.,look.w)/((1.+blur)*(1.+blur*.7))*min(1.,size);
        a*=mix(1.,.07+.93*smoothstep(-.12,.4,(p.z-uBall.z)/uBall.w),look.z);
        a*=mix(.62+.38*sin(uTime*(1.+h*3.)+h*60.),1.,max(look.w,.35));
        vec3 rgb=c.rgb; float vivid=max(rgb.r,max(rgb.g,rgb.b))-min(rgb.r,min(rgb.g,rgb.b));
        vec3 ink=mix(vec3(.13,.15,.62),rgb*vec3(.72,.6,.8),smoothstep(.15,.6,vivid));               // thème clair : encre au lieu de lumière
        rgb=mix(mix(ink,rgb,uDark),rgb,look.w);
        rgb=mix(rgb,mix(vec3(.1,.62,.3),vec3(.45,1.,.62),uDark),min(speed*.3,.7)*uHeat*(1.-look.w));
        float fire=min(t*(1.-t)*5.,1.)*uFire*(.45+.55*h);                                          // front lumineux quand la photo se défait
        vec2 g=p.xy*D/w-uTouch.xy;
        float spark=exp(-dot(g,g)/(uTouch.z*uTouch.z))*uTouch.w*step(.8,hash(1))*(.5+.5*sin(uTime*(4.+h*5.)+h*60.));  // étincelles sous le pointeur
        fire=max(fire,spark); gl_PointSize*=1.+spark;
        rgb=mix(rgb,mix(vec3(.05,.55,.25),mix(vec3(.17,1.,.4),vec3(1.),h*h),uDark),fire*.85);
        vC=vec4(rgb,a*uAlpha*tail); vGlow=uDark*max(mix(1.,uGrain.y,look.w),fire);
    }`;
    const DRAW_FS = `#version 300 es
    precision mediump float; in vec4 vC; in float vGlow; out vec4 o;
    void main(){ float a=smoothstep(1.,.45,length(gl_PointCoord-.5)*2.)*vC.a; o=vec4(vC.rgb*a,a*(1.-vGlow)); }`;
    const TRAIL_FS = `#version 300 es
    precision mediump float; in vec4 vC; in float vGlow; out vec4 o; void main(){ o=vec4(vC.rgb*vC.a,vC.a*(1.-vGlow)); }`;

    const names = ['aPos', 'aVel', 'aFrom', 'aTo'];
    const sim = compile(SIM_VS, SIM_FS, names, ['oPos', 'oVel']), pen = compile(drawVS(false), DRAW_FS, names), brush = compile(drawVS(true), TRAIL_FS, names);

    /* ==================== Formes ==================== */
    // Une forme = pour chaque grain : x, y, z, ordre d'arrivée (0 à 1) + une couleur et une taille.
    const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
    const GREEN = hex('#2bf060'), MINT = hex('#9dffb8'), BLUE = hex('#5d6bff'), SKY = hex('#9fb0ff'), WHITE = hex('#f3f5ff'), CORAL = hex('#ff6a5c'), SUN = hex('#ffc24d'), DEEP = hex('#2b31b8');
    const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

    // Assemble des morceaux [poids, tirage(u) → [x, y, z], couleur ou fonction, taille, début, fin].
    // run(limite) travaille jusqu'à l'heure donnée et répond vrai quand tout est prêt : la page n'est jamais bloquée longtemps.
    const build = (parts, finish) => {
        const pos = new Float32Array(N * 4), col = new Uint8Array(N * 4), total = parts.reduce((s, p) => s + p[0], 0);
        let part = 0, i = 0, start = 0, sum = parts[0][0];
        const run = limit => {
            for (; part < parts.length; part++, start = i, sum += parts[part]?.[0]) {
                const [, at, color, size = .4, from = 0, to = 1] = parts[part], end = Math.min(N, Math.round(N * sum / total));
                for (; i < end; i++) {
                    if (!(i & 511) && performance.now() > limit) return false;
                    const u = (i - start + rnd()) / (end - start), p = at(u), k = i * STEP % N * 4, c = typeof color === 'function' ? color(p, u) : color;
                    pos[k] = p[0]; pos[k + 1] = p[1]; pos[k + 2] = p[2] || 0; pos[k + 3] = p[3] ?? from + (to - from) * u;
                    col[k] = c[0]; col[k + 1] = c[1]; col[k + 2] = c[2]; col[k + 3] = clamp(size * (.6 + rnd() * .8)) * 255;
                }
            }
            finish?.(pos);
            return true;
        };
        return { pos, col, run };
    };
    const jit = a => (rnd() - .5) * a;
    const line = (x1, y1, x2, y2, z = 0, thick = .007) => [Math.hypot(x2 - x1, y2 - y1), u => [x1 + (x2 - x1) * u + jit(thick), y1 + (y2 - y1) * u + jit(thick), z + jit(thick)]];
    // Contour d'un rectangle arrondi (x, y = centre) : quatre fois un côté puis un angle, dans le sens des aiguilles d'une montre
    const frame = (x, y, w, h, r, z = 0, thick = .007) => {
        const a = w / 2 - r, b = h / 2 - r, q = Math.PI / 2 * r, len = 4 * (a + b + q);
        return [len, u => {
            let d = u * len, n = 0, side;
            while (n < 3 && d > (side = 2 * (n & 1 ? b : a) + q)) { d -= side; n++; }
            const half = n & 1 ? b : a, g = Math.max(0, d - 2 * half) / r;
            const s = g ? half + Math.sin(g) * r : d - half, t = (n & 1 ? a : b) + (g ? Math.cos(g) * r : r);
            const px = n === 0 ? s : n === 1 ? t : n === 2 ? -s : -t, py = n === 0 ? t : n === 1 ? -s : n === 2 ? -t : s;
            return [x + px + jit(thick), y + py + jit(thick), z + jit(thick)];
        }];
    };
    const inside = (x, y, w, h, r) => { const dx = Math.max(Math.abs(x) - w / 2 + r, 0), dy = Math.max(Math.abs(y) - h / 2 + r, 0); return dx * dx + dy * dy <= r * r; };
    const fill = (x, y, w, h, r = .02, z = 0, skip) => [w * h * 26, () => {
        for (let n = 0; n < 40; n++) {
            const a = jit(w), b = jit(h);
            if (inside(a, b, w, h, r) && !skip?.(x + a, y + b)) return [x + a, y + b, z + jit(.01)];
        }
        return [x, y, z - 9];
    }];
    const ring = (x, y, r1, r2, z = 0, from = 0, to = 1) => [(r2 * r2 - r1 * r1) * Math.PI * 26 * (to - from), u => {
        const a = Math.PI / 2 - (from + (to - from) * u) * TAU, r = Math.sqrt(r1 * r1 + rnd() * (r2 * r2 - r1 * r1));
        return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + jit(.01)];
    }];
    const part = ([w, at], color, size, from, to, more = 1) => [w * more, at, color, size, from, to];

    // Position du grain n dans le portrait : une spirale de tournesol, qui couvre le disque sans trous
    const seat = k => { const n = k + .5, r = Math.sqrt(n / N), a = n * 2.399963; return [r * Math.cos(a), r * Math.sin(a)]; };

    const SHAPES = {
        portrait() {
            const S = 360, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
            c.width = c.height = S;
            g.drawImage(photo, 0, 0, S, S);
            const px = g.getImageData(0, 0, S, S).data, pos = new Float32Array(N * 4), col = new Uint8Array(N * 4);
            for (let i = 0; i < N; i++) {
                const k = i * STEP % N * 4, [x, y] = seat(i), s = ((Math.floor((.5 - y * .495) * S)) * S + Math.floor((.5 + x * .495) * S)) * 4;
                pos[k] = x; pos[k + 1] = y; pos[k + 2] = ((px[s] + px[s + 1] + px[s + 2]) / 765 - .5) * .1;
                col[k] = px[s]; col[k + 1] = px[s + 1]; col[k + 2] = px[s + 2]; col[k + 3] = 110;
            }
            return { pos, col };
        },
        // L'idée : une galaxie qui tourne, encore floue, avec un cœur lumineux
        idee() {
            return build([
                [62, u => { const r = Math.pow(u, .62) * 1.75 + .05, a = Math.floor(rnd() * 3) * TAU / 3 + r * 2.5 + jit(.9) * (.5 + rnd()) / (r + .35); return [Math.cos(a) * r, Math.sin(a) * r, jit(.2) * Math.exp(-r)]; },
                    p => { const r = Math.hypot(p[0], p[1]); return r < .5 ? mixc(WHITE, GREEN, r * 2) : mixc(rnd() < .35 ? GREEN : BLUE, rnd() < .2 ? CORAL : DEEP, clamp((r - .5) * .7)); }, .4],
                [16, () => { const r = Math.pow(rnd(), 2) * .34, a = rnd() * TAU, b = Math.acos(rnd() * 2 - 1); return [r * Math.sin(b) * Math.cos(a), r * Math.sin(b) * Math.sin(a), r * Math.cos(b)]; }, () => mixc(WHITE, MINT, rnd()), .5],
                [22, () => { const r = 1 + rnd() * 2.1, a = rnd() * TAU; return [Math.cos(a) * r, Math.sin(a) * r, jit(1.6)]; }, () => mixc(SKY, BLUE, rnd()), .3]
            ], pos => {                                                    // le portrait se défait en vague, du haut à droite vers le bas à gauche
                for (let i = 0; i < N; i++) { const [x, y] = seat(i); pos[i * STEP % N * 4 + 3] = clamp(.5 - (x + y) * .36); }
            });
        },
        // Le dessin : la maquette d'un site, tracée trait après trait comme un plan
        dessin() {
            const L = SKY, G = GREEN, W = WHITE, z = .16;
            const box = (x, y, w, h, zz) => [frame(x, y, w, h, .035, zz), line(x - w / 2, y - h / 2, x + w / 2, y + h / 2, zz, .004), line(x - w / 2, y + h / 2, x + w / 2, y - h / 2, zz, .004)];
            const plan = [
                [frame(0, 0, 2.5, 1.7, .07), L], [line(-1.25, .7, 1.25, .7), L], ...[-1.16, -1.08, -1].map(x => [frame(x, .775, .045, .045, .022), L]), [frame(-.1, .775, 1.1, .07, .035), L],
                [frame(-1.03, .57, .22, .1, .02, z * .5), W], ...[.3, .55, .8].map(x => [line(x, .57, x + .17, .57, z * .5, .012), L]), [frame(1.1, .57, .0801, .08, .04, z * .5), G],
                [line(-1.13, .31, -.1, .31, z, .03), W], [line(-1.13, .19, -.36, .19, z, .03), W], [line(-1.13, .05, -.18, .05, z, .009), L], [line(-1.13, -.02, -.3, -.02, z, .009), L], [frame(-.92, -.16, .42, .13, .065, z * 1.5), G], [line(-1.03, -.16, -.81, -.16, z * 1.5, .012), G],
                ...box(.62, .13, 1.02, .62, z).map(p => [p, L]),
                ...[-.78, 0, .78].flatMap(x => [[frame(x, -.55, .7, .46, .05, z * 1.8), L], [frame(x - .22, -.45, .12, .12, .06, z * 1.8), G], [line(x - .1, -.43, x + .24, -.43, z * 1.8, .014), W], [line(x - .28, -.59, x + .26, -.59, z * 1.8, .008), L], [line(x - .28, -.66, x + .1, -.66, z * 1.8, .008), L]]),
                // Cotes du plan
                [line(-1.25, -1, 1.25, -1, 0, .004), BLUE], [line(-1.25, -.95, -1.25, -1.05), BLUE], [line(1.25, -.95, 1.25, -1.05), BLUE], [line(1.41, .85, 1.41, -.85, 0, .004), BLUE], [line(1.36, .85, 1.46, .85), BLUE], [line(1.36, -.85, 1.46, -.85), BLUE],
                // Le pointeur qui dessine
                ...[[0, 0, 0, -.22], [0, -.22, .055, -.17], [.055, -.17, .095, -.25], [.095, -.25, .13, -.235], [.13, -.235, .09, -.155], [.09, -.155, .16, -.15], [.16, -.15, 0, 0]].map(([a, b, c, d]) => [line(1.1 + a, -.16 + b, 1.1 + c, -.16 + d, .4, .01), W])
            ];
            const all = plan.reduce((s, [p]) => s + p[0], 0);
            let done = 0;
            const parts = plan.map(([p, c]) => { const a = done / all; done += p[0]; return part(p, c, .34, a * .95, done / all * .95); });
            // Grille du papier, derrière
            const step = .125;
            parts.push([all * .34, () => [Math.round(jit(3.3) / step) * step + jit(.004), Math.round(jit(2.3) / step) * step + jit(.004), -.28, rnd() * .4], BLUE, .16]);
            return build(parts);
        },
        // La construction : le même site rempli de couleurs, et l'application sur téléphone devant
        chantier() {
            const phone = { x: .98, y: -.12, w: .78, h: 1.6 }, z = .5, hidden = (x, y) => inside(x - phone.x + .06, y - phone.y, phone.w + .12, phone.h + .06, .12);
            const up = y => clamp((y + 1) / 2);                              // tout monte du bas vers le haut
            const add = (p, c, size, more) => { const q = part(p, c, size, 0, 1, more), at = q[1]; q[1] = u => { const v = at(u); v[3] = up(v[1]) * .8 + rnd() * .2; return v; }; return q; };
            const back = (x, y, w, h, r, c, more = 1, size = .36) => add(fill(x, y, w, h, r, 0, hidden), c, size, more);
            const sky = p => p[1] < .02 + Math.sin(p[0] * 5) * .07 + Math.sin(p[0] * 11) * .03 ? mixc(DEEP, BLUE, clamp((p[1] + .2) * 3)) : Math.hypot(p[0] - .12, p[1] - .26) < .1 ? WHITE : mixc(CORAL, SUN, clamp((p[1] - .02) * 2.4));
            const row = (y, c) => [add(ring(phone.x - .25, y, 0, .055, z), c, .4), add(fill(phone.x + .06, y + .025, .36, .032, .016, z), WHITE, .36), add(fill(phone.x + .01, y - .032, .26, .022, .01, z), SKY, .3)];
            return build([
                add(frame(-.22, .06, 2.3, 1.62, .06, 0, .012), SKY, .4, 1.1), back(-.22, .06, 2.28, 1.6, .06, DEEP, .16, .26), back(-.22, .8, 2.28, .12, .05, mixc(BLUE, DEEP, .3), .8),
                ...[CORAL, SUN, GREEN].map((c, i) => add(ring(-1.27 + i * .075, .8, 0, .024, .02), c, .4, 2)), back(-.2, .8, 1, .055, .027, SKY, .5),
                back(-1.12, .61, .26, .07, .02, GREEN), ...[-.3, 0, .3].map(x => back(x, .61, .2, .028, .012, WHITE)),
                back(-.88, .36, .74, .075, .02, WHITE), back(-.98, .24, .54, .075, .02, WHITE), back(-.9, .11, .7, .024, .01, SKY), back(-.96, .05, .58, .024, .01, SKY), back(-1.06, -.08, .38, .12, .06, GREEN, 1.3),
                back(.12, .19, 1.04, .62, .05, sky, 1.1),
                ...[[-1, CORAL], [-.42, GREEN], [.16, SUN]].flatMap(([x, c]) => [back(x, -.44, .5, .4, .05, mixc(c, DEEP, .55), .7, .3), add(ring(x - .14, -.36, 0, .06, .05), c, .4, 1.4), back(x + .04, -.5, .34, .026, .012, WHITE), back(x - .02, -.56, .22, .02, .01, SKY)]),
                // Téléphone
                add(frame(phone.x, phone.y, phone.w, phone.h, .12, z + .02, .02), WHITE, .42, 2.4), add(frame(phone.x, phone.y, phone.w, phone.h, .12, z - .07, .012), SKY, .3, .9), add(fill(phone.x, phone.y, phone.w - .03, phone.h - .03, .11, z - .02), DEEP, .26, .3),
                add(fill(phone.x, phone.y + .73, .2, .035, .017, z), WHITE, .3), add(fill(phone.x - .14, phone.y + .62, .34, .05, .02, z), WHITE, .4, 1.2),
                add(ring(phone.x, phone.y + .31, .15, .215, z, 0, .72), GREEN, .42, 1.5), add(ring(phone.x, phone.y + .31, .15, .215, z, .74, .98), BLUE, .42, 1.2), add(fill(phone.x, phone.y + .31, .14, .05, .02, z), WHITE, .4),
                ...[.1, .2, .13, .26, .18, .3].map((h, i) => add(fill(phone.x - .26 + i * .104, phone.y - .16 + h / 2, .062, h, .02, z), i === 5 ? GREEN : mixc(BLUE, SKY, i / 6), .4, 1.2)),
                ...row(phone.y - .27, CORAL), ...row(phone.y - .41, SUN), ...row(phone.y - .55, GREEN), add(fill(phone.x, phone.y - .7, .5, .075, .037, z), GREEN, .4, 1.2)
            ]);
        },
        // En ligne : la Terre, et des liaisons qui partent de Belgique
        monde() {
            const bits = atob(LAND), land = (lon, lat) => { const x = Math.floor((lon + 180) / 1.5) % 240, y = Math.min(119, Math.floor((90 - lat) / 1.5)), n = y * 240 + x; return bits.charCodeAt(n >> 3) >> (n & 7) & 1; };
            const at = (lon, lat, r = 1) => { const a = lon * TAU / 360, b = lat * TAU / 360; return [r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a)]; };
            const home = at(4.6, 50.6), far = p => Math.acos(clamp(p[0] * home[0] + p[1] * home[1] + p[2] * home[2], -1, 1)) / Math.PI;
            const pick = want => () => {                                     // répartition régulière sur la sphère
                for (;;) {
                    const lon = rnd() * 360 - 180, lat = Math.asin(rnd() * 2 - 1) * 360 / TAU;
                    if (land(lon, lat) === want && lat > -84) { const p = at(lon, lat, want ? 1 + rnd() * .012 : .985); return [...p, far(p) * .85 + rnd() * .1]; }
                }
            };
            const cities = [[-73.9, 40.7], [-0.1, 51.5], [2.3, 48.8], [-7.6, 33.6], [15.3, -4.3], [139.7, 35.7], [77.2, 28.6], [-46.6, -23.5], [-73.6, 45.5], [55.3, 25.2], [103.8, 1.35], [18.4, -33.9], [25.5, 65], [12.5, 41.9]];
            const arc = ([lon, lat]) => {
                const b = at(lon, lat), w = Math.acos(clamp(home[0] * b[0] + home[1] * b[1] + home[2] * b[2], -1, 1)), up = .08 + w * .16;
                return [Math.max(.35, w) * .9, u => { const s = Math.sin(w), p = [0, 1, 2].map(i => (Math.sin((1 - u) * w) * home[i] + Math.sin(u * w) * b[i]) / s * (1 + Math.sin(u * Math.PI) * up) + jit(.006)); return [...p, .25 + u * w / Math.PI * .75]; }, (p, u) => mixc(WHITE, SUN, u), .36];
            };
            return build([
                [36, pick(1), p => mixc(GREEN, mixc(BLUE, SKY, .5), clamp(far(p) * 1.5)), .42], [9, pick(0), BLUE, .16], ...cities.map(arc),
                ...cities.map(c => [.22, () => { const a = rnd() * TAU, r = 1.7 * Math.sqrt(rnd()); return at(c[0] + Math.cos(a) * r / Math.cos(c[1] * TAU / 360), c[1] + Math.sin(a) * r, 1.02); }, SUN, .5, .9, 1]),
                [1, () => { const a = rnd() * TAU, r = .045 * Math.sqrt(rnd()); return [home[0] * 1.03 + Math.cos(a) * r, home[1] * 1.03 + Math.sin(a) * r * .7, home[2] * 1.03 + jit(.03), 0]; }, WHITE, .7],
                [5, u => { const a = u * TAU, r = 1.42 + jit(.05); return [Math.cos(a) * r, Math.sin(a) * r * .32, Math.sin(a) * r * .95, .9 + rnd() * .1]; }, () => mixc(BLUE, SKY, rnd()), .28]
            ]);
        },
        // Feu d'artifice après l'envoi du formulaire : les étincelles partent de l'anneau
        fete: () => build([[1, () => { const a = rnd() * TAU, r = 1 + jit(.16); return [Math.cos(a) * r, Math.sin(a) * r, jit(.3), rnd()]; }, () => [GREEN, GREEN, MINT, WHITE, SUN, CORAL, BLUE][Math.floor(rnd() * 7)], .5]]),
        // Poussière qui remplit l'écran avant de s'éteindre
        poussiere: () => build([[1, () => [jit(7), jit(4.4), jit(4), rnd()], () => mixc(rnd() < .3 ? GREEN : BLUE, SKY, rnd()), .34]])
    };

    // Pictogrammes des outils : dessinés à plat puis transformés en volume de grains
    const ICONS = {
        'HTML5': g => word(g, '</>'), 'CSS3': g => word(g, '{ }'), 'JavaScript': g => word(g, 'JS'),
        'React': g => { [0, 60, 120].forEach(a => { g.beginPath(); g.ellipse(128, 128, 112, 43, a * Math.PI / 180, 0, TAU); g.stroke(); }); g.beginPath(); g.arc(128, 128, 21, 0, TAU); g.fill(); },
        'Node.js': g => [50, 106, 162].forEach(y => { g.beginPath(); g.roundRect(26, y - 12, 204, 46, 14); g.stroke(); [54, 78].forEach(x => { g.beginPath(); g.arc(x, y + 11, 7, 0, TAU); g.fill(); }); g.fillRect(140, y + 6, 66, 9); }),
        'Figma': g => { g.stroke(new Path2D('M128 22 188 128 160 190H96L68 128Z')); g.stroke(new Path2D('M128 22V118')); g.beginPath(); g.arc(128, 130, 13, 0, TAU); g.fill(); g.beginPath(); g.roundRect(88, 206, 80, 26, 8); g.stroke(); },
        'SEO': g => { g.beginPath(); g.arc(112, 108, 78, 0, TAU); g.stroke(); g.lineWidth = 26; g.stroke(new Path2D('M172 168 222 220')); [[74, 34], [102, 56], [130, 84]].forEach(([x, h]) => g.fillRect(x, 150 - h, 18, h)); },
        'Accessibilité web': g => { g.beginPath(); g.arc(128, 128, 110, 0, TAU); g.stroke(); g.beginPath(); g.arc(128, 72, 17, 0, TAU); g.fill(); g.stroke(new Path2D('M72 104 112 114V146L92 204M184 104 144 114V146L164 204M112 114H144M112 146H144')); g.fillRect(112, 110, 32, 42); }
    };
    const word = (g, text) => { let size = 150; do { g.font = `600 ${size -= 6}px Unbounded, sans-serif`; } while (g.measureText(text).width > 236); g.fillText(text, 128, 136); };
    const icon = label => {
        const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
        c.width = c.height = 256;
        g.roundRect ??= g.rect;
        g.lineWidth = 13; g.lineJoin = g.lineCap = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
        (ICONS[label] || (k => word(k, label.slice(0, 2))))(g);
        const px = g.getImageData(0, 0, 256, 256).data, full = [];
        const on = (x, y) => px[(y * 256 + x) * 4 + 3] > 110;
        for (let y = 1; y < 255; y++) for (let x = 1; x < 255; x++) if (on(x, y)) full.push([x, y, !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))]);
        const edge = full.filter(p => p[2]), place = (list, depth) => () => { const [x, y] = list[Math.floor(rnd() * list.length)]; return [(x + rnd() - 128) / 112, (128 - y - rnd()) / 112, depth(), x / 256 * .7 + rnd() * .3]; };
        const tone = p => mixc(GREEN, mixc(BLUE, SKY, .35), clamp(.5 - p[1] * .55 - p[0] * .2));
        return build([[5, place(full, () => .13 + jit(.01)), tone, .4], [3, place(full, () => -.13 + jit(.01)), tone, .28], [3, place(edge, () => jit(.26)), p => mixc(tone(p), WHITE, .5), .34],
            [1.2, () => { const a = rnd() * TAU, r = 1.25 + rnd() * .35; return [Math.cos(a) * r, jit(.12), Math.sin(a) * r, rnd()]; }, () => mixc(BLUE, SKY, rnd()), .26]]);
    };

    // Terres émergées, une case tous les 1,5° (données Natural Earth, domaine public)
    const LAND = 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACAAwD8fwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD//////2sAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAP//8////x8AAPADgOMAAOADAAAAAAAAAAAAAABAnP4//////wcAgH8AAAAAAAA/AAAAAAAAAAAAAAAnAOsP/v///w8AAI4AAAAAAABwAAAAAAAAAAAAAID/f/8HAP///wcAAAAAAIAPAPD/DwDwAAAAAAAAAOADQO8HAPz//wcAAAAAAHAAAP7/DwBAAAAAAAAAAPB/8/c/APj//wEAAAAAABjA8P///z/gAQAAAYABAED+B/P/Afj//wMAAAAAADjg/////3//HwEAAPj/h//834f/B/D//wAAAPA/AIDj//////////89A/7/////z9/jD/D/HwAAAPz/Z/7//f//////////P/z///////+Bf/D/AQAAAP7/7///////////////PP/////////xP+A/AH8AAH9/+P//////////////APD//////88SH8AfABwAwL////////////////9/APz//////wPxHIAPAAAA8M////////////////8/AP7//////wHwAwAPAAAA+M////////////////AHAPAL+P///wHwMwAAAAAA+I//////////////dxgAAIAH4P///wPgfwAAAAA4AEf///////////8/AB4AAGAAwP///z/gfwAAAABwYMf///////////8PAB8AAAAAgP/////5/wEAAAB8wPn///////////8PAA8AAAAAgP7////7/wcAAADu+f//////////////AAcAAAAAAPz////7/wcAAADm/f//////////////AAEAAAAAAPj//////wYAAAAg//////////////+/AAAAAAAAAPD/////Hx4AAADg//////////////+/AAAAAAAAAOD/////HxwAAADA//////////////8fAAAAAAAAAOD//////wAAAACA///P/vj///////9PAAAAAAAAAOD/////FwAAAACA//0HfPz////////HAAAAAAAAAOD/////AQAAAAD8g/sH+Pj////////hAAAAAAAAAOD/////AQAAAAD8Aeb3+fH//////38gAAAAAAAAAOD///9/AAAAAAD8YOT+//H//////x5gAAAAAAAAAMD///8/AAAAAAD8AMT///H/////fzggAAAAAAAAAID///8/AAAAAAB4fgL8//v//////zE4AAAAAAAAAID///8fAAAAAADwfwAA/////////zA/AAAAAAAAAAD+//8PAAAAAAD4fwCA/////////8AHAAAAAAAAAAD8//8DAAAAAAD8/+OA/////////8EAAAAAAAAAAAD8//8DAAAAAAD+/+///////////wEAAAAAAAAAAAD4/wkDAAAAAAD+//////z//////wEAAAAAAAAAAADYfwAGAAAAAID///////3//////wEAAAAAAAAAAACgfwAGAAAAAMD///9//8P//////wAAAAAAAAAAAAAgfwAAAAAAAMD///9//jfw////fwEAAAAAAAAAAABAfgACAAAAAOD//////H/A////PwEAAAAAAAAAAAAAfCAcAAAAAOD//////f/A/+//BwAAAAAAAAAAAAAA/DAwAAAAAOD/////+X8A/8N/AgAAAAAAAAAAAAAA+D2AAwAAAOD/////+T8A/8B/AwAAAAAAAAAAAAAA4B8AAAAAAOD/////8x8AfoB/AAMAAAAAAAAAAAAAgP4AAAAAAOD/////9wcAPoD+AAEAAAAAAAAAAAAAAPgBAAAAAOD//////wEAPgD+AQMAAAAAAAAAAAAAAMAAAAAAAOD/////PwAAPAD+AQUAAAAAAAAAAAAAAMDAAwAAAOD/////HwMAHADyAQ4AAAAAAAAAAAAAAIDhfwAAAID//////wMAGABCAAwAAAAAAAAAAAAAAAD+/wEAAID//////wMAKAAGAAwAAAAAAAAAAAAAAADw/wMAAAD//////wEAYAAMAAgAAAAAAAAAAAAAAADw/x8AAAD8+P///wAAAIAZYAAAAAAAAAAAAAAAAADw/z8AAAAAwP///wAAAAAbcAAAAAAAAAAAAAAAAAD4/z8AAAAAwP//fwAAAAAefAAAAAAAAAAAAAAAAAD4/38AAAAAwP//HwAAAAAcficAAAAAAAAAAAAAAAj8//8BAAAAwP//DwAAAAA4PoIBAAAAAAAAAAAAAAD8//8HAAAAwP//BwAAAAB4vgE7AAAAAAAAAAAAAAD8//8/AAAAgP//BwAAAABwkBP+IAAAAAAAAAAAAAD8////AAAAAP//AwAAAABgAAL4MwAAAAAAAAAAAAD8////AQAAAP//AwAAAADABwDwAwAAAAAAAAAAAAD4////AQAAAP7/AwAAAAAAfBnwBgAAAAAAAAAAAADw////AAAAAP7/BwAAAAAAAAQADAAAAAAAAAAAAADw//9/AAAAAP7/BwAAAAAAAAABAAAAAAAAAAAAAADg//9/AAAAAP7/BwEAAAAAAIDHAAAAAAAAAAAAAADg//8/AAAAAP//BwMAAAAAANDHAAAAAAAAAAAAAADA//8/AAAAAP//xwMAAAAAAPjPAYAAAAAAAAAAAAAA//8/AAAAAP//4wEAAAAAAP7/AQCAAAAAAAAAAAAA/v8/AAAAAP//4AEAAAAAAP7/AwAAAAAAAAAAAAAA/v8fAAAAAP5/4AEAAAAAgP//BwAAAAAAAAAAAAAA/v8fAAAAAP7/4AAAAAAA8P//D0AAAAAAAAAAAAAA/v8HAAAAAPz/4AAAAAAA8P//HwAAAAAAAAAAAAAA/v8BAAAAAPx/4AAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA+P//PwAAAAAAAAAAAAAA//8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/38AAAAAAPgfAAAAAAAA8P//PwAAAAAAAAAAAAAA/z8AAAAAAPAPAAAAAAAA4P//PwAAAAAAAAAAAAAA/x8AAAAAAPAHAAAAAAAA4B/+PwAAAAAAAAAAAAAA/x8AAAAAAPADAAAAAAAA4Af8HwAAAAAAAAAAAAAA/wMAAAAAAAAAAAAAAAAAAAD4HwAIAAAAAAAAAACA/wMAAAAAAAAAAAAAAAAAAADgDwAQAAAAAAAAAACA/wEAAAAAAAAAAAAAAAAAAADAAwBwAAAAAAAAAACAfwAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAACAPwAAAAAAAAAAAAAAAAAAAAAABwAYAAAAAAAAAADAHwAAAAAAAAAAAAAAAAAAAAAABgAMAAAAAAAAAADAHwAAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAIADAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPAAAAAAAAAAAAD4AAPr/H95/AAAAAAAAAAAAAAAAGAAAAAAAAAAA8P9/8P//////HwAAAAAAAAAAAAAAfwAAAAAAAADg//8//v///////wcAAAAAAAAAAADA/wAAAAB6//////+///////////8BAAAAAAAA8BlA/wAAAMD///////////////////8BAAAAAPgP8P//fwAAAPD//////////////////z8AAADA////////HwAAAP///////////////////x8AAID7//////9/AAAA/v///////////////////58AAAj///////8PBsAH/////////////////////38AAADw//////8/yPAH/P///////////////////wcAAAD+////////PwD4/////////////////////w8AAI////////////7///////////////////////8B////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////';

    /* ---------- Mémoire de la carte graphique ---------- */
    const store = (data, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage); return b; };
    const jobs = {}, ready = {};
    const job = name => jobs[name] ??= SHAPES[name] ? SHAPES[name]() : icon(name.slice(1));
    const shape = name => {
        if (!ready[name]) {
            const made = job(name);
            made.run?.(Infinity);                                          // termine tout de suite si la forme est demandée avant d'être prête
            ready[name] = { name, pos: store(made.pos), col: store(made.col) };
            delete jobs[name];
        }
        return ready[name];
    };
    // Fabrique les formes d'avance, par petites tranches, quand le navigateur n'a rien d'autre à faire
    const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 250 }) : f => setTimeout(f, 30);
    const prepare = list => idle(moment => {
        if (!list.length) return;
        try {
            if (ready[list[0]] || !job(list[0]).run || job(list[0]).run(performance.now() + clamp(moment?.timeRemaining?.() || 0, 4, 9))) shape(list.shift());
        } catch { list.shift(); }                                          // elle sera refaite au moment voulu
        prepare(list);
    });
    const sides = [0, 1].map(() => ({ pos: store(N * 16, gl.DYNAMIC_COPY), vel: store(N * 16, gl.DYNAMIC_COPY), sim: gl.createVertexArray(), pen: gl.createVertexArray(), brush: gl.createVertexArray(), out: gl.createTransformFeedback() }));
    sides.forEach(s => {
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, s.out);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, s.pos);
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, s.vel);
    });
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
    let bound = '';
    const link = (from, to) => {
        if (bound === from.name + to.name) return;
        bound = from.name + to.name;
        const attr = (slot, buffer, type) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, 4, type, type === gl.UNSIGNED_BYTE, 0, 0); };
        sides.forEach(s => {
            gl.bindVertexArray(s.sim);
            attr(0, s.pos, gl.FLOAT); attr(1, s.vel, gl.FLOAT); attr(2, from.pos, gl.FLOAT); attr(3, to.pos, gl.FLOAT);
            [s.pen, s.brush].forEach((vao, n) => {
                gl.bindVertexArray(vao);
                attr(0, s.pos, gl.FLOAT); attr(1, s.vel, gl.FLOAT); attr(2, from.col, gl.UNSIGNED_BYTE); attr(3, to.col, gl.UNSIGNED_BYTE);
                if (n) [0, 1, 2, 3].forEach(slot => gl.vertexAttribDivisor(slot, 1));
            });
        });
        gl.bindVertexArray(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
    };

    // Déplacement, taille et rotation d'une forme (tangage, lacet, roulis)
    const matrix = ({ x, y, r, pitch = 0, yaw = 0, roll = 0, zoom = 1, slide = 0 }) => {
        x += slide * r; r *= zoom;
        const [sx, cx, sy, cy, sz, cz] = [Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw), Math.sin(roll), Math.cos(roll)];
        return [r * cy * cz, r * (cx * sz + sx * sy * cz), r * (sx * sz - cx * sy * cz), 0, -r * cy * sz, r * (cx * cz - sx * sy * sz), r * (sx * cz + cx * sy * sz), 0, r * sy, -r * sx * cy, r * cx * cy, 0, x, y, 0, 1];
    };

    /* ==================== Mise en scène ==================== */
    //                  taille, flou, face cachée, photo
    const LOOK = { portrait: [1, 0, 0, 1], idee: [1.05, 1.5, 0, 0], dessin: [.95, .35, 0, 0], chantier: [1.15, .25, 0, 0], monde: [1.1, .2, 1, 0], poussiere: [1.2, 2.2, 0, 0], fete: [1.35, .7, 0, 0] }, ICON_LOOK = [1, .4, 0, 0];
    const STORY = ['idee', 'dessin', 'chantier', 'monde'];
    const TURN = {
        portrait: () => ({}),
        idee: (t, px, py) => ({ pitch: -1.02 + py * .12, yaw: px * .16, roll: -t * .1 }),
        dessin: (t, px, py) => ({ pitch: .2 + py * .16, yaw: -.36 + px * .3 + Math.sin(t * .4) * .05, zoom: .94, slide: -.07 }),
        chantier: (t, px, py) => ({ pitch: .1 + py * .16, yaw: .26 + px * .28 + Math.sin(t * .4) * .06, zoom: .88, slide: -.08 }),
        monde: (t, px, py) => ({ pitch: .62 + py * .14, yaw: -.3 + px * .35 + Math.sin(t * .16) * .4, zoom: .95 }),
        poussiere: t => ({ yaw: t * .03 })
    };
    let side = 0, share = 1, awake = false, story = 0, act = -1, mx = 0, my = 0, lastPointer = null;
    let hole = 0, holeAt = [0, 0], show = -1, assembling = 0, burst = null, photoReady = false, tool = 0, before = 0, blend = 1, wait = 0, hover = -1, party = 0, partyAt = null;
    const ASSEMBLE = 2.1;

    const setPhoto = (opacity, r) => {
        const key = Math.round(opacity * 100) + r * 1e4;
        if (key === show) return;
        show = key;
        portal.style.setProperty('--photo', opacity.toFixed(2));
        portal.style.setProperty('--hole', `${r}px`);
    };
    const light = i => tools.forEach((li, n) => li.classList.toggle('is-lit', n === i));
    const choose = i => { if (i === tool) return; before = tool; tool = i; blend = 0; wait = 0; light(i); refresh(); };

    // Ce que les grains doivent faire à cet instant, selon l'endroit de la page
    const direct = s => {
        const { W, H, dt, lapse, through, still } = s, unit = H / 2;
        const put = (x, y, r) => ({ x: (x - W / 2) / unit, y: (H / 2 - y) / unit, r: r / unit });
        if (party > 0) {
            party -= lapse;
            const c = put(partyAt.x, partyAt.y, partyAt.r);
            if (awake) c.y -= 2.6;                                         // une fois lancées, les étincelles retombent
            return { from: 'fete', to: 'fete', mix: 0, a: c, b: c, pull: .55, wind: .8, alpha: smooth(0, 1.3, party), trail: 1 };
        }
        const f = film?.getBoundingClientRect();
        let spot = null, dim = 1;
        if (f && !still) {
            const v = view.getBoundingClientRect(), top = v.top - stage.getBoundingClientRect().top;      // place dans l'écran une fois la scène fixée
            const y = Math.min(top, v.top) + v.height / 2;
            spot = put(v.left + v.width / 2, y, Math.min(v.height / 2, v.width / 2 / 1.3));
            dim = clamp((spot.r * unit) ** 2 * 1.3 / N, .2);
        }
        // 1. Le portrait
        if (portal && photoReady && !still && (!f || f.top > 0) && (through > 0 || hole > .5 || assembling > 0)) {
            const p = portal.getBoundingClientRect(), a = put(p.left + p.width / 2, p.top + p.height / 2, p.width * .47);
            const calm = 1 - smooth(0, .3, through), formed = 1 - assembling / ASSEMBLE, mix = spot ? smooth(.16, 1, through) : 0;
            return { from: 'portrait', to: 'idee', mix, dim, a, b: spot || a, pull: assembling > 0 ? 1.5 + 190 * Math.pow(smooth(.18, .85, formed), 2) : 26 + 170 * calm, wind: .1 + 2.6 * smooth(.05, .4, through) * (1 - smooth(.7, 1, through)) + (assembling > 0 ? 1.6 * (1 - formed) : 0),
                swirl: .9, alpha: spot ? 1 : 1 - through, glow: assembling > 0 ? 1 - smooth(.35, .8, formed) : 0, scatter: assembling > 0 ? 1.5 : 0, touch: hole > .5 ? 2.4 : 10, radius: hole > .5 ? hole / unit : .3, spark: hole > .5 ? 1 : 0,
                fire: smooth(0, .1, mix), trail: assembling > 0 ? .5 * smooth(0, .3, formed) * (1 - smooth(.75, 1, formed)) : 4 * mix * (1 - mix) };
        }
        // 2. L'histoire en quatre actes
        if (spot && f.top <= H * .9 && f.bottom > -H * .1) {
            const run = clamp(-f.top / (f.height - H)), leave = clamp((H - f.bottom) / (H * .85));
            story = awake ? ease(story, run, 9, dt) : run;
            const p = clamp(story * STORY.length - .5, 0, STORY.length - 1), i = Math.min(STORY.length - 2, Math.floor(p)), mix = clamp((p - i - .2) / .6);
            stage.style.setProperty('--run', story.toFixed(4));
            const now = f.top > H * .45 ? -1 : Math.round(p);
            if (now !== act) { act = now; acts.forEach((el, n) => { el.classList.toggle('is-on', n === now); el.classList.toggle('is-past', n < now); }); }
            if (leave > 0) return { from: 'monde', to: 'poussiere', mix: smooth(0, 1, leave), a: spot, b: { x: 0, y: 0, r: 1 }, pull: 30, wind: .3 + leave, swirl: .5, alpha: 1 - smooth(.45, 1, leave), ball: spot, dim, trail: smooth(0, .4, leave) };
            const busy = mix * (1 - mix) * 4;
            spot.r *= 1 + .2 * busy;                                       // la caméra s'approche entre deux actes
            return { from: STORY[i], to: STORY[i + 1], mix, dim, a: spot, b: spot, trail: busy, pull: 40 + 30 * (1 - busy), wind: (i === 0 ? .55 * (1 - mix) : .12) + busy * .5, swirl: .55, alpha: 1, ball: spot, touch: 16, radius: .34, heat: 1 };
        }
        // 3. Les outils
        if (board) {
            const b = board.getBoundingClientRect();
            if (b.bottom > -H * .1 && b.top < H * 1.05) {
                const c = put(b.left + b.width / 2, b.top + b.height / 2, Math.min(b.width, b.height) / 2 * .78), seen = b.top < H * .8;
                if (seen) { blend = still ? 1 : Math.min(1, blend + lapse / 1.1); wait += lapse; }
                if (!still && hover < 0 && wait > 3.2) choose((tool + 1) % tools.length);
                return { from: `!${tools[before].textContent}`, to: `!${tools[tool].textContent}`, mix: blend, a: c, b: c, pull: 48, wind: .16, swirl: .5, alpha: smooth(H * 1.02, H * .72, b.top), scatter: 2.2, touch: 18, radius: .26, heat: .8, sticky: true, trail: blend * (1 - blend) * 3 };
            }
        }
        return null;
    };

    const draw = s => {
        const { W, H, dt, time, dark, pointer, scroll, still } = s;
        // Le pointeur posé sur la photo la fait scintiller : à cet endroit, elle laisse voir ses grains
        if (portal && photoReady && !still) {
            const p = portal.getBoundingClientRect(), dx = pointer ? pointer.x - p.left - p.width / 2 : 1e4, dy = pointer ? pointer.y - p.top - p.height / 2 : 1e4;
            const over = pointer?.mouse && s.through === 0 && assembling <= 0 && Math.hypot(dx, dy) < p.width * .47;
            hole = ease(hole, over ? p.width * .3 : 0, over ? 7 : 5, dt);
            if (hole < .5) hole = 0;
            if (over) { holeAt = [dx + p.width * .47, dy + p.height * .47]; portal.style.setProperty('--hx', `${holeAt[0].toFixed(1)}px`); portal.style.setProperty('--hy', `${holeAt[1].toFixed(1)}px`); }
            if (assembling > 0) assembling = Math.max(0, assembling - s.lapse);
            setPhoto(assembling > .28 ? 0 : 1 - smooth(.02, .13, s.through), Math.round(hole));
        }
        const plan = direct(s);
        if (!plan) { awake = false; return false; }

        const from = shape(plan.from), to = shape(plan.to), look = n => LOOK[n] || ICON_LOOK, turn = n => (TURN[n] || ((t, px, py) => ({ pitch: .12 + py * .3, yaw: Math.sin(t * .7) * .42 + px * .5 })))(still ? 0 : time, mx, my);
        link(from, to);
        const nx = pointer ? pointer.x / W * 2 - 1 : 0, ny = pointer ? pointer.y / H * 2 - 1 : 0;
        mx = ease(mx, nx, 4, dt); my = ease(my, ny, 4, dt);
        const here = pointer ? [(pointer.x - W / 2) / (H / 2), (H / 2 - pointer.y) / (H / 2)] : [9, 9];
        const drag = lastPointer && dt > 0 ? here.map((v, i) => clamp((v - lastPointer[i]) / dt, -8, 8)) : [0, 0];
        lastPointer = pointer ? here : null;
        const snap = !awake || still, first = snap ? 1 + (still ? 0 : plan.scatter || 0) : 0;
        awake = true;

        // Calcul du mouvement
        let u = sim.u;
        gl.useProgram(sim.p);
        gl.uniformMatrix4fv(u.uFrom, false, matrix({ ...plan.a, ...turn(plan.from) }));
        gl.uniformMatrix4fv(u.uTo, false, matrix({ ...plan.b, ...turn(plan.to) }));
        gl.uniform1f(u.uMix, plan.mix); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uPull, plan.pull); gl.uniform1f(u.uWind, plan.wind); gl.uniform1f(u.uSwirl, plan.swirl || 0);
        gl.uniform4f(u.uPointer, here[0], here[1], plan.radius || .3, pointer?.mouse ? plan.touch || 0 : 0);
        const steps = still ? 1 : clamp(Math.ceil(dt / .02), 1, 3);                     // petits pas réguliers : le mouvement reste stable quand l'appareil ralentit
        gl.enable(gl.RASTERIZER_DISCARD);
        for (let n = 0; n < steps; n++) {
            const last = n === steps - 1, a = sides[side], b = sides[side ^= 1];
            gl.uniform1f(u.uDt, still ? 0 : dt / steps); gl.uniform1f(u.uSnap, n ? 0 : first);
            gl.uniform2f(u.uShift, 0, last && plan.sticky && !snap ? scroll / (H / 2) : 0);
            gl.uniform2f(u.uDrag, pointer?.mouse ? drag[0] : 0, pointer?.mouse ? drag[1] : 0);
            gl.uniform4f(u.uBurst, ...(burst && !n ? burst : [0, 0, 0, 0]));
            gl.bindVertexArray(a.sim);
            gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, b.out);
            gl.beginTransformFeedback(gl.POINTS);
            gl.drawArrays(gl.POINTS, 0, Math.floor(N * share));
            gl.endTransformFeedback();
        }
        burst = null;
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.disable(gl.RASTERIZER_DISCARD);

        // Dessin
        const ratio = gl.drawingBufferWidth / W, seats = plan.a.r * H / 2, count = Math.floor(N * share);
        gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
        [brush, pen].forEach(tool => {
            if (tool === brush && !(plan.trail > .02)) return;
            u = tool.u;
            gl.useProgram(tool.p);
            gl.uniform1f(u.uRatio, W / H); gl.uniform1f(u.uPix, ratio * clamp(H / 480, 1.35, 2.1) / Math.sqrt(share)); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uDark, dark);
            gl.uniform1f(u.uAlpha, (plan.alpha ?? 1) * (tool === brush ? plan.trail : 1)); gl.uniform1f(u.uFire, plan.fire || 0); gl.uniform1f(u.uDim, plan.dim || 1); gl.uniform4f(u.uTouch, here[0], here[1], plan.radius || .3, plan.spark || 0); gl.uniform1f(u.uHeat, plan.heat || .4); gl.uniform1f(u.uRing, Math.max(s.ring / (H / 2), .2));
            gl.uniform4fv(u.uLookFrom, look(plan.from)); gl.uniform4fv(u.uLookTo, look(plan.to));
            gl.uniform4f(u.uBall, 0, 0, 0, (plan.ball || plan.a).r);
            gl.uniform2f(u.uGrain, Math.sqrt(Math.PI * seats * seats / count) * 1.95 * ratio, plan.glow || 0);
            gl.bindVertexArray(sides[side][tool === brush ? 'brush' : 'pen']);
            if (tool === brush) gl.drawArraysInstanced(gl.LINES, 0, 2, count >> 1); else gl.drawArrays(gl.POINTS, 0, count);
        });
        gl.depthMask(true);
        gl.bindVertexArray(null);
        return true;
    };

    /* ---------- Préparation et interactions ---------- */
    const begin = async () => {
        if (!photo || !film) return;
        prepare([...STORY, 'poussiere']);
        try { await photo.decode(); shape('portrait'); } catch { return; }   // photo illisible (page ouverte sans serveur) : elle reste simplement affichée
        photoReady = true;
        root.classList.add('grains');
        // À l'arrivée, le portrait se forme sous les yeux du visiteur (pas en revenant d'une autre page du site)
        const back = document.referrer.startsWith(location.origin) || scrollY > innerHeight * .2 || performance.now() > 4000;
        if (!back && !matchMedia('(prefers-reduced-motion: reduce)').matches) { assembling = ASSEMBLE; setPhoto(0, 0); }
    };
    if (board) {
        document.fonts?.load('600 40px Unbounded').then(() => prepare(tools.map(li => `!${li.textContent}`)));
        tools.forEach((li, i) => {
            li.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hover = i; choose(i); } });
            li.addEventListener('pointerleave', () => { hover = -1; wait = 0; });
            li.addEventListener('click', () => choose(i));
        });
        light(0);
    }
    return {
        programs: [sim, pen, brush],
        begin,
        draw,
        // Part des grains dessinés : moins il y en a, plus ils sont gros
        density(part) { share = part; },
        // Clic sur la photo : elle explose puis se reforme
        shatter(x, y) {
            if (!photoReady || assembling > 0) return;
            assembling = ASSEMBLE; awake = awake && hole > 0;
            burst = [(x - innerWidth / 2) / (innerHeight / 2), (innerHeight / 2 - y) / (innerHeight / 2), .25, 2.6];
        },
        celebrate(x, y, r) { partyAt = { x, y, r }; party = 3.6; shape('fete'); awake = false; burst = [(x - innerWidth / 2) / (innerHeight / 2), (innerHeight / 2 - y) / (innerHeight / 2), 0, 2.4]; }
    };
};
