const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
let en = (new URLSearchParams(location.search).get('lang') || localStorage.getItem('lang')) === 'en';
const T = $$('[data-en]'); T.forEach(x => { x.dataset.es = x.textContent; });
function idioma() {
  T.forEach(x => { x.textContent = en ? x.dataset.en : x.dataset.es; }); document.documentElement.lang = en ? 'en' : 'es'; const b = $('#idioma'); b.textContent = en ? 'ES' : 'EN'; b.setAttribute('aria-label', en ? 'Cambiar a español' : 'Switch to English');
  const h = $('.txt h1'), t = h.textContent; h.setAttribute('aria-label', t); h.innerHTML = t.split(' ').map((p, i) => `<span class="pal" aria-hidden="true" style="--n:${i}">${p}</span>`).join(' ');
}
idioma(); $('#idioma').onclick = () => { en = !en; localStorage.setItem('lang', en ? 'en' : 'es'); idioma(); };
if (quieto) $('#cine').pause();
const io = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.classList.add('v'); io.unobserve(e.target); } }), { threshold: .15 });
$$('.real h2,.dos>div,.fallos h2,.fallos p,.fs div,.fin div').forEach((x, i) => { x.classList.add('rev'); x.style.transitionDelay = (i % 3) * 70 + 'ms'; io.observe(x); });
const v = $('.fin video'); new IntersectionObserver(e => { if (quieto) return; if (e[0].isIntersecting) { if (!v.src) v.src = v.dataset.src; v.play().catch(() => {}); } else v.pause(); }, { rootMargin: '200px' }).observe(v);
if (!quieto && matchMedia('(hover:hover)').matches) $$('.iman').forEach(b => { b.onpointermove = e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .16}px,${(e.clientY - r.top - r.height / 2) * .28}px)`; }; b.onpointerleave = () => { b.style.transform = ''; }; });
let exp, P = $$('#pasos li'), C = $('#cuento');
const mueve = () => {
  const y = scrollY, h = innerHeight; $('.top').classList.toggle('baja', y > 40);
  if (!quieto) { $('#cine').style.transform = `translateY(${y * .22}px)`; const r = $('.pant').getBoundingClientRect(); $('.pant').style.setProperty('--g', Math.min(1, Math.max(0, (h * 1.02 - r.top) / (h * .72))).toFixed(3)); const f = $('.fin').getBoundingClientRect(); if (f.top < h) v.style.transform = `translateY(${f.top * -.07}px)`; }
  const c = C.getBoundingClientRect(), p = Math.min(1, Math.max(0, -c.top / (c.height - h))), n = Math.min(5, Math.floor(p * 6));
  P.forEach((li, i) => { li.classList.toggle('on', i === n); li.classList.toggle('ya', i < n); }); exp?.progreso(Math.min(6, p * 6 + Math.min(.55, p * 9)));
};
addEventListener('scroll', mueve, { passive: true }); addEventListener('resize', mueve); mueve();
new IntersectionObserver(async (e, o) => { if (!e[0].isIntersecting) return; o.disconnect(); try { await document.fonts.load('700 62px Bricolage'); exp = (await import('./expediente3d.js')).crearExpediente($('#c3d'), { fijo: quieto }); mueve(); } catch { $('.tres').style.display = 'none'; } }, { rootMargin: '900px' }).observe(C);
document.documentElement.dataset.listo = '1';
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
