// OCR real con Tesseract, ejecutado dentro del navegador. La imagen no sale del equipo.
import { norm, letraDoc, nieValido, fechaISO } from './comun.js';
const base = new URL('../vendor/tess/', import.meta.url).href;
let motor;
export const EJEMPLOS = [
  { nombre: 'KARIM', apellidos: 'HADDAD NAVARRO', cuerpo: 'Y4821937', nac: 'ARGELIA', nacim: '14/09/1991', cad: '30/11/2029', dir: 'CALLE ROBLE 22', cp: '28025', ciudad: 'MADRID', prov: 'MADRID', lugar: 'ORAN', pas: 'DEMO8841', av: 7 },
  { nombre: 'MARIA', apellidos: 'GARCIA SOTO', cuerpo: 'X1234567', nac: 'COLOMBIA', nacim: '12/05/1995', cad: '18/06/2030', dir: 'CALLE NUEVA 45', cp: '28019', ciudad: 'MADRID', prov: 'MADRID', lugar: 'MEDELLIN', pas: 'DEMO4410', av: 0 }
];
export async function dibujar(e) {
  const c = document.createElement('canvas'); c.width = 1240; c.height = 800; const x = c.getContext('2d');
  x.fillStyle = '#f6faff'; x.fillRect(0, 0, 1240, 800); x.fillStyle = '#dcebff'; x.fillRect(0, 0, 1240, 92); x.fillStyle = '#0a2458'; x.font = '700 36px Arial'; x.fillText('FICHA DE EJEMPLO, DATOS INVENTADOS', 40, 60);
  await new Promise(r => { const i = new Image(); i.onload = () => { { const k = Math.max(250 / i.width, 300 / i.height); x.save(); x.beginPath(); x.rect(40, 130, 250, 300); x.clip(); x.drawImage(i, 165 - i.width * k / 2, 130, i.width * k, i.height * k); x.restore(); }; r(); }; i.onerror = r; i.src = new URL(`../img/av/${e.av}.jpg`, import.meta.url); });
  const F = [['NOMBRE', e.nombre], ['APELLIDOS', e.apellidos], ['NIE', e.cuerpo + letraDoc(e.cuerpo)], ['NACIONALIDAD', e.nac], ['NACIMIENTO', e.nacim], ['CADUCIDAD', e.cad], ['LUGAR', e.lugar], ['PASAPORTE', e.pas], ['DIRECCION', e.dir], ['CP', e.cp], ['CIUDAD', e.ciudad], ['PROVINCIA', e.prov]];
  F.forEach(([k, v], i) => { x.fillStyle = '#26344f'; x.font = '30px Arial'; x.fillText(k + ':', 350, 160 + i * 52); x.fillStyle = '#000'; x.font = '700 32px Arial'; x.fillText(v, 640, 160 + i * 52); });
  return c.toDataURL('image/png');
}
function carga() { return window.Tesseract ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = base + 'tesseract.min.js'; s.onload = ok; s.onerror = () => ko(new Error('ocr')); document.head.append(s); }); }
export async function leer(img, avance = () => {}) {
  await carga(); leer.av = avance;
  motor ??= window.Tesseract.createWorker('spa', 1, { workerPath: base + 'worker.min.js', corePath: base.replace(/\/$/, ''), langPath: base.replace(/\/$/, ''), workerBlobURL: false, logger: m => leer.av(m.status === 'recognizing text' ? .3 + m.progress * .7 : .15) }).catch(e => { motor = null; throw e; });
  const { data } = await (await motor).recognize(img, {}, { text: true, blocks: true });
  return { texto: data.text, confianza: Math.round(data.confidence), ...conDudas(extraer(data.text), data) };
}
// Un campo es dudoso si está vacío, si el NIE no cuadra o si alguna de sus palabras se leyó con poca seguridad.
const OPC = ['provincia', 'lugarNac', 'pasaporte'];
function conDudas(datos, data) {
  const W = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words))).map(w => [norm(w.text).replace(/[^A-Z0-9]/g, ''), w.confidence]), dudas = [];
  for (const [k, v] of Object.entries(datos)) { if (!v) { if (!OPC.includes(k)) dudas.push(k); continue; } if (k === 'nie' && !nieValido(v)) { dudas.push(k); continue; }
    const ps = /^\d{4}-/.test(v) ? [v.split('-').reverse().join('')] : norm(v).split(/[^A-Z0-9]+/).filter(Boolean); if (ps.some(p => { const c = W.filter(w => w[0] === p).map(w => w[1]); return c.length && Math.max(...c) < 78; })) dudas.push(k); }
  return { datos, dudas };
}
export function extraer(t) {
  const L = t.split(/\n/).map(norm).filter(Boolean);
  const v = re => { for (const l of L) { const m = l.match(re); if (m) return m[1].replace(/^[\s:.\-]+/, '').trim(); } return ''; };
  const tit = s => s.toLowerCase().replace(/(^|\s)\S/g, a => a.toUpperCase());
  let nie = '';
  for (const m of norm(t).replace(/[ .\-]/g, '').matchAll(/[XYZ\d][\dOISB]{7}[A-Z]/g)) { const a = m[0], k = a[0] + a.slice(1, 8).replace(/O/g, 0).replace(/I/g, 1).replace(/S/g, 5).replace(/B/g, 8) + a[8]; if (nieValido(k)) { nie = k; break; } nie ||= k; }
  return { nombre: tit(v(/(?:^|[^A-Z])NOMBRE\W+(.+)/)), apellidos: tit(v(/(?:^|[^A-Z])APELLIDOS?\W+(.+)/)), nie, nacionalidad: tit(v(/(?:^|[^A-Z])NACIONALIDAD\W+(.+)/)), nacimiento: fechaISO(v(/(?:^|[^A-Z])(?:FECHA DE )?NACIMIENTO\W+(.+)/)), caducidad: fechaISO(v(/(?:^|[^A-Z])(?:CADUCIDAD|VALIDO HASTA)\W+(.+)/)), lugarNac: tit(v(/(?:^|[^A-Z])LUGAR\W+(.+)/)), pasaporte: v(/(?:^|[^A-Z])PASAPORTE\W+(.+)/).replace(/\s/g, ''), direccion: tit(v(/(?:^|[^A-Z])DIRECCION\W+(.+)/)), cp: (v(/(?:^|[^A-Z])C\.?P\.?\W+(.+)/).match(/\d{5}/) || [''])[0], ciudad: tit(v(/(?:^|[^A-Z])CIUDAD\W+(.+)/)), provincia: tit(v(/(?:^|[^A-Z])PROVINCIA\W+(.+)/)) };
}
