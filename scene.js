// Matière liquide en 3D, dessinée par la carte graphique (WebGL 2, sans bibliothèque).
// Dans l'accueil, elle forme un anneau autour du portrait. En défilant, on passe à travers,
// puis elle réapparaît sur les éléments [data-spot] en changeant de forme.
// Les grains de lumière (grains.js) se dessinent sur la même surface.
// Sans WebGL, sans carte graphique ou sur un appareil trop lent, un simple anneau dessiné en CSS reste affiché.
(() => {
    const root = document.documentElement;
    const portal = document.querySelector('[data-portal]');
    const spots = [...document.querySelectorAll('[data-spot]')];
    const canvas = document.createElement('canvas');
    canvas.className = 'space';
    canvas.setAttribute('aria-hidden', 'true');
    const gl = (portal || spots.length) && canvas.getContext('webgl2', { alpha: true, antialias: true });
    // Sans carte graphique, le processeur dessinerait tout et la page se figerait
    const software = () => {
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    };
    if (!gl || software()) { root.classList.add('no-gl'); return; }

    /* ---------- Programmes de la carte graphique ---------- */
    const NOISE = `
    vec3 perm(vec3 x){return mod(((x*34.)+1.)*x,289.);} vec4 perm(vec4 x){return mod(((x*34.)+1.)*x,289.);}
    float snoise(vec3 v){
        const vec2 C=vec2(1./6.,1./3.); const vec4 D=vec4(0.,.5,1.,2.);
        vec3 i=floor(v+dot(v,C.yyy)), x0=v-i+dot(i,C.xxx);
        vec3 g=step(x0.yzx,x0.xyz), l=1.-g, i1=min(g.xyz,l.zxy), i2=max(g.xyz,l.zxy);
        vec3 x1=x0-i1+C.xxx, x2=x0-i2+2.*C.xxx, x3=x0-1.+3.*C.xxx;
        i=mod(i,289.);
        vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
        vec3 ns=(1./7.)*D.wyz-D.xzx; vec4 j=p-49.*floor(p*ns.z*ns.z), x_=floor(j*ns.z), y_=floor(j-7.*x_);
        vec4 x=x_*ns.x+ns.yyyy, y=y_*ns.x+ns.yyyy, h=1.-abs(x)-abs(y);
        vec4 b0=vec4(x.xy,y.xy), b1=vec4(x.zw,y.zw), s0=floor(b0)*2.+1., s1=floor(b1)*2.+1., sh=-step(h,vec4(0.));
        vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy, a1=b1.xzyw+s1.xzyw*sh.zzww;
        vec3 p0=vec3(a0.xy,h.x), p1=vec3(a0.zw,h.y), p2=vec3(a1.xy,h.z), p3=vec3(a1.zw,h.w);
        vec4 n=1.79284291400159-.85373472095314*vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3));
        p0*=n.x;p1*=n.y;p2*=n.z;p3*=n.w;
        vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.); m*=m;
        return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
    }`;

    const BODY_VS = `#version 300 es
    precision highp float;
    in vec2 aUV; uniform float uTime,uAmp,uScale,uTube; uniform vec3 uMix,uOffset; uniform vec4 uPoke,uPlace; uniform mat3 uRot;
    out vec3 vN,vP; out float vG; const float D=5.2, TAU=6.2831853; ${NOISE}
    vec3 knot(float t){ float r=2.+cos(3.*t); return vec3(r*cos(2.*t),r*sin(2.*t),1.25*sin(3.*t))/3.1; }
    vec3 shape(vec2 uv){                                                   // mélange de trois formes : anneau, sphère, nœud
        float a=uv.x*TAU, b=uv.y*TAU; vec3 p=vec3(0.);
        if(uMix.x>.001){ vec3 c=vec3(sin(a),cos(a),0.); float w=1.+.32*snoise(vec3(c.xy*.75,uTime*.3)); p+=uMix.x*(c+(c*cos(b)+vec3(0.,0.,1.)*sin(b))*uTube*w); }
        if(uMix.y>.001){ float h=clamp(uv.y,.004,.996)*TAU*.5; p+=uMix.y*.86*vec3(sin(h)*sin(a),cos(h),sin(h)*cos(a)); }
        if(uMix.z>.001){
            vec3 c=knot(a), t=normalize(knot(a+.01)-c), n=normalize(knot(a+.01)+c); n=normalize(n-t*dot(n,t)); vec3 m=cross(t,n);
            p+=uMix.z*(c+(n*cos(b)+m*sin(b))*(.2+.05*snoise(c*1.5+uTime*.4)));
        }
        vec3 d=normalize(p+1e-5);
        float n=snoise(p*.95+vec3(0.,uTime*.28,uTime*.12))*uAmp+snoise(p*1.9-vec3(uTime*.35,0.,0.))*uAmp*.16;
        float q=distance(p,uPoke.xyz);
        return p+d*(n+uPoke.w*exp(-q*1.7)*sin(q*8.-uTime*11.)*.15);
    }
    void main(){
        vec3 p=shape(aUV); vec2 e=vec2(.0035,0.);
        vN=uRot*normalize(cross(shape(aUV+e.yx*2.)-p,shape(aUV+e.xy)-p)+1e-9);
        vP=uRot*p*uScale+uOffset; vG=p.x+p.y;
        float w=D-vP.z; gl_Position=vec4(uPlace.xy*w+vP.xy*uPlace.zw*D,-vP.z*.24*w,w);
    }`;

    const BODY_FS = `#version 300 es
    precision highp float;
    in vec3 vN,vP; in float vG; out vec4 o; uniform vec3 uColor; uniform float uDark,uAlpha,uTime;
    vec3 env(vec3 r){                                                      // lumières de studio imaginaires, reflétées par la matière
        vec3 low=mix(vec3(.55,.6,.98),vec3(.02,.02,.2),uDark), high=mix(vec3(1.),vec3(.36,.44,1.),uDark);
        vec3 c=mix(low,high,smoothstep(-.7,.8,r.y));
        float key=smoothstep(.34,.26,length((r.xy-vec2(-.42,.6))*vec2(1.,1.5)));
        float strip=smoothstep(.12,.05,abs(r.x-.74+r.y*.12))*smoothstep(.62,.4,abs(r.y-.05));
        float band=smoothstep(.2,.0,abs(r.y+.2))*.4+smoothstep(.16,.0,abs(r.y-.86))*.5;
        return c+key*1.8+strip*1.2+band;
    }
    void main(){
        vec3 V=normalize(vec3(0.,0.,5.2)-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
        float ndv=clamp(dot(N,V),0.,1.), fres=pow(1.-ndv,3.), dif=dot(N,normalize(vec3(-.45,.75,.6)))*.5+.5;
        vec3 deep=mix(uColor*uColor*.45,vec3(.04,.05,.62),.62);
        vec3 c=mix(deep,uColor,smoothstep(.2,.95,dif))+uColor*pow(1.-ndv,1.6)*.22;
        vec3 film=.5+.5*cos(6.2831*(vec3(.02,.36,.68)+ndv*1.1+vG*.22+N.y*.25+uTime*.03)); // reflets d'huile
        c=mix(c,film*mix(1.05,1.2,uDark),smoothstep(.0,.62,fres*1.9)*.86);
        c=c*.86+env(reflect(-V,N))*(.2+fres*.5);
        o=vec4(c,1.)*uAlpha;
    }`;

    // Poussière lumineuse : des points au repos, des traits quand la page défile vite
    const STAR_VS = `#version 300 es
    precision highp float;
    in vec4 aStar; uniform float uTravel,uStreak,uRatio; out float vA;
    void main(){
        float z=1.-fract(aStar.z+uTravel); float zz=max(z+aStar.w*(uStreak+.0022),.02);
        vA=smoothstep(1.,.75,z)*smoothstep(.02,.2,z)*(1.-aStar.w*.8);
        gl_Position=vec4(aStar.x/zz/uRatio,aStar.y/zz,.99,1.);
    }`;
    const STAR_FS = `#version 300 es
    precision highp float;
    in float vA; uniform vec4 uTint; out vec4 o; void main(){ o=vec4(uTint.rgb,1.)*uTint.a*vA; }`;

    // Tous les programmes se compilent en même temps : on lance d'abord program(), on attend le résultat ensuite, dans check()
    const program = (vs, fs, slots = ['aUV', 'aStar'], feedback) => {
        const p = gl.createProgram();
        for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            gl.attachShader(p, s);
        }
        slots.forEach((name, i) => gl.bindAttribLocation(p, slots.length > 2 ? i : 0, name));
        if (feedback) gl.transformFeedbackVaryings(p, feedback, gl.SEPARATE_ATTRIBS);
        gl.linkProgram(p);
        return { p, u: {} };
    };
    const check = ({ p, u }) => {
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            const logs = gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n');
            throw new Error(`Scène 3D : ${gl.getProgramInfoLog(p)} ${logs}`);
        }
        for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const { name } = gl.getActiveUniform(p, i);
            u[name] = gl.getUniformLocation(p, name);
        }
    };
    const body = program(BODY_VS, BODY_FS), star = program(STAR_VS, STAR_FS);
    let grains = null;
    try {
        grains = window.Grains?.(gl, program, () => once()) || null;
        grains?.programs.forEach(check);
        grains?.begin();
    } catch (error) {
        console.warn(error.message);
        grains = null;
    }
    if (!grains) root.classList.add('no-grains');
    try {
        [body, star].forEach(check);
    } catch (error) {
        console.warn(error.message);
        root.classList.add('no-gl');
        return;
    }

    /* ---------- Géométrie ---------- */
    const mesh = (data, size, index) => {
        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
        if (index) {
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
        }
        return { vao, count: index ? index.length : data.length / size };
    };
    const grid = (cols, rows) => {
        const v = [], f = [];
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
            v.push(i / cols, j / rows);
            if (i < cols && j < rows) {
                const k = j * (cols + 1) + i;
                f.push(k, k + cols + 1, k + 1, k + 1, k + cols + 1, k + cols + 2);
            }
        }
        return mesh(v, 2, f);
    };
    const light = innerWidth < 760;
    const big = light ? grid(200, 60) : grid(260, 64), small = grid(64, 40);
    const starData = [];
    for (let i = 0; i < (light ? 300 : 560); i++) {
        const x = (Math.random() * 2 - 1) * 1.6, y = (Math.random() * 2 - 1) * .95, z = Math.random();
        starData.push(x, y, z, 0, x, y, z, 1);
    }
    const stars = mesh(starData, 4);

    /* ---------- État ---------- */
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const GREEN = rgb('#1fee55'), FORMS = { ring: [1, 0, 0], drop: [0, 1, 0], knot: [0, 0, 1] };
    const me = { x: 0, y: 0, r: 0, tx: 0, ty: 0, mix: [1, 0, 0], color: [...GREEN], ready: false };
    let tint = null, pointer = null, poke = 0, pokeDir = [0, 0, 1], spin = 0, turn = 0, birth = still.matches ? 1 : 0, inPortal = true;
    let time = 0, travel = 0, speed = 0, W = 0, H = 0, quality = 1, last = 0, lastScroll = scrollY, crossing = 0, running = false, frames = 0, drawn = true;
    let paces = [], elapsed = 0, warmup = 40, tries = 0, first = 0, capped = false, over = false;
    const ease = (from, to, rate, dt) => from + (to - from) * (1 - Math.exp(-rate * dt));
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

    const resize = () => {
        W = root.clientWidth; H = innerHeight;
        const dpr = Math.min(devicePixelRatio || 1, W < 760 ? 1.75 : 2) * quality;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        gl.viewport(0, 0, canvas.width, canvas.height);
    };

    // L'emplacement le plus proche du milieu de l'écran l'emporte
    const target = () => {
        let best = null, score = Infinity;
        for (const el of spots) {
            const b = el.getBoundingClientRect();
            if (!b.width || !b.height) continue;
            const y = b.top + b.height / 2, d = Math.abs(y - H / 2);
            if (d < score) { score = d; best = { el, x: b.left + b.width / 2, y, r: Math.min(b.width, b.height) / 2 * .8 }; }
        }
        return best;
    };

    const rotation = (yaw, pitch) => {
        const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
        return [cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx];
    };

    // La matière liquide, puis les grains de lumière par-dessus (dt = pas de calcul, borné ; lapse = temps vraiment écoulé)
    const draw = (dt, lapse = dt) => {
        const scroll = scrollY - lastScroll, liquid = drawLiquid(dt);
        let lights = false;
        try {
            lights = grains?.draw({ dt, lapse, time, W, H, scroll, pointer, dark: root.classList.contains('dark-mode') ? 1 : 0, through: crossing, still: still.matches, ring: me.r });
        } catch (error) {                                                  // en cas de souci, le reste de la scène continue sans les grains
            console.warn(error.message);
            grains = null;
            gl.disable(gl.RASTERIZER_DISCARD); gl.depthMask(true); gl.bindVertexArray(null); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
            root.classList.remove('grains');
            root.classList.add('no-grains');
        }
        return Boolean(liquid || lights);
    };

    const drawLiquid = dt => {
        const scroll = scrollY - lastScroll;
        lastScroll = scrollY;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        let form = FORMS.ring, alpha = 1, wanted = GREEN, tilt = 0, tube = .12;

        // Traversée de l'anneau : il grandit jusqu'à dépasser les bords de l'écran
        const p = portal?.getBoundingClientRect();
        const from = light ? H * .1 : 0, length = H * .56;
        const through = p && !still.matches ? clamp((scrollY - from) / length, 0, 1) : 0;
        crossing = through;
        const wasPortal = inPortal;
        inPortal = Boolean(p) && (still.matches ? p.bottom > 0 : scrollY < from + length);
        if (inPortal) {
            const go = through * through * (3 - 2 * through), start = portal.offsetWidth * .525;
            me.x = (p.left + p.width / 2) * (1 - go) + W / 2 * go;
            me.y = (p.top + p.height / 2) * (1 - go) + H / 2 * go;
            me.r = start + (Math.hypot(W, H) * .66 - start) * go * go;
            tube = .12 - go * .03;
            alpha = clamp((1 - through) * 5, 0, 1);
            tilt = 1 - go * .8;
            me.ready = true;
        } else {
            const spot = target();
            if (!spot) return false;
            form = FORMS[spot.el.dataset.spot] || FORMS.drop;
            if (spot.el.hasAttribute('data-tint') && tint) wanted = tint;
            if (wasPortal || still.matches || !me.ready) { Object.assign(me, { x: spot.x, y: spot.y, r: still.matches ? spot.r : spot.r * .2, ready: true }); me.mix = [...form]; }
            else {
                me.y -= scroll;                                            // reste collée à la page…
                me.x = ease(me.x, spot.x, 5, dt); me.y = ease(me.y, spot.y, 5, dt); me.r = ease(me.r, spot.r, 5, dt); // …et glisse vers sa place
            }
            tilt = 1;
            turn += dt * .3;
        }
        me.mix = me.mix.map((m, i) => still.matches ? form[i] : ease(m, form[i], inPortal ? 14 : 4, dt));
        me.color = me.color.map((c, i) => still.matches ? wanted[i] : ease(c, wanted[i], 5, dt));

        // S'incline vers le pointeur
        const lx = pointer ? clamp((pointer.x - me.x) / W * 2, -1, 1) : Math.sin(time * .5) * .4, ly = pointer ? clamp((pointer.y - me.y) / H * 2, -1, 1) : Math.cos(time * .37) * .35;
        me.tx = ease(me.tx, still.matches ? 0 : lx, 4, dt); me.ty = ease(me.ty, still.matches ? 0 : ly, 4, dt);

        birth = Math.min(1, birth + dt / 1.5);
        const born = 1 - Math.pow(1 - birth, 3);
        poke = ease(poke, 0, 2.4, dt); spin = ease(spin, 0, 2.2, dt);
        speed = still.matches ? 0 : ease(speed, clamp(scroll / 60, -1.6, 1.6), 9, dt);
        travel += dt * .006 + scroll * .00009;

        const dark = root.classList.contains('dark-mode') ? 1 : 0;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

        gl.disable(gl.DEPTH_TEST);
        gl.useProgram(star.p);
        gl.uniform1f(star.u.uTravel, ((travel % 1) + 1) % 1);
        gl.uniform1f(star.u.uStreak, Math.abs(speed) * .11);
        gl.uniform1f(star.u.uRatio, Math.max(W / H, .7));
        gl.uniform4fv(star.u.uTint, dark ? [.72, .8, 1, .8] : [.16, .18, .75, .4]);
        gl.bindVertexArray(stars.vao);
        gl.drawArrays(gl.LINES, 0, stars.count);

        const visible = me.r > 1 && alpha > 0 && me.y > -me.r * 1.7 && me.y < H + me.r * 1.7;
        if (!visible) return false;
        gl.enable(gl.DEPTH_TEST);
        const float = still.matches || inPortal ? 0 : Math.sin(time * 1.3) * .05, r = me.r * (inPortal ? .6 + .4 * born : 1);
        gl.useProgram(body.p);
        const u = body.u;
        const yaw = me.tx * (inPortal ? .2 : .5) * tilt + spin + (inPortal ? .06 * tilt : form === FORMS.knot || form === FORMS.ring ? turn : 0);
        gl.uniform4f(u.uPlace, me.x / W * 2 - 1, 1 - (me.y + float * me.r) / H * 2, r / W * 2, r / H * 2);
        gl.uniformMatrix3fv(u.uRot, false, rotation(yaw, (me.ty * (inPortal ? .2 : .34) + (inPortal ? -.05 : .15)) * tilt));
        gl.uniform3fv(u.uColor, me.color);
        gl.uniform1f(u.uDark, dark); gl.uniform1f(u.uAlpha, alpha * born); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uTube, tube);
        gl.uniform3fv(u.uMix, me.mix); gl.uniform4f(u.uPoke, ...pokeDir, poke);
        gl.uniform1f(u.uAmp, .035 + me.mix[1] * .085 + (1 - born) * .5 + Math.min(Math.abs(speed), 1) * .08 * (1 - through));
        gl.uniform3f(u.uOffset, 0, 0, 0); gl.uniform1f(u.uScale, 1);
        gl.bindVertexArray(big.vao);
        gl.drawElements(gl.TRIANGLES, big.count, gl.UNSIGNED_SHORT, 0);

        // Gouttes en orbite
        gl.uniform3f(u.uMix, 0, 1, 0); gl.uniform1f(u.uAmp, .07);
        gl.bindVertexArray(small.vao);
        [[1.3, .1, .55, 0, .42], [1.24, .06, -.8, 2.1, -.7], [1.38, .045, .42, 4, .55]].forEach(([radius, size, rate, phase, lean]) => {
            const a = time * rate + phase;
            gl.uniform3f(u.uOffset, Math.cos(a) * radius, Math.sin(a) * radius * lean, Math.sin(a) * radius * .8);
            gl.uniform1f(u.uScale, size);
            gl.drawElements(gl.TRIANGLES, small.count, gl.UNSIGNED_SHORT, 0);
        });
        return true;
    };

    /* ---------- Boucle ---------- */
    const adapt = pace => {
        if (pace > .12 || (tries > 1 && pace > .05)) { giveUp(); return; }       // même allégée, la scène reste saccadée : on s'en passe
        if (pace < .024 || capped) return;
        if (tries === 2 && pace > first * .85) { capped = true; quality = 1; }   // c'est l'appareil qui limite la cadence (économie d'énergie) : inutile d'abîmer l'image
        else if (quality > .5) { if (!tries++) first = pace; quality = Math.max(.5, quality * .8); }
        else return;
        grains?.density(quality * quality);
        resize();
    };
    // Durée d'image habituelle (médiane) sur 45 images, ou sur 1,5 s quand l'appareil est lent. Le démarrage ne compte pas.
    const measure = raw => {
        elapsed += raw;
        if (warmup > 0) { if (!--warmup || elapsed > 2.5) warmup = elapsed = 0; return; }
        paces.push(raw);
        if (paces.length < 45 && (elapsed < 1.5 || paces.length < 8)) return;    // 8 images au moins : une longue pause isolée ne compte pas
        const pace = paces.sort((a, b) => a - b)[paces.length >> 1];
        paces = []; elapsed = 0;
        adapt(pace);
    };
    // Passe à la version fixe. Des parties de la page changent de hauteur : ce que le visiteur regarde doit rester en place.
    const giveUp = () => {
        if (over) return;
        over = true; running = false;
        const seen = document.elementFromPoint(W / 2, H / 2), mark = seen?.closest('.hero') ? null : seen?.closest('.film-stage') || seen;
        const top = mark?.getBoundingClientRect().top;
        root.style.overflowAnchor = 'none';                                      // sinon le navigateur corrigerait aussi, donc deux fois
        root.classList.remove('gl', 'grains');
        root.classList.add('no-gl', 'no-grains');
        document.querySelectorAll('.is-lit').forEach(el => el.classList.remove('is-lit'));
        canvas.remove();
        delete window.Scene;
        if (mark) scrollBy({ top: mark.getBoundingClientRect().top - top, behavior: 'instant' });
        requestAnimationFrame(() => { root.style.overflowAnchor = ''; });
    };
    const frame = now => {
        if (!running) return;
        const raw = last ? (now - last) / 1000 : 1 / 60, dt = Math.min(raw, .05);
        last = now;
        time += dt;
        // Rien à l'écran et page immobile : une image sur trois suffit, pour ménager la batterie
        if (drawn || scrollY !== lastScroll || Math.abs(speed) > .02 || frames++ % 3 === 0) drawn = draw(dt, Math.min(raw, .5));
        // Appareil trop lent : on baisse la finesse de l'image plutôt que la fluidité
        measure(raw);
        requestAnimationFrame(frame);
    };
    const once = () => { if (still.matches && !over) requestAnimationFrame(() => draw(1)); };
    const play = () => {
        const go = !document.hidden && !still.matches && !over;
        if (go && !running) { running = true; last = 0; requestAnimationFrame(frame); } else if (!go) running = false;
        once();
    };

    /* ---------- Interactions ---------- */
    const touch = (x, y) => {
        const v = [clamp((x - me.x) / (me.r || 1), -1.1, 1.1), clamp(-(y - me.y) / (me.r || 1), -1.1, 1.1), .3];
        pokeDir = v;
        poke = 1;
    };
    addEventListener('pointermove', e => { pointer = { x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' }; }, { passive: true });
    root.addEventListener('pointerleave', () => { pointer = null; });
    [portal, ...spots].forEach(el => el?.addEventListener('click', e => touch(e.clientX, e.clientY)));
    portal?.addEventListener('click', e => grains?.shatter(e.clientX, e.clientY));
    document.addEventListener('visibilitychange', play);
    still.addEventListener('change', () => { birth = 1; play(); });
    addEventListener('scroll', once, { passive: true });
    addEventListener('resize', () => { resize(); once(); });
    new MutationObserver(once).observe(root, { attributes: true, attributeFilter: ['class'] });
    canvas.addEventListener('webglcontextlost', giveUp);

    window.Scene = {
        color(hex) { tint = rgb(hex); once(); },
        ripple() { touch(me.x + (Math.random() - .5) * me.r, me.y + (Math.random() - .5) * me.r); },
        celebrate() { this.ripple(); spin = Math.PI * 2; if (!still.matches) grains?.celebrate(clamp(me.x, 0, W), clamp(me.y, 0, H), clamp(me.r, 60, H / 3)); }
    };

    document.body.prepend(canvas);
    root.classList.add('gl');
    resize();
    play();
})();
