// Utilidades compartidas por la aplicación y el portal de pruebas.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
export const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

const LETRAS = 'TRWAGMYFPDXBNJZSQVHLCKE';
export const letraDoc = cuerpo => {
  const m = /^([XYZ]?)(\d{7,8})$/.exec(cuerpo);
  if (!m || m[1].length + m[2].length !== 8) return '';
  return LETRAS[Number((m[1] ? 'XYZ'.indexOf(m[1]) : '') + m[2]) % 23];
};
export const nieValido = v => /^[XYZ\d]\d{7}[A-Z]$/.test(v || '') && letraDoc(v.slice(0, 8)) === v[8];

// NAF: provincia (2) + número (8) + control (2, módulo 97)
export const controlNaf = (prov, num) => {
  const n = Number(num);
  const base = n < 1e7 ? BigInt(n) + BigInt(prov) * 10000000n : BigInt(String(prov) + String(num).padStart(8, '0'));
  return String(base % 97n).padStart(2, '0');
};
export const nafValido = v => /^\d{12}$/.test(v || '') && controlNaf(v.slice(0, 2), v.slice(2, 10)) === v.slice(10);
export const nafFicticio = doc => {
  let h = 7; for (const c of doc) h = (h * 31 + c.charCodeAt(0)) % 89999999;
  const num = String(10000000 + (h % 89999999)).slice(0, 8);
  return '28' + num + controlNaf('28', num);
};
export const verNaf = v => v ? `${v.slice(0, 2)}/${v.slice(2, 10)}/${v.slice(10)}` : '';

export const fechaES = iso => /^\d{4}-\d\d-\d\d/.test(iso || '') ? iso.slice(0, 10).split('-').reverse().join('/') : '';
export const fechaISO = es => { const m = /(\d{2})[\/.\- ](\d{2})[\/.\- ](\d{4})/.exec(es || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : ''; };
export const isoDia = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// PDF real con pdf-lib. Todo lleva marca de agua: son documentos de prueba.
const limpia = s => String(s ?? '').replace(/[^\x20-\x7E\u00A1-\u00FF€–—•]/g, ' ');
export async function crearPdf({ titulo, sub = '', filas = [], texto = [], ref = '' }) {
  const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
  const pdf = await PDFDocument.create();
  const R = await pdf.embedFont(StandardFonts.Helvetica), B = await pdf.embedFont(StandardFonts.HelveticaBold);
  pdf.setTitle(limpia(titulo)); pdf.setCreator('ETT Admin Pro (demo)');
  const azul = rgb(.106, .384, .96), tinta = rgb(.05, .12, .26), gris = rgb(.36, .43, .55);
  let pg, y;
  const nueva = () => {
    pg = pdf.addPage([595, 842]);
    pg.drawText('DEMO  SIN VALIDEZ', { x: 105, y: 250, size: 50, font: B, color: rgb(.88, .92, .98), rotate: degrees(48) });
    pg.drawRectangle({ x: 0, y: 830, width: 595, height: 12, color: azul });
    pg.drawText('Documento de prueba con datos inventados. No tiene validez legal ni administrativa.', { x: 50, y: 30, size: 8, font: R, color: gris });
    y = 780;
  };
  const partir = (t, f, s, w) => {
    const out = []; let l = '';
    for (const p of limpia(t).split(' ')) { const n = l ? l + ' ' + p : p; if (f.widthOfTextAtSize(n, s) > w && l) { out.push(l); l = p; } else l = n; }
    out.push(l); return out;
  };
  nueva();
  for (const l of partir(titulo, B, 21, 490)) { pg.drawText(l, { x: 50, y, size: 21, font: B, color: tinta }); y -= 26; }
  if (sub) for (const l of partir(sub, R, 11, 490)) { pg.drawText(l, { x: 50, y, size: 11, font: R, color: gris }); y -= 16; }
  if (ref) { pg.drawText(limpia('Referencia  ' + ref), { x: 50, y: y - 4, size: 10, font: B, color: azul }); y -= 20; }
  y -= 14;
  for (const [k, v] of filas) {
    const ls = partir(v || '-', B, 11, 310);
    if (y - ls.length * 15 < 70) nueva();
    pg.drawText(limpia(k), { x: 50, y, size: 10, font: R, color: gris });
    for (const l of ls) { pg.drawText(l, { x: 215, y, size: 11, font: B, color: tinta }); y -= 15; }
    pg.drawLine({ start: { x: 50, y: y + 2 }, end: { x: 545, y: y + 2 }, thickness: .6, color: rgb(.86, .9, .96) }); y -= 14;
  }
  y -= 8;
  for (const t of texto) { for (const l of partir(t, R, 10.5, 490)) { if (y < 70) nueva(); pg.drawText(l, { x: 50, y, size: 10.5, font: R, color: tinta }); y -= 15; } y -= 8; }
  return pdf.save();
}
export async function unirPdf(lista) {
  const { PDFDocument } = window.PDFLib; const out = await PDFDocument.create();
  for (const b of lista) { const src = await PDFDocument.load(b); (await out.copyPages(src, src.getPageIndices())).forEach(p => out.addPage(p)); }
  return { bytes: await out.save(), paginas: out.getPageCount() };
}
