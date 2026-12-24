// Robot de formularios: abre otra web, escribe campo a campo, envía, lee la respuesta y descarga los PDF.
import { sleep } from './comun.js';
export async function robot(ui, { tarea, datos, escenario, velocidad = 1, titulo }) {
  const { marco, cursor, paso, url } = ui; const ms = t => sleep(matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : t / velocidad);
  const dir = `../portal/index.html?t=${tarea}&e=${escenario}&v=${velocidad}`; url.textContent = titulo;
  await new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('El portal no responde')), 20000); marco.onload = () => { clearTimeout(t); ok(); }; marco.src = dir + '&n=' + Date.now(); });
  const D = marco.contentDocument, W = marco.contentWindow;
  for (let i = 0; i < 300 && !D.documentElement.dataset.listo; i++) await sleep(25);
  if (!D.documentElement.dataset.listo) throw new Error('El portal no responde');
  const ir = async el => { el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); cursor.style.transform = `translate(${marco.offsetLeft + r.left + Math.min(r.width * .5, 110)}px,${marco.offsetTop + r.top + r.height * .6}px)`; await ms(170); };
  for (const [id, v] of Object.entries(datos)) {
    const el = D.getElementById(id); if (!el) throw new Error('Campo no encontrado: ' + id);
    await ir(el); el.focus({ preventScroll: true });
    if (el.tagName === 'SELECT') el.value = v;
    else { const s = String(v ?? ''), n = Math.max(1, Math.ceil(s.length / 9)); for (let i = 0; i < s.length; i += n) { el.value = s.slice(0, i + n); el.dispatchEvent(new W.Event('input', { bubbles: true })); await ms(16); } }
    el.dispatchEvent(new W.Event('change', { bubbles: true }));
    if (el.value !== String(v ?? '')) throw new Error('El campo no aceptó el valor: ' + id);
  }
  const b = D.getElementById('enviar'); await ir(b); cursor.classList.add('clic'); b.click(); await ms(180); cursor.classList.remove('clic');
  let res; for (let i = 0; i < 600; i++) { res = D.querySelector('[data-resultado]'); if (res) break; await sleep(25); }
  if (!res) throw new Error('Sin respuesta del portal');
  res.scrollIntoView({ block: 'center' });
  const info = JSON.parse(res.dataset.json); if (res.dataset.resultado === 'error') { await ms(700); return { ok: false, ...info, pdfs: [] }; }
  const pdfs = [];
  for (const a of res.querySelectorAll('[data-pdf]')) { await ir(a); const bytes = new Uint8Array(await (await fetch(a.href)).arrayBuffer()); if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-') throw new Error('La descarga no es un PDF'); pdfs.push({ tipo: a.dataset.pdf, nombre: a.download, bytes }); }
  await ms(500); return { ok: true, ...info, pdfs };
}
