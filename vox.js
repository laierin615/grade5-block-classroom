// 方塊場景：〈送別〉與〈秋夜寄丘員外〉。由 index.html 的 poemstep 事件驅動。
let THREE;
try { THREE = await import('./vendor/three.module.min.js'); }
catch (e) {
  try { THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js'); }
  catch (e2) { THREE = null; }
}

const hosts = { sb: document.getElementById('vx-sb'), qy: document.getElementById('vx-qy') };
const fail = () => Object.values(hosts).forEach(h => { if (h) h.innerHTML = '<p class="vfail">這台電腦無法顯示 3D 場景。直接點右邊的詩句上課就可以，字詞和白話都會出現。</p>'; });

if (!THREE) fail(); else start();

function start() {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rng = s => () => (s = s * 16807 % 2147483647) / 2147483647;
  const approach = (cur, tgt, dt, k = 3) => cur + (tgt - cur) * Math.min(1, dt * k);
  const step = (cur, tgt, dt, speed) => cur < tgt ? Math.min(tgt, cur + dt * speed) : Math.max(tgt, cur - dt * speed);
  const geoCache = {};
  const boxGeo = (w, h, d) => geoCache[w + '_' + h + '_' + d] ||= new THREE.BoxGeometry(w, h, d);

  // ---- 方塊批次 ----
  function voxMesh(list, seed = 7) {
    const m = new THREE.InstancedMesh(boxGeo(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), list.length);
    const M = new THREE.Matrix4(), col = new THREE.Color(), r = rng(seed);
    list.forEach((v, i) => {
      M.makeTranslation(v[0], v[1], v[2]); m.setMatrixAt(i, M);
      col.set(v[3]); col.multiplyScalar(1 + (r() - .5) * 2 * (v[4] ?? .07)); m.setColorAt(i, col);
    });
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  function cube(size, color, opts = {}) {
    const mat = opts.basic ? new THREE.MeshBasicMaterial({ color, transparent: !!opts.opacity, opacity: opts.opacity ?? 1 })
      : new THREE.MeshLambertMaterial({ color, emissive: opts.emissive ?? 0x000000, transparent: opts.opacity !== undefined, opacity: opts.opacity ?? 1, depthWrite: opts.opacity === undefined });
    const m = new THREE.Mesh(boxGeo(size[0], size[1], size[2]), mat);
    m.castShadow = !opts.noShadow; m.receiveShadow = true; return m;
  }
  // 方塊人（通用造型，不是任何遊戲角色）
  function person(robe, extra) {
    const g = new THREE.Group(), add = (s, c, x, y, z) => { const m = cube(s, c); m.position.set(x, y, z); g.add(m); return m; };
    const dark = new THREE.Color(robe).multiplyScalar(.7).getHex();
    add([.5, .42, .32], dark, 0, .21, 0);
    add([.52, .66, .34], robe, 0, .75, 0);
    g.userData.armL = add([.15, .58, .16], robe, -.34, .8, 0);
    g.userData.armR = add([.15, .58, .16], robe, .34, .8, 0);
    add([.42, .42, .42], 0xf1cfa2, 0, 1.31, 0);
    add([.46, .14, .46], 0x2b2118, 0, 1.56, 0);
    add([.07, .07, .03], 0x2b2118, -.09, 1.33, .22); add([.07, .07, .03], 0x2b2118, .09, 1.33, .22);
    if (extra === 'hat') add([.24, .2, .24], 0x1f1f1f, 0, 1.73, 0);
    if (extra === 'pack') add([.34, .36, .2], 0xc9a46b, 0, .9, -.27);
    return g;
  }
  function pine(list, x, z, base, r) {
    const t = 2 + Math.floor(r() * 2);
    for (let y = 0; y < t; y++) list.push([x, base + y, z, 0x5a3a1e, .05]);
    const top = base + t; const layers = [[2, 0], [1, 1], [1, 2], [0, 3]];
    layers.forEach(([rad, dy]) => { for (let i = -rad; i <= rad; i++) for (let k = -rad; k <= rad; k++) { if (rad === 2 && Math.abs(i) === 2 && Math.abs(k) === 2) continue; list.push([x + i, top + dy, z + k, 0x2f6b33, .12]); } });
    return top + 3;
  }

  // ---- 共用場景殼：渲染、拖曳、尺寸 ----
  const scenes = {};
  function shell(id, opt) {
    const host = hosts[id]; if (!host) return null;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch (e) { return null; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(34, 1.6, .1, 400);
    const S = { id, host, renderer, scene, cam, step: 0, az: opt.az, el: opt.el, dist: opt.dist, target: new THREE.Vector3(...opt.target), visible: true, drag: null, idle: 0, t: 0 };
    const place = () => {
      const sway = S.drag ? 0 : Math.sin(S.t * .25) * .05 * Math.min(1, S.idle / 3);
      const a = S.az + sway, c = Math.cos(S.el) * S.dist;
      cam.position.set(S.target.x + c * Math.sin(a), S.target.y + Math.sin(S.el) * S.dist, S.target.z + c * Math.cos(a));
      cam.lookAt(S.target);
    };
    S.place = place;
    const resize = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    new ResizeObserver(resize).observe(host); resize();
    new IntersectionObserver(es => { S.visible = es[0].isIntersecting; }).observe(host);
    const cv = renderer.domElement;
    cv.addEventListener('pointerdown', e => { S.drag = { x: e.clientX, y: e.clientY, az: S.az, el: S.el }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!S.drag) return; S.az = clamp(S.drag.az - (e.clientX - S.drag.x) * .008, opt.az - 1.1, opt.az + 1.1); S.el = clamp(S.drag.el + (e.clientY - S.drag.y) * .006, .18, 1.15); S.idle = 0; });
    const up = () => { S.drag = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('dblclick', () => { S.az = opt.az; S.el = opt.el; });
    scenes[id] = S;
    return S;
  }

  // ================= 〈送別〉 =================
  function buildSB() {
    const S = shell('sb', { az: .3, el: .42, dist: 41, target: [13.5, 3.5, 8] }); if (!S) return;
    const { scene } = S, W = 28, D = 18, r = rng(11);
    const peaks = [[5, 1, 7, 6], [14, 0, 10, 7.5], [23, 1, 8, 6.5], [19, 5, 4, 4], [9, 5, 3, 3.5]];
    const H = (x, z) => { let h = 1; if (z < 9) for (const [px, pz, ph, pr] of peaks) { const d = Math.hypot(x - px, (z - pz) * 1.1); h = Math.max(h, 1 + Math.round(ph * Math.max(0, 1 - d / pr) ** 1.15)); } return h; };
    const route = [[9, 14], [10.5, 13], [13, 12], [15.5, 10.5], [18, 9], [20, 7.5], [21.5, 6]];
    const path = new Set();
    const pathPts = [[4, 16], [6.5, 15], [9, 14], ...route.slice(1)];
    for (let i = 0; i < pathPts.length - 1; i++) { const [ax, az] = pathPts[i], [bx, bz] = pathPts[i + 1]; for (let t = 0; t <= 1; t += .1) path.add(Math.round(lerp(ax, bx, t)) + ',' + Math.round(lerp(az, bz, t))); }
    const hut = (x, z) => x >= 1 && x <= 6 && z >= 11 && z <= 14;
    const list = [];
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      const h = H(x, z), onPath = path.has(x + ',' + z);
      for (let y = Math.max(0, h - 4); y < h; y++) {
        let c;
        if (y === h - 1) c = onPath ? 0xc9b083 : h >= 9 ? 0xf3f6f8 : h >= 7 ? 0x8d8f91 : 0x5fa83c;
        else c = y >= h - 3 ? 0x8a5a2c : 0x7b7d80;
        list.push([x, y, z, c, y === h - 1 && !onPath && h < 7 ? .09 : .07]);
      }
    }
    // 小屋
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 6; x++) for (let z = 11; z <= 14; z++) {
      const edge = x === 1 || x === 6 || z === 11 || z === 14; if (!edge) continue;
      if (z === 14 && x === 4 && y <= 2) continue;
      if (z === 14 && x === 2 && y === 2) continue;
      const corner = (x === 1 || x === 6) && (z === 11 || z === 14);
      list.push([x, y, z, corner ? 0x6b4a2b : 0xb07a3f, .07]);
    }
    [[4, 0, 7, 10, 15], [5, 1, 6, 11, 14], [6, 2, 5, 12, 13]].forEach(([y, x0, x1, z0, z1]) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) list.push([x, y, z, 0x5b3a22, .08]); });
    [[9, 3], [12, 6], [25, 7], [2, 6], [27, 3], [4, 3], [20, 1], [27, 9]].forEach(([x, z]) => { if (!path.has(x + ',' + z) && !hut(x, z)) pine(list, x, z, H(x, z), r); });
    scene.add(voxMesh(list, 5));
    // 門（可以開關）
    const doorPivot = new THREE.Group(); doorPivot.position.set(3.5, 1.5, 14.44);
    const door = cube([1, 2, .12], 0x7a4e26); door.position.set(.5, 0, 0); doorPivot.add(door); scene.add(doorPivot);
    const win = cube([.9, .9, .1], 0x2a2018, { noShadow: true }); win.position.set(2, 2, 14.46); scene.add(win);
    // 草叢與小花
    const tufts = [], flowers = new THREE.Group();
    const tuftMat = new THREE.MeshLambertMaterial({ color: 0xb3a56e });
    const tuftGroup = new THREE.Group();
    for (let n = 0; n < 70; n++) {
      const x = r() * 27, z = 9.5 + r() * 8; if (path.has(Math.round(x) + ',' + Math.round(z)) || hut(Math.round(x), Math.round(z))) continue;
      const m = new THREE.Mesh(boxGeo(.22, .3 + r() * .25, .22), tuftMat); m.position.set(x, .62, z); m.castShadow = true; tuftGroup.add(m); tufts.push(m);
      if (n % 3 === 0) { const f = cube([.22, .22, .22], [0xff8fb1, 0xffd84d, 0xffffff][n % 3 === 0 ? (n / 3) % 3 : 0]); f.position.set(x + .2, .85, z + .1); f.scale.setScalar(.001); flowers.add(f); }
    }
    scene.add(tuftGroup, flowers);
    // 人物
    const poet = person(0x2f5d6b, 'hat'), friend = person(0x9a3b31, 'pack');
    poet.scale.setScalar(1.35); friend.scale.setScalar(1.35);
    scene.add(poet, friend);
    // 太陽、雲、天空
    const sun = cube([2.6, 2.6, 2.6], 0xffe066, { basic: true }); scene.add(sun);
    const clouds = [];
    for (let n = 0; n < 5; n++) { const g = new THREE.Group(); const w = 3 + Math.floor(r() * 4); for (let i = 0; i < w; i++) for (let k = 0; k < 2; k++) if (r() > .2) { const c = cube([1.2, .5, 1.2], 0xffffff, { opacity: .92, noShadow: true }); c.position.set(i * 1.2, 0, k * 1.2); g.add(c); } g.position.set(r() * 40 - 6, 15 + r() * 3, -4 + r() * 12); scene.add(g); clouds.push(g); }
    const hemi = new THREE.HemisphereLight(0xd8ecff, 0x5a4a3a, .95); scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xffffff, 1.7); dir.castShadow = true; dir.shadow.mapSize.set(2048, 2048);
    Object.assign(dir.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 }); dir.target.position.set(13.5, 0, 8.5); scene.add(dir, dir.target);
    scene.fog = new THREE.Fog(0x8ec9f0, 45, 95);
    // 問號與視線
    const qm = new THREE.Group();
    ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'].forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') { const c = cube([.42, .42, .42], 0xd23b2f, { emissive: 0x5a0d08 }); c.position.set((i - 2) * .42, (6 - j) * .42, 0); qm.add(c); } }));
    scene.add(qm);
    const gaze = []; for (let i = 0; i < 12; i++) { const c = cube([.18, .18, .18], 0xffd34d, { basic: true }); c.castShadow = false; scene.add(c); gaze.push(c); }
    const endH = H(21.5 | 0, 6) - .5;
    // 路線工具
    const poly = pts => { const seg = []; let L = 0; for (let i = 0; i < pts.length - 1; i++) { const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push([pts[i], pts[i + 1], L, l]); L += l; } return { seg, L }; };
    const at = (P, d) => { d = clamp(d, 0, P.L); for (const [a, b, s, l] of P.seg) if (d <= s + l + 1e-6) { const t = (d - s) / l; return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), Math.atan2(b[0] - a[0], b[1] - a[1])]; } const s = P.seg[P.seg.length - 1]; return [s[1][0], s[1][1], 0]; };
    const fRoute = poly(route), pRoute = poly([[8, 14], [6, 15], [4, 15.4]]);
    const st = { fd: 0, pd: 0, dusk: 0, door: 0, spring: 0, q: 0 };
    const sky = new THREE.Color(), dayC = new THREE.Color(0x8ec9f0), duskC = new THREE.Color(0xf0a06a), sunA = new THREE.Color(0xffe066), sunB = new THREE.Color(0xff7a3a), tuftA = new THREE.Color(0xb3a56e), tuftB = new THREE.Color(0x58b84a), white = new THREE.Color(0xffffff), warm = new THREE.Color(0xffb37a);
    S.update = dt => {
      const s = S.step;
      st.fd = step(st.fd, s >= 1 ? fRoute.L : 0, dt, 3.2);
      st.pd = step(st.pd, s >= 2 ? pRoute.L : 0, dt, 2.2);
      st.dusk = approach(st.dusk, s >= 2 ? 1 : 0, dt, 1.2);
      st.door = approach(st.door, s >= 2 && st.pd >= pRoute.L - .05 ? 1 : 0, dt, 3);
      st.spring = approach(st.spring, s >= 3 ? 1 : 0, dt, 1.5);
      st.q = approach(st.q, s >= 4 ? 1 : 0, dt, 2.5);
      // 朋友
      const walkingF = Math.abs(st.fd - (s >= 1 ? fRoute.L : 0)) > .01;
      const [fx, fz, fa] = st.fd > 0 ? at(fRoute, st.fd) : [9, 14, -Math.PI / 2];
      const fh = H(Math.round(fx), Math.round(fz)) - .5;
      friend.position.set(fx, fh + (walkingF ? Math.abs(Math.sin(S.t * 9)) * .08 : 0), fz);
      friend.rotation.y = st.fd > 0 ? fa : -Math.PI / 2;
      friend.userData.armL.rotation.x = walkingF ? Math.sin(S.t * 9) * .6 : 0; friend.userData.armR.rotation.x = -friend.userData.armL.rotation.x;
      // 詩人
      const walkingP = Math.abs(st.pd - (s >= 2 ? pRoute.L : 0)) > .01;
      const [px, pz, pa] = st.pd > 0 ? at(pRoute, st.pd) : [8, 14, Math.PI / 2];
      poet.position.set(px, .5 + (walkingP ? Math.abs(Math.sin(S.t * 8)) * .07 : 0), pz);
      let face = st.pd > 0 ? pa : Math.PI / 2;
      if (!walkingP && st.pd >= pRoute.L - .05) face = s >= 4 ? Math.atan2(fx - px, fz - pz) : Math.PI;
      poet.rotation.y = face;
      poet.userData.armR.rotation.x = s === 1 && !walkingP ? -2.4 + Math.sin(S.t * 6) * .4 : (walkingP ? Math.sin(S.t * 8) * .6 : 0);
      poet.userData.armL.rotation.x = walkingP ? -Math.sin(S.t * 8) * .6 : 0;
      // 門、天色、太陽
      doorPivot.rotation.y = lerp(-1.75, 0, st.door);
      sky.copy(dayC).lerp(duskC, st.dusk); scene.background = sky; scene.fog.color.copy(sky);
      sun.position.set(25, lerp(17, 5.5, st.dusk), lerp(-6, -9, st.dusk)); sun.material.color.copy(sunA).lerp(sunB, st.dusk);
      dir.position.set(lerp(20, 30, st.dusk), lerp(30, 10, st.dusk), lerp(20, -4, st.dusk)); dir.intensity = lerp(1.7, 1.15, st.dusk); dir.color.copy(white).lerp(warm, st.dusk);
      hemi.intensity = lerp(.95, .82, st.dusk);
      clouds.forEach((c, i) => { c.position.x += dt * (.35 + i * .05); if (c.position.x > 36) c.position.x = -10; c.children.forEach(k => k.material.color.copy(white).lerp(new THREE.Color(0xffc9a8), st.dusk)); });
      // 春草
      tuftMat.color.copy(tuftA).lerp(tuftB, st.spring);
      flowers.children.forEach((f, i) => f.scale.setScalar(Math.max(.001, clamp(st.spring * 1.6 - (i % 5) * .12, 0, 1))));
      // 問號
      qm.visible = st.q > .01; qm.scale.setScalar(Math.max(.001, st.q)); qm.position.set(21.5, endH + 4.2 + Math.sin(S.t * 2) * .2, 6); qm.rotation.y = S.az;
      const hx = poet.position.x, hy = poet.position.y + 1.9, hz = poet.position.z, tx = 21.5, ty = endH + 3.6, tz = 6;
      gaze.forEach((g, i) => { const t = (i + 1) / (gaze.length + 1); g.position.set(lerp(hx, tx, t), lerp(hy, ty, t) + Math.sin(t * Math.PI) * 1.5, lerp(hz, tz, t)); g.scale.setScalar(Math.max(.001, clamp(st.q * 1.8 - t, 0, 1))); g.visible = st.q > .01; });
    };
  }

  // ================= 〈秋夜寄丘員外〉 =================
  function buildQY() {
    const S = shell('qy', { az: .25, el: .36, dist: 42, target: [13.5, 4, 7] }); if (!S) return;
    const { scene } = S, W = 28, D = 16, r = rng(23);
    const peaks = [[19, 0, 8, 6], [25, 1, 11, 6.5], [22, 3, 5, 4], [16, 1, 5, 4]];
    const H = (x, z) => { if (x <= 12) return 1; if (x <= 14) return 0; let h = 2; for (const [px, pz, ph, pr] of peaks) { const d = Math.hypot(x - px, (z - pz) * 1.2); h = Math.max(h, 2 + Math.round(ph * Math.max(0, 1 - d / pr) ** 1.1)); } return h; };
    const hut = (x, z) => x >= 19 && x <= 23 && z >= 7 && z <= 10;
    const list = [];
    for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) {
      const h = H(x, z);
      if (h === 0) { list.push([x, -1, z, 0x5a4632, .05]); list.push([x, 0, z, 0x2f6fb8, .1]); continue; }
      for (let y = Math.max(0, h - 4); y < h; y++) list.push([x, y, z, y === h - 1 ? (h >= 8 ? 0xdfe6ea : 0x4f8f3a) : 0x7a5230, .08]);
    }
    for (let y = 2; y <= 4; y++) for (let x = 19; x <= 23; x++) for (let z = 7; z <= 10; z++) {
      const edge = x === 19 || x === 23 || z === 7 || z === 10; if (!edge) continue;
      if (z === 10 && x === 21 && y === 3) continue;
      if (z === 10 && x === 20 && y <= 3) continue;
      list.push([x, y, z, (x === 19 || x === 23) && (z === 7 || z === 10) ? 0x5c3f24 : 0x9b6b3a, .07]);
    }
    [[5, 18, 24, 6, 11], [6, 19, 23, 7, 10], [7, 20, 22, 8, 9]].forEach(([y, x0, x1, z0, z1]) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) list.push([x, y, z, 0x4a2f1c, .08]); });
    const pineTops = [];
    [[16, 9], [25, 8], [26, 12], [17, 5], [27, 5], [24, 13]].forEach(([x, z]) => { if (!hut(x, z)) pineTops.push([x, pine(list, x, z, H(x, z), r) - 2, z]); });
    // 左岸的樹
    for (let y = 1; y <= 3; y++) list.push([3, y, 4, 0x5a3a1e, .05]);
    for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) for (let y = 4; y <= 5; y++) if (!(y === 5 && Math.abs(i) + Math.abs(k) === 2)) list.push([3 + i, y, 4 + k, 0x2d5e2a, .12]);
    scene.add(voxMesh(list, 9));
    // 窗戶
    const winY = 3;
    const win = cube([.92, .92, .1], 0x22252e, { emissive: 0x000000, noShadow: true }); win.position.set(21, winY, 10.48); scene.add(win);
    const lamp = new THREE.PointLight(0xffc46b, 0, 14, 1.4); lamp.position.set(21, winY, 11.4); scene.add(lamp);
    // 月亮、星星
    const moon = cube([3, 3, .8], 0xf4efd0, { basic: true }); scene.add(moon);
    const sg = new THREE.BufferGeometry(), sp = [];
    for (let i = 0; i < 260; i++) { const a = r() * Math.PI * 2, e = .25 + r() * 1.1, R = 70; sp.push(13 + R * Math.cos(e) * Math.sin(a), R * Math.sin(e) - 6, 8 + R * Math.cos(e) * Math.cos(a)); }
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: .45, fog: false })));
    // 霧（想像中的那邊）
    const mist = [];
    [[21.5, 5, 7, 15, 10, 16], [21.5, 11, 3, 15, 4, 10]].forEach(([x, y, z, w, h, d]) => { const m = cube([w, h, d], 0xcfd8ea, { opacity: .7, noShadow: true }); m.position.set(x, y, z); m.castShadow = false; scene.add(m); mist.push(m); });
    // 人物與小道具
    const poet = person(0xd8d2bf, 'hat'); poet.scale.setScalar(1.35); scene.add(poet);
    const think = [.16, .24, .34].map((s, i) => { const c = cube([s, s, s], 0xffffff, { basic: true }); scene.add(c); return c; });
    const notes = [0, 1].map(i => { const c = cube([.22, .32, .08], 0xffd84d, { basic: true }); scene.add(c); return c; });
    const cones = pineTops.slice(0, 4).map((p, i) => { const c = cube([.28, .34, .28], 0x9b6a3a); scene.add(c); return { c, p, ph: i * .45 }; });
    const bridge = []; for (let i = 0; i < 18; i++) { const c = cube([.2, .2, .2], 0xffd76b, { basic: true }); scene.add(c); bridge.push(c); }
    scene.background = new THREE.Color(0x15264c); scene.fog = new THREE.Fog(0x15264c, 52, 110);
    const hemi = new THREE.HemisphereLight(0x7088c8, 0x1a2030, .7); scene.add(hemi);
    const moonL = new THREE.DirectionalLight(0xb9c8ff, .35); moonL.castShadow = true; moonL.shadow.mapSize.set(2048, 2048);
    Object.assign(moonL.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 90 }); moonL.target.position.set(13.5, 0, 7.5); scene.add(moonL, moonL.target);
    const st = { moon: 0, pd: 0, think: 0, notes: 0, mist: 0, glow: 0, br: 0 };
    const pA = [4, 11], pB = [10, 10.5], pL = Math.hypot(pB[0] - pA[0], pB[1] - pA[1]);
    const winOff = new THREE.Color(0x22252e), winOn = new THREE.Color(0xffcf6b);
    S.update = dt => {
      const s = S.step;
      st.moon = approach(st.moon, s >= 1 ? 1 : 0, dt, 1.3);
      st.pd = step(st.pd, s >= 2 ? pL : 0, dt, 1.6);
      st.think = approach(st.think, s === 1 ? 1 : 0, dt, 3);
      st.notes = approach(st.notes, s >= 2 ? 1 : 0, dt, 3);
      st.mist = approach(st.mist, s >= 3 ? 1 : 0, dt, 1.2);
      st.glow = approach(st.glow, s >= 4 ? 1 : 0, dt, 2);
      st.br = approach(st.br, s >= 4 ? 1 : 0, dt, 1.4);
      moon.position.set(5, lerp(2, 13, st.moon), -7); moonL.position.set(6, lerp(6, 26, st.moon), 4); moonL.intensity = lerp(.3, 1.05, st.moon); hemi.intensity = lerp(.62, .95, st.moon);
      const walking = Math.abs(st.pd - (s >= 2 ? pL : 0)) > .01, t = st.pd / pL;
      const px = lerp(pA[0], pB[0], t), pz = lerp(pA[1], pB[1], t);
      poet.position.set(px, .5 + (walking ? Math.abs(Math.sin(S.t * 7)) * .07 : 0), pz);
      poet.rotation.y = walking ? Math.atan2(pB[0] - pA[0], pB[1] - pA[1]) : (s >= 3 ? Math.atan2(21 - px, 10 - pz) : .5);
      poet.userData.armL.rotation.x = walking ? Math.sin(S.t * 7) * .5 : 0; poet.userData.armR.rotation.x = -poet.userData.armL.rotation.x;
      const hx = px, hy = 2.6, hz = pz;
      think.forEach((c, i) => { c.visible = st.think > .01; c.scale.setScalar(Math.max(.001, st.think)); c.position.set(hx + .35 + i * .3, hy + i * .38 + Math.sin(S.t * 2 + i) * .05, hz); });
      notes.forEach((c, i) => { c.visible = st.notes > .01; c.scale.setScalar(Math.max(.001, st.notes)); c.position.set(hx - .5 + i * .9, hy + .6 + Math.sin(S.t * 3 + i * 1.7) * .25, hz); c.rotation.z = Math.sin(S.t * 2 + i) * .3; });
      mist.forEach((m, i) => { m.material.opacity = lerp(.72, .08, st.mist); });
      cones.forEach(o => { const on = s >= 3; o.c.visible = on; if (!on) return; const ph = ((S.t * .6 + o.ph) % 1); const ground = H(o.p[0], o.p[2]) - .3; o.c.position.set(o.p[0] + .8, lerp(o.p[1], ground, ph * ph), o.p[2] + .5); });
      win.material.color.copy(winOff).lerp(winOn, st.glow); win.material.emissive.copy(winOff).lerp(winOn, st.glow).multiplyScalar(st.glow * .9); lamp.intensity = st.glow * 3;
      bridge.forEach((c, i) => { const u = (i + 1) / (bridge.length + 1); c.visible = st.br > .01; c.position.set(lerp(hx, 21, u), lerp(hy + .2, winY + .6, u) + Math.sin(u * Math.PI) * 5, lerp(hz, 10.7, u)); c.scale.setScalar(Math.max(.001, clamp(st.br * 2 - u, 0, 1) * (1 + Math.sin(S.t * 4 + i) * .15))); });
    };
  }

  buildSB(); buildQY();
  if (!Object.keys(scenes).length) { fail(); return; }
  const apply = (id, s) => { if (scenes[id]) scenes[id].step = s; };
  Object.entries(window.POEMSTEP || {}).forEach(([id, s]) => apply(id, s));
  document.addEventListener('poemstep', e => apply(e.detail.id, e.detail.s));
  let last = performance.now();
  const loop = now => {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    for (const S of Object.values(scenes)) {
      if (!S.visible || !S.host.clientWidth) continue;
      S.t += dt; S.idle += dt; S.update(dt); S.place(); S.renderer.render(S.scene, S.cam);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.documentElement.classList.add('vox-ready');
}
