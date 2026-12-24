"use strict";
const S = (window.S = { mods: {}, embedded: window.SY_EMBED || null });
S.$ = (q, el = document) => el.querySelector(q);
S.$$ = (q, el = document) => Array.from(el.querySelectorAll(q));
S.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
S.lerp = (a, b, t) => a + (b - a) * t;
S.smooth = (t) => { t = S.clamp(t); return t * t * (3 - 2 * t); };
S.ease = (t) => { t = S.clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
S.easeOut = (t) => 1 - Math.pow(1 - S.clamp(t), 3);
S.deg = (r) => (r * 180) / Math.PI;
S.rad = (d) => (d * Math.PI) / 180;
S.fmt = (x, d = 0) => (x < 0 ? "\u2212" : "") + Math.abs(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
S.signed = (x, d = 0) => (x >= 0 ? "+" : "\u2212") + Math.abs(x).toFixed(d);
S.keep = (where) => ({
get(k) { try { return window[where].getItem(k); } catch (e) { return (history.state || {})[k]; } },
put(k, v) { try { window[where].setItem(k, v); } catch (e) { history.replaceState({ ...history.state, [k]: v }, ""); } },
});
S.asked = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
S.motion = S.keep("localStorage").get("synsar-motion") === "on";
S.reduced = () => S.asked() && !S.motion;
if (S.motion) document.documentElement.classList.add("moving");
S.touch = () => window.matchMedia("(pointer: coarse)").matches;
S.narrow = (w) => window.matchMedia(`(max-width:${w}px)`).matches;
S.el = (tag, attrs = {}, ...kids) => {
const svg = ["svg", "g", "path", "line", "circle", "rect", "text", "polyline", "polygon", "ellipse", "defs", "clipPath", "marker", "tspan", "title", "linearGradient", "stop"].includes(tag);
const e = svg ? document.createElementNS("http://www.w3.org/2000/svg", tag) : document.createElement(tag);
if (attrs.loading) e.setAttribute("loading", attrs.loading);
for (const [k, v] of Object.entries(attrs)) {
if (v == null || v === false) continue;
if (k === "text") e.textContent = v;
else if (k === "html") e.innerHTML = v;
else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
else e.setAttribute(k, v === true ? "" : v);
}
for (const c of kids.flat()) if (c != null) e.append(c);
return e;
};
S.url = (p) => (S.embedded && S.embedded[p]) || "assets/" + p;
S.has = (p) => !S.embedded || p in S.embedded;
S.twice = (f) => f().catch(() => new Promise((ok) => setTimeout(ok, 900)).then(f));
S.json = (p) => S.twice(async () => {
const u = S.url(p);
if (u.startsWith("data:")) return JSON.parse(new TextDecoder().decode(S.b64(u.slice(u.indexOf(",") + 1))));
const r = await fetch(u);
if (!r.ok) throw new Error(p);
return r.json();
});
S.image = (p) => S.twice(() => new Promise((ok, bad) => {
const im = new Image();
im.onload = () => (im.decode ? im.decode().then(() => ok(im), () => ok(im)) : ok(im));
im.onerror = () => bad(new Error("image " + p));
im.src = S.url(p);
}));
S.bitmap = async (p, alpha = false) => {
if (S.embedded || !window.createImageBitmap || /^Apple/.test(navigator.vendor)) return S.image(p);
const b = await S.bytes(p);
try { return await createImageBitmap(new Blob([b], { type: "image/" + p.split(".").pop() }), { premultiplyAlpha: alpha ? "premultiply" : "none", colorSpaceConversion: "none" }); } catch (e) { return S.image(p); }
};
S.wide = (im) => im.naturalWidth || im.width;
S.breath = () => new Promise((ok) => setTimeout(ok, 0));
(() => {
const again = (im) => { const u = im.src; if (!u || im.tried === u) return; im.tried = u; setTimeout(() => { if (im.src === u) im.src = u; }, 900); };
document.addEventListener("error", (e) => { if (e.target instanceof HTMLImageElement) again(e.target); }, true);
for (const im of document.images) if (im.complete && !im.naturalWidth) again(im);
})();
S.renew = (coming, clear) => { const t = setTimeout(clear, 150); return coming.finally(() => clearTimeout(t)); };
S.pixels = (im) => {
const own = im.file && S.vp8l(im.file); if (own) return own;
const c = document.createElement("canvas");
c.width = S.wide(im); c.height = im.naturalHeight || im.height;
const g = c.getContext("2d", { willReadFrequently: true, colorSpace: "srgb" });
g.drawImage(im, 0, 0);
const d = g.getImageData(0, 0, c.width, c.height).data;
c.width = c.height = 0;
return d;
};
S.loop = (() => {
const set = new Set();
let id = 0, last = 0, usual = 0.016;
const tick = (t) => {
id = 0;
const gap = Math.max(0.001, (t - last) / 1000), dt = Math.min(gap, 0.4, Math.max(0.05, usual * 1.5));
usual += (Math.min(gap, 0.4) - usual) * 0.3;
last = t;
for (const f of Array.from(set)) {
let go = false;
try { go = f(t / 1000, dt); } catch (e) { setTimeout(() => { throw e; }); }
if (go === false) set.delete(f);
}
if (set.size) id = requestAnimationFrame(tick);
};
return {
add(f) { set.add(f); if (!id) { last = performance.now(); id = requestAnimationFrame(tick); } return f; },
remove(f) { set.delete(f); },
has: (f) => set.has(f),
};
})();
S.near = (el, f, margin = "600px") => {
const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); el.dataset.load = "1"; f(); } }, { rootMargin: margin });
io.observe(el);
};
S.sorry = (el, host = el) => (e) => { console.error(e); host.dataset.ready = "failed"; el.append(S.el("p", { class: "sorry", text: "This part could not be loaded. Please try to load the page again." })); };
S.onscreen = (el, f, margin = "80px") => {
const io = new IntersectionObserver((es) => f(es[es.length - 1].isIntersecting), { rootMargin: margin });
io.observe(el);
};
S.lost = (() => {
const { get, put } = S.keep("sessionStorage");
let timer = 0, counts = false, leaving = false, shown = -1e9;
document.addEventListener("visibilitychange", () => { if (!document.hidden) shown = performance.now(); });
const again = () => {
clearTimeout(timer); if (leaving) return;
if (document.hidden) { timer = setTimeout(again, 1000); return; }
leaving = true;
if (counts) {
const now = Date.now(), e = S.$$("main > section[id]").filter((q) => q.getBoundingClientRect().top < 100).pop() || S.$("#top");
if (now - (+get("synsar-again") || 0) < 6e5) { put("synsar-place", e.id + " " + Math.round(e.getBoundingClientRect().top)); history.scrollRestoration = "manual"; }
put("synsar-again", now);
}
location.reload();
};
return {
still: !!get("synsar-place"),
watch(canvas) {
canvas.addEventListener("webglcontextlost", (e) => {
e.preventDefault(); canvas.style.visibility = "hidden";
if (!document.hidden && performance.now() - shown > 3000) counts = true;
clearTimeout(timer); timer = setTimeout(again, 5000);
});
canvas.addEventListener("webglcontextrestored", again);
},
place(arrive) {
const [id, y] = (get("synsar-place") || "").split(" "), e = id && document.getElementById(id); if (!e) return;
put("synsar-place", "");
const off = Math.max(+y, 100 - e.offsetHeight), go = () => { window.scrollTo({ top: e.getBoundingClientRect().top + window.scrollY - off, behavior: "instant" }); arrive(e, off); };
go(); window.addEventListener("load", () => { go(); history.scrollRestoration = "auto"; }, { once: true });
},
};
})();
S.gl = {
supported: !S.lost.still && (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch (e) { return false; } })(),
context(canvas, opt = {}) {
S.lost.watch(canvas);
return canvas.getContext("webgl2", Object.assign({ alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false }, opt));
},
program(gl, vs, fs) {
const p = gl.createProgram(), parts = [];
for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
const s = gl.createShader(type);
gl.shaderSource(s, "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n" + src);
gl.compileShader(s); gl.attachShader(p, s); parts.push(s);
}
gl.linkProgram(p);
return { p, u: null, parts };
},
async ready(gl, P) {
if (P.u) return P;
const x = gl.getExtension("KHR_parallel_shader_compile"), p = P.p, t = performance.now();
while (x && performance.now() - t < 12000 && !gl.isContextLost() && !gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) await new Promise((r) => setTimeout(r, 20));
if (P.u) return P;
if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(P.parts.map((s) => gl.getShaderInfoLog(s)).join("") + gl.getProgramInfoLog(p));
const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); if (!a) break; const nm = a.name.replace(/\[0\]$/, ""); u[nm] = gl.getUniformLocation(p, a.name); }
P.u = u;
return P;
},
texture(gl, im, { linear = true, mip = false, alpha = false, single = false } = {}) {
const t = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, t);
gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, alpha);
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
if (single) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im);
else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
if (mip) gl.generateMipmap(gl.TEXTURE_2D);
S.gl.filter(gl, linear, mip);
return t;
},
data(gl, w, h, internal, format, type, arr, linear = false) {
const t = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, t);
gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, arr);
S.gl.filter(gl, linear, false);
return t;
},
filter(gl, linear, mip) {
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : linear ? gl.LINEAR : gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
},
pause: (d) => (d < 30 ? 4 : d < 120 ? 10 : 25),
async settled(gl) {
const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), t = performance.now(); if (f) gl.flush();
do await new Promise((ok) => setTimeout(ok, S.gl.pause(performance.now() - t))); while (f && !gl.isContextLost() && performance.now() - t < 1500 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED);
if (f) gl.deleteSync(f);
},
software(gl) {
try { let r = gl.getParameter(gl.RENDERER); const x = /webkit/i.test(r) && gl.getExtension("WEBGL_debug_renderer_info"); if (x) r = gl.getParameter(x.UNMASKED_RENDERER_WEBGL); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(r); } catch (e) { return false; }
},
bind(gl, unit, tex, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit); },
};
S.scrolled = -1e9; window.addEventListener("scroll", () => { S.scrolled = performance.now(); }, { passive: true, capture: true });
S.paces = [];
S.Pace = class {
constructor(gl, again) {
Object.assign(this, { gl, again, q: S.gl.software(gl) ? 0.3 : 1, part: null, sharp: true, ms: [], cost: 0, wait: 0, timer: 0, next: 0, begun: 0, last: -1e9, frame: null, size: [0, 0], n: [0, 0], full: [0, 0] });
S.paces.push(this);
}
plan(W, H, least = 0) { const q = this.part ? 1 : Math.min(1, Math.max(this.q, least / W)); this.full = [W, H]; return (this.n = q < 1 ? [W, H].map((v) => Math.max(2, Math.round(v * q))) : [W, H]); }
open() {
const gl = this.gl, [W, H] = this.full, p = this.part;
if (!p && this.n[0] === W) gl.bindFramebuffer(gl.FRAMEBUFFER, null);
else {
if (!this.frame) { this.frame = gl.createFramebuffer(); this.store = gl.createRenderbuffer(); }
gl.bindFramebuffer(gl.FRAMEBUFFER, this.frame);
if (this.size[0] !== W || this.size[1] !== H) { this.size = [W, H]; gl.bindRenderbuffer(gl.RENDERBUFFER, this.store); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.store); }
}
gl.viewport(0, 0, this.n[0], this.n[1]);
if (p) { const y = Math.floor((H * p[0]) / p[1]); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, W, Math.floor((H * (p[0] + 1)) / p[1]) - y); }
}
close() {
const gl = this.gl, [W, H] = this.full, [w, h] = this.n, p = this.part, t = performance.now(), q = this.q;
clearTimeout(this.timer); cancelAnimationFrame(this.next);
if (p) {
gl.disable(gl.SCISSOR_TEST);
if (p[0] < p[1] - 1) { gl.flush(); this.next = requestAnimationFrame(() => this.strip(p[0] + 1, p[1])); return; }
}
this.sharp = w === W;
if (p || w < W) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, w, h, 0, 0, W, H, gl.COLOR_BUFFER_BIT, w < W ? gl.LINEAR : gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
if (p) return;
const gap = t - this.last;
if (w < W) this.timer = setTimeout(() => this.finish(), gap > 1200 ? 180 : S.clamp(gap * 2.5, 180, 1500));
if (gap > 500) this.begun = t;
this.last = t;
if (this.wait || t - this.begun < 250) return;
const f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!f) return;
gl.flush();
const look = () => {
const d = performance.now() - t;
if (!gl.isContextLost() && d < 1500 && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED) { this.wait = setTimeout(look, S.gl.pause(d)); return; }
this.wait = 0; gl.deleteSync(f); this.cost = d / (w * h); if (q === this.q) this.took(d);
};
this.wait = setTimeout(look, 4);
}
finish() {
const calm = performance.now() - S.scrolled, wait = this.away() ? 600 : calm < 250 ? 270 - calm : 0; if (wait) { this.timer = setTimeout(() => this.finish(), wait); return; }
this.strip(0, this.cost ? S.clamp(Math.ceil((this.cost * this.full[0] * this.full[1]) / 40), 1, 24) : 24);
}
strip(k, n) { if (this.away()) { this.finish(); return; } this.part = [k, n]; try { this.again(k); } finally { this.part = null; } }
away() { const b = this.gl.canvas.getBoundingClientRect(); return b.bottom < 0 || b.top > window.innerHeight; }
took(d) {
const v = this.ms, k = v.push(d), least = (n) => (k < n ? 0 : Math.min(...v.slice(-n))), late = least(2) > 100 ? least(2) : least(3); if (k > 12) v.shift();
if (late > 26 && this.q > 0.3) this.set(this.q * Math.sqrt(14 / late));
else if (k >= 12 && this.q < 1 && Math.max(...v) < 9) this.set(this.q * 1.25);
}
set(q) { this.q = S.clamp(q, 0.3, 1); this.ms = []; }
};
S.VS_FULL = "void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}";
S.half = (v) => {
const f = new Float32Array(1), i = new Int32Array(f.buffer);
f[0] = v;
const x = i[0], s = (x >> 16) & 0x8000;
let e = ((x >> 23) & 0xff) - 112, m = x & 0x7fffff;
if (e <= 0) return s;
if (e >= 31) return s | 0x7bff;
return s + (e << 10) + ((m + 0x1000) >> 13);
};
S.b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
S.group = (q, f) => {
const g = typeof q === "string" ? S.$(q) : q;
g.addEventListener("click", (e) => {
const b = e.target.closest("button[data-v]");
if (!b || !g.contains(b)) return;
for (const o of S.$$("button[data-v]", g)) o.setAttribute("aria-pressed", o === b);
f(b.dataset.v, b);
});
return (v) => { for (const o of S.$$("button[data-v]", g)) o.setAttribute("aria-pressed", o.dataset.v === String(v)); };
};
S.copy = (text, button) => {
const say = (t) => { if (!button) return; const o = button.dataset.t || (button.dataset.t = button.textContent); button.textContent = t; clearTimeout(button.tm); button.tm = setTimeout(() => (button.textContent = o), 1600); };
const old = () => { const at = document.activeElement, a = S.el("textarea", { style: "position:fixed;opacity:0" }); a.value = text; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; } a.remove(); if (at) at.focus({ preventScroll: true }); say(ok ? "Copied" : "Press Ctrl+C"); };
if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => say("Copied"), old); else old();
};
S.data = {"wordmark":{"d":"M8 -235H193Q196 -176 240 -144Q285 -113 370 -113Q444 -113 484 -136Q523 -159 523 -203Q523 -238 506 -255Q488 -272 454 -280Q419 -288 342 -297Q231 -310 164 -334Q97 -357 62 -400Q27 -442 27 -512Q27 -584 67 -634Q107 -685 181 -712Q255 -738 358 -738Q453 -738 524 -712Q594 -686 634 -635Q674 -584 679 -512H500Q495 -566 456 -592Q417 -617 351 -617Q283 -617 246 -594Q210 -572 210 -533Q210 -502 226 -486Q242 -470 278 -462Q314 -453 389 -445Q506 -431 572 -408Q638 -386 672 -341Q706 -296 706 -217Q706 -146 666 -95Q626 -44 550 -18Q473 9 363 9Q245 9 166 -21Q88 -51 49 -106Q10 -161 8 -235ZM765 32H840Q887 32 911 20Q935 7 948 -21L964 -53V-32L711 -537H895L993 -306L1043 -193H1044L1091 -306L1184 -537H1362L1099 28Q1064 104 1008 136Q951 167 859 167H765ZM1397 -537H1563L1568 -434H1571Q1598 -486 1652 -516Q1706 -546 1774 -546Q1884 -546 1946 -488Q2007 -429 2007 -295V0H1836V-265Q1836 -341 1808 -379Q1779 -417 1715 -417Q1672 -417 1638 -398Q1605 -379 1587 -345Q1569 -311 1569 -267V0H1397ZM2050 -235H2235Q2238 -176 2282 -144Q2327 -113 2412 -113Q2486 -113 2526 -136Q2565 -159 2565 -203Q2565 -238 2548 -255Q2530 -272 2496 -280Q2461 -288 2384 -297Q2273 -310 2206 -334Q2139 -357 2104 -400Q2069 -442 2069 -512Q2069 -584 2109 -634Q2149 -685 2223 -712Q2297 -738 2400 -738Q2495 -738 2566 -712Q2636 -686 2676 -635Q2716 -584 2721 -512H2542Q2537 -566 2498 -592Q2459 -617 2393 -617Q2325 -617 2288 -594Q2252 -572 2252 -533Q2252 -502 2268 -486Q2284 -470 2320 -462Q2356 -453 2431 -445Q2548 -431 2614 -408Q2680 -386 2714 -341Q2748 -296 2748 -217Q2748 -146 2708 -95Q2668 -44 2592 -18Q2515 9 2405 9Q2287 9 2208 -21Q2130 -51 2091 -106Q2052 -161 2050 -235ZM3069 -729H3295L3620 0H3420L3217 -487L3179 -576H3177L3139 -486L2936 0H2742ZM3031 -281H3326L3374 -147H2981ZM3663 -729H4116Q4244 -729 4307 -675Q4370 -621 4370 -525Q4370 -456 4334 -408Q4297 -361 4230 -342V-341Q4292 -329 4322 -295Q4352 -261 4352 -201V-75Q4352 -51 4354 -34Q4355 -18 4361 0H4181Q4177 -14 4176 -33Q4174 -52 4174 -74V-168Q4174 -202 4164 -222Q4154 -243 4130 -252Q4106 -262 4064 -262H3827V-396H4059Q4130 -396 4160 -423Q4190 -450 4190 -499Q4190 -549 4156 -572Q4122 -594 4059 -594H3841V0H3663Z","box":[8,-738,4370,167],"upm":1000,"cap":-729,"advance":4390},"hero":{"id":"large_169","view":"large_169_b","extent":512.0,"n":1024,"map":1024,"spacing":0.5,"E":[0.8452303,-0.5344023],"inc":40.19885,"hmax":141.87,"block":[[-140.0,0.0,-23.73],[60.0,200.0,151.02]],"depth":[505.2767,726.4139,14],"cam":{"R":[0.939692557,0.219846323,-0.262002558,-0.342020065,0.604022801,-0.719846308,-3.6e-08,0.766044378,0.642787635],"C":[-198.61766,-335.79843,452.79343],"f":1.5277777777777777,"sx":0.029927430674433708,"sy":-0.02628203108906746,"W":1800,"H":1404},"zref":{"n":64,"cm":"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"},"flowStep":2,"sarDb":[-18.72,23.86],"sar":{"mode":"capella_spotlight","polarization":"HH","look_side":"right","incidence_deg":40.1989,"look_azimuth_deg":122.40982409735385,"squint_deg":-0.0687,"slant_range_m":758026.0,"ground_resolution_m":0.6,"azimuth_looks":9,"nesz_db":-17.61456578738337,"geocoding":"dem"},"optical":{"off_nadir_deg":0.0,"view_azimuth_deg":0.0,"sun_elevation_deg":26.277008650594873,"sun_azimuth_deg":228.67836988869536},"days":274,"share":[0.002389,0.057925,0.273547,0.218998,0.09232,0.05675,0.0,0.29807],"valid":0.2643,"layover":0.2947,"shadow":0.2935},"atlas":{"n":12045,"fields":["index.hi","index.lo","inc.hi","inc.lo","az.hi","az.lo","res.hi","res.lo","slant.hi","slant.lo","days.hi","days.lo","nadir.hi","nadir.lo","gx","gy","sheet","slot","looks","f1","f2","dom","share_bareland","share_rangeland","share_developed","share_road","share_tree","share_water","share_agriculture","share_building"],"side":110,"nx":160,"ny":76,"sheet":16,"small":11847},"sketch":{"large_169":{"label":"Towers","means":[-5.23,-8.53,-10.28,-7.92,-7.96,-12.04,null,-5.89],"noise":-15.06,"looks":9,"az":122.4,"inc":40.2,"extent":512.0,"hmax":141.87,"sarDb":[-18.72,23.86],"dir":"worlds/large_169/"},"small_03917":{"label":"Street blocks","means":[-5.6,-9.87,-14.46,-17.26,-10.04,null,null,-13.67],"noise":-22.66,"looks":3,"az":200.2,"inc":37.1,"extent":153.6,"hmax":18.7,"sarDb":[-29.6,10.37],"dir":"play/small_03917/"},"small_10009":{"label":"Sports ground","means":[-10.39,-10.53,-16.19,-17.96,-11.48,null,null,-12.89],"noise":-21.33,"looks":3,"az":59.8,"inc":37.2,"extent":153.6,"hmax":18.71,"sarDb":[-27.8,18.74],"dir":"play/small_10009/"}},"results":{"registration":[{"name":"MINIMA-RoMa","zero":51.7,"real":[65.5,1.4],"syn":[69.6,0.4],"gain":4.0,"wins":4},{"name":"MatchAnything-RoMa","zero":57.8,"real":[63.7,1.0],"syn":[68.7,0.2],"gain":5.0,"wins":5},{"name":"RoMa","zero":18.3,"real":[64.4,0.2],"syn":[67.9,1.1],"gain":3.5,"wins":4},{"name":"XoFTR","zero":9.5,"real":[18.7,2.2],"syn":[54.3,2.0],"gain":35.6,"wins":6},{"name":"SuperPoint+LightGlue","zero":11.9,"real":[21.2,1.3],"syn":[48.8,1.9],"gain":27.5,"wins":6}],"height":[{"name":"SynSAR","sn6":[7.73,0.21],"ams":[7.5,0.09]},{"name":"SynSAR + UDA","sn6":[7.51,0.15],"ams":[7.26,0.11]},{"name":"SN6","sn6":[6.66,0.02],"ams":[8.82,0.02]},{"name":"AMS","sn6":[8.47,0.11],"ams":[5.38,0.07]}],"landcover":[{"name":"SynSAR","dino":[23.4,0.2],"unet":[20.2,0.6]},{"name":"SynSAR + UDA","dino":[27.5,1.9],"unet":[26.9,1.3]},{"name":"BRIGHT","dino":[31.4,0.6],"unet":[24.0,0.7]},{"name":"OEM-SAR train","dino":[36.7,0.7],"unet":[33.8,0.6]},{"name":"OEM-SAR val","dino":[37.3,1.0],"unet":[33.7,0.3]}],"levels":[{"id":"L0","miou":[12.0,0.3],"sn6":[11.33,0.13],"ams":[10.93,0.08],"reg":[66.2,0.2]},{"id":"L1","miou":[17.5,0.6],"sn6":[10.64,0.09],"ams":[10.13,0.09],"reg":[68.9,0.5]},{"id":"GS","miou":[18.5,0.5],"sn6":[10.36,0.17],"ams":[9.84,0.11],"reg":[68.8,0.3]},{"id":"Ld","miou":[19.1,0.7],"sn6":[9.33,0.14],"ams":[9.32,0.12],"reg":[68.8,0.7]},{"id":"L2","miou":[21.0,0.4],"sn6":[8.26,0.05],"ams":[8.25,0.09],"reg":[68.8,0.3]},{"id":"L3","miou":[23.4,0.4],"sn6":[7.77,0.12],"ams":[7.49,0.1],"reg":[69.1,0.6]},{"id":"L4","miou":[23.4,0.2],"sn6":[7.73,0.21],"ams":[7.5,0.09],"reg":[69.6,0.4]}],"constant":{"sn6":9.3,"ams":9.09},"twinLevels":[{"id":"L0","A":0.02,"B":0.04},{"id":"L1","A":0.13,"B":0.14},{"id":"GS","A":0.13,"B":0.13},{"id":"Ld","A":0.2,"B":0.2},{"id":"L2","A":0.2,"B":0.2},{"id":"L3","A":0.34,"B":0.34},{"id":"L4","A":0.37,"B":0.37}],"limited":{"land":{"none":[23.4,0.2],"rows":[{"x":"1%","real":[16.8,0.7],"ft":[19.9,1.4],"mix":[23.6,0.8]},{"x":"5%","real":[30.1,0.4],"ft":[30.9,0.7],"mix":[32.6,0.5]},{"x":"25%","real":[34.9,0.2],"ft":[34.9,0.3],"mix":[34.7,0.5]},{"x":"100%","real":[36.7,0.7],"ft":[36.3,0.6],"mix":[36.5,0.2]}]},"sn6":{"none":[7.73,0.21],"rows":[{"x":"1%","real":[8.73,0.05],"ft":[7.78,0.09],"mix":[7.67,0.01]},{"x":"5%","real":[7.32,0.03],"ft":[6.92,0.05],"mix":[6.8,0.07]},{"x":"25%","real":[6.43,0.04],"ft":[6.32,0.01],"mix":[6.22,0.03]},{"x":"100%","real":[6.66,0.02],"ft":[6.43,0.06],"mix":[6.24,0.02]}]},"ams":{"none":[7.5,0.09],"rows":[{"x":"1%","real":[9.71,0.02],"ft":[8.45,0.09],"mix":[7.77,0.08]},{"x":"5%","real":[9.0,0.04],"ft":[8.12,0.01],"mix":[7.44,0.05]},{"x":"25%","real":[8.61,0.03],"ft":[8.14,0.04],"mix":[7.27,0.06]},{"x":"100%","real":[8.82,0.02],"ft":[8.26,0.08],"mix":[7.31,0.02]}]},"reg":{"none":[69.6,0.4],"rows":[{"x":"One scene","real":[55.4,11.7],"ft":[63.5,6.4],"mix":[68.4,3.4]},{"x":"Four scenes","real":[65.5,1.4],"ft":[67.5,0.5],"mix":[70.5,0.4]},{"x":"Eight scenes","real":[66.9,0.9],"ft":[69.9,1.0],"mix":[69.3,0.6]}]}},"translation":[-0.03,0.06],"realreal":-0.07},"levels":{"world":"large_169","db":[-18.7,16.4]},"stack":{"id":"small_00046","n":512,"spacing":0.3,"hmax":35.62,"inc":35.8251,"pol":"VV","res":0.25,"look":126.06539239211834,"nadir":0.0,"days":813,"valid":0.3625,"start":[397,268]},"card":{"glance":{"World size":["154 m \u00d7 154 m","512 m \u00d7 512 m"],"Worlds":["11,847","198"],"With buildings":["9,746","195"],"Image size":["307 \u00d7 307 px at 0.5 m, or 512 \u00d7 512 px at 0.3 m","1024 \u00d7 1024 px at 0.5 m, or 1707 \u00d7 1707 px at 0.3 m"],"SAR geocoding":["30 m DEM: 8,171; plane: 3,676","30 m DEM: 131; plane: 67"],"Acquisition modes":["Umbra spotlight: 10,107, Capella spotlight: 1,475, Capella stripmap: 265","Umbra spotlight: 141, Capella spotlight: 46, Capella stripmap: 11"],"Polarization (one per image)":["VV: 10,152, HH: 1,695","VV: 145, HH: 53"],"Incidence angle":["6\u201370\u00b0 (5th\u201395th percentile: 22\u201351\u00b0)","15\u201364\u00b0 (5th\u201395th percentile: 20\u201354\u00b0)"],"Ground resolution":["0.15\u20134.05 m (5th\u201395th percentile: 0.25\u20131.20 m)","0.15\u20132.50 m (5th\u201395th percentile: 0.30\u20131.41 m)"],"Intended for":["land cover mapping, height estimation","SAR\u2013optical registration"]},"folders":{"small":{"shards":33,"bytes":32504832000,"gb":32.5},"large":{"shards":6,"bytes":5304360960,"gb":5.3},"second_observations":{"shards":6,"bytes":5203732480,"gb":5.2},"levels/small":{"shards":32,"bytes":31780208640,"gb":31.8},"levels/large":{"shards":7,"bytes":6396692480,"gb":6.4},"twins":{"shards":1,"bytes":869468160,"gb":0.9}},"meta":6749934,"total":82066044654,"splits":{"training_small":9251,"monitor_small":107,"training_large":191},"second":1800,"shards":85},"repo":"JTRNEO/SynSAR","block":{"id":"twin_14","extent":256.0,"E":[0.9830703,0.1832287],"inc":46.10251,"hmax":23.35,"block":[[-65.74,-76.3,-5.25],[74.75,62.45,23.35]],"depth":[246.515,372.1028,14],"cam":{"R":[0.939692616,0.219846338,-0.262002558,-0.342020094,0.604022861,-0.719846249,-2.3e-08,0.766044378,0.642787695],"C":[-73.47157,-224.34633,204.02435],"f":1.5277777777777777,"sx":0.054405443370342255,"sy":-0.07484313100576401,"W":1800,"H":1404},"zref":{"n":1,"cm":"AAA="},"bbox":[108,192,1607,1234],"radar":{"A":{"E":[0.9830703,0.1832287],"inc":46.10251},"B":{"E":[-0.928948,-0.3702103],"inc":45.7752}}},"twinMean":{"m":[0.368518,0.365436],"s":[-0.121572,-0.130609]},"worlds":[{"id":"small_03510"},{"id":"small_06101"},{"id":"large_093"},{"id":"small_08510"},{"id":"large_172"},{"id":"small_01107"},{"id":"large_169"},{"id":"small_04212"},{"id":"large_057"},{"id":"small_11357"},{"id":"small_01844"},{"id":"large_183"},{"id":"small_02679"},{"id":"small_09319"}]};
S.altered = () => (S.alters = S.alters || new Promise((ok) => {
const im = new Image();
im.onload = () => { const d = S.pixels(im), n = 64; let same = im.naturalWidth === n; for (let i = 0; i < n * n && same; i++) { const x = i % n, y = i >> 6; same = d[4 * i] === 4 * x && d[4 * i + 1] === 4 * y && d[4 * i + 2] === 4 * (x ^ y); } ok(!same); };
im.onerror = () => ok(false);
im.src = "data:image/webp;base64,UklGRhQBAABXRUJQVlA4TAgBAAAvP8APAM1lRP9jFxH9DwMkt40kSeru+f+jc7fjPIDjBPwsaG3Psp8Xh8PhcDgcDofDYRiGYRiGYRiGYRiGYRh++EEoctu2QbqXdQiMviFAdfwVYJjitgEQAFu5PpoErnJ9NAm+JPA1Atsy/rGOUCOwLi8tYo3AtpwkSDUC23KS4MoayD6Oa97h3gRQfBzXvMOzCaD6OK55h3cTQPNxnPPuuI7Ox3HOu+M6ejtHA6BLi8HO0eBbYLRzNHALTDqH7DuYdQ7Zd7DoHLLvYNU5ZN/BpnPIvoNd55B9B4fOIfsOTp3j3Xd8Au++4xN49x2fwLvv+ATefMe7/uY7pesNgIrbBldH//f/dwQ=";
}));
S.bytes = (p) => {
const u = S.url(p);
return u.startsWith("data:") ? Promise.resolve(S.b64(u.slice(u.indexOf(",") + 1))) : S.twice(() => fetch(u).then((r) => { if (!r.ok) throw new Error(p); return r.arrayBuffer(); }).then((b) => new Uint8Array(b)));
};
S.raster = async (p) => { const [im, other] = await Promise.all([S.bitmap(p), S.altered()]); if (other) im.file = await S.bytes(p); return im; };
S.vp8l = (file) => {
const tag = (o) => String.fromCharCode(...file.subarray(o, o + 4));
if (tag(0) !== "RIFF" || tag(12) !== "VP8L" || file[20] !== 0x2f) return null;
let at = 21, hold = 0, have = 0;
const fill = () => { while (have <= 24) { hold |= (at < file.length ? file[at] : 0) << have; at++; have += 8; } };
const bits = (n) => { if (!n) return 0; fill(); const v = hold & ((1 << n) - 1); hold >>>= n; have -= n; return v; };
const tree = (len) => {
const cnt = new Uint16Array(16), next = new Uint16Array(17), fast = new Uint32Array(512); let used = 0, last = 0;
for (let i = 0; i < len.length; i++) if (len[i]) { cnt[len[i]]++; used++; last = i; }
if (used < 2) return { one: last };
for (let l = 1; l < 16; l++) next[l + 1] = next[l] + cnt[l];
const sym = new Uint16Array(used);
for (let i = 0; i < len.length; i++) if (len[i]) sym[next[len[i]]++] = i;
for (let l = 1, code = 0, k = 0; l < 10; l++, code <<= 1) for (let j = 0; j < cnt[l]; j++, code++, k++) {
let r = 0; for (let b = 0; b < l; b++) r |= ((code >> b) & 1) << (l - 1 - b);
for (; r < 512; r += 1 << l) fast[r] = (sym[k] << 4) | l;
}
return { cnt, sym, fast };
};
const read = (t) => {
if (t.one !== undefined) return t.one;
fill();
const f = t.fast[hold & 511];
if (f) { hold >>>= f & 15; have -= f & 15; return f >> 4; }
for (let l = 1, code = 0, first = 0, k = 0; l < 16; l++) {
code |= hold & 1; hold >>>= 1; have--;
const n = t.cnt[l]; if (code - n < first) return t.sym[k + code - first];
k += n; first = (first + n) << 1; code <<= 1;
}
throw new Error("webp code");
};
const ORDER = [17, 18, 0, 1, 2, 3, 4, 5, 16, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const code = (size) => {
const len = new Uint8Array(size);
if (bits(1)) { const two = bits(1), wide = bits(1); len[bits(wide ? 8 : 1)] = 1; if (two) len[bits(8)] = 1; return tree(len); }
const c = new Uint8Array(19), n = 4 + bits(4); for (let i = 0; i < n; i++) c[ORDER[i]] = bits(3);
const t = tree(c); let left = size, prev = 8;
if (bits(1)) { const b = 2 + 2 * bits(3); left = 2 + bits(b); }
for (let i = 0; i < size && left-- > 0; ) {
const s = read(t);
if (s < 16) { len[i++] = s; if (s) prev = s; continue; }
const v = s === 16 ? prev : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
while (r-- && i < size) len[i++] = v;
}
return tree(len);
};
const sub = (n, b) => (n + (1 << b) - 1) >> b, amount = (s) => { if (s < 4) return s + 1; const e = (s - 2) >> 1; return ((2 + (s & 1)) << e) + bits(e) + 1; };
const NEAR = "1807171928062729161a262a38053739151b363a252b48044749141c353b464a242c58454b343c035759131d565a232d444c555b333d68026769121e666a222e545c434d656b323e78017779535d111f646c424e767a212f757b313f636d525e00747c414f1020626e30737d515f40727e616f50717f6070".match(/../g).map((h) => parseInt(h, 16));
const plane = (w, h, top) => {
const cb = bits(1) ? bits(4) : 0, cache = cb ? new Uint32Array(1 << cb) : null, N = w * h, out = new Uint32Array(N); let mb = 0, mw = 0, meta = null, groups = 1;
if (top && bits(1)) { mb = bits(3) + 2; mw = sub(w, mb); meta = plane(mw, sub(h, mb)); for (let i = 0; i < meta.length; i++) { meta[i] = (meta[i] >>> 8) & 65535; groups = Math.max(groups, meta[i] + 1); } }
const G = []; for (let i = 0; i < groups; i++) G.push([280 + (cb ? 1 << cb : 0), 256, 256, 256, 40].map(code));
for (let i = 0, put = 0; i < N; ) {
const g = G[meta ? meta[(((i / w) | 0) >> mb) * mw + ((i % w) >> mb)] : 0], s = read(g[0]);
if (s < 256) { const r = read(g[1]), b = read(g[2]), a = read(g[3]); out[i++] = (a << 24) | (r << 16) | (s << 8) | b; }
else if (s < 280) {
const n = amount(s - 256), q = amount(read(g[4])), m = q > 120 ? 0 : NEAR[q - 1], d = q > 120 ? q - 120 : Math.max(1, (m >> 4) * w + 8 - (m & 15));
for (let k = 0; k < n && i < N; k++, i++) out[i] = out[i - d];
} else out[i++] = cache[s - 280];
if (cb) for (; put < i; put++) cache[Math.imul(0x1e35a7bd, out[put]) >>> (32 - cb)] = out[put];
}
return out;
};
const add = (a, b) => (((a & 0xff00ff00) + (b & 0xff00ff00)) & 0xff00ff00) | (((a & 0xff00ff) + (b & 0xff00ff)) & 0xff00ff);
const avg = (a, b) => ((((a ^ b) & 0xfefefefe) >>> 1) + (a & b)) | 0, ch = (v, s) => (v >>> s) & 255, clip = (v) => (v < 0 ? 0 : v > 255 ? 255 : v), each = (f) => (f(24) << 24) | (f(16) << 16) | (f(8) << 8) | f(0);
const GUESS = [() => 0xff000000, (L) => L, (L, T) => T, (L, T, R) => R, (L, T, R, C) => C, (L, T, R) => avg(avg(L, R), T), (L, T, R, C) => avg(L, C), (L, T) => avg(L, T), (L, T, R, C) => avg(C, T), (L, T, R) => avg(T, R), (L, T, R, C) => avg(avg(L, C), avg(T, R)),
(L, T, R, C) => { let p = 0; for (let s = 0; s < 32; s += 8) p += Math.abs(ch(T, s) - ch(C, s)) - Math.abs(ch(L, s) - ch(C, s)); return p < 0 ? L : T; },
(L, T, R, C) => each((s) => clip(ch(L, s) + ch(T, s) - ch(C, s))),
(L, T, R, C) => { const A = avg(L, T); return each((s) => clip(ch(A, s) + Math.trunc((ch(A, s) - ch(C, s)) / 2))); }];
const s8 = (v) => (v << 24) >> 24;
const predict = (d, w, b, m) => { const mw = sub(w, b); for (let y = 0, i = 0; i < d.length; y++) for (let x = 0; x < w; x++, i++) d[i] = add(d[i], y ? (x ? (GUESS[ch(m[(y >> b) * mw + (x >> b)], 8) & 15] || GUESS[0])(d[i - 1], d[i - w], d[i - w + 1], d[i - w - 1]) : d[i - w]) : x ? d[i - 1] : 0xff000000); return d; };
const color = (d, w, b, m) => { const mw = sub(w, b); for (let y = 0, i = 0; i < d.length; y++) for (let x = 0; x < w; x++, i++) { const e = m[(y >> b) * mw + (x >> b)], c = d[i], g = s8(c >>> 8), r = ((c >>> 16) + ((s8(e) * g) >> 5)) & 255; d[i] = (c & 0xff00ff00) | (r << 16) | ((c + ((s8(e >>> 8) * g) >> 5) + ((s8(e >>> 16) * s8(r)) >> 5)) & 255); } return d; };
const green = (d) => { for (let i = 0; i < d.length; i++) { const c = d[i], g = (c >>> 8) & 255; d[i] = (c & 0xff00ff00) | (((c & 0xff00ff) + ((g << 16) | g)) & 0xff00ff); } return d; };
const table = (d, w, b, t) => { const pw = sub(w, b), h = d.length / pw, o = new Uint32Array(w * h), n = 8 >> b, k = (1 << b) - 1; for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) o[i] = t[(ch(d[y * pw + (x >> b)], 8) >> (n * (x & k))) & ((1 << n) - 1)]; return o; };
const W = bits(14) + 1, H = bits(14) + 1, alpha = bits(1), undo = []; let w = W; bits(3);
while (bits(1)) {
const kind = bits(2), wide = w;
if (kind < 2) { const b = bits(3) + 2, m = plane(sub(w, b), sub(H, b)); undo.push((d) => (kind ? color : predict)(d, wide, b, m)); }
else if (kind === 2) undo.push(green);
else { const n = bits(8) + 1, t = plane(n, 1), b = n > 16 ? 0 : n > 4 ? 1 : n > 2 ? 2 : 3; for (let i = 1; i < n; i++) t[i] = add(t[i], t[i - 1]); w = sub(w, b); undo.push((d) => table(d, wide, b, t)); }
}
const d = undo.reduceRight((v, f) => f(v), plane(w, H, true)), o = new Uint8Array(W * H * 4);
for (let i = 0; i < d.length; i++) { const c = d[i]; o[4 * i] = c >>> 16; o[4 * i + 1] = c >>> 8; o[4 * i + 2] = c; o[4 * i + 3] = alpha ? c >>> 24 : 255; }
return o;
};
S.LAYER = { optical: 0, sar: 1, land: 2, height: 3, plain: 4, valid: 5, mixed: 6 };
S.PAL = [[0.07, 0.08, 0.1], [0.72, 0.53, 0.36], [0.67, 0.82, 0.5], [0.79, 0.77, 0.74], [0.5, 0.54, 0.58], [0.29, 0.56, 0.35], [0.35, 0.61, 0.85], [0.9, 0.77, 0.36], [0.91, 0.43, 0.31]];
S.CLASS = ["none", "bareland", "rangeland", "developed space", "road", "tree", "water", "agriculture land", "building"];
S.CSSPAL = S.PAL.map((c) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`);
const STAGE_COMMON = `
uniform vec2 uRes,uCen,uWH,uDep,uE;uniform float uPx,uHalf,uZ0,uCot,uDepMax;
uniform mat3 uR;uniform vec3 uC,uLos;uniform vec3 uCam;
uniform sampler2D tZ,tGeo;
vec3 ray(vec2 f){return uR*vec3((f.x+.5-uWH.x*(.5-uCam.y))/(uCam.x*uWH.x),(uWH.y*.5-.5-f.y+uCam.z*uWH.x)/(uCam.x*uWH.x),-1.);}
float refz(vec2 p){return textureLod(tZ,(vec2(p.x,-p.y)+uHalf)/(2.*uHalf),0.).r;}
vec2 imaged(vec3 p){vec2 q=p.xy;for(int i=0;i<5;i++)q=p.xy-(p.z-refz(q))*uCot*uE;return q;}
vec3 height2rgb(float t){vec3 a=vec3(.955,.94,.905),b=vec3(.62,.75,.80),c=vec3(.21,.42,.56),d=vec3(.07,.19,.32);
return t<.33?mix(a,b,t/.33):t<.7?mix(b,c,(t-.33)/.37):mix(c,d,(t-.7)/.3);}
`;
const STAGE_FS = STAGE_COMMON + `
const vec3 NIGHT=vec3(.031,.041,.055);uniform vec4 uHit;
uniform sampler2D tViewA,tViewB,tMapA,tMapB;
uniform ivec2 uType;uniform float uFront,uLine,uTrail,uWall,uGamma,uGain,uShadow,uTime,uGhost,uGhostA,uSheet,uVisShift,uRings;
uniform vec3 uBgA,uBgB,uPulse,uPal[9];uniform vec4 uFade;uniform float uMask,uAmb,uMapGain,uSky,uSkyY;uniform sampler2D tSky;
out vec4 o;
float tone(float g){return min(1.,pow(g,uGamma)*uGain);}
float inMap(vec2 p){vec2 a=uHalf-abs(p);return clamp(min(a.x,a.y)/(uPx*.18)+.5,0.,1.);}
vec2 uvm(vec2 p){return (vec2(p.x,-p.y)+uHalf)/(2.*uHalf);}
vec3 mapCol(int T,sampler2D m,vec2 p,vec3 bg){
if(T==4)return bg;
vec3 s=texture(m,uvm(p)).rgb;
if(T==0)return min(vec3(1.),pow(s,vec3(.86))*uMapGain);
if(T==1||T==6)return mix(NIGHT,vec3(.93,.97,1.),tone(s.r));
if(T==2){return uPal[int(floor(s.r*255./28.+.5))];}
if(T==3)return height2rgb(s.r);
float g=tone(s.r);vec3 c=mix(NIGHT,vec3(.93,.97,1.),g);c=mix(c,vec3(1.,.48,.27)*(.42+.75*g),s.g*.7);return mix(c,vec3(.25,.56,.88)*(.62+.5*g),s.b*.8);
}
vec3 blockCol(int T,sampler2D m,vec3 v,vec3 p,vec3 d,float vis){
if(T==0||T==4||T==6)return v;
float lum=dot(v,vec3(.3,.59,.11));
if(T==1||T==5){vec2 q=imaged(p);vec3 w=texture(m,uvm(q)).rgb;float g=tone(w.r)*inMap(q);
if(T==5){vec3 c=mix(NIGHT,vec3(.93,.97,1.),g);c=mix(c,vec3(1.,.48,.27)*(.42+.75*g),w.g*.7);return mix(vec3(.25,.56,.88)*(.16+lum*.55),c,vis);}
return mix(NIGHT*.35+vec3(.62,.74,.9)*lum*uAmb*(1.-.7*vis),vec3(.93,.97,1.),g*vis);}
vec2 q=p.xy+normalize(d.xy)*.45;vec3 s=texture(m,uvm(clamp(q,-uHalf+.2,uHalf-.2))).rgb;
float sh=.46+.9*sqrt(clamp(lum,0.,1.));
if(T==2)return uPal[int(floor(s.r*255./28.+.5))]*sh;
return height2rgb(s.r)*sh;
}
float behind(float r){return smoothstep(-.35,.35,uFront-r);}
vec3 pulse(vec3 c,float r,float vis){
float x=r-uFront;
float k=exp(-x*x/(uLine*uLine));
float t=x<0.?exp(x/22.)*uTrail:0.;
c+=uPulse*t*(.07+.75*dot(c,vec3(.3,.59,.11)))*vis;
return mix(c,uPulse,clamp(k,0.,1.));
}
void main(){
vec2 px=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y);
vec2 f=(px-uRes*.5)*uPx+uCen;
vec3 d=ray(f);
float z=uZ0;vec3 g=vec3(0.);
for(int i=0;i<7;i++){g=uC+d*((z-uC.z)/d.z);z=mix(z,refz(g.xy),.9);}
g.z=z;
float rg=dot(g,uLos),sg=behind(rg);
float im=inMap(g.xy)*uSheet;
vec2 fa=(px/uRes-uFade.xy);
float fd=uMask>0.?clamp(dot(fa,uFade.zw)+1.,0.,1.):1.;im*=mix(1.,fd,uMask);
vec3 gA=mix(uBgA,mapCol(uType.x,tMapA,g.xy,uBgA),im),gB=mix(uBgB,mapCol(uType.y,tMapB,g.xy,uBgB),im);
vec2 e2=abs(abs(g.xy)-uHalf);float edge=(max(abs(g.x),abs(g.y))<uHalf+1.?1.:0.)*(1.-smoothstep(.0,uPx*.22,min(e2.x,e2.y)))*uSheet*fd;
gA=mix(gA,vec3(.05,.07,.09),edge*.55);gB=mix(gB,vec3(.8,.86,.9),edge*.35);
vec2 uv=(f+.5)/uWH;
bool in0=uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.;
float sh=uShadow>0.?textureLod(tViewA,clamp(uv+vec2(-.018,-.02),0.,1.),5.).a*.55+textureLod(tViewA,clamp(uv+vec2(-.008,-.01),0.,1.),3.5).a*.45:0.;
gA*=1.-uShadow*sh*(1.-im);gB*=1.-uShadow*sh*(1.-im);
if(uSheet>0.){float od=length(max(abs(g.xy+vec2(4.,14.))-uHalf,0.));gA*=1.-.16*(1.-im)*fd*exp(-od/9.);}
if(uSky>0.){float w=texture(tSky,vec2(px.x,px.y+uSkyY)/uRes).r*uSky*(1.-im);gA=mix(gA,vec3(.05,.066,.086),w);gB=mix(gB,vec3(.93,.955,.97),w);}
vec3 c=mix(gA,gB,sg);
float ring=uRings*sg*(1.-smoothstep(0.,uPx*.25,abs(mod(rg-uFront+12.5,25.)-12.5)))*exp((rg-uFront)/90.);
c+=uPulse*ring*.35;
c=pulse(c,rg,1.);
if(in0){
vec4 a=texture(tViewA,uv);
ivec2 t=ivec2(clamp(floor(f+.5),vec2(0.),uWH-1.));
vec3 e=floor(texelFetch(tGeo,t,0).rgb*255.+.5);
float code=e.r*64.+e.g;
if(code>=1.&&a.a>.004&&!(uWall>.5&&e.b<1.)){
vec3 p=uC+mix(uDep.x,uDep.y,(code-1.)/(uDepMax-1.))*d;
float vis=uVisShift>0.?mod(floor(e.b/uVisShift),16.):mod(e.b,16.);vis=clamp((vis-1.)/14.,0.,1.);
vec4 b=texture(tViewB,uv);
float r=dot(p,uLos),s=behind(r);
vec3 A=blockCol(uType.x,tMapA,a.rgb/max(a.a,.01),p,d,vis),B=blockCol(uType.y,tMapB,b.rgb/max(b.a,.01),p,d,vis);
if(uGhost>0.)B=mix(B,mix(NIGHT,vec3(dot(a.rgb/max(a.a,.01),vec3(.3,.59,.11))),.55),uGhost);
if(uGhostA>0.)A=mix(A,mix(NIGHT,vec3(dot(a.rgb/max(a.a,.01),vec3(.3,.59,.11))),.55),uGhostA);
vec3 k=pulse(mix(A,B,s),r,.35+.65*vis);
if(uHit.w>0.&&vis>.3){float dh=length(imaged(p)-uHit.xy);float on=1.-smoothstep(uHit.z*.8,uHit.z*1.1,dh),ha=exp(-pow((dh-uHit.z*2.1)/(uHit.z*.3),2.));k=mix(k,uPulse*1.08,on);k=mix(k,uPulse,ha*.55);}
c=mix(c,k,mix(a.a,b.a,s));
}
}
o=vec4(c,1.);
}`;
const DOTS_VS = STAGE_COMMON + `
uniform sampler2D tViewA,tMapB;uniform int uStep;uniform ivec2 uN;uniform float uT,uUp,uSize,uGamma,uGain,uMin;out vec4 vC;
void main(){
ivec2 t=ivec2(gl_VertexID%uN.x,gl_VertexID/uN.x)*uStep;
gl_Position=vec4(2.,2.,0.,1.);gl_PointSize=1.;vC=vec4(0.);
vec3 e=floor(texelFetch(tGeo,t,0).rgb*255.+.5);float code=e.r*64.+e.g;
if(code<1.||e.b<1.)return;
vec3 p=uC+mix(uDep.x,uDep.y,(code-1.)/(uDepMax-1.))*ray(vec2(t));
float up=p.z-refz(p.xy);if(up<uMin)return;
float vis=clamp((mod(e.b,16.)-1.)/14.,0.,1.);if(vis<.4)return;
float h=fract(sin(dot(vec2(t),vec2(12.9898,78.233)))*43758.5453);
float a=clamp((uT*1.7-h*.3-(1.-min(1.,up/uUp))*.4),0.,1.);a=a*a*(3.-2.*a);
vec2 q=imaged(p);vec3 w=mix(p,vec3(q,refz(q)),a);
vec3 pc=(w-uC)*uR;
vec2 fr=vec2(uWH.x*(.5-uCam.y)+uCam.x*uWH.x*(pc.x/-pc.z)-.5,uWH.y*.5-(uCam.x*uWH.x*(pc.y/-pc.z)-uCam.z*uWH.x)-.5);
vec2 s=(fr-uCen)/uPx+uRes*.5;
gl_Position=vec4(s.x/uRes.x*2.-1.,1.-s.y/uRes.y*2.,0.,1.);gl_PointSize=max(1.,uSize);
vec4 v=texelFetch(tViewA,t,0);
float g=min(1.,pow(texture(tMapB,(vec2(q.x,-q.y)+uHalf)/(2.*uHalf)).r,uGamma)*uGain);
float mid=sin(a*3.14159);
vC=vec4(mix(v.rgb/max(v.a,.01),vec3(.93,.97,1.)*g,smoothstep(.0,.7,a))+vec3(1.,.62,.1)*mid*.55,(1.-smoothstep(.93,1.,a)*.75)*smoothstep(0.,.03,a)*min(1.,uSize*uSize));
}`;
const DOTS_FS = "in vec4 vC;out vec4 o;void main(){if(vC.a<.01)discard;o=vec4(vC.rgb*vC.a,vC.a);}";
S.Stage = class {
constructor(canvas, opt = {}) {
this.c = canvas;
this.opt = Object.assign({ maxDpr: 2, maxPixels: 3.6e6 }, opt);
this.gl = S.gl.context(canvas);
if (!this.gl) throw new Error("no WebGL2");
this.pace = new S.Pace(this.gl, (k) => { if (k && this.dirty) return; this.dirty = true; this.render(); });
this.p = S.gl.program(this.gl, S.VS_FULL, STAGE_FS);
this.dots = null;
this.vao = this.gl.createVertexArray();
this.tex = {};
this.s = { A: "optical", B: "sar", front: -1e4, scale: 1, cx: 900, cy: 702, line: 1.0, trail: 1, wall: 1, gamma: 1.25, gain: 1.15, shadow: 0, ghost: 0, sheet: 1, rings: 0, dots: 0, amb: 0.1, mapGain: 1.12, sky: 0, skyY: 0, hit: null,
bgA: [0.906, 0.922, 0.937], bgB: [0.031, 0.041, 0.055], pulse: [1.0, 0.69, 0.13], fade: null };
this.dirty = true;
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
this.resize();
}
async load(meta, files) {
const gl = this.gl, names = Object.keys(files), my = (this.coming = {}), tex = {}, late = () => this.lost || this.coming !== my;
const [ims] = await Promise.all([Promise.all(names.map((n) => (typeof files[n] !== "string" ? files[n] : n === "geo" ? S.raster(files[n]) : S.bitmap(files[n], n.startsWith("view"))))), S.gl.ready(gl, this.p)]);
for (let i = 0; i < names.length && !late(); i++) {
const n = names[i], im = ims[i];
tex[n] = S.gl.texture(gl, im, n === "geo" || n === "land" ? { linear: false } : { mip: true, alpha: n.startsWith("view") });
if (n !== "geo" && typeof files[n] === "string" && im.close) im.close();
await S.gl.settled(gl);
}
if (late()) { for (const t of Object.values(tex)) gl.deleteTexture(t); return this.lost ? new Promise(() => {}) : this; }
for (const k of Object.keys(this.tex)) gl.deleteTexture(this.tex[k]);
this.tex = tex;
this.meta = meta;
this.geoImage = ims[names.indexOf("geo")]; this.geoData = null;
const k = meta.zref.n, cm = new Int16Array(S.b64(meta.zref.cm).buffer);
this.z = Float32Array.from(cm, (v) => v / 100);
this.zn = k;
this.z0 = this.z.reduce((a, b) => a + b, 0) / this.z.length;
this.tex.z = S.gl.data(gl, k, k, gl.R16F, gl.RED, gl.HALF_FLOAT, Uint16Array.from(this.z, S.half), true);
this.radar(meta.E, meta.inc);
this.dirty = true;
return this;
}
add(name, im, opt) { if (this.tex[name]) this.gl.deleteTexture(this.tex[name]); this.tex[name] = S.gl.texture(this.gl, im, opt); this.dirty = true; }
radar(E, incDeg) {
const i = S.rad(incDeg);
this.E = E; this.cot = 1 / Math.tan(i);
this.los = [Math.sin(i) * E[0], Math.sin(i) * E[1], -Math.cos(i)];
this.dirty = true;
}
resize() {
const r = this.c.getBoundingClientRect();
let d = Math.min(window.devicePixelRatio || 1, this.opt.maxDpr);
if (r.width * r.height * d * d > this.opt.maxPixels) d = Math.sqrt(this.opt.maxPixels / (r.width * r.height));
if (this.cssW !== r.width || this.cssH !== r.height) { this.cssW = r.width; this.cssH = r.height; this.dirty = true; }
const [w, h] = [r.width * d, r.height * d].map((v) => Math.max(2, Math.round(v)));
if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; this.dirty = true; }
}
set(o) { for (const k in o) { const a = this.s[k], b = o[k]; if (a !== b && !(a && b && a.length && String(a) === String(b))) { this.s[k] = b; this.dirty = true; } } return this; }
frame(scale, x, y, cx = this.meta.cam.W / 2, cy = this.meta.cam.H / 2) {
this.set({ scale, cx: cx + (this.cssW / 2 - x) / scale, cy: cy + (this.cssH / 2 - y) / scale });
}
common(p) {
const gl = this.gl, u = p.u, m = this.meta, c = m.cam, s = this.s, [w, h] = this.pace.n;
gl.useProgram(p.p);
gl.uniform2f(u.uRes, w, h);
gl.uniform1f(u.uPx, this.cssW / (s.scale * w));
gl.uniform2f(u.uCen, s.cx, s.cy);
gl.uniform2f(u.uWH, c.W, c.H);
gl.uniform3f(u.uCam, c.f, c.sx, c.sy);
gl.uniformMatrix3fv(u.uR, true, c.R);
gl.uniform3fv(u.uC, c.C);
gl.uniform3fv(u.uLos, this.los);
gl.uniform2fv(u.uE, this.E);
gl.uniform1f(u.uCot, this.cot);
gl.uniform1f(u.uHalf, m.extent / 2);
gl.uniform1f(u.uZ0, this.z0);
gl.uniform2f(u.uDep, m.depth[0], m.depth[1]);
gl.uniform1f(u.uDepMax, Math.pow(2, m.depth[2]) - 1);
S.gl.bind(gl, 0, this.tex.z, u.tZ);
S.gl.bind(gl, 1, this.tex.geo, u.tGeo);
return u;
}
src(layer) {
const t = this.tex, L = this.layers && this.layers[layer];
if (L) return { type: S.LAYER[L.type], view: t[L.view || "view"], map: t[L.map] || t.opt || t.z };
const map = { optical: "opt", sar: "sar", land: "land", height: "hgt", plain: "opt", valid: "valid", mixed: "sar" }[layer];
return { type: S.LAYER[layer], view: t.view, map: t[map] || t.z };
}
render() {
if (!this.meta || this.lost || this.off || !this.dirty) return;
this.dirty = false;
const gl = this.gl, s = this.s, a = this.src(s.A), b = this.src(s.B);
this.pace.plan(this.c.width, this.c.height); this.pace.open();
gl.disable(gl.BLEND);
gl.bindVertexArray(this.vao);
const u = this.common(this.p);
gl.uniform2i(u.uType, a.type, b.type);
S.gl.bind(gl, 2, a.view, u.tViewA); S.gl.bind(gl, 3, b.view, u.tViewB);
S.gl.bind(gl, 4, a.map, u.tMapA); S.gl.bind(gl, 5, b.map, u.tMapB);
gl.uniform1f(u.uFront, s.front); gl.uniform1f(u.uLine, s.line); gl.uniform1f(u.uTrail, s.trail);
gl.uniform1f(u.uWall, s.wall); gl.uniform1f(u.uGamma, s.gamma); gl.uniform1f(u.uGain, s.gain);
gl.uniform1f(u.uShadow, s.shadow); gl.uniform1f(u.uGhost, s.ghost); gl.uniform1f(u.uGhostA, s.ghostA || 0); gl.uniform1f(u.uSheet, s.sheet); gl.uniform1f(u.uRings, s.rings);
gl.uniform1f(u.uVisShift, s.visShift || 0); gl.uniform1f(u.uAmb, s.amb); gl.uniform1f(u.uMapGain, s.mapGain);
const sky = this.tex.sky && s.sky > 0.002;
gl.uniform1f(u.uSky, sky ? s.sky : 0); gl.uniform1f(u.uSkyY, s.skyY * (this.pace.n[0] / this.cssW));
S.gl.bind(gl, 6, sky ? this.tex.sky : this.tex.z, u.tSky);
gl.uniform3fv(u.uBgA, s.bgA); gl.uniform3fv(u.uBgB, s.bgB); gl.uniform3fv(u.uPulse, s.pulse);
gl.uniform3fv(u.uPal, S.PAL.flat());
gl.uniform1f(u.uMask, s.fade ? 1 : 0);
if (s.fade) gl.uniform4fv(u.uFade, s.fade);
gl.uniform4f(u.uHit, ...(s.hit ? [s.hit[0], s.hit[1], s.hit[2] || 1.4, 1] : [0, 0, 1, 0]));
gl.drawArrays(gl.TRIANGLES, 0, 3);
if (s.dots > 0 && s.dots < 1.02) this.drawDots(s.dots);
this.pace.close();
}
warm() { this.dots = this.dots || S.gl.program(this.gl, DOTS_VS, DOTS_FS); return S.gl.ready(this.gl, this.dots).then(() => { if (this.s.dots > 0) this.dirty = true; }); }
drawDots(t) {
const gl = this.gl, c = this.meta.cam, s = this.s;
if (!this.dots) this.warm().catch(() => {});
if (!this.dots.u) return;
const u = this.common(this.dots), step = this.opt.dotStep || 2, nx = Math.floor(c.W / step), ny = Math.floor(c.H / step);
S.gl.bind(gl, 2, this.tex.view, u.tViewA); S.gl.bind(gl, 5, this.tex.sar, u.tMapB);
gl.uniform1i(u.uStep, step); gl.uniform2i(u.uN, nx, ny); gl.uniform1f(u.uT, t);
gl.uniform1f(u.uUp, this.meta.hmax); gl.uniform1f(u.uMin, 4);
gl.uniform1f(u.uGamma, s.gamma); gl.uniform1f(u.uGain, s.gain);
gl.uniform1f(u.uSize, s.scale * (this.pace.n[0] / this.cssW) * step * 0.95);
gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
gl.drawArrays(gl.POINTS, 0, nx * ny);
gl.disable(gl.BLEND);
}
zref(x, y) {
const n = this.zn, h = this.meta.extent / 2;
if (n === 1) return this.z[0];
const c = S.clamp(((x + h) / (2 * h)) * n - 0.5, 0, n - 1.001), r = S.clamp(((h - y) / (2 * h)) * n - 0.5, 0, n - 1.001);
const i = Math.floor(c), j = Math.floor(r), a = c - i, b = r - j, z = this.z;
return (z[j * n + i] * (1 - a) + z[j * n + i + 1] * a) * (1 - b) + (z[(j + 1) * n + i] * (1 - a) + z[(j + 1) * n + i + 1] * a) * b;
}
toFrame(x, y) { const s = this.s; return [(x - this.cssW / 2) / s.scale + s.cx, (y - this.cssH / 2) / s.scale + s.cy]; }
ray(u, v) {
const c = this.meta.cam, a = (u + 0.5 - c.W * (0.5 - c.sx)) / (c.f * c.W), b = (c.H * 0.5 - 0.5 - v + c.sy * c.W) / (c.f * c.W), R = c.R;
return [R[0] * a + R[1] * b - R[2], R[3] * a + R[4] * b - R[5], R[6] * a + R[7] * b - R[8]];
}
ground(x, y) {
const [u, v] = this.toFrame(x, y), d = this.ray(u, v), C = this.meta.cam.C;
let z = this.z0, p = [0, 0, 0];
for (let i = 0; i < 9; i++) { const s = (z - C[2]) / d[2]; p = [C[0] + s * d[0], C[1] + s * d[1], z]; z = z * 0.1 + this.zref(p[0], p[1]) * 0.9; }
p[2] = z;
return p;
}
project(p) {
const c = this.meta.cam, R = c.R, q = [p[0] - c.C[0], p[1] - c.C[1], p[2] - c.C[2]], s = this.s;
const X = q[0] * R[0] + q[1] * R[3] + q[2] * R[6], Y = q[0] * R[1] + q[1] * R[4] + q[2] * R[7], Z = q[0] * R[2] + q[1] * R[5] + q[2] * R[8];
const u = c.W * (0.5 - c.sx) + c.f * c.W * (X / -Z) - 0.5, v = c.H * 0.5 - (c.f * c.W * (Y / -Z) - c.sy * c.W) - 0.5;
return [(u - s.cx) * s.scale + this.cssW / 2, (v - s.cy) * s.scale + this.cssH / 2];
}
range(p) { return p[0] * this.los[0] + p[1] * this.los[1] + p[2] * this.los[2]; }
imaged(p) {
let q = [p[0], p[1]];
for (let i = 0; i < 10; i++) { const d = (p[2] - this.zref(q[0], q[1])) * this.cot; q = [p[0] - d * this.E[0], p[1] - d * this.E[1]]; }
return [q[0], q[1], this.zref(q[0], q[1])];
}
pick(x, y) {
const [u, v] = this.toFrame(x, y), c = this.meta.cam, i = Math.round(u), j = Math.round(v);
if (i >= 0 && j >= 0 && i < c.W && j < c.H) {
if (!this.geoData) this.geoData = S.pixels(this.geoImage);
const k = (j * c.W + i) * 4, g = this.geoData, code = g[k] * 64 + g[k + 1];
if (code >= 1 && !(this.s.wall && g[k + 2] < 1)) {
const D = this.meta.depth, dep = D[0] + ((D[1] - D[0]) * (code - 1)) / (Math.pow(2, D[2]) - 2), d = this.ray(i, j);
return { p: [c.C[0] + dep * d[0], c.C[1] + dep * d[1], c.C[2] + dep * d[2]], block: true, vis: S.clamp(((g[k + 2] % 16) - 1) / 14) };
}
}
return { p: this.ground(x, y), block: false, vis: 1 };
}
edge(n = 10) {
const pts = [], f = this.s.front, W = this.cssW, H = this.cssH;
for (let k = 0; k <= n; k++) {
const y = (H * k) / n;
let a = -W * 2, b = W * 3;
const inc = this.range(this.ground(b, y)) > this.range(this.ground(a, y));
for (let i = 0; i < 26; i++) { const m = (a + b) / 2, r = this.range(this.ground(m, y)); if (r < f === inc) a = m; else b = m; }
pts.push([(a + b) / 2, y]);
}
return pts;
}
span() {
const v = [];
for (const [x, y] of [[0, 0], [this.cssW, 0], [0, this.cssH], [this.cssW, this.cssH]]) v.push(this.range(this.ground(x, y)));
const b = this.meta.block;
for (let i = 0; i < 8; i++) v.push(this.range([b[i & 1][0], b[(i >> 1) & 1][1], b[(i >> 2) & 1][2]]));
return [Math.min(...v) - 4, Math.max(...v) + 4];
}
sweep(layer, opt = {}) {
const { dur = 1.9, bg = null, half = null, done = null } = opt;
if (this.sweeping) { this.next = layer === this.s.B && !done ? null : [layer, opt]; return; }
this.set({ A: this.s.B, bgA: this.s.bgB, B: layer, bgB: bg || this.s.bgB });
let t = 0, mid = half;
const pass = () => { if (mid) { mid = null; half(); } };
const end = () => {
this.sweeping = null; this.set({ front: 1e4 }); this.render(); pass();
const n = this.next; this.next = null; if (done) done();
if (n && !this.sweeping) this.sweep(...n);
};
if (S.reduced() || this.s.A === layer) { end(); return; }
const [a, b] = this.span(); this.s.front = a;
this.sweeping = S.loop.add((_, dt) => { t += dt / (this.next ? Math.min(dur, 0.3) : dur); if (t >= 1) { end(); return false; } if (t > 0.52) pass(); this.set({ front: S.lerp(a, b, t * 0.6 + S.ease(t) * 0.4) }); this.render(); });
}
halt() { if (this.sweeping) S.loop.remove(this.sweeping); this.sweeping = this.next = null; }
dispose() { const e = this.gl.getExtension("WEBGL_lose_context"); if (e) e.loseContext(); this.lost = true; }
};
S.mods.hero = async () => {
const box = S.$("#stage"), hero = S.$("#top"), canvas = S.$("#stage-gl"), intro = S.$("#intro"), cta = S.$("#cta"), gate = S.$("#gate"), cue = S.$("#cue");
const range = S.$("#gate-range"), out = S.$("#gate-out"), probe = S.$("#probe"), svg = S.$("svg", probe), tag = S.$(".tag", probe);
const wm = S.data.wordmark, meta = S.data.hero, base = "worlds/" + meta.id + "/";
const REST = -55, NEAR = -345, FAR = 345, red = S.reduced(), DAY = [0.906, 0.922, 0.937], NIGHT = [0.031, 0.041, 0.055];
let st;
const turn = S.$("#motion");
if (S.asked() && S.gl.supported) {
turn.classList.toggle("on", S.motion); turn.setAttribute("aria-label", S.motion ? "Turn motion off" : "Turn motion on"); S.$(".long", turn).textContent = S.motion ? "Turn motion off" : "Turn motion on";
turn.addEventListener("click", () => { S.keep("localStorage").put("synsar-motion", S.motion ? "off" : "on"); location.reload(); });
turn.hidden = false; cta.classList.add("with-motion");
}
const layout = () => {
const W = box.clientWidth, H = box.clientHeight, phone = S.narrow(760), l = { backed: false }, more = Math.max(0, H - window.innerHeight);
l.W = W; l.H = H; l.phone = phone; l.more = more;
const edge = S.clamp(W * 0.034, 20, 64);
l.edge = edge;
l.wmW = W - 2 * edge;
l.wmTop = phone ? 74 : Math.round(S.clamp(H * 0.095, 70, 110));
const k = l.wmW / (wm.box[2] - wm.box[0]);
l.k = k; l.cap = -wm.cap * k;
if (!phone) {
const room = H - l.wmTop - intro.offsetHeight - cta.offsetHeight - 72, m = Math.min(l.k, (H * 0.3) / -wm.cap, Math.max(room / (wm.box[3] - wm.cap), (H * 0.17) / -wm.cap));
if (m < l.k) { l.k = m; l.cap = -wm.cap * m; l.wmW = m * (wm.box[2] - wm.box[0]); }
}
const bottom = l.wmTop + l.cap + wm.box[3] * l.k;
box.style.setProperty("--wm", bottom + "px");
if (phone && W <= H) {
l.scale = Math.max(W / 1080, H / 2150); l.x = l.x0 = W * 0.54; l.y0 = l.wmTop + l.cap + H * 0.20; l.y = Math.max(l.y0, l.wmTop + l.cap * 0.8 + 528 * l.scale);
}
else {
l.scale = Math.max(W / 2330, H / 1452); l.x0 = W * 0.672; l.y0 = more + (H - more) * 0.592; l.x = edge + l.wmW * 0.685;
const xr = S.clamp((edge + l.wmW - l.x) / l.scale, 148, 673), far = -268 - 0.236 * (xr - 148);
l.y = Math.max(H * 0.592, l.wmTop + l.cap * 0.92 - far * l.scale);
const over = edge + 417 - (l.x - 462 * l.scale), low = intro.offsetTop + intro.offsetHeight + 6 + 272 * l.scale;
if (!phone && over > 0 && low > l.y) { if (over < W * 0.02) l.x += over; else if (low - l.y < H * 0.105) l.y = low; else l.backed = true; }
}
box.classList.toggle("backed", l.backed);
return l;
};
let L = layout();
const place = () => {
box.style.setProperty("--gh", gate.offsetHeight + "px"); box.style.setProperty("--ih", intro.offsetHeight + "px");
if (L.phone) { cta.style.top = ""; return; }
cta.style.top = intro.offsetTop + intro.offsetHeight + 24 + "px";
};
let again = () => { L = layout(); place(); };
place();
document.fonts && document.fonts.ready.then(() => again());
if (!S.gl.supported) { S.static(L); return; }
let early = S.word(L, " early"); canvas.before(early);
again = () => { L = layout(); place(); const e = S.word(L, " early"); early.replaceWith(e); early = e; };
try {
st = new S.Stage(canvas, { maxPixels: 3.2e6 });
await st.load(meta, { view: base + "view.webp", geo: base + "geo.webp", opt: base + "opt.webp", sar: base + "sar.webp" });
} catch (e) { early.remove(); again = () => {}; S.gl.supported = false; S.static(L); return; }
const sky = () => {
const c = document.createElement("canvas"), r = canvas.width / st.cssW, g = (c.width = canvas.width, c.height = canvas.height, c.getContext("2d"));
g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
const k = L.k * r;
g.setTransform(k, 0, 0, k, L.edge * r - wm.box[0] * k, (L.wmTop + L.cap) * r);
g.fillStyle = "#fff"; g.fill(new Path2D(wm.d));
st.add("sky", c, {});
};
const at = () => S.clamp((window.scrollY - hero.offsetTop - L.more) / window.innerHeight, 0, 20);
const s = { q: at(), q1: at(), front: red ? REST : NEAR, aim: REST, hold: null, intro: red ? 1 : 0, t0: 0 };
let step = 1.25, on = true, shadow = false, lines = null;
const seg = (q, a, b) => S.clamp((q - a) / (b - a));
const pose = () => {
const q = s.q, c = 0.5 + step * 0.5 + 0.0;
const a1 = seg(q, 0.5, c + 0.12), b1 = seg(q, c + 0.12, c + 0.62), a2 = seg(q, c + step - 0.75, c + step - 0.35), dots = seg(q, c + step - 0.62, c + step + 0.42);
const a3 = seg(q, c + 2 * step - 0.72, c + 2 * step - 0.08), a4 = seg(q, c + 3 * step - 0.72, c + 3 * step - 0.12);
const o = { sky: 1 - S.smooth(seg(q, 0.12, 0.6)), skyY: Math.min(q, 1) * L.H * 0.55, rings: 0, dots: 0, ghost: 0, amb: 0.1 };
if (q < 0.5) { o.A = "optical"; o.B = "sar"; o.front = s.front; }
else if (a3 <= 0) {
o.A = "optical"; o.B = "sar"; o.front = S.lerp(S.lerp(Math.min(s.front, -20), -14, S.smooth(a1) * 0.5 + a1 * 0.5), FAR + 25, b1 * b1);
o.rings = S.smooth(seg(q, 0.55, 0.9)) * (1 - S.smooth(seg(b1, 0.8, 1)));
o.ghost = S.smooth(a2); o.dots = dots > 0 && dots < 1 ? dots : 0;
} else if (a4 <= 0) { o.A = "ghost"; o.B = shadow ? "valid" : "sar"; o.front = S.lerp(NEAR, FAR + 25, a3); }
else { o.A = shadow ? "valid" : "sar"; o.B = "mixed"; o.front = S.lerp(NEAR, FAR + 25, a4); }
o.bgA = a3 > 0 ? NIGHT : DAY;
o.pr = S.smooth(seg(a4, 0.9, 1));
return o;
};
st.layers = { ghost: { type: "sar", map: "sar" } };
const fade = (rise) => (L.phone ? null : [(L.edge + 455 + 60 * (1 - rise)) / L.W, 0.5, 1 / 0.1, 0]);
const draw = () => {
const o = pose(), zoom = 1 + 0.05 * S.smooth(seg(s.q, 0.3, 1.4)), rise = S.smooth(seg(s.q, 0.3, 1.25));
o.fade = fade(rise);
o.ghostA = o.A === "ghost" ? 1 : 0;
if (o.A === "ghost") o.A = "sar";
st.set(o);
const lift = L.phone ? S.smooth(seg(s.q, 0.35, 0.9)) : 0;
st.frame(L.scale * zoom, S.lerp(L.x, L.x0, rise), S.lerp(L.y, L.y0, rise) - lift * L.H * 0.02);
st.render();
const f = 1 - S.smooth(seg(s.q, 0.05, 0.42));
intro.style.opacity = f; cta.style.opacity = f; gate.style.opacity = f; cue.style.opacity = f; box.style.setProperty("--io", f);
intro.style.visibility = cta.style.visibility = gate.style.visibility = cue.style.visibility = f < 0.02 ? "hidden" : "";
probe.style.opacity = o.pr;
if (o.pr > 0.01 && !lines) sample();
if (lines) lines.style.opacity = o.pr;
if (o.pr < 0.5) tag.hidden = true;
};
const show = () => { out.textContent = "scene center " + (s.front < 0 ? "\u2212" : "+") + " " + Math.abs(s.front).toFixed(0) + " m"; if (document.activeElement !== range) range.value = s.front; };
const tick = (t, dt) => {
if (!on) return false;
let busy = false;
if (s.intro < 1) {
s.t0 = s.t0 || t + 0.5;
s.intro = S.clamp((t - s.t0) / 3.4);
s.front = S.lerp(NEAR, REST, S.ease(s.intro)); busy = true;
} else {
const aim = s.hold == null ? s.aim : s.hold, d = aim - s.front;
if (Math.abs(d) > 0.05) { s.front += d * (1 - Math.exp(-dt * 7)); busy = true; } else s.front = aim;
}
s.q1 = at();
const e = s.q1 - s.q;
if (Math.abs(e) > 0.0005) { s.q += red ? e : e * (1 - Math.exp(-dt * 9)); busy = true; } else s.q = s.q1;
show(); draw();
return busy;
};
const wake = () => { if (on && !S.loop.has(tick)) S.loop.add(tick); };
const size = () => {
L = layout(); place(); st.resize(); sky();
const a = S.$(".step", hero); step = a.offsetHeight / window.innerHeight;
if (lines) { lines.remove(); lines = null; }
st.dirty = true; wake();
};
size(); again = size;
canvas.dataset.ready = "1"; setTimeout(() => early.remove(), 1200);
let rz; new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(size); }).observe(box);
canvas.addEventListener("webglcontextlost", () => { if (s.q > 0.3) box.style.background = "var(--night)"; else if (!early.isConnected) { early = S.word(L, " early"); canvas.before(early); } });
window.addEventListener("scroll", wake, { passive: true });
S.onscreen(hero, (v) => { on = v; if (v) wake(); });
range.addEventListener("input", () => { s.intro = 1; s.aim = +range.value; s.hold = null; wake(); });
box.addEventListener("pointermove", (e) => {
if (e.pointerType === "touch") return;
const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
if (s.q < 0.12) {
if (x > L.edge + 440 && y > L.wmTop * 0.6 && !gate.contains(e.target) && s.intro >= 1) { s.hold = S.clamp(st.range(st.pick(x, y).p), NEAR, FAR); }
else s.hold = null;
wake();
} else if (probe.style.opacity > 0.5) aimAt(x, y);
});
box.addEventListener("pointerleave", () => { s.hold = null; tag.hidden = true; svg.replaceChildren(...(lines ? [lines] : [])); wake(); });
hero.addEventListener("click", (e) => { if (S.touch() && probe.style.opacity > 0.5) { const r = box.getBoundingClientRect(); aimAt(e.clientX - r.left, e.clientY - r.top); } });
const seen = (x, y) => { const h = st.pick(x, y); const q = st.imaged(h.p); return { h, q, up: h.p[2] - q[2], d: Math.hypot(q[0] - h.p[0], q[1] - h.p[1]) }; };
const inside = (q) => Math.max(Math.abs(q[0]), Math.abs(q[1])) < meta.extent / 2;
const sample = () => {
lines = S.el("g", { opacity: 0 });
const cells = {}, step = L.phone ? 30 : 34;
for (let y = L.H * 0.12; y < L.H * 0.95; y += step / 2.5) for (let x = L.phone ? 8 : L.W * 0.3; x < L.W - 8; x += step / 2.5) {
const a = seen(x, y);
if (!a.h.block || a.h.vis < 0.9 || a.up < 38 || !inside(a.q)) continue;
const k = Math.floor(x / step) + "," + Math.floor(y / (step * 1.7));
if (!cells[k] || cells[k].up < a.up) cells[k] = a;
}
for (const a of Object.values(cells)) {
const p = st.project(a.h.p), q = st.project(a.q);
lines.append(S.el("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "#ffb021", "stroke-width": 1, opacity: 0.34 }), S.el("circle", { cx: q[0], cy: q[1], r: 1.8, fill: "#ffb021" }), S.el("circle", { cx: p[0], cy: p[1], r: 1.5, fill: "#fff" }));
}
svg.replaceChildren(lines);
};
const aimAt = (x, y) => {
const a = seen(x, y), p = st.project(a.h.p), q = st.project(a.q), dark = a.h.vis < 0.45;
if (!inside(a.h.p)) { tag.hidden = true; svg.replaceChildren(...(lines ? [lines] : [])); return; }
const g = S.el("g", {});
if (a.up > 0.7 && !dark) g.append(S.el("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "#080a0e", "stroke-width": 5, opacity: 0.6 }), S.el("line", { x1: p[0], y1: p[1], x2: q[0], y2: q[1], stroke: "#ffb021", "stroke-width": 2 }), S.el("circle", { cx: q[0], cy: q[1], r: 6, fill: "none", stroke: "#ffb021", "stroke-width": 2 }));
g.append(S.el("circle", { cx: p[0], cy: p[1], r: 5, fill: dark ? "#3f8fe0" : "#fff", stroke: "#080a0e", "stroke-width": 1.5 }));
svg.replaceChildren(...(lines ? [lines] : []), g);
tag.innerHTML = dark ? "not visible to the radar<br>no valid match" : a.up < 0.7 ? "on the reference surface<br>imaged in place" : `<b>${a.up.toFixed(0)} m</b> above the reference surface<br>imaged <b>${a.d.toFixed(0)} m</b> closer to the radar`;
tag.hidden = false;
const w = tag.offsetWidth, tx = Math.min(x + 18, L.W - w - 10), ty = Math.max(8, y - 60);
tag.style.transform = `translate(${tx}px,${ty}px)`;
};
const later = async () => {
const [sar, fl] = await Promise.all([S.bitmap(base + "sar.webp"), S.raster(base + "flags.webp")]);
const n = S.wide(sar), a = S.pixels(sar), f = S.pixels(fl), nf = S.wide(fl), d = new Uint8Array(n * n * 4).fill(255);
await S.breath();
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
const i = r * n + c, v = f[(Math.floor((r * nf) / n) * nf + Math.floor((c * nf) / n)) * 4];
d[i * 4] = a[i * 4]; d[i * 4 + 1] = v & 4 && !(v & 8) ? 255 : 0; d[i * 4 + 2] = v & 8 ? 255 : 0;
}
await S.breath();
const gl = st.gl;
st.tex.valid = S.gl.data(gl, n, n, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, d, true);
shadow = true; wake();
await st.warm(); wake(); await S.breath();
st.geoData = st.geoData || S.pixels(st.geoImage);
};
S.hero = { st, s, wake };
const go = () => later().catch(() => {});
if (at() > 0.3) go(); else { window.addEventListener("scroll", go, { once: true, passive: true }); setTimeout(go, 9000); }
};
S.mods.atlas = () => {
const box = S.$("#sky");
if (!S.gl.supported) {
S.$("#atlas-note").textContent = "3D graphics (WebGL 2) are not available at the moment, so the worlds are shown as one still image: SAR on the left, optical on the right.";
S.$("#worlds .tools").hidden = true;
box.replaceChildren(...["sar", "opt"].map((n, i) => S.el("img", { src: S.url(`atlas/${n}.webp`), alt: (i ? "Optical" : "SAR") + " thumbnails of all worlds", loading: "lazy", style: `position:absolute;top:0;height:100%;width:50%;left:${i * 50}%;object-fit:cover` })));
return;
}
S.near(box, () => S.atlas().catch(S.sorry(box)), "1200px");
};
const ATLAS_VS = `
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;layout(location=2) in float aI;
uniform float uT,uBase,uSide,uGap;uniform vec2 uRes;uniform vec3 uView;out vec2 vUv,vPx;
void main(){
int i=int(aI+.5);float k=float(i>>2)-uBase;vec2 q=vec2(float(i&1),float((i>>1)&1));
float t=clamp(uT*1.45-aA.w*.45,0.,1.);t=t*t*(3.-2.*t);
vec3 a=mix(aA.xyz,aB.xyz,t);vec2 d=aB.xy-aA.xy;a.xy+=vec2(-d.y,d.x)*.16*sin(t*3.14159)*(aA.w-.5);
vec2 p=(a.xy-uView.xy)*uView.z+uRes*.5+(q-.5)*a.z*uView.z*uGap;
gl_Position=vec4(p.x/uRes.x*2.-1.,1.-p.y/uRes.y*2.,0.,1.);vPx=p;
vec2 c=vec2(mod(k,uSide),floor(k/uSide));
vUv=(c+mix(vec2(.03),vec2(.97),q))/uSide;
}`;
const ATLAS_FS = `
uniform sampler2D tO,tS;uniform float uFront;in vec2 vUv,vPx;out vec4 o;
void main(){vec3 a=texture(tO,vUv).rgb;float g=texture(tS,vUv).r;
vec3 n=mix(vec3(.031,.041,.055),vec3(.93,.97,1.),min(1.,pow(clamp((g-.17)/.68,0.,1.),1.55)*1.15));
float x=vPx.x-uFront,s=smoothstep(.75,-.75,x);
vec3 c=mix(min(vec3(1.),pow(a,vec3(.82))*1.1),n,s);if(x<0.)c+=vec3(1.,.69,.13)*exp(x/70.)*(.04+.5*c.r);
o=vec4(c,1.);}`;
S.atlas = async () => {
const box = S.$("#sky"), cv = S.$("#sky-gl"), axis = S.$("#sky-axis"), tip = S.$("#sky-tip"), card = S.$("#sky-card"), note = S.$("#atlas-note"), M = S.data.atlas, N = M.n;
const gl = S.gl.context(cv, { alpha: false }), P = S.gl.program(gl, ATLAS_VS, ATLAS_FS);
const [tab, io, is] = await Promise.all([S.raster("atlas/worlds.webp"), S.bitmap("atlas/opt.webp"), S.bitmap("atlas/sar.webp"), S.gl.ready(gl, P)]);
const raw = S.pixels(tab), F = {};
M.fields.forEach((f, i) => { if (!f) return; const a = new Uint8Array(N), r = Math.floor(i / 3) * N, ch = i % 3; for (let k = 0; k < N; k++) a[k] = raw[(r + k) * 4 + ch]; F[f] = a; });
const u16 = (n, s) => { const a = new Float32Array(N); for (let k = 0; k < N; k++) a[k] = (F[n + ".hi"][k] * 256 + F[n + ".lo"][k]) / s; return a; };
const D = { idx: u16("index", 1), inc: u16("inc", 100), az: u16("az", 100), res: u16("res", 1000), slant: u16("slant", 10), days: u16("days", 1), nadir: u16("nadir", 100) };
const CL = ["bareland", "rangeland", "developed", "road", "tree", "water", "agriculture", "building"], share = CL.map((c) => F["share_" + c]);
const name = (k) => (D.idx[k] < M.small ? "small_" + String(D.idx[k] + 1).padStart(5, "0") : "large_" + String(D.idx[k] - M.small + 1).padStart(3, "0"));
const kOf = new Map(); for (let k = 0; k < N; k++) kOf.set(name(k), k);
const dom = F.dom;
cv.width = Math.round(box.clientWidth * Math.min(window.devicePixelRatio || 1, 2)); cv.height = Math.round(box.clientHeight * Math.min(window.devicePixelRatio || 1, 2));
await S.breath(); const big = [S.gl.texture(gl, io, { mip: true })];
await S.gl.settled(gl); big.push(S.gl.texture(gl, is, { mip: true, single: true }));
await S.gl.settled(gl);
const A = new Float32Array(N * 4), B = new Float32Array(N * 4), ba = gl.createBuffer(), bb = gl.createBuffer(), vao = gl.createVertexArray();
const four = (a) => { const o = new Float32Array(N * 16); for (let i = 0; i < N * 16; i++) o[i] = a[(i >> 4) * 4 + (i & 3)]; return o; }, corners = new Uint16Array(N * 6);
for (let k = 0; k < N; k++) corners.set([0, 1, 2, 2, 1, 3].map((c) => k * 4 + c), k * 6);
gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
[ba, bb].forEach((b, loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0); });
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, Float32Array.from({ length: N * 4 }, (_, i) => i), gl.STATIC_DRAW); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);
const fill = () => { gl.bindBuffer(gl.ARRAY_BUFFER, ba); gl.bufferData(gl.ARRAY_BUFFER, four(A), gl.DYNAMIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, four(B), gl.DYNAMIC_DRAW); };
const worlds = (k, n) => gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, k * 12);
let W = 1, H = 1, dpr = 1, mode = "mosaic", labels = [], cell = 9, t = 1, hover = -1, sel = -1, on = true, dirty = true;
const view = { x: 0, y: 0, z: 1 }, aim = { x: 0, y: 0, z: 1 }, front = { x: 0, to: null, v: 0.5, follow: null };
const byRank = Array.from({ length: N }, (_, k) => k);
const lay = {
mosaic() {
const nx = Math.ceil(Math.sqrt((N * W) / H)), ny = Math.ceil(N / nx), s = Math.min(W / nx, H / ny), x0 = (W - nx * s) / 2, y0 = (H - ny * s) / 2;
const o = byRank.slice().sort((a, b) => F.gx[a] - F.gx[b] || F.gy[a] - F.gy[b]);
for (let c = 0; c < nx; c++) o.slice(c * ny, (c + 1) * ny).sort((a, b) => F.gy[a] - F.gy[b] || F.gx[a] - F.gx[b]).forEach((k, r) => put(k, x0 + (nx - c - 0.5) * s, y0 + (r + 0.5) * s, s));
labels = [];
return "Neighbors have similar land cover and color. The arrangement is only for this display; the order of the world ids carries no meaning.";
},
cover() {
const order = [7, 2, 3, 6, 1, 0, 4, 5], groups = order.map((c) => byRank.filter((k) => dom[k] === c).sort((a, b) => share[c][b] - share[c][a] || F.gy[a] - F.gy[b]));
const slim = W < 700, top = slim ? 112 : 62, gap = slim ? 5 : 12, h = H - top - 14;
let s = Math.sqrt((W * h) / N), cols;
for (let i = 0; i < 60; i++) { const ny = Math.floor(h / s); cols = groups.map((g) => Math.ceil(g.length / ny)); if (cols.reduce((a, b) => a + b, 0) * s + gap * 7 <= W - 28) break; s *= 0.985; }
const ny = Math.floor(h / s);
let x = (W - (cols.reduce((a, b) => a + b, 0) * s + gap * 7)) / 2;
labels = [];
groups.forEach((g, i) => {
g.forEach((k, j) => put(k, x + (Math.floor(j / ny) + 0.5) * s, top + ((j % ny) + 0.5) * s, s));
const w = cols[i] * s, thin = w < 74;
if (slim) labels.push({ x: x + w * (i ? 0.5 : 0.8), y: top - 5, html: `<b>${S.CLASS[order[i] + 1]}</b> ${S.fmt(g.length)}`, slant: true });
else labels.push({ x: x + (thin ? 0 : w / 2), y: thin ? 4 + (i % 2 ? 0 : 0) : 26, html: `<b>${S.CLASS[order[i] + 1]}</b>${S.fmt(g.length)}`, left: thin, thin });
x += w + gap;
});
return "Grouped by the class that covers most of each world; inside a group, worlds are sorted by the share of that class.";
},
inc() { sorted(D.inc, [15, 20, 25, 30, 35, 40, 45, 50, 55], (v) => v + "°"); return "Sorted by incidence angle, steep to grazing. The axis is stretched so that every world has the same width; ticks mark the angles."; },
look() {
const two = W > 760, R = two ? Math.min(W / 4.25, H / 2.12) : Math.min(W / 2.1, H / 4.3), cs = two ? [[W * 0.27, H / 2], [W * 0.73, H / 2]] : [[W / 2, H * 0.255], [W / 2, H * 0.745]];
labels = [];
[0, 1].forEach((left) => {
const [cx, cy] = cs[left], items = byRank.filter((k) => ((F.f1[k] >> 2) & 1) === left).sort((a, b) => D.az[a] - D.az[b]);
const r0 = R * 0.36, s = Math.sqrt((Math.PI * (R * R - r0 * r0)) / items.length) * 0.985, rings = Math.max(1, Math.floor((R - r0) / s));
const cap = Array.from({ length: rings }, (_, i) => Math.floor((2 * Math.PI * (r0 + (i + 0.5) * s)) / s)), sum = cap.reduce((a, b) => a + b, 0);
const used = cap.map(() => 0);
items.forEach((k, i) => { let b = 0, bv = -1e9; for (let r = 0; r < rings; r++) { const v = ((i + 1) * cap[r]) / sum - used[r]; if (v > bv) { bv = v; b = r; } } used[b]++; const a = S.rad(D.az[k]), r = r0 + (b + 0.5) * s; put(k, cx + Math.sin(a) * r, cy - Math.cos(a) * r, s); });
labels.push({ x: cx, y: cy - 20, html: `<b>${left ? "left" : "right"}-looking</b>${S.fmt(items.length)} worlds` });
for (const [d, l] of [[0, "N"], [90, "E"], [180, "S"], [270, "W"]]) if (r0 > 80 || d % 180 === 0) labels.push({ x: cx + Math.sin(S.rad(d)) * r0 * 0.8, y: cy - Math.cos(S.rad(d)) * r0 * 0.8 - 8, html: l });
});
return "The angle is the direction in which the radar looks at the world, clockwise from north. The distance from the center has no meaning.";
},
product() {
const px = W < 700 ? 40 : 90, lx = (v) => px + (Math.log(v / 0.14) / Math.log(4.2 / 0.14)) * (W - px - 40), ly = (v) => 40 + ((72 - v) / 68) * (H - 70), s = W < 700 ? 4 : 5.6, seen = {};
const o = byRank.slice().sort((a, b) => D.res[a] - D.res[b] || D.inc[a] - D.inc[b]);
for (const k of o) {
const row = Math.round(ly(D.inc[k]) / s), key = D.res[k].toFixed(2) + "," + row, n = (seen[key] = (seen[key] || 0) + 1), lim = (lx(D.res[k] * 1.075) - lx(D.res[k])) * 0.86;
const off = (n % 2 ? 1 : -1) * Math.floor(n / 2) * s;
put(k, lx(D.res[k]) + (Math.abs(off) > lim ? ((off % lim) + lim) % lim - lim / 2 : off), row * s, s);
}
labels = [0.15, 0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 3, 4].map((v) => ({ x: lx(v), y: 10, html: v + " m" })).concat([10, 20, 30, 40, 50, 60, 70].map((v) => ({ x: 8, y: ly(v) - 8, html: v + "°", left: true })));
return "Ground resolution (horizontal, logarithmic) against incidence angle (vertical). Worlds with the same setting are spread sideways to limit overlap.";
},
};
const sorted = (v, ticks, f) => {
const top = 40, h = H - top - 8, nx = Math.ceil(Math.sqrt((N * (W - 16)) / h)), ny = Math.ceil(N / nx), s = Math.min((W - 16) / nx, h / ny), x0 = (W - nx * s) / 2;
const o = byRank.slice().sort((a, b) => v[a] - v[b]);
for (let c = 0; c < nx; c++) o.slice(c * ny, (c + 1) * ny).sort((a, b) => F.gx[a] - F.gx[b] || F.gy[a] - F.gy[b]).forEach((k, r) => put(k, x0 + (c + 0.5) * s, top + (r + 0.5) * s, s));
labels = ticks.map((q) => { let i = o.findIndex((k) => v[k] >= q); if (i < 0) i = N; return { x: x0 + (i / ny) * s, y: 14, html: f(q), tick: true }; });
const keep = []; for (const l of labels) if (!keep.length || l.x - keep[keep.length - 1].x > 34) keep.push(l); labels = keep;
};
const put = (k, x, y, s) => { const i = k * 4; B[i] = x; B[i + 1] = y; B[i + 2] = s; };
const arrange = (m, jump) => {
mode = m;
if (jump) { for (let i = 0; i < N * 4; i++) A[i] = B[i]; }
else { const e = now(); for (let k = 0; k < N; k++) { const i = k * 4, u = e(k); A[i] = u[0]; A[i + 1] = u[1]; A[i + 2] = u[2]; } }
note.textContent = lay[m]();
cell = B[2];
for (let k = 0; k < N; k++) A[k * 4 + 3] = jump ? 0 : S.clamp(B[k * 4] / W) * 0.8 + 0.2 * ((k * 0.61803) % 1);
if (jump) for (let k = 0; k < N; k++) for (let j = 0; j < 3; j++) A[k * 4 + j] = B[k * 4 + j];
fill(); t = jump ? 1 : 0; box.dataset.at = jump ? m : ""; hover = -1; tip.hidden = true;
Object.assign(aim, { x: W / 2, y: H / 2, z: 1 });
if (jump) Object.assign(view, aim);
axis.replaceChildren(...labels.map((l) => S.el("span", { class: l.slant ? "sl" : l.left ? "l" : null, html: l.html })));
if (m === "cover") stackLabels();
dirty = true; wake();
};
let fly = null;
const stackLabels = () => {
let row = 0;
labels.forEach((l, i) => { if (!l.thin) return; l.y = 2; const e = axis.children[i]; e.innerHTML = e.innerHTML.replace("</b>", "</b> "); e.style.fontSize = "10.5px"; row++; });
const thin = labels.map((l, i) => [l, axis.children[i]]).filter((a) => a[0].thin);
let right = -1e9, up = 0;
for (const [l, e] of thin) { up = l.x < right + 6 ? up + 1 : 0; l.y = up % 2 ? 32 : 2; right = l.x + e.offsetWidth; }
};
const now = () => (k) => { const i = k * 4; let q = S.clamp(t * 1.45 - A[i + 3] * 0.45); q = q * q * (3 - 2 * q); return [S.lerp(A[i], B[i], q), S.lerp(A[i + 1], B[i + 1], q), S.lerp(A[i + 2], B[i + 2], q)]; };
const sheets = new Map(), MAX = S.touch() ? 5 : 9, first = []; for (let k = 0; k < N; k++) if (first[F.sheet[k]] === undefined) first[F.sheet[k]] = k;
const count = (s) => (s + 1 < first.length ? first[s + 1] : N) - first[s], files = (s) => ["o", "s"].map((k) => `atlas/${k}_${String(s).padStart(2, "0")}.avif`);
const sheet = (s) => {
let e = sheets.get(s);
if (e) { e.used = performance.now(); return e; }
e = { s, used: performance.now() };
sheets.set(s, e);
if (S.has(files(s)[0])) Promise.all(files(s).map((p) => S.bitmap(p))).then((im) => { e.im = im; dirty = true; wake(); }, () => {});
return e;
};
const upload = (e) => {
if (e.tex || !e.im) return !!e.tex;
const live = Array.from(sheets.values()).filter((q) => q.tex).sort((a, b) => a.used - b.used);
while (live.length >= MAX) { const q = live.shift(); q.tex.forEach((x) => gl.deleteTexture(x)); sheets.delete(q.s); }
e.tex = [S.gl.texture(gl, e.im[0], { mip: true }), S.gl.texture(gl, e.im[1], { mip: true, single: true })];
for (const im of e.im) if (im.close) im.close(); e.im = null;
return true;
};
const draw = () => {
gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0.02, 0.028, 0.04, 1); gl.clear(gl.COLOR_BUFFER_BIT);
gl.useProgram(P.p);
gl.uniform2f(P.u.uRes, W, H); gl.uniform3f(P.u.uView, view.x, view.y, view.z); gl.uniform1f(P.u.uT, t); gl.uniform1f(P.u.uFront, front.x);
gl.uniform1f(P.u.uGap, view.z > 1.6 ? 0.965 : 1.0);
gl.bindVertexArray(vao);
S.gl.bind(gl, 0, big[0], P.u.tO); S.gl.bind(gl, 1, big[1], P.u.tS);
gl.uniform1f(P.u.uBase, 0); gl.uniform1f(P.u.uSide, M.side);
worlds(0, N);
if (cell * view.z > 21 && t >= 1) {
const need = new Map(), hx = W / 2 / view.z + cell, hy = H / 2 / view.z + cell;
for (let k = 0; k < N; k++) if (Math.abs(B[k * 4] - view.x) < hx && Math.abs(B[k * 4 + 1] - view.y) < hy) need.set(F.sheet[k], (need.get(F.sheet[k]) || 0) + 1);
const list = Array.from(need).sort((a, b) => b[1] - a[1]).slice(0, MAX);
for (const [s] of list) {
if (fly && fly.t > 0.02 && !sheets.has(s)) continue;
const e = sheet(s);
if (!upload(e)) continue;
S.gl.bind(gl, 0, e.tex[0], P.u.tO); S.gl.bind(gl, 1, e.tex[1], P.u.tS);
gl.uniform1f(P.u.uBase, first[s]); gl.uniform1f(P.u.uSide, M.sheet);
worlds(first[s], count(s));
}
}
line.style.transform = `translateX(${front.x}px)`; line.style.opacity = front.x > 1 && front.x < W - 1 ? 1 : 0;
labels.forEach((l, i) => { const e = axis.children[i]; if (!e) return; let x = (l.x - view.x) * view.z + W / 2; const y = l.tick || l.thin || l.slant ? l.y : (l.y - view.y) * view.z + H / 2; if (l.tick && x > -2 && x < W + 2) { l.half = l.half || e.offsetWidth / 2 + 3; x = S.clamp(x, l.half, W - l.half); } e.style.left = x + "px"; e.style.top = y + "px"; e.style.opacity = t < 1 ? t * t : mode === "mosaic" ? 0 : view.z > 1.05 && !l.tick ? 0 : 1; });
mark(ring, hover); mark(ringSel, sel);
};
const mark = (e, k) => { if (k < 0) { e.hidden = true; return; } const s = Math.max(B[k * 4 + 2] * view.z, 7), x = (B[k * 4] - view.x) * view.z + W / 2, y = (B[k * 4 + 1] - view.y) * view.z + H / 2; e.hidden = false; e.style.cssText = `transform:translate(${x - s / 2 - 2}px,${y - s / 2 - 2}px);width:${s + 4}px;height:${s + 4}px`; };
const line = S.el("div", { class: "beam" }), ring = S.el("div", { class: "ring", hidden: true }), ringSel = S.el("div", { class: "ring sel", hidden: true });
box.insertBefore(line, axis); box.insertBefore(ring, axis); box.insertBefore(ringSel, axis);
const tick = (_, dt) => {
if (!on) return false;
let busy = false;
const red = S.reduced();
if (t < 1) { t = red ? 1 : Math.min(1, t + dt / 1.7); busy = true; if (t >= 1) box.dataset.at = mode; }
const goal = front.follow != null && front.v === 0.5 ? front.follow : front.v * W + (front.v === 1 ? 360 : front.v === 0 ? -4 : 0), d = goal - front.x;
if (Math.abs(d) > 0.3) { front.x += red ? d : front.follow != null ? d * (1 - Math.exp(-dt * 12)) : S.clamp(d, -W * dt * 0.9, W * dt * 0.9); busy = true; }
if (fly) {
if (fly.go) fly.t = Math.min(1, fly.t + dt / 5.5);
const z = Math.exp(Math.log(fly.z) * (1 - S.ease(fly.t))), q = fly.z > 1 ? (1 - 1 / z) / (1 - 1 / fly.z) : 0;
view.z = z; view.x = W / 2 + (B[fly.k * 4] - W / 2) * q; view.y = H / 2 + (B[fly.k * 4 + 1] - H / 2) * q;
if (fly.t >= 1) fly = null;
busy = busy || !fly || fly.go;
} else for (const a of ["x", "y", "z"]) { const e = aim[a] - view[a]; if (Math.abs(e) > (a === "z" ? 0.002 : 0.05)) { view[a] += red ? e : e * (1 - Math.exp(-dt * 11)); busy = true; } else view[a] = aim[a]; }
if (busy || dirty) { dirty = false; draw(); }
return busy;
};
const wake = () => { if (on) { dirty = true; if (!S.loop.has(tick)) S.loop.add(tick); } };
const size = () => {
W = box.clientWidth; H = box.clientHeight; dpr = Math.min(window.devicePixelRatio || 1, 2);
const w = Math.round(W * dpr), h = Math.round(H * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
arrange(mode, true);
front.x = front.v * W; wake();
};
size();
if (!S.reduced()) {
fly = { k: kOf.get("small_08564"), t: 0, z: Math.max(2, 104 / cell), go: false };
const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); setTimeout(() => { if (fly) { fly.go = true; wake(); } }, 700); } }, { threshold: 0.5 });
io.observe(box); wake();
}
const land = () => { fly = null; };
let rz; new ResizeObserver(() => { if (Math.abs(box.clientWidth - W) < 1 && Math.abs(box.clientHeight - H) < 1) return; cancelAnimationFrame(rz); rz = requestAnimationFrame(size); }).observe(box);
S.onscreen(box, (v) => { on = v; if (v) wake(); });
const at = (x, y) => {
if (t < 1) return -1;
const wx = (x - W / 2) / view.z + view.x, wy = (y - H / 2) / view.z + view.y;
let b = -1, bd = 1e9;
for (let k = 0; k < N; k++) { const d = Math.max(Math.abs(B[k * 4] - wx), Math.abs(B[k * 4 + 1] - wy)); if (d < bd) { bd = d; b = k; } }
return bd < Math.max(cell * 0.75, 6 / view.z) ? b : -1;
};
const limit = () => { const mz = Math.max(1, 150 / cell); aim.z = S.clamp(aim.z, 1, mz); const hx = W / 2 / aim.z, hy = H / 2 / aim.z; aim.x = S.clamp(aim.x, hx, W - hx); aim.y = S.clamp(aim.y, hy, H - hy); S.$("#sky-out").disabled = aim.z <= 1.001; S.$("#sky-in").disabled = aim.z >= mz - 0.001; cv.classList.toggle("pan", aim.z > 1.01); };
const zoom = (f, x = W / 2, y = H / 2) => { land(); const wx = (x - W / 2) / aim.z + aim.x, wy = (y - H / 2) / aim.z + aim.y; aim.z *= f; limit(); aim.x = wx - (x - W / 2) / aim.z; aim.y = wy - (y - H / 2) / aim.z; limit(); wake(); };
limit();
S.$("#sky-in").onclick = () => zoom(2.2); S.$("#sky-out").onclick = () => zoom(1 / 2.2);
S.$("#sky-any").onclick = () => { const k = Math.floor(Math.random() * N); open(k, true); };
cv.addEventListener("wheel", (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const r = cv.getBoundingClientRect(); zoom(Math.exp(-e.deltaY * 0.006), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
cv.addEventListener("dblclick", (e) => { const r = cv.getBoundingClientRect(); zoom(2.6, e.clientX - r.left, e.clientY - r.top); });
let drag = null; const touches = new Map();
cv.addEventListener("pointerdown", (e) => { land(); const r = cv.getBoundingClientRect(); touches.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, vx: aim.x, vy: aim.y, moved: false, l: r.left, t: r.top }; if (aim.z > 1.01) cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => {
const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
if (touches.has(e.pointerId) && touches.size === 2) {
const a = Array.from(touches.values()), d0 = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]); touches.set(e.pointerId, [e.clientX, e.clientY]);
const b = Array.from(touches.values()), d1 = Math.hypot(b[0][0] - b[1][0], b[0][1] - b[1][1]); zoom(d1 / Math.max(d0, 1), (b[0][0] + b[1][0]) / 2 - r.left, (b[0][1] + b[1][1]) / 2 - r.top); drag = null; return;
}
if (drag && e.buttons) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true; if (aim.z > 1.01 && drag.moved) { aim.x = drag.vx - (e.clientX - drag.x) / aim.z; aim.y = drag.vy - (e.clientY - drag.y) / aim.z; limit(); Object.assign(view, { x: aim.x, y: aim.y }); } }
front.follow = x;
const k = at(x, y);
if (k !== hover) { hover = k; if (k >= 0) tip.textContent = name(k); }
tip.hidden = k < 0 || e.pointerType === "touch";
if (k >= 0) tip.style.transform = `translate(${Math.min(x + 14, W - 110)}px,${Math.max(6, y - 34)}px)`;
wake();
});
const up = (e) => { touches.delete(e.pointerId); };
cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
cv.addEventListener("pointerleave", () => { front.follow = null; hover = -1; tip.hidden = true; wake(); });
cv.addEventListener("click", (e) => { if (drag && drag.moved) return; const r = cv.getBoundingClientRect(), k = at(e.clientX - r.left, e.clientY - r.top); if (k >= 0) open(k); else shut(); });
cv.addEventListener("keydown", (e) => {
const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
if (dir) {
e.preventDefault();
if (sel < 0) { open(at(W / 2, H / 2) >= 0 ? at(W / 2, H / 2) : 0); return; }
const x = B[sel * 4], y = B[sel * 4 + 1]; let b = -1, bd = 1e9;
for (let k = 0; k < N; k++) { const dx = B[k * 4] - x, dy = B[k * 4 + 1] - y, along = dx * dir[0] + dy * dir[1], off = Math.abs(dx * dir[1]) + Math.abs(dy * dir[0]); if (along > cell * 0.3 && off < along * 0.9 + cell * 0.2) { const d = along + off * 2; if (d < bd) { bd = d; b = k; } } }
if (b >= 0) open(b, true);
} else if (e.key === "+" || e.key === "=") zoom(1.6); else if (e.key === "-") zoom(1 / 1.6); else if (e.key === "Enter") { e.preventDefault(); if (sel < 0) open(at(W / 2, H / 2)); else shut(); } else if (e.key === "Escape") shut();
});
const shut = () => { sel = -1; card.hidden = true; wake(); };
const open = (k, center) => {
if (k < 0) return;
land();
sel = k;
if (center && aim.z > 1.01) { aim.x = B[k * 4]; aim.y = B[k * 4 + 1]; limit(); }
const id = name(k), f1 = F.f1[k], f2 = F.f2[k], large = f1 & 1, px = (f2 >> 2) & 1 ? 0.3 : 0.5, act = [];
const sh = CL.map((c, i) => [i + 1, share[i][k] / 2]).filter((a) => a[1] > 0).sort((a, b) => b[1] - a[1]);
const cs = [0, 1].map(() => S.el("canvas", { width: 288, height: 288 }));
const paint = (im, sx, sy, s) => im.forEach((m, i) => { const g = cs[i].getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(m, sx, sy, s, s, 0, 0, 288, 288); });
paint([io, is], (k % M.side) * 24, Math.floor(k / M.side) * 24, 24);
if (S.has(files(F.sheet[k])[0])) Promise.all(files(F.sheet[k]).map(S.image)).then((im) => { if (sel === k) paint(im, (F.slot[k] % M.sheet) * 96, Math.floor(F.slot[k] / M.sheet) * 96, 96); }, () => {});
const rows = [["World", `${large ? "512" : "154"} m, ${large ? (px === 0.3 ? 1707 : 1024) : px === 0.3 ? 512 : 307} px at ${px} m`],
["Acquisition", `${["Umbra spotlight", "Capella spotlight", "Capella stripmap"][(f1 >> 3) & 3]}, ${(f1 >> 1) & 1 ? "HH" : "VV"}, ${F.looks[k]} look${F.looks[k] > 1 ? "s" : ""}`],
["Incidence", `${D.inc[k].toFixed(1)}°, ground resolution ${D.res[k].toFixed(2)} m`],
["Look", `${(f1 >> 2) & 1 ? "left" : "right"}, toward azimuth ${D.az[k].toFixed(0)}°, slant range ${D.slant[k].toFixed(1)} km`],
["Optical", `${D.days[k]} days before the SAR image, ${D.nadir[k] < 0.05 ? "nadir view" : D.nadir[k].toFixed(1) + "° off nadir"}`]];
if (f2 & 1) rows.push(["Also", "a second observation under another acquisition"]);
const code = `sd.load(root, "${id}")`;
act.push(S.el("div", { class: "code" }, S.el("code", { text: code }), S.el("button", { type: "button", text: "Copy", onclick: (e) => S.copy(code, e.currentTarget) })));
if (S.data.worlds.some((w) => w.id === id) && S.has(`worlds/${id}/view.webp`)) act.unshift(S.el("p", { style: "margin-top:10px;font-size:.85rem" }, S.el("a", { href: "#explore", text: "Open this world in 3D", onclick: () => S.explore && S.explore(id) })));
card.replaceChildren(S.el("h3", {}, S.el("span", { text: id }), S.el("button", { type: "button", class: "x", "aria-label": "Close", text: "×", onclick: () => { shut(); cv.focus({ preventScroll: true }); } })),
S.el("div", { class: "pair", role: "img", "aria-label": `Optical and SAR thumbnail of ${id}` }, ...cs),
S.el("div", { class: "shares", "aria-hidden": "true" }, ...sh.map(([c, v]) => S.el("i", { style: `width:${v}%;background:${S.CSSPAL[c]}` }))),
S.el("div", { class: "legend" }, ...sh.slice(0, 4).map(([c, v]) => S.el("span", { html: `<span class="key" style="--k:${S.CSSPAL[c]}"></span>${S.CLASS[c]} ${v.toFixed(v < 10 ? 1 : 0)}%` }))),
S.el("dl", {}, ...rows.flatMap(([a, b]) => [S.el("dt", { text: a }), S.el("dd", { text: b })])), ...act);
card.hidden = false; tip.hidden = true; wake();
};
S.openWorld = (id) => { const k = kOf.get(id); if (k != null) open(k, true); };
S.group("#atlas-sensor", (v) => { front.v = +v; front.follow = null; wake(); });
S.group("#atlas-layout", (v) => { land(); shut(); arrange(v, S.reduced()); });
box.dataset.ready = "1";
};
S.mods.explore = () => {
const box = S.$("#ex"), strip = S.$("#ex-strip"), ids = S.data.worlds.map((w) => w.id).filter((id) => S.has(`worlds/${id}/view.webp`));
ids.forEach((id) => strip.append(S.el("li", {}, S.el("button", { type: "button", "data-id": id, "aria-pressed": "false", onclick: () => S.explore(id).catch(fail) }, S.el("img", { src: S.url(`worlds/${id}/thumb.webp`), alt: "", loading: "lazy", width: 300, height: 210 }), id))));
const fail = (e) => { const l = S.$("#ex-load"); console.error(e); l.textContent = "This world could not be loaded"; l.hidden = false; };
let boot = null;
const start = () => (boot = boot || exploreBoot(box).catch((e) => { boot = null; throw e; }));
S.explore = (id) => start().then((x) => x && x.show(id));
S.near(box, () => S.explore(ids[0]).catch(fail), "700px");
};
const exploreBoot = async (box) => {
const cv = S.$("#ex-gl"), info = S.$("#ex-info"), say = S.$("#ex-say"), load = S.$("#ex-load"), metas = await S.json("worlds/worlds.json");
const DAY = [0.906, 0.922, 0.937], NIGHT = [0.031, 0.041, 0.055], small = () => S.narrow(1020);
const pic = { a: S.$("#ex-a"), b: S.$("#ex-b") };
let st = null, cur = null, layer = "optical", second = "optical", token = 0, im = null, px = null, seenOnce = false, chosen = false;
const setLayer = S.group("#ex-lay", (v) => { layer = v; chosen = true; apply(); });
S.group("#ex-second", (v) => { second = v; paintB(); });
let still = null, kq = null, now = null;
if (S.gl.supported) st = new S.Stage(cv, { maxPixels: 2.6e6 });
else { still = S.el("img", { class: "ex-still", alt: "Three-dimensional view of the selected world" }); cv.replaceWith(still); S.$("#ex-lay").hidden = true; }
const sec = box.closest("section");
const dark = (v) => { sec.classList.toggle("night", v); sec.classList.toggle("day", !v); S.theme(); };
const apply = () => { if (!st || !cur) return; st.sweep(layer, { bg: layer === "sar" ? NIGHT : DAY, half: () => dark(layer === "sar") }); };
const fit = () => {
if (!st || !cur) return;
st.resize();
const [x0, y0, x1, y1] = cur.bbox, W = st.cssW, H = st.cssH, s = small();
const col = Math.min(1344, W - 2 * S.clamp(W * 0.034, 20, 64)), left = (W - col) / 2, maps = s ? 0 : S.clamp(window.innerHeight * 0.31, 230, 312) + 24, head = s ? 0 : S.clamp(window.innerWidth * 0.25, 250, 370);
const wide = s ? W * 0.97 : col - maps + (left > 40 ? 30 : 0), high = s ? H * 0.95 : H - head - 34, k = Math.min(wide / (x1 - x0), high / (y1 - y0));
const cx = s ? W / 2 : left + (col - maps) * 0.5, cy = s ? H / 2 : head + (H - head) * 0.49;
st.frame(k, cx, cy, (x0 + x1) / 2, (y0 + y1) / 2);
st.dirty = true; st.render();
};
new ResizeObserver(() => requestAnimationFrame(() => { fit(); if (st && cur && px) { if (now) hit(...now); else if (now === null) clear(); } })).observe(box);
S.onscreen(box, (v) => { if (st) st.off = !v; if (v && st && cur) st.render(); });
const draw = (cvs, src) => { cvs.width = src.naturalWidth || src.width; cvs.height = src.naturalHeight || src.height; cvs.getContext("2d").drawImage(src, 0, 0); };
const ramp = (t) => { const c = [[244, 240, 231], [158, 191, 204], [54, 107, 143], [18, 48, 82]], k = t < 0.33 ? [0, t / 0.33] : t < 0.7 ? [1, (t - 0.33) / 0.37] : [2, (t - 0.7) / 0.3]; return c[k[0]].map((v, i) => S.lerp(v, c[k[0] + 1][i], k[1])); };
const paintB = () => {
const c = S.$("canvas", pic.b); if (!im) return;
if (second === "optical") return draw(c, im.opt);
const n = S.wide(im.lab), src = second === "land" ? px.lab : px.hgt, g = (c.width = c.height = n, c.getContext("2d")), d = g.createImageData(n, n);
for (let i = 0; i < n * n; i++) { const v = src[i * 4], q = second === "land" ? S.PAL[Math.round(v / 28)].map((u) => u * 255) : ramp(v / 255); d.data[i * 4] = q[0]; d.data[i * 4 + 1] = q[1]; d.data[i * 4 + 2] = q[2]; d.data[i * 4 + 3] = 255; }
g.putImageData(d, 0, 0);
};
const outline = () => { for (const p of Object.values(pic)) { const e = S.$(".blk", p), h = cur.extent / 2, b = cur.block, on = cur.extent > 200; e.hidden = !on; if (on) e.style.cssText = `left:${((b[0][0] + h) / cur.extent) * 100}%;top:${((h - b[1][1]) / cur.extent) * 100}%;width:${((b[1][0] - b[0][0]) / cur.extent) * 100}%;height:${((b[1][1] - b[0][1]) / cur.extent) * 100}%`; } };
const dot = (p, x, y, ok) => { const e = S.$(".dot", p); if (x == null) { e.hidden = true; return; } e.hidden = false; e.classList.toggle("no", !ok); e.style.left = ((x + cur.extent / 2) / cur.extent) * 100 + "%"; e.style.top = ((cur.extent / 2 - y) / cur.extent) * 100 + "%"; };
const AIM = '<span class="mouse">Point at</span><span class="finger">Touch</span>', idle = () => { say.innerHTML = AIM + " the SAR image, the second map or the scene."; };
const record = (x, y) => {
const n = px.fw, h = cur.extent / 2, c = Math.floor(((x + h) / cur.extent) * n), r = Math.floor(((h - y) / cur.extent) * n);
if (c < 0 || r < 0 || c >= n || r >= n) return null;
const i = (r * n + c) * 4, f = px.flags[i], o = { f, ok: !!(f & 1) }, a = px.flow;
if (o.ok) { const s = cur.spacing; o.x = ((c * cur.flowStep + 0.5) * s - h) + ((((a[i] << 4) | (a[i + 1] >> 4)) - 2048) / 4) * s; o.y = h - ((r * cur.flowStep + 0.5) * s + ((((a[i + 1] & 15) << 8) | a[i + 2]) - 2048) / 4 * s); }
o.why = o.ok ? "valid match" : f & 8 ? "no match: radar shadow" : f & 4 ? "no match: layover or mixed return" : f & 16 ? "no match: hidden in the optical view" : f & 32 ? "no match: a vehicle at one of the two dates" : "no match: ambiguous";
return o;
};
const cls = (x, y) => { const n = px.lw, h = cur.extent / 2, c = S.clamp(Math.floor(((x + h) / cur.extent) * n), 0, n - 1), r = S.clamp(Math.floor(((h - y) / cur.extent) * n), 0, n - 1), i = (r * n + c) * 4, q = px.hgt[i] / 255; return { c: Math.round(px.lab[i] / 28), h: q * q * cur.hmax }; };
let cloud = null;
const points = () => {
if (cloud) return cloud;
const c = cur.cam, g = st.geoData || (st.geoData = S.pixels(st.geoImage)), D = cur.depth, m = Math.pow(2, D[2]) - 2, K = 3, nu = Math.floor((c.W - 1) / K) + 1, nv = Math.floor((c.H - 1) / K) + 1, N = nu * nv;
const P = new Float32Array(N * 3), Q = new Float32Array(N * 2), kind = new Uint8Array(N);
for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
const e = (j * K * c.W + i * K) * 4, q = g[e] * 64 + g[e + 1]; if (q < 1 || g[e + 2] < 1) continue;
const k = j * nu + i, dep = D[0] + ((D[1] - D[0]) * (q - 1)) / m, d = st.ray(i * K, j * K), x = c.C[0] + dep * d[0], y = c.C[1] + dep * d[1], z = c.C[2] + dep * d[2];
let qx = x, qy = y; for (let n = 0; n < 5; n++) { const s = (z - st.zref(qx, qy)) * st.cot; qx = x - s * st.E[0]; qy = y - s * st.E[1]; }
P[3 * k] = x; P[3 * k + 1] = y; P[3 * k + 2] = z; Q[2 * k] = qx; Q[2 * k + 1] = qy; kind[k] = 4 + (g[e + 2] % 16 >= 8 ? 8 : 0);
if (i && j && kind[k - 1] && kind[k - nu]) {
const a = [0, 1, 2].map((n) => P[3 * (k - 1) + n] - P[3 * k + n]), b = [0, 1, 2].map((n) => P[3 * (k - nu) + n] - P[3 * k + n]), nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0], up = Math.abs(nz) / Math.hypot(nx, ny, nz);
const near = Math.max(Math.hypot(...a), Math.hypot(...b)) < 2.5, l = cls(x, y).c, t = !near ? 4 : up < 0.35 ? 2 : up > 0.8 ? (l === 8 ? 3 : l === 5 ? 4 : 1) : 4;
kind[k] = (kind[k] & 8) + t;
}
}
return (cloud = { P, Q, kind, N });
};
const above = (x, y) => { const { P, kind, N } = points(); let b = -1, bz = -1e9; for (let k = 0; k < N; k++) { if (!kind[k]) continue; const dx = P[3 * k] - x, dy = P[3 * k + 1] - y; if (dx * dx + dy * dy < 0.8 && P[3 * k + 2] > bz) { bz = P[3 * k + 2]; b = k; } } return b < 0 ? null : [P[3 * b], P[3 * b + 1], P[3 * b + 2]]; };
const radius = () => (cur.extent > 200 ? 2.1 : 1.5);
const shared = (q) => {
const { P, Q, kind, N } = points(), r2 = radius() * radius(), n = [0, 0, 0, 0, 0]; let low = 1e9, z = -1e9;
for (let k = 0; k < N; k++) { if (kind[k] < 8) continue; const dx = Q[2 * k] - q[0], dy = Q[2 * k + 1] - q[1]; if (dx * dx + dy * dy > r2) continue; n[kind[k] - 8]++; z = Math.max(z, P[3 * k + 2]); low = Math.min(low, P[3 * k + 2]); }
return { n, low, z };
};
const example = () => {
const { P, Q, kind, N } = points(), r = radius(), h = cur.extent / 2, m = Math.ceil(cur.extent / r), cnt = new Uint16Array(m * m * 3), top = new Float32Array(m * m).fill(-1e9);
for (let k = 0; k < N; k++) { const t = kind[k] - 9; if (t < 0 || t > 2) continue; const i = Math.floor((Q[2 * k] + h) / r), j = Math.floor((h - Q[2 * k + 1]) / r); if (i < 0 || j < 0 || i >= m || j >= m) continue; const c = j * m + i; cnt[3 * c + t]++; if (P[3 * k + 2] > top[c]) top[c] = P[3 * k + 2]; }
let best = 0, bq = null;
for (let c = 0; c < m * m; c++) {
const w = Math.min(cnt[3 * c], cnt[3 * c + 1], cnt[3 * c + 2]); if (w < 3) continue;
const q = [((c % m) + 0.5) * r - h, h - (Math.floor(c / m) + 0.5) * r], up = top[c] - st.zref(q[0], q[1]), s = Math.min(w, 9) / 9 * Math.min(1, up / 28);
if (s > best) { best = s; bq = q; }
}
box.dataset.example = best.toFixed(2);
return best > 0.3 ? bq : null;
};
const ns = S.$("#ex-line");
const line = (q, low, z) => {
ns.replaceChildren(); if (!q || !(z - low > 2)) return;
ns.style.cssText = `left:${cv.offsetLeft}px;top:${cv.offsetTop}px;width:${st.cssW}px;height:${st.cssH}px`;
const z0 = st.zref(q[0], q[1]), up = z - low, at = (t) => { const d = (low - z0 + t) * st.cot; return [q[0] + d * st.E[0], q[1] + d * st.E[1], low + t]; }, c = cur.cam, g = st.geoData, D = cur.depth, m = Math.pow(2, D[2]) - 2;
const seen = (p) => { const [x, y] = st.project(p), [u, v] = st.toFrame(x, y), i = Math.round(u), j = Math.round(v); if (i < 0 || j < 0 || i >= c.W || j >= c.H) return true; const e = (j * c.W + i) * 4, code = g[e] * 64 + g[e + 1]; if (code < 1) return true; const R = c.R, far = -((p[0] - c.C[0]) * R[2] + (p[1] - c.C[1]) * R[5] + (p[2] - c.C[2]) * R[8]); return far <= D[0] + ((D[1] - D[0]) * (code - 1)) / m + 0.5; };
const n = 90; let out = "", inn = "", was = null;
for (let i = 0; i <= n; i++) { const p = at((up * i) / n), s = seen(p), a = st.project(p).map((v) => v.toFixed(1)).join(" "); if (was === null) { out += "M" + a; inn += "M" + a; } else { out += (s && was ? "L" : "M") + a; inn += (s && was ? "M" : "L") + a; } was = s; }
const a = st.project(at(0)), b = st.project(at(up));
ns.append(S.el("path", { d: out, class: "case" }), S.el("path", { d: inn, class: "in" }), S.el("path", { d: out, class: "out" }), S.el("circle", { cx: a[0], cy: a[1], r: 3.5 }), S.el("circle", { cx: b[0], cy: b[1], r: 3.5 }));
};
const hit = (q, from) => {
if (!q || Math.max(Math.abs(q[0]), Math.abs(q[1])) > cur.extent / 2) { clear(); return; }
now = [q, from];
const r = record(q[0], q[1]);
let lit = "";
if (st) { st.set({ hit: [q[0], q[1], radius()] }); st.render(); const s = shared(q); line(q, s.low, s.z); lit = ["", "ground", "facade", "roof"].filter((_, i) => i && s.n[i] > 1).join(", "); }
dot(pic.a, q[0], q[1], r && r.ok);
if (from) dot(pic.b, from[0], from[1], true); else if (r && r.ok) dot(pic.b, r.x, r.y, true); else dot(pic.b);
const at = from || (r && r.ok ? [r.x, r.y] : null), k = at && cls(at[0], at[1]);
say.innerHTML = `SAR pixel: <b>${r ? r.why : "outside"}</b>` + (r && r.f & 2 ? "<br>return below the noise floor" : "") + (lit ? `<br>lit in this view: ${lit}` : "") + (k && k.c ? `<br>map position: ${S.CLASS[k.c]}, ${k.h.toFixed(1)} m above ground` : "");
};
let top = null, ex = null;
const highest = () => {
const c = cur.cam, g = st.geoData || (st.geoData = S.pixels(st.geoImage)), D = cur.depth, m = Math.pow(2, D[2]) - 2; let b = null, bz = 4, r = null, rz = 4;
for (let v = 0; v < c.H; v += 4) for (let u = 0; u < c.W; u += 4) { const i = (v * c.W + u) * 4, q = g[i] * 64 + g[i + 1]; if (q < 1 || g[i + 2] < 13) continue; const dep = D[0] + ((D[1] - D[0]) * (q - 1)) / m, d = st.ray(u, v), x = c.C[0] + dep * d[0], y = c.C[1] + dep * d[1], z = c.C[2] + dep * d[2], up = z - st.zref(x, y); if (up > bz) { bz = up; b = [x, y, z]; } if (up > rz && cls(x, y).c === 8) { rz = up; r = [x, y, z]; } }
return r ? { p: r, name: "the highest building" } : b && { p: b, name: "the highest point" };
};
const clear = () => {
now = null;
dot(pic.b); if (!st) { dot(pic.a); idle(); return; }
const q = ex || (top && st.imaged(top.p));
if (q) { st.set({ hit: [q[0], q[1], radius()] }); dot(pic.a, q[0], q[1], false); const s = shared(q); line(q, s.low, s.z); say.innerHTML = (ex ? "<b>Example:</b> ground, facade and roof on the amber line are one SAR pixel. " : `<b>Example:</b> ${top.name} in view shares its SAR pixel with every other surface in amber. `) + AIM + " the SAR image, the second map or the scene."; }
else { st.set({ hit: null }); line(); dot(pic.a); idle(); }
st.render();
};
const pos = (e, el) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width - 0.5) * cur.extent, (0.5 - (e.clientY - r.top) / r.height) * cur.extent]; };
const on = (el, f) => { el.addEventListener("pointermove", (e) => cur && px && f(e)); el.addEventListener("pointerdown", (e) => cur && px && f(e)); el.addEventListener("pointerleave", (e) => cur && e.pointerType !== "touch" && clear()); };
on(pic.a, (e) => hit(pos(e, pic.a)));
pic.a.addEventListener("keydown", (e) => {
const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!v || !cur || !px) return;
e.preventDefault();
const h = cur.extent / 2 - 0.6, k = cur.extent / (e.shiftKey ? 20 : 100); kq = kq || ex || (top ? st.imaged(top.p).slice(0, 2) : [0, 0]);
kq = [S.clamp(kq[0] + v[0] * k, -h, h), S.clamp(kq[1] + v[1] * k, -h, h)]; hit(kq);
});
pic.a.addEventListener("blur", () => { if (kq) { kq = null; clear(); } });
on(pic.b, (e) => { const [x, y] = pos(e, pic.b), p = st && above(x, y); if (p) hit(st.imaged(p), [x, y]); else { dot(pic.a); dot(pic.b, x, y, true); now = false; if (st) { st.set({ hit: null }); line(); st.render(); } const k = cls(x, y); say.innerHTML = `map position: ${S.CLASS[k.c]}, ${k.h.toFixed(1)} m above ground` + (cur.extent > 200 ? "<br>outside the cut-out scene" : ""); } });
if (st) on(cv, (e) => {
const r = cv.getBoundingClientRect(), a = st.pick(e.clientX - r.left, e.clientY - r.top);
if (!a.block) { clear(); return; }
if (a.vis < 0.4) { now = false; st.set({ hit: null }); line(); st.render(); dot(pic.a); dot(pic.b, a.p[0], a.p[1], true); say.innerHTML = "<b>not visible to the radar</b><br>this surface returns nothing"; return; }
hit(st.imaged(a.p), a.p);
});
const show = async (id) => {
const m = metas.find((w) => w.id === id); if (!m) return;
if (m === cur && load.hidden) { clear(); return; }
const my = ++token, b = `worlds/${id}/`;
for (const e of S.$$("#ex-strip button")) e.setAttribute("aria-pressed", e.dataset.id === id);
load.textContent = "Loading world"; load.hidden = false;
const files = { view: b + "view.webp", geo: b + "geo.webp", opt: b + "opt.webp", sar: b + "sar.webp", land: b + "lab.webp", hgt: b + "hgt.webp" };
const [opt, sar, land, hgt, flow, flags, view, geo] = await Promise.all([S.bitmap(files.opt), S.bitmap(files.sar), ...[files.land, files.hgt, b + "flow.webp", b + "flags.webp"].map(S.raster), ...(st ? [S.bitmap(files.view, true), S.raster(files.geo)] : [S.image(files.view)])]).catch((e) => { if (my === token) throw e; return []; });
if (my !== token) return;
const data = { lab: S.pixels(land), hgt: S.pixels(hgt), flow: S.pixels(flow), flags: S.pixels(flags), fw: S.wide(flags), lw: S.wide(land) };
if (st) { await st.load(m, { view, geo, opt, sar, land, hgt }).catch((e) => { if (my === token) throw e; }); if (my !== token) return; if (view.close) view.close(); } else still.src = S.url(files.view);
cur = m; cloud = null; im = { opt, sar, lab: land }; px = data;
top = ex = null; if (st) { ex = example(); if (!ex) top = highest(); }
load.hidden = true;
draw(S.$("canvas", pic.a), sar); paintB(); outline();
const s = m.sar, md = { umbra_spotlight: "Umbra spotlight", capella_spotlight: "Capella spotlight", capella_stripmap: "Capella stripmap" }[s.mode];
info.innerHTML = `<b>${id}</b><br>${m.extent > 200 ? Math.round(m.block[1][0] - m.block[0][0]) + " m cut-out of a 512 m world" : "154 m world"}<br>${md}, ${s.polarization}, ${s.look_side}-looking<br>incidence ${s.incidence_deg.toFixed(1)}°, resolution ${s.ground_resolution_m} m<br>valid matches: ${(m.valid * 100).toFixed(0)}% of SAR pixels`;
if (st) {
st.halt(); dark(layer === "sar");
st.set({ wall: 0, sheet: 0, shadow: 0.55, amb: 0.13, gamma: 1.2, gain: 1.25, A: layer, B: layer, bgA: layer === "sar" ? NIGHT : DAY, bgB: layer === "sar" ? NIGHT : DAY, front: 1e4, trail: 0.9, line: 0.55 });
fit();
box.dataset.ready = id;
clear();
if (!seenOnce) { seenOnce = true; const io = new IntersectionObserver((es) => { if (es.some((e) => e.intersectionRatio > 0.55)) { io.disconnect(); setTimeout(() => { if (layer === "optical" && !chosen) { layer = "sar"; setLayer("sar"); apply(); } }, 900); } }, { threshold: [0.56] }); io.observe(box); }
}
};
return { show, st: () => st };
};
S.tip = (() => {
let e = null, on = null;
const place = (x, y) => {
const r = e.getBoundingClientRect(), X = S.clamp(x - r.width / 2, 8, window.innerWidth - r.width - 8), Y = y - r.height - 14 < 8 ? y + 18 : y - r.height - 14;
e.style.transform = `translate(${Math.round(X)}px,${Math.round(Y)}px)`;
};
const api = {
show(html, x, y) {
if (!e) document.body.append((e = S.el("div", { class: "hint", role: "status" })));
e.innerHTML = html; e.hidden = false; on = null; place(x, y);
},
focus(html, mark) { api.show(html, 0, 0); on = mark; api.follow(); },
follow() { if (!on) return api.hide(); const r = on.getBoundingClientRect(); place(r.left + r.width / 2, r.top); },
leave(mark) { if (on === mark) api.hide(); },
out() { if (!on) api.hide(); },
hide() { if (e) e.hidden = true; on = null; },
};
return api;
})();
window.addEventListener("scroll", () => requestAnimationFrame(S.tip.follow), { passive: true });
document.addEventListener("pointerdown", () => S.tip.hide(), true);
S.keyed = (el) => S.keyed.now || el.matches(":focus-visible");
S.hint = (el, html, label) => {
el.setAttribute("tabindex", "0"); el.setAttribute("role", "img"); el.setAttribute("aria-label", label || html.replace(/<br>/g, ", ").replace(/<[^>]+>/g, ""));
el.addEventListener("pointermove", (e) => S.tip.show(html, e.clientX, e.clientY));
el.addEventListener("pointerdown", (e) => S.tip.show(html, e.clientX, e.clientY));
el.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") S.tip.out(); });
el.addEventListener("focus", () => { if (S.keyed(el)) S.tip.focus(html, el); });
el.addEventListener("blur", () => S.tip.leave(el));
return el;
};
S.rove = (svg) => {
const k = S.$$('[tabindex="0"]', svg);
k.forEach((e, i) => {
if (i) e.setAttribute("tabindex", "-1");
e.addEventListener("keydown", (ev) => {
const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (!d) return;
ev.preventDefault(); const n = k[S.clamp(i + d, 0, k.length - 1)];
for (const o of k) o.setAttribute("tabindex", o === n ? "0" : "-1");
S.keyed.now = true; n.focus({ focusVisible: true }); S.keyed.now = false;
});
});
return svg;
};
S.autosize = (host, draw) => {
let w0 = 0;
const go = () => { const w = Math.round(host.clientWidth); if (w && w !== w0) { w0 = w; draw(w); } };
new ResizeObserver(() => requestAnimationFrame(go)).observe(host);
go();
};
S.appear = (host) => {
if (S.reduced()) return;
host.classList.add("pre");
const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); requestAnimationFrame(() => requestAnimationFrame(() => host.classList.remove("pre"))); } }, { threshold: 0.25 });
io.observe(host);
};
S.pm = (v, d = 1) => (v[1] == null ? v[0].toFixed(d) : `${v[0].toFixed(d)} ± ${v[1].toFixed(d)}`);
S.rows = (host, o) => {
S.appear(host);
S.autosize(host, (W) => {
const nar = W < 520, L = nar ? 0 : o.left || 0, R = o.endW ? (nar ? Math.min(o.endW, 106) : o.endW) : o.type === "bar" ? 52 : 14, top = o.refs ? 30 : 8, rh = nar && o.left ? (o.rowH || 54) + 16 : o.rowH || 54, H = top + o.rows.length * rh + 30;
const x = (v) => L + ((v - o.x[0]) / (o.x[1] - o.x[0])) * (W - L - R), d = o.d == null ? 1 : o.d;
const svg = S.el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group", "aria-label": o.title });
for (const t of o.ticks) svg.append(S.el("line", { x1: x(t), x2: x(t), y1: top, y2: H - 28, class: t === (o.zero == null ? o.x[0] : o.zero) ? "axis" : "grid" }), S.el("text", { x: x(t), y: H - 9, class: "tick", "text-anchor": t === o.x[0] && !L ? "start" : "middle", text: S.fmt(t, o.td || 0) }, t === o.ticks[o.ticks.length - 1] ? S.el("tspan", { dx: o.unit === "%" ? 1.5 : null, text: o.unit }) : null));
for (const r of o.refs || []) svg.append(S.el("line", { x1: x(r.v), x2: x(r.v), y1: top - 6, y2: H - 28, class: "ref" }), S.el("text", { x: x(r.v), y: top - 13, class: "tick", "text-anchor": "middle", text: r.name }));
o.rows.forEach((r, i) => {
const y0 = top + i * rh, y = nar && o.left ? y0 + rh * 0.68 : y0 + rh / 2;
if (o.left) {
const t = nar ? S.el("text", { x: 0, y: y0 + 17, class: "name" }) : S.el("text", { x: 0, y: r.sub ? y - 3 : y + 5, class: "name" });
t.append(r.label); if (r.sub) t.append(nar ? S.el("tspan", { class: "sub", dx: 8, text: r.sub }) : S.el("tspan", { class: "sub", x: 0, dy: 17, text: r.sub }));
svg.append(t);
}
if (o.type === "bar") {
const m = r.marks[0], w = Math.max(2, x(m.v[0]) - x(o.x[0])), h = Math.min(22, rh * 0.5), x0 = x(o.x[0]);
const g = S.el("g", { class: "bar1 k-" + m.kind }, S.el("rect", { x: 0, y: y0, width: W, height: rh, fill: "transparent" }),
S.el("path", { class: "fill", style: `transform-origin:${x0}px 0;transition-delay:${i * 70}ms`, d: `M${x0} ${y - h / 2}H${x0 + w - 4}q4 0 4 4V${y + h / 2 - 4}q0 4 -4 4H${x0}Z` }),
m.v[1] == null ? null : S.el("line", { class: "sd in", x1: x(m.v[0] - m.v[1]), x2: x(m.v[0] + m.v[1]), y1: y, y2: y }));
svg.append(S.hint(g, `<b>${r.label}</b><br>${m.name ? m.name + ": " : ""}${S.pm(m.v, d)}${o.unit}`), S.el("text", { x: x(m.v[0] + (m.v[1] || 0)) + 8, y: y + 5, class: "val", text: m.v[0].toFixed(d) }));
} else {
const vs = r.marks.map((m) => m.v[0]), a = r.marks.find((m) => m.kind === "real"), b = r.marks.find((m) => m.kind === "syn"), from = x(Math.min(...vs));
svg.append(S.el("line", { x1: x(o.x[0]), x2: x(o.x[1]), y1: y, y2: y, class: "row" }));
if (a && b) svg.append(S.el("line", { class: "gain", style: `transform-origin:${x(a.v[0])}px 0`, x1: x(a.v[0]), x2: x(b.v[0]), y1: y, y2: y }));
for (const m of r.marks) {
const X = x(m.v[0]), g = S.el("g", { class: "mk k-" + m.kind, style: `--dx:${from - X}px;transition-delay:${i * 80}ms` }, S.el("circle", { cx: X, cy: y, r: 16, fill: "transparent" }),
m.v[1] == null ? null : S.el("line", { class: "sd", x1: x(m.v[0] - m.v[1]), x2: x(m.v[0] + m.v[1]), y1: y, y2: y }), S.el("circle", { class: "dot1", cx: X, cy: y, r: m.kind === "syn" ? 7 : 5.5 }));
svg.append(S.hint(g, `<b>${r.label}</b><br>${m.name}: ${S.pm(m.v, d)}${o.unit}`));
if (m.show) svg.append(S.el("text", { x: X, y: y - 13, class: "val", "text-anchor": "middle", text: m.v[0].toFixed(d) }));
}
}
if (r.end) { const t = S.el("text", { x: W, y: y - (r.end[1] ? 3 : -5), class: "val", "text-anchor": "end", text: r.end[0] }); if (r.end[1]) t.append(S.el("tspan", { class: "sub", x: W, dy: 17, text: r.end[1] })); svg.append(t); }
});
host.replaceChildren(S.rove(svg));
});
};
S.lines = (host, o) => {
let api = {};
S.appear(host);
S.autosize(host, (W) => {
const L = 34, R = o.ref && o.ref.side ? 46 : 12, top = 14, H = o.h || 190, bot = H - 26, n = o.x.length, d = o.d == null ? 1 : o.d, k = o.series.length;
const x = (i) => L + 14 + (i * (W - L - R - 28)) / (n - 1), y = (v) => bot - ((v - o.y[0]) / (o.y[1] - o.y[0])) * (bot - top);
const svg = S.el("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: "group", "aria-label": o.title });
for (const t of o.ticks) svg.append(S.el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: "grid" }), S.el("text", { x: L - 7, y: y(t) + 4, class: "tick", "text-anchor": "end", text: S.fmt(t) }));
const cross = S.el("line", { class: "cross", y1: top - 4, y2: bot, x1: 0, x2: 0, visibility: "hidden" });
svg.append(cross);
if (o.ref) svg.append(S.el("line", { x1: L, x2: W - R, y1: y(o.ref.v), y2: y(o.ref.v), class: "ref k-syn" }), S.el("text", o.ref.side ? { x: W - R + 7, y: y(o.ref.v) + 4, class: "tick strong", text: o.ref.name } : { x: o.ref.end ? W - R : L + 4, y: y(o.ref.v) + (o.ref.below ? 15 : -7), class: "tick strong", "text-anchor": o.ref.end ? "end" : "start", text: o.ref.name }));
const dots = [];
o.series.forEach((s, j) => {
const off = k > 1 ? (j - (k - 1) / 2) * 7 : 0;
svg.append(S.el("polyline", { class: "ln k-" + s.kind, points: s.v.map((v, i) => `${x(i) + off},${y(v[0])}`).join(" "), pathLength: 1 }));
s.v.forEach((v, i) => {
const g = S.el("g", { class: "pt k-" + s.kind }, v[1] == null ? null : S.el("line", { class: "sd", x1: x(i) + off, x2: x(i) + off, y1: y(v[0] - v[1]), y2: y(v[0] + v[1]) }), S.el("circle", { class: "dot1", cx: x(i) + off, cy: y(v[0]), r: 4.6 }));
dots.push([i, g]); svg.append(g);
});
});
const val = S.el("text", { class: "val", "text-anchor": "middle" }); svg.append(val);
const w = (W - L - R - 28) / (n - 1), every = Math.ceil(Math.max(...o.x.slice(1).map((l, i) => ((l.length + o.x[i].length) / 2) * 6.9 + 4)) / w);
const marks = o.x.map((l, i) => {
const t = S.el("text", { x: x(i), y: H - 7, class: "tick", "text-anchor": "middle", text: l });
const hit = S.el("rect", { x: x(i) - w / 2, y: 0, width: w, height: H, fill: "transparent", class: o.pick ? "pickable" : null });
S.hint(hit, `<b>${o.long ? o.long[i] : l}</b>` + o.series.map((s) => `<br>${k > 1 ? `<i class="k-${s.kind}"></i>${s.name}: ` : ""}${S.pm(s.v[i], d)}${o.unit}`).join(""));
hit.addEventListener("pointerenter", () => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible"); });
hit.addEventListener("pointerleave", () => cross.setAttribute("visibility", "hidden"));
hit.addEventListener("focus", () => { cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", S.keyed(hit) ? "visible" : "hidden"); });
hit.addEventListener("blur", () => cross.setAttribute("visibility", "hidden"));
if (o.pick) { hit.setAttribute("role", "button"); hit.addEventListener("click", () => o.pick(i)); hit.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); o.pick(i); } }); }
svg.append(t, hit);
return t;
});
const thin = (i) => marks.forEach((t, q) => t.setAttribute("visibility", q === i || (q % every === 0 && !(Math.abs(q - i) < every)) ? "visible" : "hidden"));
thin();
api.select = (i) => {
thin(i);
dots.forEach(([q, g]) => g.classList.toggle("sel", q === i)); marks.forEach((t, q) => t.classList.toggle("strong", q === i));
const p = o.series[0].v, v = p[i], up = y(v[0] + (v[1] || 0)) - 10, down = y(v[0] - (v[1] || 0)) + 20, step = x(1) - x(0);
val.textContent = v[0].toFixed(d);
const line = (q) => { const t = (q - x(0)) / step, a = S.clamp(Math.floor(t), 0, n - 2); return y(p[a][0] + (p[a + 1][0] - p[a][0]) * (t - a)); };
const room = (c, b) => { if (b < 12 || b > bot + 2) return -2; let m = 99; for (let q = Math.max(c - 17, x(0)); q <= Math.min(c + 17, x(n - 1)); q += 2) { const l = line(q); m = Math.min(m, l < b - 11 ? b - 11 - l : l > b + 2 ? l - b - 2 : -1); } return m; };
let best = null;
for (const [dx, b] of [[0, up], [0, down], [-15, up], [15, up], [-15, down], [15, down]]) { const c = S.clamp(x(i) + dx, L + 16, W - R - 12), g = room(c, b); if (!best || g > best[2]) best = [c, b, g]; if (g >= 3) break; }
val.setAttribute("x", best[0]); val.setAttribute("y", best[1]);
};
if (o.sel) api.select(o.sel());
host.replaceChildren(S.rove(svg));
});
return { select: (i) => api.select && api.select(i) };
};
S.table = (head, rows, title = "Show the numbers") => S.el("details", { class: "tbl" }, S.el("summary", { text: title }), S.el("div", { class: "scroll" }, S.el("table", {}, S.el("thead", {}, S.el("tr", {}, head.map((h) => S.el("th", { scope: "col", text: h })))), S.el("tbody", {}, rows.map((r) => S.el("tr", {}, r.map((c, i) => S.el(i ? "td" : "th", i ? { text: c } : { scope: "row", text: c }))))))));
S.legend = (items) => S.el("div", { class: "leg" }, items.map(([kind, name]) => S.el("span", {}, S.el("i", { class: "k-" + kind }), name)));
S.mods.lightbox = () => {
const dlg = S.$("#box"), im = S.$("#box-im"), cap = S.$("#box-cap"), pane = S.$("#box-pane");
if (!dlg || !dlg.showModal) return;
const full = (v) => { dlg.classList.toggle("full", v); pane.setAttribute("aria-label", v ? "Fit the figure to the window" : "Enlarge the figure"); };
document.addEventListener("click", (e) => {
const b = e.target.closest("[data-fig]"); if (!b) return;
const t = S.$("img", b), [w, h] = ["width", "height"].map((k) => { const v = t.getAttribute(k); im.setAttribute(k, v); dlg.style.setProperty("--" + k[0], v); return v; });
full(false); dlg.classList.toggle("tall", w / h < 1.35);
im.removeAttribute("src"); im.src = S.url(b.dataset.fig); im.alt = b.dataset.alt || ""; cap.textContent = b.dataset.cap || ""; dlg.showModal(); dlg.scrollTo(0, 0);
});
pane.addEventListener("click", (e) => {
const r = im.getBoundingClientRect(), key = !e.detail, fx = key ? 0.5 : S.clamp((e.clientX - r.left) / r.width), fy = key ? 0 : S.clamp((e.clientY - r.top) / r.height);
full(!dlg.classList.contains("full"));
const q = im.getBoundingClientRect(); if (!key) dlg.scrollTo(dlg.scrollLeft + q.left + fx * q.width - e.clientX, dlg.scrollTop + q.top + fy * q.height - e.clientY);
});
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
};
const RADAR_COMMON = `
uniform sampler2D tH;uniform vec2 uE;uniform float uCot,uHmax,uExt,uN;uniform int uSide;const int TOP=5,N=320;
vec2 tall(ivec2 k,int l){vec2 s=texelFetch(tH,k>>l,l).rg;return s*s*uHmax;}
bool off(ivec2 k){return min(k.x,k.y)<0||max(k.x,k.y)>=uSide;}
int past(vec2 x,vec2 d,float dt,int l){float s=float(1<<l);vec2 c=floor(x/s)*s,e=mix(x-c,c+s-x,step(0.,d))/max(abs(d),vec2(1e-6));return max(1,int(min(e.x,e.y)/dt+.999));}
`;
const RADAR_HORIZON = RADAR_COMMON + `
uniform float uReach;out vec4 o;
void main(){vec2 x=gl_FragCoord.xy/uN*float(uSide),d=vec2(-uE.x,uE.y)*float(uSide)/uExt;float dt=uReach/float(N),hs=0.;int l=TOP,i=1;
for(int n=0;n<2*N;n++){
float t=dt*float(i),w=t*uCot;if(i>N||uHmax-w<=hs)break;
vec2 y=x+d*t;ivec2 k=ivec2(floor(y));if(off(k))break;
float h=tall(k,l).x-w;
if(h<=hs){i+=past(y,d,dt,l);l=min(l+1,TOP);}else if(l>0)l--;else{hs=h;i++;}
}
float v=floor(clamp(hs/uHmax,0.,1.)*65535.);o=vec4(floor(v/256.)/255.,mod(v,256.)/255.,0.,1.);}`;
const RADAR_IMAGE = RADAR_COMMON + `
uniform sampler2D tL,tS;uniform float uM[9],uNoise,uLooks,uLo,uHi,uMark,uPart;out vec4 o;
const vec3 NIGHT=vec3(.031,.041,.055);
float hs(vec2 x){vec2 e=textureLod(tS,x/float(uSide)*uPart,0.).rg*255.;return (e.r*256.+e.g)/65535.*uHmax;}
float cls(vec2 x){return uM[int(textureLod(tL,x/float(uSide),0.).r*255./28.+.5)];}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
vec2 px=vec2(gl_FragCoord.x,uN-gl_FragCoord.y),x=px/uN*float(uSide),d=vec2(uE.x,-uE.y)*float(uSide)/uExt*uCot;
float dz=uHmax/float(N),tol=.35+dz,sum=0.,h0=tall(ivec2(floor(x)),0).x;int cnt=0,l=TOP,i=1;bool in0=h0>.3;
if(!in0&&hs(x)<=tol){sum+=cls(x);cnt++;}
for(int n=0;n<2*N;n++){
float z=dz*float(i);vec2 y=x+d*z;ivec2 k=ivec2(floor(y));bool gone=off(k);
if(i>N||gone&&!in0)break;
vec2 m=gone?vec2(0.):tall(k,l);int s=past(y,d,dz,l);
if(!gone&&(in0?m.y>=dz*float(i+s-1):m.x<z)){i+=s;l=min(l+1,TOP);}
else if(!gone&&l>0)l--;
else{
if((m.x>=z)!=in0){vec2 a=x+d*(z-dz);float u=hs(a)-tol;h0=tall(ivec2(floor(a)),0).x;
if(in0?h0-(z-dz)<dz*2.+.4&&h0>=u:z>=u){sum+=cls(in0?a:y);cnt++;}
in0=!in0;}
i++;}
}
float sp=0.;for(int j=0;j<12;j++){if(float(j)>=uLooks)break;sp-=log(max(1e-4,hash(floor(px)+float(j)*vec2(37.,71.))));}sp/=uLooks;
float g=clamp((10.*log(max((sum+uNoise)*sp,1e-7))/log(10.)-uLo)/(uHi-uLo),0.,1.);g=min(1.,pow(g,1.15)*1.25);
vec3 c=mix(NIGHT,vec3(.93,.97,1.),g);
if(cnt>1)c=mix(c,vec3(1.,.47,.25)*(.2+1.05*g),uMark*.85);
if(cnt==0)c=mix(c,vec3(.13,.33,.6)*(.55+1.1*g),uMark*.9);
o=vec4(c,1.);}`;
S.mods.radar = () => {
const dial = S.$("#dial"); if (!dial) return;
S.near(dial, () => S.radar().catch(S.sorry(S.$(".img", dial), dial)), "900px");
};
S.radar = async () => {
const dial = S.$("#dial"), pic = S.$(".img", dial), cv = S.$("#dial-gl"), ref = S.$("#dial-ref"), svg = S.$("#dial-ring"), beam = S.$(".beam", dial), az = S.$("#r-az"), inc = S.$("#r-inc"), plot = S.$("#cut"), cutc = S.$("#cut-c");
const sk = S.data.sketch, s = { id: null, az: 0, inc: 40, mark: 1, want: 1, cmp: false, cx: 0, cy: 0, wipe: 0.5 };
let gl = null, P1, P2, fbo, hz, pace, queued = false, side = 0, tex = {}, m = null, hgt = null, hn = 0, anim = null, off = false, due = false, box = {};
if (S.gl.supported) {
gl = S.gl.context(cv, {});
P1 = S.gl.program(gl, S.VS_FULL, RADAR_HORIZON); P2 = S.gl.program(gl, S.VS_FULL, RADAR_IMAGE);
hz = gl.createTexture(); fbo = gl.createFramebuffer(); gl.bindVertexArray(gl.createVertexArray());
pace = new S.Pace(gl, (k) => { if (!k || !queued) render(); });
} else { S.$("#radar-nogl").hidden = false; dial.classList.add("flat"); for (const q of ["#r-mark", "#r-cmp", "#r-sketch"]) S.$(q).hidden = true; }
const E = () => [Math.sin(S.rad(s.az)), Math.cos(S.rad(s.az))], cot = () => 1 / Math.tan(S.rad(s.inc)), dpr = () => Math.min(2, window.devicePixelRatio || 1);
const measure = () => { box = { img: pic.clientWidth, W: plot.clientWidth, H: plot.clientHeight }; box.px = S.clamp(Math.round(box.img * dpr()), 256, S.touch() ? 512 : 640); };
measure();
const blocks = (px, n) => {
const P = Math.ceil(n / 32) * 32, t = gl.createTexture(); let a = new Uint8Array(P * P * 2), w = P;
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) a[(r * P + c) * 2] = a[(r * P + c) * 2 + 1] = px[(r * n + c) * 4];
gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
for (let l = 0; l < 6; l++) {
gl.texImage2D(gl.TEXTURE_2D, l, gl.RG8, w, w, 0, gl.RG, gl.UNSIGNED_BYTE, a);
const v = w >> 1, b = new Uint8Array(v * v * 2);
for (let r = 0; r < v; r++) for (let c = 0; c < v; c++) { const i = (2 * r * w + 2 * c) * 2, j = i + 2 * w, o = (r * v + c) * 2; b[o] = Math.max(a[i], a[i + 2], a[j], a[j + 2]); b[o + 1] = Math.min(a[i + 1], a[i + 3], a[j + 1], a[j + 3]); }
a = b; w = v;
}
S.gl.filter(gl, false, false); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5);
return t;
};
const grid = (n) => {
if (n === side) return; side = cv.width = cv.height = n;
gl.bindTexture(gl.TEXTURE_2D, hz); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); S.gl.filter(gl, false, false);
gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hz, 0);
};
if (gl) grid(box.px);
const render = () => {
if (!gl || !m || !P1.u || !P2.u) return;
if (off) { due = true; return; }
grid(box.px);
const e = E(), c = cot(), k = sk[m.id], [n] = pace.plan(side, side, 200);
const common = (P) => { gl.useProgram(P.p); S.gl.bind(gl, 0, tex.h, P.u.tH); gl.uniform2fv(P.u.uE, e); gl.uniform1f(P.u.uCot, c); gl.uniform1f(P.u.uHmax, m.hmax); gl.uniform1f(P.u.uExt, m.extent); gl.uniform1f(P.u.uN, n); gl.uniform1i(P.u.uSide, hn); };
gl.viewport(0, 0, n, n); gl.disable(gl.BLEND);
if (!pace.part || !pace.part[0]) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); common(P1); gl.uniform1f(P1.u.uReach, Math.min(m.hmax / c, m.extent)); gl.drawArrays(gl.TRIANGLES, 0, 3); }
pace.open(); common(P2); gl.uniform1f(P2.u.uPart, n / side);
S.gl.bind(gl, 1, tex.l, P2.u.tL); S.gl.bind(gl, 2, hz, P2.u.tS);
const lin = (d) => (d == null ? 0 : Math.pow(10, d / 10)), noise = lin(k.noise);
gl.uniform1fv(P2.u.uM, [0, ...k.means.map((d) => Math.max(0, lin(d) - noise * 0.6))]); gl.uniform1f(P2.u.uNoise, noise); gl.uniform1f(P2.u.uLooks, k.looks);
gl.uniform1f(P2.u.uLo, m.sarDb[0]); gl.uniform1f(P2.u.uHi, m.sarDb[1]); gl.uniform1f(P2.u.uMark, s.mark);
gl.drawArrays(gl.TRIANGLES, 0, 3);
pace.close();
};
const R = 46.6, at = (d, r) => [50 + r * Math.sin(S.rad(d)), 50 - r * Math.cos(S.rad(d))], rays = S.el("g"), knob = S.el("g", { class: "knob" });
svg.append(S.el("circle", { cx: 50, cy: 50, r: R, fill: "none", stroke: "currentColor", "stroke-width": 0.18, opacity: 0.45 }));
for (let d = 0; d < 360; d += 10) { const a = at(d, d % 90 ? (d % 30 ? 46 : 45.4) : 44.4), b = at(d, R); svg.append(S.el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "currentColor", "stroke-width": 0.18, opacity: 0.55 })); }
for (const [d, l] of [[0, "N"], [90, "E"], [180, "S"], [270, "W"]]) { const p = at(d, 48.8); svg.append(S.el("text", { x: p[0], y: p[1] + 0.8, "text-anchor": "middle", "font-size": 2.3, fill: "currentColor", opacity: 0.75, "font-family": "var(--mono)", text: l })); }
for (let i = -4; i <= 4; i++) rays.append(S.el("line", { x1: 50 + i * 2.6, y1: 50 + R, x2: 50 + i * 2.6, y2: 39 + R, stroke: "#c97a00", "stroke-width": 0.32, opacity: 0.9 - Math.abs(i) * 0.15 }));
knob.append(S.el("circle", { r: 5, fill: "transparent" }), S.el("circle", { r: 2.7, fill: "#ffb021", stroke: "#0d1116", "stroke-width": 0.35 }), S.el("text", { y: 0.78, "text-anchor": "middle", "font-size": 2.2, "font-weight": 700, fill: "#14100a", "font-family": "var(--text)", text: "R" }));
svg.append(rays, knob);
const ring = () => { const p = at(s.az + 180, R); rays.setAttribute("transform", `rotate(${s.az.toFixed(2)} 50 50)`); knob.setAttribute("transform", `translate(${p[0].toFixed(3)} ${p[1].toFixed(3)})`); };
let view = null;
const ink = getComputedStyle(dial), fg = ink.color, fg2 = ink.getPropertyValue("--fg2") || "#4d5965", bg = ink.getPropertyValue("--bg") || "#e7ebef";
const prof = () => {
const { W, H } = box; if (!W || !H) return;
const e = E(), c = cot(), L = m.extent / 2, q = dpr(), base = H - 52, y0 = base + 18, g = cutc.getContext("2d");
let a = -1e9, b = 1e9;
for (const i of [0, 1]) { const o = i ? s.cy : s.cx, d = e[i]; if (Math.abs(d) < 1e-6) continue; const t0 = (-L - o) / d, t1 = (L - o) / d; a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1)); }
const k = Math.min(W / (m.extent * 1.02), (base - 28) / m.hmax), x0 = W / 2 - ((a + b) / 2) * k, dx = 1 / k, n = Math.round(W), h = new Float32Array(n), hs = new Float32Array(n), i0 = S.clamp(Math.round(x0 + a * k), 0, n), i1 = S.clamp(Math.round(x0 + b * k), 0, n);
view = { a, b, k, x0 };
if (cutc.width !== Math.round(W * q) || cutc.height !== Math.round(H * q)) { cutc.width = Math.round(W * q); cutc.height = Math.round(H * q); }
g.setTransform(q, 0, 0, q, 0, 0); g.clearRect(0, 0, W, H); g.textRendering = "geometricPrecision";
const cell = m.extent / hn, sub = Math.ceil(dx / cell) + 1;
for (let i = 0; i < n * sub; i++) { const t = ((i + 0.5) / sub - x0) / k; if (t < a || t > b) continue; const u = S.clamp(Math.floor((s.cx + e[0] * t + L) / cell), 0, hn - 1), v = S.clamp(Math.floor((L - s.cy - e[1] * t) / cell), 0, hn - 1), j = Math.floor(i / sub); h[j] = Math.max(h[j], hgt[v * hn + u]); }
const Y = (z) => base - z * k;
for (let i = 1; i < n; i++) hs[i] = Math.max(0, hs[i - 1] - dx * c, h[i - 1] - dx * c);
const lit = (i) => h[i] >= hs[i] - 0.05;
const th = S.rad(s.inc), sx = Math.sin(th), sz = Math.cos(th), r = S.clamp(base * 0.28, 20, 40);
g.lineWidth = 1; g.strokeStyle = "rgba(201,122,0,.38)"; g.beginPath();
for (let q = -base * 2.4; q < W; q += 26) { let x = q, y = 0; for (let i = 0; i < 4000 && x <= W; i++) { x += sx * 1.2; y += sz * 1.2; const j = Math.floor(x); if (y >= base || (j >= 0 && j < n && y >= Y(h[j]))) break; } g.moveTo(q, 0); g.lineTo(x, Math.min(y, base)); }
g.stroke();
g.fillStyle = "#59646e"; g.globalAlpha = 0.35; g.fillRect(0, base, W, 1); g.globalAlpha = 1; g.beginPath(); g.moveTo(i0, base); for (let i = i0; i < i1; i++) g.lineTo(i, Y(h[i])); g.lineTo(i1, base); g.lineTo(i1, base + 3); g.lineTo(i0, base + 3); g.fill();
g.fillStyle = "#3f8fe0"; for (let i = i0; i < i1; i++) if (!lit(i)) g.fillRect(i, Y(h[i]) - 1.5, 1.4, 3);
g.fillStyle = "#c97a00"; for (let i = i0; i < i1; i++) { if (lit(i)) g.fillRect(i, Y(h[i]) - 1.5, 1.4, 3); if (i && h[i] > h[i - 1] + 0.4) { const z0 = Math.max(h[i - 1], hs[i - 1]); if (h[i] > z0) g.fillRect(i - 1, Y(h[i]), 2.6, (h[i] - z0) * k); } }
const cnt = new Uint8Array(n);
for (let i = i0; i < i1; i++) { if (lit(i)) { const j = Math.round(i - h[i] * c * k); if (j >= 0 && j < n) cnt[j] = Math.min(9, cnt[j] + 1); } if (i && h[i] > h[i - 1] + 0.4) for (let z = Math.max(h[i - 1], hs[i - 1]); z < h[i]; z += dx / c) { const j = Math.round(i - z * c * k); if (j >= 0 && j < n) cnt[j] = Math.min(9, cnt[j] + 1); } }
for (let i = 1; i < n - 1; i++) if (!cnt[i] && cnt[i - 1] && cnt[i + 1]) cnt[i] = 1;
for (let i = i0, j = i0; i < i1; i = j) { const v = Math.min(2, cnt[i]); while (j < i1 && Math.min(2, cnt[j]) === v) j++; g.fillStyle = ["#2f78c4", "#aeb8c1", "#f0783f"][v]; g.fillRect(i, y0, j - i + (j < i1 ? 0.5 : 0), 12); }
let t = -1; for (let i = i0; i < i1; i++) if (lit(i) && i - h[i] * c * k > i0 + 5 && (t < 0 || h[i] > h[t] + 0.5)) t = i;
if (t >= 0 && h[t] > 4) {
const y = Y(h[t]), j = t - h[t] * c * k;
g.strokeStyle = fg; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(t, y); g.lineTo(j, base); g.lineTo(j, y0); g.stroke(); g.setLineDash([]);
g.fillStyle = fg; g.beginPath(); g.arc(t, y, 4, 0, 7); g.fill(); g.beginPath(); g.moveTo(j - 5, y0 - 8); g.lineTo(j + 5, y0 - 8); g.lineTo(j, y0 - 1); g.fill();
g.font = "500 13px 'SY Text',sans-serif"; const txt = `${h[t].toFixed(0)} m high, imaged ${(h[t] * c).toFixed(0)} m closer${W < 420 ? "" : " to the radar"}`, w = g.measureText(txt).width;
let lx = S.clamp(t + 12, 4, W - w - 6); if (y < r + 62 && lx < r + 38) lx = Math.min(r + 38, W - w - 6);
g.fillStyle = bg; g.globalAlpha = 0.85; g.fillRect(lx - 4, y - 21, w + 8, 19); g.globalAlpha = 1; g.fillStyle = fg; g.fillText(txt, lx, y - 7);
}
const o = 14; g.lineWidth = 1.2; g.strokeStyle = fg; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(o, o); g.lineTo(o, o + r + 12); g.stroke(); g.setLineDash([]);
g.strokeStyle = "#c97a00"; g.lineWidth = 2; g.beginPath(); g.moveTo(o, o); g.lineTo(o + sx * (r + 12), o + sz * (r + 12)); g.stroke();
g.strokeStyle = fg; g.lineWidth = 1.2; g.beginPath(); g.arc(o, o, r, Math.PI / 2 - th, Math.PI / 2); g.stroke();
g.beginPath(); g.arc(o, o, 10, 0, 7); g.fillStyle = "#ffb021"; g.fill(); g.strokeStyle = "#0d1116"; g.lineWidth = 1.4; g.stroke();
g.fillStyle = "#14100a"; g.font = "700 11px 'SY Text',sans-serif"; g.textAlign = "center"; g.fillText("R", o, o + 4);
g.font = "400 11px 'SY Mono',monospace"; g.fillStyle = fg2; { const q = [`${s.inc.toFixed(0)}°`, o + (r + 15) * Math.sin(th / 2) + 3, o + (r + 15) * Math.cos(th / 2) + 4]; g.strokeStyle = bg; g.lineWidth = 4; g.lineJoin = "round"; g.strokeText(...q); g.fillText(...q); }
const bar = [5, 10, 20, 50, 100, 200].find((v) => v * k > 46) || 200; g.textAlign = "left"; g.fillText("image line", 0, y0 + 27); g.textAlign = "right"; g.fillText(`${bar} m`, W - bar * k - 7, y0 + 27); g.textAlign = "left";
g.fillRect(W - bar * k, y0 + 22, bar * k, 1.5); g.fillRect(W - bar * k, y0 + 19, 1.5, 7.5); g.fillRect(W - 1.5, y0 + 19, 1.5, 7.5);
};
const mark = () => {
const e = E(), x = 50 + (s.cx / m.extent) * 100, y = 50 - (s.cy / m.extent) * 100, put = (q, a, b) => { const l = S.$(q); l.setAttribute("x1", x + e[0] * a); l.setAttribute("y1", y - e[1] * a); l.setAttribute("x2", x + e[0] * b); l.setAttribute("y2", y - e[1] * b); };
put("#dial-cut", -150, 150);
if (view) { const f = 100 / m.extent; put("#dial-part", Math.max(view.a, -view.x0 / view.k) * f, Math.min(view.b, (box.W - view.x0) / view.k) * f); }
};
const dot = S.$("#dial-spot"), hair = S.$("#cut-spot");
const spot = (t) => {
const x = t == null || !view ? -1 : view.x0 + t * view.k, on = x >= 0 && x <= box.W && t >= view.a && t <= view.b, e = E();
dot.toggleAttribute("hidden", !on); hair.hidden = !on; if (!on) return;
dot.setAttribute("cx", 50 + ((s.cx + e[0] * t) / m.extent) * 100); dot.setAttribute("cy", 50 - ((s.cy + e[1] * t) / m.extent) * 100); hair.style.transform = `translateX(${x}px)`;
};
const put = (q, v) => { const e = S.$(q); if (e.shown !== v) { e.shown = v; e.innerHTML = v; } };
const say = () => {
put("#r-az-o", `<i>looks toward </i>${Math.round(s.az) % 360}°`); put("#r-inc-o", `${s.inc.toFixed(1)}°<i> from vertical</i>`);
put("#r-lay", (30 * cot()).toFixed(0) + " m"); put("#r-sha", (30 / cot()).toFixed(0) + " m");
if (document.activeElement !== az) az.value = s.az; if (document.activeElement !== inc) inc.value = s.inc;
};
const paint = () => { if (!m) return; render(); ring(); prof(); mark(); say(); };
const all = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; paint(); }); };
S.onscreen(dial, (v) => { off = !v; if (v && due) { due = false; all(); } });
const scene = async (id) => {
s.id = id; const w = Object.assign({ id }, sk[id]), b = w.dir, [h, l] = await Promise.all([S.raster(b + "hgt.webp"), S.bitmap(b + "lab.webp"), S.image(b + "sar.webp")]);
if (s.id !== id) return;
const d = S.pixels(h); hn = S.wide(h);
if (gl) { for (const t of Object.values(tex)) gl.deleteTexture(t); tex = { h: blocks(d, hn), l: S.gl.texture(gl, l, { linear: false }) }; }
hgt = new Float32Array(hn * hn); let best = 0;
for (let i = 0; i < hn * hn; i++) { const v = d[i * 4] / 255; hgt[i] = v * v * w.hmax; if (hgt[i] > hgt[best] + 0.01) best = i; }
s.cx = ((best % hn) + 4) * (w.extent / hn) - w.extent / 2; s.cy = w.extent / 2 - (Math.floor(best / hn) + 4) * (w.extent / hn);
m = w; ref.src = S.url(b + "sar.webp"); S.$("#r-scene").textContent = `${id}, ${w.extent > 200 ? 512 : 154} m`;
spot(null); compare(false); s.inc = sk[id].inc;
};
const go = (azTo, incTo, dur = 1.4) => {
if (anim) S.loop.remove(anim);
let d = ((azTo - s.az + 540) % 360) - 180; const a0 = s.az, i0 = s.inc; let t = 0;
if (S.reduced()) { s.az = (azTo + 360) % 360; s.inc = incTo; all(); return; }
anim = S.loop.add((_, dt) => { t = Math.min(1, t + dt / dur); const q = S.ease(t); s.az = (a0 + d * q + 360) % 360; s.inc = S.lerp(i0, incTo, q); paint(); if (t >= 1) { anim = null; return false; } });
};
const stop = () => { if (anim) { S.loop.remove(anim); anim = null; } };
const wipe = (x) => { s.wipe = S.clamp(x); ref.style.clipPath = `inset(0 0 0 ${s.wipe * 100}%)`; beam.style.transform = `translateX(${s.wipe * box.img}px)`; };
const compare = (v) => { s.cmp = v; dial.classList.toggle("cmp", v); ref.hidden = !v && !!gl; if (!gl) { v = s.cmp = false; dial.classList.remove("cmp"); } const b = S.$("#r-cmp"); b.setAttribute("aria-pressed", v); s.mark = v ? 0 : s.want; S.$("#r-mark").setAttribute("aria-pressed", s.mark === 1); if (v) { const k = sk[m.id]; spot(null); go(k.az, k.inc, 1.2); wipe(0.5); } all(); };
az.addEventListener("input", () => { stop(); spot(null); if (s.cmp) compare(false); s.az = +az.value; all(); });
inc.addEventListener("input", () => { stop(); spot(null); if (s.cmp) compare(false); s.inc = +inc.value; all(); });
S.$("#r-mark").onclick = (e) => { s.mark = s.mark ? 0 : 1; if (!s.cmp) s.want = s.mark; e.currentTarget.setAttribute("aria-pressed", s.mark === 1); all(); };
S.$("#r-cmp").onclick = () => compare(!s.cmp);
S.group("#r-scenes", (v) => { stop(); scene(v).then(() => { if (s.id === v) { s.az = sk[v].az; all(); } }, (e) => { console.error(e); if (s.id === v) S.$("#r-scene").textContent = `${m.id} (${v} could not be loaded)`; }); });
let hold = null;
const where = (e) => {
const r = dial.getBoundingClientRect(), i = pic.getBoundingClientRect(), u = ((e.clientX - r.left) / r.width) * 100, v = ((e.clientY - r.top) / r.height) * 100, x = (e.clientX - i.left) / i.width, y = (e.clientY - i.top) / i.height, d = E(), k = at(s.az + 180, R);
return { a: (S.deg(Math.atan2(u - 50, 50 - v)) + 360) % 360, knob: Math.hypot(u - k[0], v - k[1]) < 5, x, y, inside: x > 0 && x < 1 && y > 0 && y < 1, t: m ? ((x - 0.5) * m.extent - s.cx) * d[0] + ((0.5 - y) * m.extent - s.cy) * d[1] : 0 };
};
const move = (e) => {
const p = where(e);
if (hold === "turn") { if (s.cmp) compare(false); s.az = (p.a + 180) % 360; spot(null); all(); }
else if (hold === "cut") { s.cx = (S.clamp(p.x) - 0.5) * m.extent; s.cy = (0.5 - S.clamp(p.y)) * m.extent; prof(); spot(0); all(); }
else if (s.cmp && p.x > 0 && p.x < 1) wipe(p.x);
else if (!s.cmp) spot(p.inside && !p.knob ? p.t : null);
};
dial.addEventListener("pointerdown", (e) => { if (!m) return; const p = where(e); hold = p.knob || !p.inside ? "turn" : s.cmp ? "wipe" : "cut"; dial.setPointerCapture(e.pointerId); if (hold !== "wipe") stop(); move(e); });
dial.addEventListener("pointermove", (e) => { if (m) move(e); });
for (const n of ["pointerup", "pointercancel"]) dial.addEventListener(n, () => (hold = null));
for (const n of [dial, plot]) n.addEventListener("pointerleave", (e) => { if (!hold && e.pointerType !== "touch") spot(null); });
for (const n of ["pointermove", "pointerdown"]) plot.addEventListener(n, (e) => { if (view && !s.cmp) spot((e.clientX - plot.getBoundingClientRect().left - view.x0) / view.k); });
dial.addEventListener("keydown", (e) => {
const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!v || !m) return;
e.preventDefault();
if (s.cmp) { if (v[0]) wipe(s.wipe + v[0] * 0.04); return; }
stop(); spot(null); const L = m.extent / 2; s.cx = S.clamp(s.cx + (v[0] * m.extent) / 50, -L, L); s.cy = S.clamp(s.cy + (v[1] * m.extent) / 50, -L, L); all();
});
const sized = new ResizeObserver(() => { measure(); if (m) { spot(null); all(); if (s.cmp) wipe(s.wipe); } }); sized.observe(pic); sized.observe(plot);
if (gl) await Promise.all([S.gl.ready(gl, P1), S.gl.ready(gl, P2)]);
await scene(Object.keys(sk)[0]);
const k = sk[m.id]; s.az = S.reduced() ? k.az : (k.az + 250) % 360; all();
dial.dataset.ready = "1";
if (!S.reduced()) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); go(k.az, k.inc, 4.2); } }, { threshold: 0.6 }); io.observe(plot); }
};
S.mods.levels = () => {
const box = S.$("#levels"); if (!box) return;
const R = S.data.results, ids = R.levels.map((l) => l.id), k = S.data.levels;
const what = {
L0: ["Class means on the map", "Each pixel has the mean intensity of its land cover class, in map geometry. There is no layover, foreshortening or shadow."],
L1: ["Radar geometry", "Each pixel takes the class with the dominant radar return, including no return, and the mean intensity of that class."],
GS: ["Class statistics", "The same radar-geometry class map, now with the intensity distribution of each class. The values are randomized within each class."],
Ld: ["Distributed scattering", "Ray traced from here on, with distributed scattering only."],
L2: ["Coherent structures", "Adds coherent structural returns from facets and thin cylinders."],
L3: ["Second bounce", "Adds second-bounce surface reflections."],
L4: ["Full simulator", "Up to five bounces. This is the SAR image of the dataset."],
};
const tabs = S.$("#lev-tabs"), say = S.$("#lev-what"), pic = S.$("#lev-pic"), a = S.$("#lev-a"), b = S.$("#lev-b"), beam = S.$("#lev-beam"), charts = [], NONE = "polygon(0 0,0 0,0 0)";
const note = S.el("p", { class: "sorry", text: "This image could not be loaded.", hidden: true }), got = []; pic.append(note);
const get = (i) => got[i] || (got[i] = S.image(`levels/${ids[i]}.webp`).catch((e) => { got[i] = null; throw e; }));
let cur = -1, run = null, wave = null, calm = null, ready = false, own = false;
const choose = (i) => { own = true; pick(i); };
ids.forEach((id, i) => tabs.append(S.el("button", { type: "button", "aria-pressed": "false", onclick: () => choose(i), text: id })));
tabs.addEventListener("keydown", (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const j = S.clamp(cur + d, 0, ids.length - 1); choose(j); tabs.children[j].focus(); });
const E = [S.data.hero.E[0], -S.data.hero.E[1]], ang = (Math.atan2(E[0], -E[1]) * 180) / Math.PI;
const half = (t) => {
const P = [[0, 0], [1, 0], [1, 1], [0, 1]], out = [], f = (p) => p[0] * E[0] + p[1] * E[1] - t;
P.forEach((p, i) => { const q = P[(i + 1) % 4], u = f(p), v = f(q); if (u <= 0) out.push(p); if (u < 0 !== v < 0) { const s = u / (u - v); out.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]); } });
return out.length ? `polygon(${out.map((p) => `${(p[0] * 100).toFixed(2)}% ${(p[1] * 100).toFixed(2)}%`).join(",")})` : "polygon(0 0,0 0,0 0)";
};
const show = (i) => {
const src = S.url(`levels/${ids[i]}.webp`), my = (run = {}), empty = () => { if (run === my) { wave = null; delete pic.dataset.ready; beam.hidden = true; } };
note.hidden = true;
S.renew(get(i), empty).then((im) => (im.decode ? im.decode().catch(() => 0) : 0)).then(() => {
if (run !== my) return;
if (S.reduced() || !pic.dataset.ready) { wave = null; a.src = src; b.style.clipPath = NONE; b.dataset.full = ""; beam.hidden = true; pic.dataset.ready = "1"; if (calm) calm(); return; }
const go = () => {
if (run !== my) return;
if (b.dataset.full) { a.src = b.src; }
b.dataset.full = ""; b.style.clipPath = NONE; b.src = src;
const lo = Math.min(0, E[0]) + Math.min(0, E[1]), hi = Math.max(0, E[0]) + Math.max(0, E[1]), me = (wave = { next: null }); let t = 0; beam.hidden = false;
S.loop.add((_, dt) => {
if (wave !== me) return false;
t = Math.min(1, t + dt / (me.next ? 0.3 : 1.1)); const v = S.lerp(lo, hi, t), w = pic.clientWidth;
b.style.clipPath = half(v);
beam.style.transform = `translate(${(v * E[0] * w).toFixed(1)}px,${(v * E[1] * w).toFixed(1)}px) rotate(${ang}deg) translateX(-50%)`;
if (t >= 1) { b.style.clipPath = "none"; b.dataset.full = "1"; beam.hidden = true; wave = null; if (me.next) me.next(); else if (calm) calm(); return false; }
});
};
if (wave) wave.next = go; else go();
}, (e) => { console.error(e); empty(); if (run === my) note.hidden = false; });
};
const pick = (i) => {
if (i === cur) return;
cur = i; const id = ids[i], w = what[id];
[...tabs.children].forEach((t, j) => t.setAttribute("aria-pressed", j === i));
say.innerHTML = `<h3>${id}: ${w[0]}</h3><p>${w[1]}</p>`;
for (const c of charts) c.select(i);
a.alt = `SAR image of world ${k.world} at level ${id}`;
if (ready) show(i);
};
const spec = { miou: [[8, 26], [10, 15, 20, 25], "%"], reg: [[64, 71.5], [64, 66, 68, 70], "%"], sn6: [[7, 12], [7, 8, 9, 10, 11, 12], " m"], ams: [[7, 12], [7, 8, 9, 10, 11, 12], " m"] };
for (const h of S.$$(".chart", S.$("#lev-charts"))) {
const q = h.dataset.c, s = spec[q], d = q === "miou" || q === "reg" ? 1 : 2;
charts.push(S.lines(h, { title: S.$("h4", h.parentElement).textContent + " at the seven simulation levels", x: ids, long: ids.map((i) => `${i}: ${what[i][0]}`), series: [{ name: "SynSAR", kind: "syn", v: R.levels.map((l) => l[q]) }], y: s[0], ticks: s[1], unit: s[2], d, h: 168, pick: choose, sel: () => Math.max(0, cur) }));
}
S.$("#lev-table").append(S.table(["Level", "Land cover mIoU (%)", "Height SN6 (m)", "Height AMS (m)", "Registration S@10px (%)"], R.levels.map((l) => [l.id, S.pm(l.miou), S.pm(l.sn6, 2), S.pm(l.ams, 2), S.pm(l.reg)])));
pick(ids.length - 1);
const walk = () => {
if (S.reduced() || own) return;
const io = new IntersectionObserver((es) => {
if (!es.some((e) => e.isIntersecting)) return;
io.disconnect(); let j = 0;
const step = () => { if (own || j >= ids.length) return; calm = () => { calm = null; setTimeout(step, 600); }; pick(j++); };
setTimeout(step, 700);
}, { threshold: 0.7 });
io.observe(pic);
};
S.near(box, () => { ready = true; show(cur); get(cur).then(() => Promise.all(ids.map((_, i) => get(i)))).then(walk, () => 0); }, "500px");
};
S.mods.twinblock = () => {
const box = S.$("#tb"); if (!box) return;
S.near(box, () => S.twinblock().catch(S.sorry(box)), "700px");
};
S.twinblock = async () => {
const box = S.$("#tb"), cv = S.$("#tb-gl"), say = S.$("#tb-say"), m = S.data.block, s = { lay: "prisms", acq: "A" };
const text = {
prisms: () => ["The input: one prism per building", "From 3DBAG, each building takes its footprint, a single height and a flat-or-slanted roof label. This is a block of tile twin_14, standing in its orthophoto."],
clay: () => ["The geometry of the twin", "Roof geometry, facades and smaller objects are sampled procedurally with the same rules as in the synthetic worlds. Land cover comes from the BGT map, trees from AHN4."],
twin: () => ["The twin with its materials", "Flat terrain and default materials. This scene is what SynSAR images."],
syn: () => [`SynSAR, geometry of acquisition ${s.acq}`, "The simulated SAR image, laid on the twin and on the map around it."],
obs: () => [`Umbra, acquisition ${s.acq}`, "The observed image, laid on the same twin and on the map around it."],
};
const words = () => { const [a, b] = text[s.lay](); return `<span><b>${a}</b>${b}</span>`; }, tell = () => { say.innerHTML = words(); };
tell();
const level = () => {
say.style.minHeight = "";
if (!S.narrow(760)) return;
const c = S.el("div", { class: "tb-say", "aria-hidden": "true", style: `position:absolute;visibility:hidden;min-height:0;width:${say.offsetWidth}px` }), lay = s.lay; let h = 0;
say.after(c);
for (const k in text) { s.lay = k; c.innerHTML = words(); h = Math.max(h, c.offsetHeight); }
s.lay = lay; c.remove(); say.style.minHeight = h + "px";
};
level(); let was = window.innerWidth;
window.addEventListener("resize", () => { if (window.innerWidth !== was) { was = window.innerWidth; level(); } });
document.fonts && document.fonts.ready.then(level);
if (!S.gl.supported) { box.classList.add("flat"); cv.replaceWith(S.el("img", { src: S.url("twins/block/textured.webp"), alt: "A block of the digital twin twin_14 in three dimensions", style: "position:absolute;inset:0;width:100%;height:100%;object-fit:contain" })); S.$(".tb-ctl").hidden = true; s.lay = "twin"; tell(); return; }
const st = new S.Stage(cv, { maxPixels: 2.8e6 }), NIGHT = [0.031, 0.041, 0.055], d = "twins/block/";
await st.load(m, { view: d + "textured.webp", viewP: d + "prisms.webp", viewC: d + "clay.webp", geo: d + "geo.webp", photo: "twins/photo/14.avif", obsA: "twins/obsA/14.avif", obsB: "twins/obsB/14.avif", synA: "twins/synA/14.avif", synB: "twins/synB/14.avif" });
st.layers = { prisms: { type: "optical", view: "viewP", map: "photo" }, clay: { type: "optical", view: "viewC", map: "photo" }, twin: { type: "optical", map: "photo" } };
for (const a of "AB") for (const k of ["obs", "syn"]) st.layers[k + a] = { type: "sar", map: k + a };
const radar = () => { const r = m.radar[s.acq]; st.radar(r.E, r.inc); st.set({ visShift: s.acq === "B" ? 16 : 0 }); };
const name = () => (s.lay === "syn" || s.lay === "obs" ? s.lay + s.acq : s.lay);
const fit = () => {
st.resize();
const [x0, y0, x1, y1] = m.bbox, W = st.cssW, H = st.cssH, small = S.narrow(760), k = small ? (W * 1.02) / (x1 - x0) : Math.min((W * 0.6) / (x1 - x0), (H * 0.82) / (y1 - y0));
st.frame(k, W * 0.5, small ? H * 0.5 : H * 0.46, (x0 + x1) / 2, (y0 + y1) / 2); st.render();
};
radar();
st.set({ A: "prisms", B: "prisms", bgA: NIGHT, bgB: NIGHT, front: 1e4, wall: 1, sheet: 1, shadow: 0, amb: 0.1, gamma: 1.55, gain: 1.15, mapGain: 0.94, trail: 0.9, line: 0.5 });
new ResizeObserver(() => requestAnimationFrame(fit)).observe(box); fit();
box.dataset.ready = "1";
S.onscreen(box, (v) => { st.off = !v; if (v) st.render(); });
let seenBy = s.acq, calm = null;
const bring = () => { if (seenBy === s.acq) st.sweep(name(), { dur: 1.7, bg: NIGHT, done: calm }); else st.sweep("twin", { dur: 0.6, bg: NIGHT, done: () => { seenBy = s.acq; radar(); bring(); } }); };
const press = S.group("#tb-lay", (v) => { stop(); go(v); }), go = (v) => { if (v === s.lay) return; s.lay = v; press(v); tell(); bring(); };
S.group("#tb-acq", (v) => {
stop(); if (v === s.acq) return;
s.acq = v; if (s.lay !== "obs" && s.lay !== "syn") { s.lay = "syn"; press("syn"); }
tell(); bring();
});
let auto = !S.reduced(); const stop = () => { auto = false; calm = null; };
if (auto) {
const io = new IntersectionObserver((es) => {
if (!es.some((e) => e.isIntersecting)) return;
io.disconnect(); const order = ["clay", "twin", "syn"]; const step = () => { if (!auto || !order.length) return; calm = () => setTimeout(step, 1700); go(order.shift()); };
setTimeout(step, 1600);
}, { threshold: 0.6 });
io.observe(box);
}
};
S.mods.twins = () => {
const box = S.$("#tw"); if (!box) return;
S.near(box, () => S.twins().catch(S.sorry(S.$("#tw-map"))), "900px");
const R = S.data.results, D = S.data.twinMean, two = (a) => `${S.fmt(a[0], 2)} / ${S.fmt(a[1], 2)}`, ab = (v, kind) => [{ v: [v[0]], kind, name: "acquisition A" }, { v: [v[1]], kind, name: "acquisition B" }];
S.rows(S.$("#tw-mean"), { title: "Mean correlation with the observed image", type: "dot", left: 236, endW: 104, rowH: 50, d: 2, td: 1, unit: "", zero: 0, x: [-0.2, 0.42], ticks: [-0.2, 0, 0.2, 0.4], rows: [
{ label: "SynSAR, same geometry", marks: ab(D.m, "syn"), end: [two(D.m), "A / B"] },
{ label: "SynSAR, opposite geometry", marks: ab(D.s, "syn"), end: [two(D.s), "A / B"] },
{ label: "Translation baseline", marks: ab(R.translation, "zero"), end: [two(R.translation), "A / B"] },
{ label: "The other observed image", marks: [{ v: [R.realreal], kind: "real", name: "observed A against observed B" }], end: [S.fmt(R.realreal, 2), "A with B"] },
] });
S.$("#tw-levels").append(S.$(".scroll", S.table(["Level", "Mean r, acquisition A", "Mean r, acquisition B"], R.twinLevels.map((l) => [l.id, l.A.toFixed(2), l.B.toFixed(2)]))));
};
S.twins = async () => {
const D = await S.json("twins/twins.json"), T = D.tiles, C = D.cell, cv = S.$("#tw-c"), map = S.$("#tw-map"), g = cv.getContext("2d");
const NAME = { photo: "Orthophoto", obsA: "Umbra, acquisition A", synA: "SynSAR, geometry A", obsB: "Umbra, acquisition B", synB: "SynSAR, geometry B" };
const start = !S.reduced() && map.clientWidth >= 540 ? "city" : "pairs";
const s = { mode: start, prev: start, L: "obsA", R: "synA", acq: "A", t: 1, sel: 14, hover: 0, w: null };
let W = 0, H = 0, d = 1, P = null, Q = null, anim = null;
const line = new Map(), after = (k, f) => { line.delete(k); line.set(k, f); next(); }, next = () => { while (!anim && line.size) { const [k, f] = line.entries().next().value; line.delete(k); f(); } };
const sheet = {}, lost = new Set(), want = (n) => { if (!(n in sheet)) { sheet[n] = null; S.bitmap(`twins/${n}.webp`).then((im) => { sheet[n] = im; cv.dataset.ready = "1"; paint(); }, (e) => { console.error(e); lost.add(n); }); } return sheet[n]; };
const other = (a) => (a === "A" ? "B" : "A"), idx = (a) => (a === "A" ? 0 : 1);
const rOf = (t, L, R) => { const o = L.startsWith("obs") ? L : R.startsWith("obs") ? R : null, y = L.startsWith("syn") ? L : R.startsWith("syn") ? R : null; if (!o || !y) return null; const a = o[3], b = y[3]; return (a === b ? t.m : t.s)[idx(a)]; };
const layout = (mode) => {
const p = [];
if (mode === "city") {
const c = Math.floor((W * d) / 8) / d;
T.forEach((t) => { const x = (t.c > 7 ? t.c - 11 : t.c) * c, y = t.r * c; p.push([[x, y, c], [x, y, c]]); });
p.H = c * 13; p.cell = c;
} else if (mode === "pairs") {
const k = W > 640 ? 5 : W > 430 ? 4 : 3, gap = W > 640 ? 16 : 10, pw = (W - gap * (k - 1)) / k, w = (pw - 3) / 2, rh = w + 30, key = T.map((t) => rOf(t, s.L, s.R)), ord = T.map((_, i) => i).sort((a, b) => (key[b] == null ? 0 : key[b] - key[a]) || a - b);
ord.forEach((i, j) => { const x = (j % k) * (pw + gap), y = Math.floor(j / k) * rh; p[i] = [[x, y, w], [x + w + 3, y, w]]; });
p.H = Math.ceil(T.length / k) * rh; p.ord = ord; p.k = k;
} else {
const lo = -0.35, bins = 20, w = W / bins, a = idx(s.acq), all = [], n = new Array(bins).fill(0);
T.forEach((t, i) => { all.push([t.m[a], i, 0], [t.s[a], i, 1]); p[i] = []; });
all.sort((u, v) => u[0] - v[0]);
for (const q of all) q.push(Math.floor((q[0] - lo) / 0.05 + 1e-9), 0);
for (const q of all) q[4] = n[q[3]]++;
const top = Math.max(...n), base = 46 + top * w;
for (const q of all) p[q[1]][q[2]] = [q[3] * w + 1, base - (q[4] + 1) * w + 1, w - 2];
p.base = base; p.w = w; p.lo = lo; p.H = base + 96;
}
return p;
};
const layerOf = (j, mode) => (mode === "corr" ? "syn" + (j ? other(s.acq) : s.acq) : j ? s.R : s.L);
const E = () => { const a = s.R.slice(-1) === "A" || s.R.slice(-1) === "B" ? s.R.slice(-1) : /[AB]$/.test(s.L) ? s.L.slice(-1) : "A", e = S.data.block.radar[a].E, v = [e[0], -e[1]]; return v[0] < 0 ? [-v[0], -v[1]] : v; };
const paint = () => {
if (!W || !P) return;
const k = S.ease(s.t), city = s.mode === "city" ? k : s.prev === "city" ? 1 - k : 0, n = E();
g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, cv.width / d, cv.height / d); g.imageSmoothingQuality = "high"; g.textRendering = "geometricPrecision";
const at = (i, j) => { const b = P[i][j]; if (!Q || s.t >= 1) return b; const a = Q[i][j], q = S.ease(S.clamp(s.t * 1.5 - (i / 60) * 0.5)); return [S.lerp(a[0], b[0], q), S.lerp(a[1], b[1], q), S.lerp(a[2], b[2], q)]; };
for (const j of [0, 1]) {
g.save();
if (j && city > 0.001) { const off = (1 - city) * W * 2, x = s.w[0] * W - n[0] * off, y = s.w[1] * W - n[1] * off, B = 6000; g.beginPath(); g.moveTo(x - n[1] * B, y + n[0] * B); g.lineTo(x + n[1] * B, y - n[0] * B); g.lineTo(x + n[1] * B + n[0] * B, y - n[0] * B + n[1] * B); g.lineTo(x - n[1] * B + n[0] * B, y + n[0] * B + n[1] * B); g.clip(); }
const now = want(layerOf(j, s.mode)), old = s.t < 1 ? want(layerOf(j, s.prev)) : null;
T.forEach((t, i) => {
const [x, y, w] = at(i, j), u = ((t.k - 1) % 8) * C + 0.5, v = Math.floor((t.k - 1) / 8) * C + 0.5;
if (old && old !== now) { g.globalAlpha = 1; g.drawImage(old, u, v, C - 1, C - 1, x, y, w, w); g.globalAlpha = k; }
if (now) g.drawImage(now, u, v, C - 1, C - 1, x, y, w, w); else if (!old) { g.fillStyle = "#12171d"; g.fillRect(x, y, w, w); }
g.globalAlpha = 1;
});
g.restore();
}
const css = getComputedStyle(map), fg = "#edf1f4", fg2 = "#98a4af", amber = "#ffb021", corr = s.mode === "corr" ? k : s.prev === "corr" ? 1 - k : 0, pairs = s.mode === "pairs" ? k : s.prev === "pairs" ? 1 - k : 0;
if (corr > 0.01) {
g.globalAlpha = corr; g.lineWidth = Math.max(1.5, W / 420);
T.forEach((t, i) => { for (const j of [0, 1]) { const [x, y, w] = at(i, j); g.strokeStyle = j ? "#8b98a4" : amber; g.strokeRect(x + 0.75, y + 0.75, w - 1.5, w - 1.5); } });
if (s.mode === "corr") {
const X = (r) => ((r - P.lo) / 0.05) * P.w, b = P.base, sm = W < 560, a = idx(s.acq);
g.strokeStyle = "rgba(224,234,244,.45)"; g.lineWidth = 1; g.beginPath(); g.moveTo(0, b + 2.5); g.lineTo(W, b + 2.5); g.stroke();
g.font = "400 12px 'SY Mono',monospace"; g.textAlign = "center"; g.fillStyle = fg2;
for (let r = -3; r <= 6; r += sm ? 3 : 1) { const x = X(r / 10); g.fillRect(x - 0.5, b + 2, 1, 6); g.fillText(S.fmt(r / 10, 1), x, b + 22); }
g.font = "500 13px 'SY Text',sans-serif"; g.fillStyle = fg2; g.fillText(`correlation r with the observed image of acquisition ${s.acq}`, W / 2, b + 45);
for (const [v, c, l] of [[D.mean.m[a], amber, "same geometry"], [D.mean.s[a], "#8b98a4", "opposite geometry"]]) {
const x = X(v), hi = Math.min(...P.map((q) => [q[0], q[1]].filter((u) => u[0] <= x && u[0] + u[2] >= x).map((u) => u[1])).flat(), b); g.strokeStyle = c; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x, 40); g.lineTo(x, hi - 3); g.stroke(); g.setLineDash([]);
g.textAlign = "center"; g.fillStyle = fg; g.font = "600 14px 'SY Text',sans-serif"; g.fillText(l, x, 15); g.font = "400 12px 'SY Mono',monospace"; g.fillStyle = fg2; g.fillText(`mean ${S.fmt(v, 2)}`, x, 33);
}
}
g.globalAlpha = 1;
}
if (pairs > 0.01 && s.mode === "pairs") {
g.globalAlpha = S.clamp(pairs * 2 - 1); g.textBaseline = "alphabetic";
T.forEach((t, i) => { const [x, y, w] = at(i, 0), r = rOf(t, s.L, s.R); g.textAlign = "left"; g.font = "400 11.5px 'SY Mono',monospace"; g.fillStyle = fg2; g.fillText(String(t.k).padStart(2, "0"), x, y + w + 16); if (r != null) { g.textAlign = "right"; g.fillStyle = fg; g.fillText((W > 640 ? "r " : "") + S.fmt(r, 2), x + 2 * w + 3, y + w + 16); } });
g.globalAlpha = 1;
}
if (city > 0.6) {
const x = s.w[0] * W, y = s.w[1] * W; g.globalAlpha = (city - 0.6) / 0.4;
g.save(); g.beginPath(); T.forEach((t, i) => { const [a, b, w] = at(i, 0); g.rect(a, b, w + 0.4, w + 0.4); }); g.clip();
g.strokeStyle = amber; g.lineWidth = 2.5; g.shadowColor = "rgba(255,176,33,.6)"; g.shadowBlur = 12; g.beginPath(); g.moveTo(x - n[1] * 4000, y + n[0] * 4000); g.lineTo(x + n[1] * 4000, y - n[0] * 4000); g.stroke(); g.restore();
g.fillStyle = amber; g.beginPath(); g.arc(x, y, 15, 0, 7); g.fill(); g.strokeStyle = "#14100a"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 5); g.lineTo(x - 9, y); g.lineTo(x - 4, y + 5); g.moveTo(x + 4, y - 5); g.lineTo(x + 9, y); g.lineTo(x + 4, y + 5); g.stroke(); g.globalAlpha = 1;
}
const frame = (k0, c, lw) => { const i = T.findIndex((t) => t.k === k0); if (i < 0) return; const a = at(i, 0), b = at(i, 1); g.strokeStyle = c; g.lineWidth = lw; if (s.mode === "pairs") g.strokeRect(a[0], a[1], b[0] + b[2] - a[0], a[2]); else { g.strokeRect(a[0], a[1], a[2], a[2]); if (s.mode === "corr") g.strokeRect(b[0], b[1], b[2], b[2]); } };
if (s.t >= 1) {
frame(s.sel, "#fff", 2.5); if (s.hover && s.hover !== s.sel) frame(s.hover, "rgba(255,255,255,.75)", 1.5);
if (s.hover && s.mode !== "pairs") {
const t = T[s.hover - 1], a = at(s.hover - 1, s.hj || 0), r = s.mode === "corr" ? (s.hj ? t.s : t.m)[idx(s.acq)] : rOf(t, s.L, s.R), l = `twin_${String(t.k).padStart(2, "0")}` + (r == null ? "" : `   r ${S.fmt(r, 2)}`);
g.font = "400 12px 'SY Mono',monospace"; const w = g.measureText(l).width + 16, x = S.clamp(a[0], 2, W - w - 2), y = a[1] > 30 ? a[1] - 28 : a[1] + a[2] + 4; g.fillStyle = "rgba(8,10,14,.92)"; g.fillRect(x, y, w, 24); g.fillStyle = fg; g.textAlign = "left"; g.fillText(l, x + 8, y + 16);
}
}
};
const ratio = (h) => Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(7e6 / (W * h)));
const size = (h) => { const q = d; cv.width = Math.round(W * q); cv.height = Math.round(h * q); cv.style.height = h + "px"; };
const place = () => {
const c = P.cell, lg = S.$("#tw-legend"), ins = S.$("#tw-inset"), city = s.mode === "city", wide = city && W >= 540, tight = wide && W < 620;
lg.classList.toggle("tight", tight);
if (wide) { if (lg.parentElement !== map) map.append(lg); lg.style.cssText = `left:0;top:${9.3 * c}px;width:${(tight ? 5.85 : 5.5) * c}px`; }
else { if (lg.parentElement === map) map.after(lg); lg.style.cssText = "position:static;margin-top:16px;max-width:600px"; }
S.$("#tw-hint").textContent = "Tiles of 256 m, north up" + (city ? ". Drag the line across the city; select" : s.mode === "pairs" && rOf(T[0], s.L, s.R) != null ? ", in the order of their correlation r. Select" : ". Select") + " a tile to see its four images.";
if (city) {
S.$("#tw-tags").style.bottom = H - 9.2 * c + "px";
ins.style.cssText = W >= 740 ? `left:${3 * c + 12}px;top:${0.5 * c - 9}px` : `left:0;top:${c + 6}px`;
}
map.classList.toggle("off", !city);
};
const relayout = (animate) => {
const old = P && P.length ? P : null, h0 = H;
d = ratio(Math.max(h0, W * 1.7)); P = layout(s.mode); H = P.H; place();
if (anim) { S.loop.remove(anim); anim = null; }
map.style.height = H + "px";
if (animate && old && !S.reduced()) {
Q = old; s.t = 0; size(Math.max(h0, H)); paint();
anim = S.loop.add((_, dt) => { s.t = Math.min(1, s.t + dt / (line.size ? 0.3 : 1.25)); paint(); if (s.t >= 1) { anim = null; Q = null; s.prev = s.mode; size(H); paint(); next(); return false; } });
} else { s.t = 1; Q = null; s.prev = s.mode; size(H); paint(); next(); }
};
new ResizeObserver(() => requestAnimationFrame(() => { const w = map.clientWidth; if (!w || w === W) return; W = w; if (!s.w) s.w = [0.56, 0.62]; relayout(false); links(); })).observe(map);
let auto = 0, seen = null;
const stay = () => { clearTimeout(auto); if (seen) seen.disconnect(); seen = null; };
const change = (v) => { if (v === s.mode) return; s.prev = s.mode; s.mode = v; tools(); relayout(true); };
const setMode = S.group("#tw-mode", (v) => { stay(); after("mode", () => change(v)); });
setMode(start);
const selL = S.$("#tw-L"), selR = S.$("#tw-R");
for (const e of [selL, selR]) for (const [k, n] of Object.entries(NAME)) e.append(S.el("option", { value: k, text: n }));
selL.value = s.L; selR.value = s.R;
const tags = () => { S.$("#tw-tagL").textContent = NAME[s.L]; S.$("#tw-tagR").textContent = NAME[s.R]; };
const swap = () => { stay(); after("images", exchange); }, exchange = () => { for (const n of lost) delete sheet[n]; lost.clear(); s.L = selL.value; s.R = selR.value; tags(); want(s.L); want(s.R); if (s.mode === "pairs") { s.prev = "pairs"; relayout(true); } else paint(); };
selL.onchange = selR.onchange = swap;
const tools = () => { const c = s.mode === "corr"; for (const q of S.$$(".tw-top .pick")) q.hidden = c; S.$("#tw-acq").hidden = !c; };
S.group("#tw-acq", (v) => after("acq", () => { if (v === s.acq) return; s.acq = v; s.prev = "corr"; relayout(true); }));
tags();
(() => {
const day = (t) => new Date(t).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }), svg = S.el("svg", { viewBox: "0 0 150 150" });
svg.append(S.el("circle", { cx: 75, cy: 75, r: 52, fill: "none", stroke: "currentColor", opacity: 0.4 }), S.el("text", { x: 75, y: 15, "text-anchor": "middle", "font-size": 12, fill: "currentColor", "font-family": "var(--mono)", text: "N" }), S.el("rect", { x: 63, y: 63, width: 24, height: 24, fill: "none", stroke: "currentColor" }));
for (const a of "AB") { const t = S.rad(D.acq[a].look), e = [Math.sin(t), -Math.cos(t)], p = (r) => [75 + e[0] * r, 75 + e[1] * r], [x0, y0] = p(-66), [x1, y1] = p(-24), [hx, hy] = p(-32), q = [-e[1] * 5, e[0] * 5];
svg.append(S.el("line", { x1: x0, y1: y0, x2: x1, y2: y1, stroke: "#ffb021", "stroke-width": 2 }), S.el("path", { d: `M${hx + q[0]} ${hy + q[1]}L${x1} ${y1}L${hx - q[0]} ${hy - q[1]}`, fill: "none", stroke: "#ffb021", "stroke-width": 2 }), S.el("text", { x: p(-73)[0], y: p(-73)[1] + 5, "text-anchor": "middle", "font-size": 15, "font-weight": 600, fill: "#edf1f4", "font-family": "var(--display)", text: a })); }
const dl = S.el("dl"); for (const a of "AB") { const q = D.acq[a]; dl.append(S.el("dt", { text: a }), S.el("dd", { text: `Umbra (${q.satellite}), ${day(q.start)}: ${q.side}-looking, ${q.inc}° incidence, ${q.res}\u00a0m resolution, ${q.looks}\u00a0look${q.looks > 1 ? "s" : ""}, ${q.pol}` })); }
S.$("#tw-legend").append(S.el("div", { class: "tw-ab" }, svg, dl, S.el("p", { id: "tw-hint" })));
})();
const id = (k) => String(k).padStart(2, "0"), imgs = ["obsA", "synA", "obsB", "synB"];
const links = () => {
const t = T[s.sel - 1], gr = S.$("#tw-grid"), b = gr.getBoundingClientRect(), box = (n) => { const r = S.$("#tw-" + n).getBoundingClientRect(); return { l: r.left - b.left, r: r.right - b.left, c: r.top - b.top + r.height / 2, h: r.height }; }, svg = S.$("#tw-links"), A = box("obsA"), a = box("synA"), Bb = box("obsB"), kids = [];
if (!A.h) return;
const x0 = A.r + 5, x1 = a.l - 5, line = (y0, y1, c) => S.el("line", { x1: x0, x2: x1, y1: y0, y2: y1, class: c }), sp = A.h * 0.3, txt = (x, y, v) => S.el("text", { x, y, text: S.fmt(v, 2) }), mid = (x0 + x1) / 2;
kids.push(line(A.c + sp, Bb.c - sp, "opp"), line(Bb.c - sp, A.c + sp, "opp"), line(A.c, A.c, "same"), line(Bb.c, Bb.c, "same"));
const f = 0.24, X = S.lerp(x0, x1, f), Y0 = A.c + sp, Y1 = Bb.c - sp;
kids.push(txt(mid, A.c - 8, t.m[0]), txt(mid, Bb.c - 8, t.m[1]), txt(X + 3, S.lerp(Y0, Y1, f) + 5, t.s[0]), txt(X + 3, S.lerp(Y1, Y0, f) + 5, t.s[1]));
svg.replaceChildren(...kids);
};
const select = (k, scroll) => {
s.sel = k; const t = T[k - 1];
S.$("#tw-name").textContent = `twin_${id(k)}`;
for (const n of imgs) {
const e = S.$("#tw-" + n), empty = () => { if (s.sel === k) e.classList.add("old"); }; e.alt = `${NAME[n]}, tile twin_${id(k)}`;
S.renew(S.image(`twins/${n}/${id(k)}.avif`), empty).then((im) => { if (s.sel === k) { e.src = im.src; e.classList.remove("old"); } }, (x) => { console.error(x); empty(); });
}
S.$("#tw-r").innerHTML = `Same geometry: <b><i class="m">r</i> = ${S.fmt(t.m[0], 2)}</b> for\u00a0A, <b>${S.fmt(t.m[1], 2)}</b>\u00a0for\u00a0B. Opposite geometry: ${S.fmt(t.s[0], 2)} and\u00a0${S.fmt(t.s[1], 2)}.` + (t.partB ? ` Acquisition B covers ${(t.partB * 100).toFixed(1)}% of this tile.` : "");
links(); paint();
if (dlg.open) big();
};
const step = (n) => select(((s.sel - 1 + n + 60) % 60) + 1);
S.$("#tw-prev").onclick = () => step(-1); S.$("#tw-next").onclick = () => step(1);
const dlg = S.$("#tw-dlg"), bigEl = S.$("#tw-big");
let z = 1, gr = null;
const zoom = (v) => { z = S.clamp(v, 1, 4); gr.style.setProperty("--z", z); };
const big = () => {
const at = bigEl.contains(document.activeElement) && document.activeElement.getAttribute("aria-label");
const k = s.sel, t = T[k - 1], cap = { photo: "Orthophoto", obsA: "Umbra, acquisition A", synA: `SynSAR, geometry A: r\u00a0=\u00a0${S.fmt(t.m[0], 2)} with\u00a0A`, obsB: "Umbra, acquisition B", synB: `SynSAR, geometry B: r\u00a0=\u00a0${S.fmt(t.m[1], 2)} with\u00a0B` };
const fig = (n, o) => S.el("figure", { style: `order:var(--o${o},0)` }, S.el("div", { class: "im" }, S.el("img", { src: S.url(`twins/${n}/${id(k)}.avif`), alt: `${cap[n]}, tile twin_${id(k)}`, width: 512, height: 512 })), S.el("figcaption", { text: cap[n] }));
gr = S.el("div", { class: "gridb" }, fig("photo", 1), fig("obsA", 3), fig("synA", 4), S.el("div", { class: "facts3", style: "order:var(--o2,0)", html: `<p><b>Same geometry</b><br><i class="m">r</i> = ${S.fmt(t.m[0], 2)} for\u00a0A, ${S.fmt(t.m[1], 2)}\u00a0for\u00a0B</p><p><b>Opposite geometry</b><br><i class="m">r</i> = ${S.fmt(t.s[0], 2)} for\u00a0A, ${S.fmt(t.s[1], 2)}\u00a0for\u00a0B</p><p>Tile of 256 m. <span class="mouse">Point at an image to mark the place in all five; click to zoom. Keys: arrows for the next tile, + and − to zoom.</span><span class="finger">Touch an image to zoom in on that place in all five.</span></p>` }), fig("obsB", 5), fig("synB", 6));
zoom(z);
const aim = (e) => { const im = e.target.closest(".im"); if (!im) { gr.classList.remove("on"); return; } const r = im.getBoundingClientRect(); gr.classList.add("on"); gr.style.setProperty("--x", ((e.clientX - r.left) / r.width) * 100 + "%"); gr.style.setProperty("--y", ((e.clientY - r.top) / r.height) * 100 + "%"); };
gr.addEventListener("pointermove", aim); gr.addEventListener("pointerdown", aim);
gr.addEventListener("pointerleave", () => gr.classList.remove("on"));
gr.addEventListener("click", (e) => { if (e.target.closest(".im")) zoom(z === 4 ? 1 : z * 2); });
bigEl.replaceChildren(S.el("h3", {}, S.el("button", { type: "button", "aria-label": "Previous tile", onclick: () => step(-1), text: "←" }), `twin_${id(k)}`, S.el("button", { type: "button", "aria-label": "Next tile", onclick: () => step(1), text: "→" })), gr);
if (at) S.$$("button", bigEl).find((b) => b.getAttribute("aria-label") === at).focus({ preventScroll: true });
};
const open = () => { if (!dlg.showModal) return; z = 1; big(); dlg.showModal(); };
S.$("#tw-open").onclick = open; for (const n of imgs) S.$("#tw-" + n).onclick = open;
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
window.addEventListener("keydown", (e) => { if (!dlg.open) return; if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); if (e.key === "+" || e.key === "=") zoom(z * 2); if (e.key === "-") zoom(z / 2); });
const find = (x, y) => { for (const j of [1, 0]) for (let i = 0; i < 60; i++) { const [a, b, w] = P[i][j]; if (x >= a && x < a + w && y >= b && y < b + w) return [i + 1, j]; } return [0, 0]; };
const xy = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, dist = (x, y) => { const n = E(); return Math.abs((x - s.w[0] * W) * n[0] + (y - s.w[1] * W) * n[1]); };
let down = null, drag = false, chosen = false;
const beside = () => { const r = S.$("#tw-side").getBoundingClientRect(); return r.top < window.innerHeight * 0.7 && r.bottom > 80; };
cv.addEventListener("pointerdown", (e) => { if (e.button) return; stay(); const [x, y] = xy(e); down = [x, y]; drag = s.mode === "city" && dist(x, y) < 18; if (drag) cv.setPointerCapture(e.pointerId); });
cv.addEventListener("pointermove", (e) => {
const [x, y] = xy(e);
if (down && s.mode === "city" && !drag && Math.abs(x - down[0]) > 5) { drag = true; cv.setPointerCapture(e.pointerId); }
if (drag) { s.w = [S.clamp(x / W), S.clamp(y / W, 0, H / W)]; paint(); return; }
const [k, j] = find(x, y); cv.style.cursor = s.mode === "city" && dist(x, y) < 18 && k ? "ew-resize" : k ? "pointer" : "default";
if (k !== s.hover || j !== s.hj) { s.hover = k; s.hj = j; paint(); }
});
cv.addEventListener("pointerup", (e) => { const [x, y] = xy(e); chosen = false; if (down && !drag) { const [k] = find(x, y); if (k) { select(k); chosen = true; } } down = null; drag = false; });
cv.addEventListener("click", () => { if (chosen && !beside()) open(); chosen = false; });
cv.addEventListener("pointercancel", () => { down = null; drag = false; });
cv.addEventListener("pointerleave", () => { if (s.hover) { s.hover = 0; paint(); } });
cv.addEventListener("keydown", (e) => {
const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
if (e.key === "Enter") { e.preventDefault(); open(); return; }
if (!v) return; e.preventDefault(); stay();
if (e.shiftKey && s.mode === "city") { s.w = [S.clamp(s.w[0] + v[0] * 0.04), S.clamp(s.w[1] + v[1] * 0.04, 0, H / W)]; paint(); return; }
const o = P[s.sel - 1][0]; let best = 0, bd = 1e9;
P.forEach((q, i) => { const dx = q[0][0] - o[0], dy = q[0][1] - o[1], a = dx * v[0] + dy * v[1], b = Math.abs(dx * v[1] - dy * v[0]); if (a > 1 && a + b * 3 < bd) { bd = a + b * 3; best = i + 1; } });
if (best) { select(best); const y = cv.getBoundingClientRect().top + P[best - 1][0][1]; if (y < 80 || y > window.innerHeight - 120) window.scrollTo({ top: window.scrollY + y - window.innerHeight / 2, behavior: S.reduced() ? "instant" : "smooth" }); }
});
tools();
await Promise.all(["obsA", "synA"].map((n) => S.bitmap(`twins/${n}.webp`).then((im) => (sheet[n] = im))));
W = map.clientWidth; s.w = s.w || [0.56, 0.62]; relayout(false); select(14);
if (start === "city" && s.mode === "city") {
seen = new IntersectionObserver((es) => { clearTimeout(auto); if (es[es.length - 1].isIntersecting) auto = setTimeout(() => { stay(); setMode("pairs"); change("pairs"); }, 2600); }, { threshold: 0.28 });
seen.observe(map);
}
S.$("#tw-table").append(S.table(["Tile", "A, same", "B, same", "A, opposite", "B, opposite"], [["Mean of 60", ...D.mean.m.map((v) => S.fmt(v, 2)), ...D.mean.s.map((v) => S.fmt(v, 2))], ...T.map((t) => [`twin_${id(t.k)}`, S.fmt(t.m[0], 2), S.fmt(t.m[1], 2), S.fmt(t.s[0], 2), S.fmt(t.s[1], 2)])], "Correlation of every tile"));
cv.dataset.ready = map.dataset.ready = "1";
};
S.mods.results = () => {
const R = S.data.results, at = (q) => S.$(q);
if (!at("#reg-chart")) return;
at("#reg-leg").append(S.legend([["zero", "released weights"], ["real", "trained on real pairs"], ["syn", "trained on SynSAR only"]]));
S.rows(at("#reg-chart"), { title: "Share of control points matched within 10 pixels, five matchers", type: "dot", left: 190, endW: 112, rowH: 66, x: [0, 80], ticks: [0, 20, 40, 60, 80], unit: "%", rows: R.registration.map((r) => ({
label: r.name, marks: [{ v: [r.zero], kind: "zero", name: "Released weights" }, { v: r.real, kind: "real", name: "Real pairs only" }, { v: r.syn, kind: "syn", name: "SynSAR only", show: true }], end: ["+" + r.gain.toFixed(1), `${r.wins} of 6 scenes`] })) });
at("#reg-table").append(S.table(["Matcher", "Released weights", "Real pairs", "SynSAR", "Difference", "Scenes won"], R.registration.map((r) => [r.name, r.zero.toFixed(1), S.pm(r.real), S.pm(r.syn), "+" + r.gain.toFixed(1), `${r.wins} of 6`])));
const pair = [["syn", "trained on SynSAR"], ["real", "trained on real data"]], H = Object.fromEntries(R.height.map((h) => [h.name, h]));
at("#hgt-leg").append(S.legend(pair));
for (const [c, own, oth] of [["sn6", "SN6", "AMS"], ["ams", "AMS", "SN6"]]) S.rows(at("#hgt-" + c), { title: `Building height error, ${own} test set`, type: "bar", left: 168, rowH: 42, d: 2, x: [0, 10], ticks: [0, 5, 10], unit: " m", rows: [
{ label: "Real, other city", marks: [{ v: H[oth][c], kind: "real" }] }, { label: "SynSAR only", marks: [{ v: H.SynSAR[c], kind: "syn" }] }, { label: "SynSAR + adaptation", marks: [{ v: H["SynSAR + UDA"][c], kind: "syn" }] }, { label: "Real, same city", marks: [{ v: H[own][c], kind: "real" }] }] });
at("#hgt-table").append(S.table(["Training data", "Rotterdam (SN6), m", "Amsterdam (AMS), m"], [["SynSAR", "SynSAR"], ["SynSAR + adaptation", "SynSAR + UDA"], ["Real, SN6", "SN6"], ["Real, AMS", "AMS"]].map(([l, k]) => [l, S.pm(H[k].sn6, 2), S.pm(H[k].ams, 2)])));
const names = { SynSAR: "SynSAR only", "SynSAR + UDA": "SynSAR + adaptation", BRIGHT: "BRIGHT, pseudo labels", "OEM-SAR train": "OEM-SAR, pseudo labels", "OEM-SAR val": "OEM-SAR, human labels" };
at("#lc-leg").append(S.legend(pair));
for (const k of ["dino", "unet"]) S.rows(at("#lc-" + k), { title: "Land cover mIoU, " + (k === "dino" ? "DINOv3" : "U-Net"), type: "bar", left: 178, rowH: 42, x: [0, 45], ticks: [0, 20, 40], unit: "%", rows: R.landcover.map((r) => ({ label: names[r.name], marks: [{ v: r[k], kind: r.name.startsWith("SynSAR") ? "syn" : "real" }] })) });
at("#lc-table").append(S.table(["Training data", "DINOv3, mIoU (%)", "U-Net, mIoU (%)"], R.landcover.map((r) => [names[r.name], S.pm(r.dino), S.pm(r.unet)])));
const spec = { land: [[12, 40], [15, 20, 25, 30, 35, 40], "%", 1], reg: [[40, 80], [40, 50, 60, 70, 80], "%", 1], sn6: [[5.5, 10], [6, 7, 8, 9, 10], " m", 2], ams: [[5.5, 10], [6, 7, 8, 9, 10], " m", 2] }, L = R.limited, sr = [["Real data only", "real", "real"], ["Fine-tuned from SynSAR", "ft", "ft"], ["Mixed with SynSAR", "syn", "mix"]];
const lg = S.legend([...sr.map(([n, k]) => [k, n]), ["syn", "SynSAR only, no real data"]]); lg.lastChild.firstChild.classList.add("dash"); at("#lim-leg").append(lg);
for (const h of S.$$(".four .chart")) {
const q = h.dataset.c, s = spec[q], d = L[q], reg = q === "reg";
S.lines(h, { title: S.$("h4", h.parentElement).textContent + ", by amount of real supervision", x: reg ? ["1 scene", "4", "8"] : d.rows.map((r) => r.x), long: d.rows.map((r) => (reg ? r.x : r.x + " of the real training data")), series: sr.map(([name, kind, k]) => ({ name, kind, v: d.rows.map((r) => r[k]) })), y: s[0], ticks: s[1], unit: s[2], d: s[3], h: 250, ref: { v: d.none[0], name: d.none[0].toFixed(s[3]), side: true } });
}
const rows = [];
for (const [k, n, dd] of [["land", "Land cover, mIoU (%)", 1], ["reg", "Registration, within 10 px (%)", 1], ["sn6", "Height, Rotterdam (m)", 2], ["ams", "Height, Amsterdam (m)", 2]]) { rows.push([`${n}, none`, S.pm(L[k].none, dd), "", ""]); for (const r of L[k].rows) rows.push([`${n}, ${r.x.toLowerCase()}`, S.pm(r.real, dd), S.pm(r.ft, dd), S.pm(r.mix, dd)]); }
for (const r of rows) if (r[0].endsWith("none")) { r[3] = r[1]; r[1] = "no real data"; r[2] = "SynSAR only:"; }
at("#lim-table").append(S.table(["Task and real supervision", "Real only", "Fine-tuned", "Mixed"], rows));
};
S.mods.stack = () => {
const host = S.$("#stack"), pic = S.$("#st-pic"), svg = S.$("#st-svg"), say = S.$("#st-say"), M = S.data.stack;
if (!host) return;
const ly = S.$$(".ly", pic).reverse(), rows = S.$$("#st-list li"), items = S.$$("#st-list button"), grp = S.$$("#st-list .grp"), N = ly.length, R = 4, n = M.n;
S.$("#st-note").textContent = `World ${M.id}: ${M.pol}, ${M.inc.toFixed(1)}° incidence, ${M.res} m resolution, optical view from nadir, ${M.days} days apart. The point is placed with the correspondences stored in the dataset. Select a layer to see it in full.`;
const red = S.reduced();
let g = {}, p = red ? 1 : 0, aim = p, open = -1, hot = -1, at = M.start.slice(), to = null, flow = null, attr = null, held = false, seen = false;
const size = () => {
const wide = !S.narrow(959), W = pic.clientWidth, H = pic.clientHeight;
g = { wide, W, H, L: wide ? Math.min(392, W * 0.64) : Math.min(300, W * 0.66), k: 0.35, cx: W / 2, dz: wide ? 88 : 62, gap: wide ? 44 : 20 };
const half = g.L * Math.SQRT1_2 * g.k, tall = (N - 1) * g.dz + g.gap + 2 * half;
g.top = half + (wide ? 34 : 6);
if (!wide) { pic.style.height = Math.round(tall + 74) + "px"; g.H = tall + 74; }
for (const l of ly) l.style.width = l.style.height = g.L + "px";
place();
};
const y = (i) => i * g.dz + (i >= R ? g.gap : 0);
const mat = (i) => {
if (i === open) { const s = Math.min(g.W * 0.96, g.H * 0.8, 600) / g.L; return [s, 0, 0, s, g.cx - (s * g.L) / 2, (g.H - (g.wide ? 60 : 74)) / 2 - (s * g.L) / 2]; }
const e = S.ease(p), a = S.lerp(0.32, Math.PI / 4, e), mid = y(N - 1) / 2, cy = g.top + mid + (y(i) - mid) * S.lerp(0.1, 1, e), c = Math.cos(a), s = Math.sin(a);
return [c, g.k * s, -s, g.k * c, g.cx - ((c - s) * g.L) / 2, cy - (g.k * (s + c) * g.L) / 2];
};
const pt = (i, q) => { const m = mat(i), u = ((q[0] + 0.5) / n) * g.L, v = ((q[1] + 0.5) / n) * g.L; return [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]]; };
const back = (i, x, yy) => { const m = mat(i), d = m[0] * m[3] - m[1] * m[2], X = x - m[4], Y = yy - m[5]; return [((m[3] * X - m[2] * Y) / d / g.L) * n - 0.5, ((-m[1] * X + m[0] * Y) / d / g.L) * n - 0.5]; };
const look = () => {
to = null;
if (!flow) return;
const c = Math.floor(at[0] / 2), r = Math.floor(at[1] / 2), i = (r * flow.w + c) * 4, q = (flow.d[i] << 16) | (flow.d[i + 1] << 8) | flow.d[i + 2];
const cls = Math.round(attr[i] / 28), h = Math.pow(attr[i + 1] / 255, 2) * M.hmax;
if (q) to = [at[0] + ((q >> 12) - 2048) / 4, at[1] + ((q & 4095) - 2048) / 4];
const d = to && Math.hypot(to[0] - at[0], to[1] - at[1]) * M.spacing;
say.innerHTML = `${S.CLASS[cls]}, ${h.toFixed(1)} m above ground<br>` + (to ? (d > 1 ? `imaged <b>${d.toFixed(1)} m</b> away, toward the radar` : "imaged in place") : attr[i + 2] > 127 ? "<b>no valid match</b>: the radar does not see it" : "<b>no valid match</b>: not clearly one surface in the SAR pixel");
};
const place = () => {
ly.forEach((l, i) => { const m = mat(i); l.style.transform = `matrix(${m.map((v) => v.toFixed(4)).join(",")})`; l.classList.toggle("dim", (open >= 0 && open !== i) || (open < 0 && hot >= 0 && hot !== i)); l.style.zIndex = i === open ? 20 : N - i; });
svg.style.zIndex = 30; say.style.zIndex = 31;
items.forEach((b, i) => b.setAttribute("aria-pressed", i === open));
if (g.wide) {
const m0 = (i) => { const o = open; open = -1; const m = mat(i); open = o; return [m[0] * g.L + m[4], m[1] * g.L + m[5]]; };
const on = p > 0.86;
items.forEach((b, i) => { b.parentElement.style.top = m0(i)[1] - 13 + "px"; b.parentElement.style.opacity = on ? 1 : 0; });
grp.forEach((e, j) => { e.style.top = m0(j ? R : 0)[1] - (j ? 45 : 44) + "px"; e.style.paddingLeft = "16px"; e.style.opacity = on ? 1 : 0; });
} else for (const r of rows) r.style.top = r.style.opacity = "";
needle();
};
const needle = () => {
const kids = [], line = (a, b, o = {}) => kids.push(S.el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "#080a0e", "stroke-width": (o.w || 2) + 3, opacity: 0.55 }), S.el("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: o.c || "#fff", "stroke-width": o.w || 2 }));
const dot = (a, c, r = 4) => kids.push(S.el("circle", { cx: a[0], cy: a[1], r, fill: c, stroke: "#080a0e", "stroke-width": 1.5 })), ring = (a) => kids.push(S.el("circle", { cx: a[0], cy: a[1], r: 5, fill: "none", stroke: "#fff", "stroke-width": 1.6 }));
const A = "#ffb021", far = to && Math.hypot(to[0] - at[0], to[1] - at[1]) * M.spacing > 1;
if (g.wide && p > 0.86) ly.forEach((_, i) => { if (open >= 0 && open !== i) return; const o = open; open = -1; const m = mat(i); open = o; const x = m[0] * g.L + m[4], yy = m[1] * g.L + m[5], end = host.clientWidth * 0.58; kids.push(S.el("line", { x1: x + 5, x2: end, y1: yy, y2: yy, stroke: i === open || i === hot ? A : "rgba(224,234,244,.3)", "stroke-width": 1 })); });
if (p > 0.6 || open >= 0) {
if (open >= 0) {
const a = pt(open, at);
if (open < R) dot(a, "#fff", 6); else { ring(a); if (to) { const b = pt(open, to); if (far) line(a, b, { c: A, w: 2.5 }); dot(b, A, 6); } }
} else {
const q = ly.map((_, i) => pt(i, at));
line(q[0], q[R]);
for (let i = 0; i < R; i++) dot(q[i], "#fff");
ring(q[R]);
if (to) {
const b = ly.map((_, i) => pt(i, to));
if (far) line(q[R], b[R], { c: A, w: 3 });
line(b[R], b[N - 1], { c: A });
for (let i = R; i < N; i++) dot(b[i], A);
if (far) { const d = Math.hypot(to[0] - at[0], to[1] - at[1]) * M.spacing, l = b[R][0] < q[R][0]; kids.push(S.el("text", { x: b[R][0] + (l ? -11 : 11), y: b[R][1] + 4, "text-anchor": l ? "end" : "start", text: d.toFixed(1) + " m" })); }
}
}
}
svg.replaceChildren(...kids);
};
const inverse = (q) => {
let b = -1, bd = 9;
for (let r = 0, i = 0; r < flow.w; r++) for (let c = 0; c < flow.w; c++, i += 4) {
const v = (flow.d[i] << 16) | (flow.d[i + 1] << 8) | flow.d[i + 2]; if (!v) continue;
const dx = 2 * c + ((v >> 12) - 2048) / 4 - q[0], dy = 2 * r + ((v & 4095) - 2048) / 4 - q[1], d = dx * dx + dy * dy;
if (d < bd) { bd = d; b = i; }
}
return b < 0 ? null : [((b / 4) % flow.w) * 2, Math.floor(b / 4 / flow.w) * 2];
};
const under = (x, yy) => { for (const i of open >= 0 ? [open] : ly.keys()) { const q = back(i, x, yy); if (q[0] >= 0 && q[1] >= 0 && q[0] < n && q[1] < n) return [i, q]; } return null; };
const move = (e) => {
if (!flow || p < 0.9) return;
const r = pic.getBoundingClientRect(), h = under(e.clientX - r.left, e.clientY - r.top);
if (!h) return null;
held = true;
const [i, q] = h, a = i < R ? q : inverse(q);
if (a) { at = a; look(); needle(); } else { say.innerHTML = "this SAR pixel has <b>no valid match</b>"; }
return i;
};
const show = (i) => { open = open === i ? -1 : i; hot = -1; pic.classList.add("move"); place(); clearTimeout(show.t); show.t = setTimeout(() => pic.classList.remove("move"), 800); };
pic.addEventListener("pointermove", move);
pic.addEventListener("click", (e) => { const r = pic.getBoundingClientRect(), h = under(e.clientX - r.left, e.clientY - r.top); move(e); if (open >= 0) { if (!h) show(open); } else if (h && !S.touch()) show(h[0]); });
items.forEach((b, i) => {
b.addEventListener("click", () => show(i));
b.addEventListener("pointerenter", (e) => { if (e.pointerType !== "touch" && open < 0) { hot = i; place(); } });
b.addEventListener("pointerleave", () => { if (hot === i) { hot = -1; place(); } });
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open >= 0 && !S.$("dialog[open]")) show(open); });
pic.addEventListener("keydown", (e) => {
const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!v || !flow) return;
e.preventDefault(); const k = e.shiftKey ? 24 : 6; at = [S.clamp(at[0] + v[0] * k, 0, n - 1), S.clamp(at[1] + v[1] * k, 0, n - 1)]; look(); needle();
});
const step = (_, dt) => { const d = aim - p; if (Math.abs(d) < 0.002) { p = aim; place(); return false; } p += d * (1 - Math.exp(-dt * 6)); place(); };
const scroll = () => {
if (!seen || red) return;
const r = host.getBoundingClientRect(), H = window.innerHeight; aim = Math.max(aim, S.clamp((H * 0.92 - r.top) / (H * 0.62)));
if (aim > 0.93) aim = 1;
if (Math.abs(aim - p) > 0.002 && !S.loop.has(step)) S.loop.add(step);
};
window.addEventListener("scroll", scroll, { passive: true });
new ResizeObserver(() => requestAnimationFrame(size)).observe(pic);
size();
S.near(host, async () => {
seen = true; scroll();
const [f, a] = await Promise.all([S.raster("stack/flow.webp"), S.raster("stack/attr.webp")]);
flow = { d: S.pixels(f), w: S.wide(f) }; attr = S.pixels(a);
look(); needle(); host.dataset.ready = "1";
}, "900px");
};
S.mods.get = () => {
const box = S.$("#get-rows"), C = S.data.card, F = C.folders;
if (!box) return;
const it = [
["small", "Small worlds", `${C.glance.Worlds[0]} worlds of 154 m, all layers`],
["large", "Large worlds", `${C.glance.Worlds[1]} worlds of 512 m, all layers`],
["second_observations", "Second observations", `${S.fmt(C.second)} small worlds under another acquisition`],
["levels/small", "Simulation levels, small", `six lower levels of ${S.fmt(C.splits.training_small)} training worlds`],
["levels/large", "Simulation levels, large", `six lower levels of ${C.splits.training_large} training worlds`],
["twins", "Digital twins", "60 Amsterdam tiles, two renderings each"],
];
const sets = { reg: ["large"], dense: ["small"], levels: ["small", "large", "levels/small", "levels/large"], twins: ["twins"], all: it.map((i) => i[0]) };
const rows = it.map(([k, name, what]) => {
const f = F[k], inp = S.el("input", { type: "checkbox", id: "get-" + k.replace("/", "-") });
const row = S.el("label", { class: "get-row", for: inp.id }, inp, S.el("div", {}, S.el("b", { text: name }), S.el("span", { text: what })), S.el("div", { class: "sh", "aria-hidden": "true" }, Array.from({ length: f.shards }, (_, i) => S.el("i", { style: `transition-delay:${i * 14}ms` }))), S.el("em", { text: f.gb.toFixed(1) + " GB" }));
inp.addEventListener("change", () => { mark(null); draw(); });
box.append(row);
return { k, inp, row, f };
});
const total = S.$("#get-total"), what = S.$("#get-what"), cmd = S.$("#get-cmd"), mark = S.group("#get-pre", (v) => { for (const r of rows) r.inp.checked = sets[v].includes(r.k); draw(); });
const any = "/\u002a";
let shown = 0, goal = 0;
const roll = (_, dt) => { const d = goal - shown; if (Math.abs(d) < 0.04) { shown = goal; total.textContent = shown.toFixed(1) + " GB"; return false; } shown += d * (1 - Math.exp(-dt * 11)); total.textContent = shown.toFixed(1) + " GB"; };
const draw = () => {
const on = rows.filter((r) => r.inp.checked), b = on.reduce((a, r) => a + r.f.bytes, C.meta), sh = on.reduce((a, r) => a + r.f.shards, 0), all = on.length === rows.length;
for (const r of rows) r.row.classList.toggle("on", r.inp.checked);
goal = Math.round(b / 1e8) / 10;
if (S.reduced() || !box.dataset.ready) { shown = goal; total.textContent = goal.toFixed(1) + " GB"; } else S.loop.add(roll);
what.textContent = `${sh} shard${sh === 1 ? "" : "s"}, with the metadata tables`;
const inc = all ? [`--exclude "preview${any}"`] : [...on.map((r) => `--include "${r.k}${any}"`), `--include "metadata${any}"`, '--include "SHA256SUMS"'];
cmd.textContent = `pip install -U huggingface_hub\nhf download ${S.data.repo} --repo-type dataset \\\n  ${inc.join(" \\\n  ")} \\\n  --local-dir SynSAR`;
box.dataset.ready = "1";
};
for (const r of rows) r.inp.checked = sets.reg.includes(r.k);
draw();
S.$("#get-copy").addEventListener("click", (e) => S.copy(cmd.textContent, e.currentTarget));
};
S.mods.copy = () => { for (const b of S.$$("[data-copy]")) b.addEventListener("click", () => S.copy(S.$("pre", b.parentElement).textContent.trim() + "\n", b)); };
S.mods.tabs = () => {
for (const bar of S.$$('[role="tablist"]')) {
const t = S.$$('[role="tab"]', bar), pick = (b, focus) => { for (const o of t) { const on = o === b; o.setAttribute("aria-selected", on); o.tabIndex = on ? 0 : -1; S.$("#" + o.getAttribute("aria-controls")).hidden = !on; } if (focus) b.focus(); };
for (const b of t) b.addEventListener("click", () => pick(b));
bar.addEventListener("keydown", (e) => { const i = t.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && i >= 0) { e.preventDefault(); pick(t[(i + d + t.length) % t.length], true); } });
}
};
S.mods.mark = () => {
const m = S.$("#mark"), foot = S.$("#foot"), w = S.data.wordmark, b = w.box;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b[0]} ${b[1]} ${b[2] - b[0]} ${b[3] - b[1]}" preserveAspectRatio="none"><path d="${w.d}"/></svg>`, url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
m.style.maskImage = url; m.style.webkitMaskImage = url; m.style.aspectRatio = `${b[2] - b[0]}/${b[3] - b[1]}`;
S.near(foot, () => { S.$(".s", m).style.backgroundImage = `url("${S.url("atlas/sar.webp")}")`; S.$(".o", m).style.backgroundImage = `url("${S.url("atlas/opt.webp")}")`; }, "900px");
let f = 0.42, aim = 0.42, held = false;
const run = (_, dt) => { const d = aim - f; if (Math.abs(d) < 0.0005) { f = aim; m.style.setProperty("--f", f * 100 + "%"); return false; } f += d * (1 - Math.exp(-dt * 7)); m.style.setProperty("--f", f * 100 + "%"); };
const go = () => { if (S.reduced()) { f = aim; m.style.setProperty("--f", f * 100 + "%"); } else S.loop.add(run); };
foot.addEventListener("pointermove", (e) => { const r = m.getBoundingClientRect(); held = true; aim = S.clamp((e.clientX - r.left) / r.width); go(); });
foot.addEventListener("pointerleave", () => { held = false; });
window.addEventListener("scroll", () => { if (held || S.reduced()) return; const r = m.getBoundingClientRect(); if (r.top > window.innerHeight || r.bottom < 0) return; aim = S.clamp(0.08 + (1 - r.top / window.innerHeight) * 0.95); go(); }, { passive: true });
};
S.word = (L, more = "") => { const w = S.data.wordmark, b = w.box; return S.el("svg", { class: "wm" + more, "aria-hidden": "true", viewBox: b[0] + " " + b[1] + " " + (b[2] - b[0]) + " " + (b[3] - b[1]), style: "left:" + L.edge + "px;top:" + (L.wmTop + L.cap + (b[1] * L.wmW) / (b[2] - b[0])) + "px;width:" + L.wmW + "px" }, S.el("path", { d: w.d })); };
S.static = (L) => {
document.documentElement.classList.add("no-gl");
const p = S.$("#poster");
p.src = S.url("stage.webp"); p.hidden = false; S.$("#stage-gl").hidden = true; S.$("#gate").hidden = S.$("#motion").hidden = true; S.$("#stage").style.setProperty("--gh", "0px");
p.after(S.word(L));
};
S.run = (name, ...a) => { try { const r = S.mods[name] && S.mods[name](...a); if (r && r.catch) r.catch((e) => console.error(name, e)); } catch (e) { console.error(name, e); } };
(() => {
const bar = S.$("#bar"), hero = S.$("#top"), secs = S.$$("main .day, main .night");
const theme = () => {
const over = window.scrollY < (S.narrow(760) ? window.innerHeight * 0.45 : hero.offsetHeight - window.innerHeight * 0.2);
const y = 40;
let t = "night";
for (const s of secs) { const r = s.getBoundingClientRect(); if (r.top <= y && r.bottom > y) t = s.classList.contains("day") ? "day" : "night"; }
bar.className = "bar " + (over ? "over" : "solid " + t);
};
let trip = 0;
const arrive = (t, off) => {
const id = ++trip, stop = () => { if (trip === id) trip++; };
let last = -1, still = 0;
const step = () => {
if (trip !== id) return;
still = window.scrollY === last ? still + 1 : 0; last = window.scrollY;
if (still < 15) { requestAnimationFrame(step); return; }
const d = t.getBoundingClientRect().top - off;
if (Math.abs(d) > 2) window.scrollTo({ top: last + d, behavior: "instant" });
};
for (const k of ["wheel", "touchstart", "pointerdown", "keydown"]) window.addEventListener(k, stop, { once: true, passive: true });
requestAnimationFrame(step);
};
document.addEventListener("click", (e) => {
const a = e.target.closest('a[href^="#"]'), t = a && document.getElementById(a.getAttribute("href").slice(1));
if (!t || S.reduced() || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
e.preventDefault(); history.pushState(history.state, "", a.getAttribute("href"));
const H = window.innerHeight, off = t.id === "top" ? 0 : 64, y = Math.max(0, t.getBoundingClientRect().top + window.scrollY - off), d = y - window.scrollY;
if (Math.abs(d) > 2 * H) window.scrollTo({ top: y - Math.sign(d) * H * 0.6, behavior: "instant" });
window.scrollTo({ top: y, behavior: "smooth" }); arrive(t, off);
if (!t.hasAttribute("tabindex")) t.tabIndex = -1;
t.focus({ preventScroll: true });
});
S.theme = theme;
theme();
window.addEventListener("scroll", theme, { passive: true });
window.addEventListener("resize", theme);
S.run("hero");
for (const m of Object.keys(S.mods)) if (m !== "hero") S.run(m);
S.lost.place(arrive);
})();
