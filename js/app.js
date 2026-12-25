import { esc, sleep, uid, nieValido, letraDoc, nafValido, verNaf, fechaES, isoDia, norm, crearPdf, unirPdf } from './comun.js';
import { st, iniciar, guardar, poner, semilla, archivo, nuevaAsig } from './datos.js';
import { EJEMPLOS, dibujar, leer } from './ocr.js';
import { robot } from './robot.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
let en = (new URLSearchParams(location.search).get('lang') || localStorage.getItem('lang')) === 'en';
const L = (es, eng) => en ? eng : es;
const ico = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="../img/icons.svg#${n}"/></svg>`;
const btn = (act, txt, ic = '', cl = '', data = '') => `<button type="button" class="b ${cl}" data-act="${act}" ${data}>${ic ? ico(ic) : ''}<span>${txt}</span></button>`;
const nom = e => `${e.nombre} ${e.apellidos}`;
const emp = id => st.empleados.find(e => e.id === id);
const asg = (e, id) => e.asignaciones.find(a => a.id === id) || e.asignaciones.at(-1);
const todas = () => st.empleados.flatMap(e => e.asignaciones.map(a => ({ e, a })));
const docsDe = (e, a) => st.docs.filter(d => d.emp === e.id && (!a || d.asg === a.id));
const hora = t => new Intl.DateTimeFormat(en ? 'en-GB' : 'es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(t);

const EST = {
  pendiente: ['gris', 'Sin iniciar', 'Not started'], hecho: ['ok', 'Hecho', 'Done'], preparada: ['azul', 'Preparada', 'Prepared'],
  enviada: ['azul', 'Enviada, espera FRA', 'Sent, waiting for FRA'], dudosa: ['aviso', 'Envío sin confirmar', 'Unconfirmed send'], confirmada: ['ok', 'Confirmada', 'Confirmed'], rechazada: ['mal', 'Rechazada', 'Rejected'], error: ['mal', 'Error', 'Error'],
  presentada: ['azul', 'Presentada', 'Submitted'], tramite: ['aviso', 'Pendiente de resolución', 'Pending decision'], emitida: ['ok', 'A1 emitido', 'A1 issued'], ta300: ['aviso', 'TA.300 preparado', 'TA.300 prepared'], ficha: ['azul', 'Datos preparados', 'Data prepared']
};
const pil = k => { const x = EST[k] || EST.pendiente; return `<span class="pil ${x[0]}">${L(x[1], x[2])}</span>`; };
const completa = a => a.paquete;
const estadoEmp = e => { const a = e.asignaciones.at(-1); if (!a) return 'pendiente'; if ([a.alta.estado, a.a1.estado].some(x => x === 'rechazada' || x === 'error')) return 'rechazada'; return a.paquete ? 'hecho' : 'curso'; };
const pilEmp = e => { const k = estadoEmp(e); return k === 'curso' ? `<span class="pil aviso">${L('En curso', 'In progress')}</span>` : k === 'rechazada' ? `<span class="pil mal">${L('Revisar', 'Needs review')}</span>` : k === 'hecho' ? `<span class="pil ok">${L('Completo', 'Complete')}</span>` : pil(k); };

async function log(cod, es, eng, tipo = 'info') { st.log.unshift({ t: Date.now(), cod, es, en: eng, tipo }); st.log.length = Math.min(st.log.length, 300); await guardar(); }
function aviso(t, tipo = 'ok') { const d = document.createElement('div'); d.className = 'av ' + tipo; d.innerHTML = ico(tipo === 'ok' ? 'check' : 'triangle-alert') + `<span>${esc(t)}</span>`; $('#avisos').append(d); setTimeout(() => d.classList.add('fuera'), 5200); setTimeout(() => d.remove(), 5600); }

// ---------- documentos: nunca se sobrescribe, se crea versión ----------
async function guardaDoc(e, a, tipo, nombre, bytes) {
  const base = nombre.replace(/\.pdf$/i, ''); let n = 1, fin = nombre; const hay = docsDe(e, a).map(d => d.nombre);
  while (hay.includes(fin)) fin = `${base}_v${++n}.pdf`;
  const d = { id: uid(), emp: e.id, asg: a.id, tipo, nombre: fin, fecha: Date.now(), kb: Math.max(1, Math.round(bytes.length / 1024)) };
  await archivo.poner(d.id, bytes); st.docs.push(d); await guardar(); return d;
}
const bajar = (bytes, nombre, mime = 'application/pdf') => { const u = URL.createObjectURL(new Blob([bytes], { type: mime })), x = document.createElement('a'); x.href = u; x.download = nombre; x.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

// ---------- diálogos ----------
const dlg = $('#dlg'), rob = $('#rob');
function dialogo(html, cl = '') { dlg.className = cl; dlg.innerHTML = `<form method="dialog"><button class="cerrar" value="" aria-label="${L('Cerrar', 'Close')}">${ico('x')}</button></form>${html}`; if (!dlg.open) dlg.showModal(); return new Promise(ok => { dlg.onclose = () => { const v = dlg.returnValue; dlg.returnValue = ''; ok(v); }; }); }
const cierra = v => dlg.close(v);
const preguntar = (t, p, si) => dialogo(`<h2>${t}</h2><p>${p}</p><div class="pie">${btn('dlg', L('Cancelar', 'Cancel'), '', 'sec', 'data-v=""')}${btn('dlg', si, '', 'mal', 'data-v="si"')}</div>`).then(v => v === 'si');
let certUsado = '';
async function revisar(e, a, ops) {
  const falta = []; if (!nieValido(e.nie)) falta.push(L('El NIE no es correcto.', 'The NIE is not valid.')); if (!a.inicio || !a.fin || a.fin < a.inicio) falta.push(L('Revise las fechas.', 'Check the dates.')); if (e.caducidad && e.caducidad < a.inicio) falta.push(L('El documento caduca antes del inicio.', 'The document expires before the start date.')); if (!a.cliente || !a.centro) falta.push(L('Falta la empresa o el centro.', 'Client or workplace is missing.'));
  const f = [[L('Trabajador', 'Worker'), nom(e)], ['NIE', e.nie], ['NAF', verNaf(e.naf) || L('se consultará', 'will be looked up')], [L('Empresa cliente', 'Client company'), a.cliente], [L('Centro', 'Workplace'), a.centro], [L('Periodo', 'Period'), fechaES(a.inicio) + ' – ' + fechaES(a.fin)], [L('Régimen y CCC', 'Regime and CCC'), a.regimen + ' · ' + a.ccc]];
  const v = await dialogo(`<h2>${L('Revise antes de enviar', 'Check before sending')}</h2><p>${ops}</p><dl class="datos">${f.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
  ${falta.length ? `<div class="nota mal">${falta.map(esc).join('<br>')}</div>` : ''}
  <fieldset class="certs"><legend>${L('Certificado (ficticio)', 'Certificate (fictitious)')}</legend>${[['Empresa Demo ETT', '2028'], ['Persona autorizada Demo', '2027']].map(([n, y], i) => `<label><input type="radio" name="cert" value="${n}" ${i ? '' : 'checked'}>${ico('award')}<span><b>${n}</b><small>${L('Válido hasta', 'Valid until')} ${y}</small></span></label>`).join('')}</fieldset>
  <label class="chk"><input type="checkbox" id="conf"> ${L('He revisado los datos y confirmo el envío', 'I have checked the data and confirm the submission')}</label>
  <small class="priv">${ico('lock')} ${L('En la aplicación final el certificado se queda en Windows y la clave no se guarda.', 'In the final app the certificate stays in Windows and the password is never saved.')}</small>
  <div class="pie">${btn('dlg', L('Cancelar', 'Cancel'), '', 'sec', 'data-v=""')}<button type="button" class="b" id="envia" disabled data-act="dlg" data-v="si">${L('Confirmar y enviar', 'Confirm and send')}</button></div>`);
  if (v === 'si') { certUsado = 'demo'; return true; } return false;
}
dlg.addEventListener('change', ev => { if (ev.target.id === 'conf') $('#envia').disabled = !ev.target.checked || !!$('.nota.mal', dlg); });

// ---------- ventana del robot ----------
let ocupado = false, ui;
function abreRobot(e, pasos) {
  rob.innerHTML = `<div class="rtop"><h2>${L('Proceso automático', 'Automatic process')}</h2><span>${esc(nom(e))}</span></div><div class="rcol"><ol class="rp">${pasos.map(p => `<li data-p="${p[0]}">${ico('circle-dot')}<span>${p[1]}<small></small></span></li>`).join('')}</ol>
  <div class="nav"><div class="barra"><i></i><i></i><i></i><span class="dir"></span></div><div class="zona"><iframe title="${L('Portal de pruebas', 'Test portal')}"></iframe><div class="cursor"><svg viewBox="0 0 24 24"><path d="M4 2l15 11-7 1-3.6 7z" fill="#1b62f5" stroke="#fff" stroke-width="1.6"/></svg></div><div class="espera" hidden></div></div></div></div>`;
  rob.showModal(); ui = { marco: $('iframe', rob), cursor: $('.cursor', rob), url: $('.dir', rob), marca(k, est, txt = '') { const li = $(`[data-p="${k}"]`, rob); if (!li) return; li.className = est; $('use', li).setAttribute('href', '../img/icons.svg#' + ({ ok: 'check', mal: 'x', va: 'refresh-cw', pausa: 'clock' }[est] || 'circle-dot')); $('small', li).textContent = txt; }, espera(t) { const x = $('.espera', rob); x.hidden = !t; x.innerHTML = t ? `${ico('inbox')}<b>${t}</b>` : ''; } };
}
rob.addEventListener('cancel', ev => { if (ocupado) ev.preventDefault(); });
const usa = (tarea, datos, titulo) => robot(ui, { tarea, datos, escenario: st.conf.escenario, velocidad: st.conf.velocidad, titulo: titulo || 'portal-de-pruebas / ' + tarea });
class Parar extends Error { constructor(cod, es, eng) { super(L(es, eng)); Object.assign(this, { cod, es, eng }); } }
async function proceso(e, a, pasos) {
  if (ocupado) return aviso(L('Ya hay un proceso en marcha.', 'A process is already running.'), 'mal');
  ocupado = true; abreRobot(e, pasos.map(p => [p.k, p.n])); let k, bien = true;
  try { for (const p of pasos) { k = p.k; ui.marca(k, 'va', L('En curso', 'Running')); const r = await p.f(e, a); await guardar(); ui.marca(k, 'ok', r || ''); await sleep(160 / st.conf.velocidad); } }
  catch (x) { bien = false; const pausa = x.cod === 'A1-ALTA' && a.alta.estado === 'enviada'; ui.marca(k, pausa ? 'pausa' : 'mal', x.message); await log(x.cod || 'ERR-APP', x.es || x.message, x.eng || x.message, pausa ? 'info' : 'error'); if (!pausa) aviso(x.message, 'mal'); if (!x.cod) console.error(x); }
  ocupado = false; ui.espera('');
  $('.rtop', rob).insertAdjacentHTML('beforeend', btn('cierraRob', bien ? L('Ver expediente', 'View file') : L('Cerrar y revisar', 'Close and review'), bien ? 'folder-open' : '', '', `data-e="${e.id}" data-a="${a.id}"`)); $('.rtop .b', rob).focus();
  pinta(); return bien;
}

// ---------- operaciones ----------
const fallo = (r, op) => { throw new Parar(r.cod || 'POR', `${op}: ${r.msg}`, `${op}: ${r.msg}`); };
async function pNaf(e, a) {
  if (e.naf) { a.naf = 'hecho'; return verNaf(e.naf) + ' · ' + L('ya estaba en la ficha', 'already on file'); }
  const [ape1, ...r] = e.apellidos.split(' '); const x = await usa('naf', { ipf: e.nie, ape1, ape2: r.join(' ') });
  if (!x.ok) { a.naf = 'error'; fallo(x, 'NAF'); }
  if (!nafValido(x.naf)) throw new Parar('NAF-CTRL', 'El NAF recibido no pasa el control', 'The NAF received fails its check digits');
  e.naf = x.naf; a.naf = 'hecho'; for (const p of x.pdfs) await guardaDoc(e, a, p.tipo, p.nombre, p.bytes); await log('NAF-OK', `NAF obtenido para ${nom(e)}`, `NAF retrieved for ${nom(e)}`); return verNaf(e.naf);
}
async function pContrato(e, a) {
  const b = await usa('buscar', { ipf: e.nie }); if (!b.ok) { a.contrato = 'error'; fallo(b, L('Contratos', 'Contracts')); }
  if (!b.existe) { const c = await usa('crear', { ipf: e.nie, nombre: e.nombre, apellidos: e.apellidos, nacimiento: fechaES(e.nacimiento), naf: verNaf(e.naf), direccion: `${e.direccion}, ${e.cp} ${e.ciudad}` }); if (!c.ok) { a.contrato = 'error'; fallo(c, L('Contratos', 'Contracts')); } }
  const x = await usa('contrato', { ipf: e.nie, trabajador: nom(e), cliente: a.cliente, centro: a.centro, inicio: fechaES(a.inicio), fin: fechaES(a.fin), puesto: a.puesto });
  if (!x.ok) { a.contrato = 'error'; fallo(x, L('Contratos', 'Contracts')); }
  for (const p of x.pdfs) await guardaDoc(e, a, p.tipo, p.nombre, p.bytes); a.contrato = 'hecho'; await log('CON-OK', `Contratos de ${nom(e)} (${b.existe ? 'ficha reutilizada' : 'ficha creada'})`, `Contracts for ${nom(e)} (${b.existe ? 'record reused' : 'record created'})`); return L('3 PDF guardados', '3 PDFs saved');
}
const clave = (e, a) => [e.nie, a.ccc, a.inicio].join('|');
const BLOQ = ['enviada', 'dudosa', 'confirmada'];
async function pAlta(e, a) {
  const k = clave(e, a), otra = todas().find(x => clave(x.e, x.a) === k && BLOQ.includes(x.a.alta.estado)) || st.buzon.find(x => x.clave === k && !x.leido);
  if (otra) throw new Parar('ALT-DUP', 'Alta bloqueada: ya hay una igual enviada', 'Registration blocked: the same one was already sent');
  if (!nafValido(e.naf)) throw new Parar('ALT-NAF', 'Falta un NAF válido', 'A valid NAF is missing');
  const ref = 'AFI-' + Date.now().toString().slice(-8), esce = st.conf.escenario;
  a.alta = { estado: 'enviada', ref, t: Date.now() }; await guardar(); // se guarda ANTES de enviar
  ui.espera(L('Fichero AFI de ejemplo en el buzón simulado', 'Sample AFI file in the simulated mailbox')); await sleep(900 / st.conf.velocidad);
  st.buzon.push({ clave: k, ref, listo: Date.now() + (esce === 'lenta' ? 45000 : 2500 / st.conf.velocidad), fra: `FRA;${ref};${esce === 'rechazo' ? 'RECHAZADA;Fecha de alta fuera de plazo' : 'CONFIRMADA;Movimiento anotado'}`, leido: false });
  if (esce === 'caida') { a.alta.estado = 'dudosa'; await guardar(); throw new Parar('ALT-RED', 'Se cortó la conexión. No se reenvía: consulte primero la situación', 'The connection dropped. Not resent: check the status first'); }
  await log('ALT-ENV', `Alta enviada, ${nom(e)}, ${ref}`, `Registration sent, ${nom(e)}, ${ref}`);
  if (esce === 'lenta') { ui.espera(L('El FRA tarda. El alta queda pendiente y bloqueada', 'The FRA is late. The registration stays pending and locked')); await sleep(1500); ui.espera(''); return L('Enviada, espera FRA', 'Sent, waiting for FRA'); }
  ui.espera(L('Esperando respuesta FRA', 'Waiting for the FRA reply')); while (!(await recoge()).length) await sleep(200); ui.espera('');
  if (a.alta.estado === 'rechazada') throw new Parar('ALT-REC', 'Alta rechazada: ' + a.alta.msg, 'Registration rejected: ' + a.alta.msg);
  return L('Confirmada', 'Confirmed');
}
let recogiendo = false;
async function recoge() {
  if (recogiendo) return []; recogiendo = true; const res = [];
  try { for (const m of st.buzon.filter(x => !x.leido && Date.now() >= x.listo)) {
    const [, ref, estado, msg] = m.fra.split(';'), x = todas().find(y => y.a.alta.ref === ref); m.leido = true; if (!x) continue;
    x.a.alta = { ...x.a.alta, estado: estado === 'CONFIRMADA' ? 'confirmada' : 'rechazada', msg }; res.push(x);
    await guardaDoc(x.e, x.a, 'fra', 'Respuesta_alta_FRA.pdf', await crearPdf({ titulo: 'Respuesta de afiliación (simulada)', ref, filas: [['Trabajador', nom(x.e)], ['NAF', verNaf(x.e.naf)], ['CCC', x.a.ccc], ['Fecha de alta', fechaES(x.a.inicio)], ['Resultado', estado], ['Detalle', msg]] }));
    await log(estado === 'CONFIRMADA' ? 'FRA-OK' : 'FRA-REC', `FRA leído: ${estado.toLowerCase()}, ${nom(x.e)}`, `FRA read: ${estado === 'CONFIRMADA' ? 'confirmed' : 'rejected'}, ${nom(x.e)}`, estado === 'CONFIRMADA' ? 'info' : 'error');
  } await guardar(); } finally { recogiendo = false; } return res;
}
const datosA1 = (e, a) => ({ ipf: e.nie, naf: verNaf(e.naf), trabajador: nom(e), ccc: a.ccc, pais: 'FR', cliente: a.cliente, centro: a.centro, inicio: fechaES(a.inicio), fin: fechaES(a.fin) });
async function pA1(e, a) {
  if (a.alta.estado !== 'confirmada') throw new Parar('A1-ALTA', 'El A1 espera a que el alta esté confirmada', 'The A1 waits until the registration is confirmed');
  if (['presentada', 'tramite', 'emitida'].includes(a.a1.estado)) throw new Parar('A1-DUP', 'Ya hay una solicitud A1 presentada', 'An A1 application was already submitted');
  a.a1 = { estado: 'preparada' }; await guardar(); const x = await usa('a1', datosA1(e, a));
  if (!x.ok) { a.a1 = { estado: x.cod === '503' ? 'error' : 'rechazada', msg: x.msg }; fallo(x, 'A1'); }
  for (const p of x.pdfs) await guardaDoc(e, a, p.tipo, p.nombre, p.bytes); a.a1 = { estado: 'presentada', ref: x.ref }; await log('A1-ENV', `A1 presentado, ${nom(e)}`, `A1 submitted, ${nom(e)}`); return L('Presentada, acuse guardado', 'Submitted, receipt saved');
}
async function pA1Estado(e, a) {
  if (!a.a1.ref) throw new Parar('A1-REF', 'No hay solicitud presentada', 'No application submitted');
  for (let i = 0; i < 3; i++) { const x = await usa('a1estado', { ref: a.a1.ref }); if (!x.ok) fallo(x, 'A1');
    if (x.estado === 'emitida') { for (const p of x.pdfs) await guardaDoc(e, a, p.tipo, p.nombre, p.bytes); a.a1.estado = 'emitida'; await log('A1-OK', `Certificado A1 archivado, ${nom(e)}`, `A1 certificate filed, ${nom(e)}`); return L('Certificado guardado', 'Certificate saved'); }
    a.a1.estado = 'tramite'; if (st.conf.escenario === 'lenta') break; ui.espera(L('Pendiente, se consulta otra vez', 'Pending, checking again')); await sleep(1800 / st.conf.velocidad); ui.espera(''); }
  return L('Sigue pendiente', 'Still pending');
}
async function pSipsi(e, a) {
  if (a.sipsi.estado !== 'pendiente') return L('Ya preparada', 'Already prepared');
  await guardaDoc(e, a, 'sipsi', 'Datos_SIPSI.pdf', await crearPdf({ titulo: 'Datos para la declaración SIPSI', sub: 'Ordenados para copiar en la web SIPSI. La declaración se hace a mano.', filas: [['Trabajador', nom(e)], ['Nacionalidad', e.nacionalidad], ['Nacimiento', fechaES(e.nacimiento)], ['Empresa usuaria', a.cliente], ['Lugar de trabajo', a.centro], ['Puesto', a.puesto], ['Inicio', fechaES(a.inicio)], ['Fin', fechaES(a.fin)]] }));
  a.sipsi.estado = 'ficha'; return L('Hoja de datos guardada', 'Data sheet saved');
}
const PASOS = { naf: { k: 'naf', n: 'NAF', f: pNaf }, contrato: { k: 'contrato', get n() { return L('Contratos', 'Contracts'); }, f: pContrato }, alta: { k: 'alta', get n() { return L('Alta en Seguridad Social', 'Social Security registration'); }, f: pAlta }, a1: { k: 'a1', get n() { return L('Solicitud A1', 'A1 application'); }, f: pA1 }, a1e: { k: 'a1e', get n() { return L('Estado y descarga del A1', 'A1 status and download'); }, f: pA1Estado }, sipsi: { k: 'sipsi', get n() { return L('Datos SIPSI', 'SIPSI data'); }, f: pSipsi } };
const faltan = a => { const r = []; if (a.naf !== 'hecho') r.push('naf'); if (a.contrato !== 'hecho') r.push('contrato'); if (['pendiente', 'rechazada', 'error'].includes(a.alta.estado)) r.push('alta'); if (['pendiente', 'preparada', 'error'].includes(a.a1.estado)) r.push('a1'); if (['pendiente', 'preparada', 'error', 'presentada', 'tramite'].includes(a.a1.estado)) r.push('a1e'); if (a.sipsi.estado === 'pendiente') r.push('sipsi'); return r; };
const lanza = async (e, a, ks) => { const envia = ks.filter(k => ['alta', 'a1'].includes(k)); if (envia.length && !await revisar(e, a, L('Se hará: ', 'This will be done: ') + ks.map(k => PASOS[k].n).join(', '))) return; return proceso(e, a, ks.map(k => PASOS[k])); };
async function ta300(e, a) { const d = datosA1(e, a); await guardaDoc(e, a, 'ta300', 'Datos_TA300.pdf', await crearPdf({ titulo: 'Datos preparados para el TA.300', sub: 'Vía alternativa cuando RED no admite la solicitud. No es el impreso oficial.', filas: [['Trabajador', d.trabajador], ['Documento', d.ipf], ['NAF', d.naf], ['CCC', d.ccc], ['País', 'Francia'], ['Empresa de destino', d.cliente], ['Centro', d.centro], ['Periodo', d.inicio + ' - ' + d.fin], ['Motivo de la vía alternativa', a.a1.msg || '-']] })); a.a1.estado = 'ta300'; await log('A1-TA300', `Vía TA.300 preparada, ${nom(e)}`, `TA.300 route prepared, ${nom(e)}`); aviso(L('TA.300 preparado y guardado en el expediente.', 'TA.300 prepared and saved in the file.')); pinta(); }
async function paquete(e, a, ids) {
  const ds = ids ? ids.map(i => st.docs.find(d => d.id === i)) : ['mission', 'contrato', 'cpd', 'a1', 'ta300', 'fra', 'naf', 'acuse', 'sipsi', 'otro'].flatMap(t => docsDe(e, a).filter(d => d.tipo === t));
  if (!ds.length) return aviso(L('Todavía no hay documentos para unir.', 'There are no documents to merge yet.'), 'mal');
  const port = await crearPdf({ titulo: 'Expediente ' + nom(e), sub: `${a.cliente}. ${fechaES(a.inicio)} - ${fechaES(a.fin)}`, filas: ds.map((d, i) => [`Documento ${i + 1}`, d.nombre]) });
  const { bytes, paginas } = await unirPdf([port, ...(await Promise.all(ds.map(d => archivo.leer(d.id))))]); const d = await guardaDoc(e, a, 'paquete', `Expediente_${norm(e.apellidos).split(' ')[0]}.pdf`, bytes);
  const listo = a.sipsi.estado === 'hecho' && a.alta.estado === 'confirmada' && ['emitida', 'ta300'].includes(a.a1.estado) && a.contrato === 'hecho'; if (listo) a.paquete = true;
  await log('PAQ-OK', `PDF único de ${paginas} páginas, ${nom(e)}`, `Single ${paginas}-page PDF, ${nom(e)}`); pinta(); aviso(L(`PDF único creado, ${paginas} páginas.`, `Single PDF created, ${paginas} pages.`)); return d;
}

// ---------- vistas ----------
const RUTAS = [['inicio', 'house', 'Inicio', 'Dashboard'], ['empleados', 'users', 'Empleados', 'Employees'], ['nueva', 'user-plus', 'Nueva asignación', 'New assignment'], ['documentos', 'file-text', 'Documentos', 'Documents'], ['ss', 'shield-check', 'Seguridad Social', 'Social Security'], ['contratos', 'file-signature', 'Contratos', 'Contracts'], ['a1', 'plane', 'A1 / Francia', 'A1 / France'], ['sipsi', 'landmark', 'SIPSI', 'SIPSI'], ['informes', 'chart-column', 'Informes', 'Reports'], ['ajustes', 'settings', 'Ajustes', 'Settings']];
const SUB = { inicio: ['Del documento al expediente completo', 'From document to complete file'], empleados: ['Fichas únicas, sin duplicados', 'One record each, no duplicates'], nueva: ['Suba el documento y revise lo que ha leído el OCR', 'Upload the document and check what OCR has read'], documentos: ['Todos los PDF, guardados en este equipo', 'All PDFs, stored on this computer'], ss: ['NAF, altas y respuestas FRA', 'NAF, registrations and FRA replies'], contratos: ['Contrato de trabajo, contrat de mission y CPD', 'Employment contract, contrat de mission and CPD'], a1: ['Solicitudes A1 y vía alternativa TA.300', 'A1 applications and the TA.300 route'], sipsi: ['Datos ordenados, declaración manual', 'Data prepared, declaration done by hand'], informes: ['Actividad, errores y registros', 'Activity, errors and logs'], ajustes: ['Simulación, copias de seguridad e idioma', 'Simulation, backups and language'], empleado: ['Ficha, historial y documentos', 'Record, history and documents'] };
const ESC = [['normal', 'Todo va bien', 'Everything works'], ['lenta', 'La respuesta tarda', 'Late reply'], ['rechazo', 'Solicitud rechazada', 'Rejected request'], ['caida', 'Se cae la conexión', 'Connection drops']];
let pag = 0, busca = '', ruta = ['inicio'];
const sel = () => emp(st.sel) || st.empleados[0];
const pend = () => todas().filter(({ a }) => ['enviada', 'dudosa', 'rechazada', 'error'].includes(a.alta.estado) || ['rechazada', 'error', 'presentada', 'tramite'].includes(a.a1.estado) || a.sipsi.estado === 'ficha');
const selEsc = id => `<select id="${id}" data-ch="esc" aria-label="${L('Situación simulada', 'Simulated situation')}">${ESC.map(x => `<option value="${x[0]}" ${st.conf.escenario === x[0] ? 'selected' : ''}>${L(x[1], x[2])}</option>`).join('')}</select>`;

function marco() {
  const r = ruta[0] === 'empleado' ? 'empleados' : ruta[0], R = RUTAS.find(x => x[0] === r);
  if ($('#lado').dataset.l !== String(en)) { $('#lado').dataset.l = en; $('#lado').innerHTML = `<a class="marca" href="../index.html${en ? '?lang=en' : ''}"><img src="../img/icono.svg" alt="" width="44" height="44"><span>ETT <b>Admin Pro</b></span></a><nav>${RUTAS.map(x => `<a href="#${x[0]}" data-r="${x[0]}">${ico(x[1])}<span>${L(x[2], x[3])}</span></a>`).join('')}</nav><div class="film"><video muted loop playsinline autoplay poster="../media/torre.jpg" src="../media/paris.mp4"></video><p>${ico('lock')}<span><b>${L('Demo, datos inventados', 'Demo, invented data')}</b>${L('Nada sale de este equipo', 'Nothing leaves this computer')}</span></p></div>`; if (matchMedia('(prefers-reduced-motion:reduce)').matches) $('.film video').pause(); }
  $$('#lado nav a').forEach(x => x.toggleAttribute('aria-current', x.dataset.r === r));
  $('#cab').innerHTML = `<button class="ib menu" data-act="menu" aria-label="${L('Menú', 'Menu')}">${ico('menu')}</button><div class="tit"><h1>${ruta[0] === 'empleado' && emp(ruta[1]) ? esc(nom(emp(ruta[1]))) : r === 'inicio' ? L('Automatización administrativa ETT', 'ETT Administrative Automation') : L(R[2], R[3])}</h1><p>${L(...SUB[ruta[0]])}</p></div>
  <label class="sim"><span>${L('Simular', 'Simulate')}</span>${selEsc('esc1')}</label><button class="ib" data-act="campana" aria-label="${L('Pendientes', 'Pending')}: ${pend().length}">${ico('bell')}${pend().length ? `<b>${pend().length}</b>` : ''}</button><button class="ib txt" data-act="idioma" aria-label="${L('Switch to English', 'Cambiar a español')}">${ico('globe')}${L('EN', 'ES')}</button>`;
  document.documentElement.lang = en ? 'en' : 'es';
}
const ultimos = e => e.asignaciones.at(-1);
const pasosDe = (e, a) => [
  ['scan-text', L('Documento y ficha', 'Document and record'), nieValido(e.nie) ? 'hecho' : 'error', ''], ['shield-check', 'NAF', a.naf, verNaf(e.naf)], ['file-signature', L('Contratos', 'Contracts'), a.contrato, ''], ['send', L('Alta Seguridad Social', 'Social Security registration'), a.alta.estado, a.alta.msg || a.alta.ref || ''], ['plane', 'A1', a.a1.estado, a.a1.msg || a.a1.ref || ''], ['landmark', 'SIPSI', a.sipsi.estado, a.sipsi.ref || L('Declaración manual', 'Manual declaration')], ['files', L('Expediente en un PDF', 'File in one PDF'), a.paquete ? 'hecho' : 'pendiente', '']];
const buenos = ['hecho', 'confirmada', 'emitida', 'ta300'];
const flujo = (e, a) => `<ol class="flujo">${pasosDe(e, a).map(([i, t, s, x]) => `<li class="${EST[s][0]}"><span class="bola">${ico(buenos.includes(s) ? 'check' : EST[s][0] === 'mal' ? 'x' : EST[s][0] === 'gris' ? i : 'clock')}</span><div><b>${t}</b>${pil(s)}${x ? `<small>${esc(x)}</small>` : ''}</div></li>`).join('')}</ol>`;
function siguiente(e, a) {
  const D = `data-e="${e.id}" data-a="${a.id}"`, f = faltan(a);
  if (a.alta.estado === 'dudosa') return btn('consulta', L('Consultar situación del alta', 'Check registration status'), 'search', '', D);
  if (a.alta.estado === 'enviada') return btn('recibir', L('Recibir respuestas', 'Receive replies'), 'inbox', '', D);
  if (a.a1.estado === 'rechazada') return btn('ta300', L('Preparar vía TA.300', 'Prepare TA.300 route'), 'file-text', '', D);
  if (f.length) return btn('todo', a.naf === 'hecho' && a.contrato === 'hecho' ? L('Continuar expediente', 'Continue file') : L('Procesar expediente', 'Process file'), 'play', '', D);
  if (a.sipsi.estado === 'ficha') return btn('sipsi', L('Marcar SIPSI como hecho', 'Mark SIPSI as done'), 'landmark', '', D);
  if (!a.paquete) return btn('paquete', L('Unir en un solo PDF', 'Merge into one PDF'), 'files', '', D);
  return btn('verpaq', L('Ver expediente completo', 'View complete file'), 'eye', '', D);
}
const nada = (t, b = '') => `<div class="nada"><p>${t}</p>${b}</div>`;
const persona = e => `<a class="per" href="#empleado/${e.id}"><img src="../img/av/${e.avatar % 10}.jpg" alt="" width="40" height="40"><span>${esc(nom(e))}</span></a>`;
const filtra = () => { const q = norm(busca); return st.empleados.filter(e => !q || norm([nom(e), e.nie, e.naf, e.asignaciones.map(a => a.cliente)].join(' ')).includes(q)); };
function tablaEmp(n) {
  const l = filtra(), t = Math.max(1, Math.ceil(l.length / n)); pag = Math.min(pag, t - 1); const v = l.slice(pag * n, pag * n + n);
  return `${v.length ? `<div class="tw"><table><thead><tr><th>${L('Nombre', 'Name')}</th><th>NIE</th><th>${L('Estado', 'Status')}</th><th>${L('Empresa en Francia', 'Company in France')}</th><th><span class="sr">${L('Acciones', 'Actions')}</span></th></tr></thead><tbody>${v.map(e => `<tr data-sel="${e.id}" class="${sel()?.id === e.id ? 'on' : ''}"><td>${persona(e)}</td><td class="num">${esc(e.nie)}</td><td>${pilEmp(e)}</td><td>${esc(ultimos(e)?.cliente || '-')}</td><td class="acc">${[['ver', 'eye', L('Ver', 'View')], ['editar', 'pencil', L('Editar', 'Edit')], ['borrar', 'trash-2', L('Borrar', 'Delete')]].map(x => `<button class="ib ${x[0]}" data-act="${x[0]}" data-e="${e.id}" aria-label="${x[2]} ${esc(nom(e))}">${ico(x[1])}</button>`).join('')}</td></tr>`).join('')}</tbody></table></div>` : nada(L('Ningún empleado coincide con la búsqueda.', 'No employee matches the search.'))}
  <div class="pag"><span>${L(`${l.length} empleados`, `${l.length} employees`)}</span>${t > 1 ? `<div>${Array.from({ length: t }, (_, i) => `<button data-act="pag" data-n="${i}" ${i === pag ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('')}</div>` : ''}</div>`;
}
const buscador = () => `<label class="busca">${ico('search')}<input id="q" type="search" value="${esc(busca)}" placeholder="${L('Nombre, NIE, NAF o empresa', 'Name, NIE, NAF or company')}" aria-label="${L('Buscar', 'Search')}"></label>`;
const ficha = e => `<dl class="datos">${[['NIE', e.nie], ['NAF', verNaf(e.naf) || L('Pendiente', 'Pending')], [L('Nacionalidad', 'Nationality'), e.nacionalidad], [L('Nacimiento', 'Date of birth'), `${fechaES(e.nacimiento)}${e.lugarNac ? ', ' + e.lugarNac : ''}`], [L('Caducidad', 'Expiry'), fechaES(e.caducidad)], [L('Pasaporte', 'Passport'), e.pasaporte || '-'], [L('Dirección', 'Address'), `${e.direccion}, ${e.cp} ${e.ciudad}`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;

const destino = a => (/(Lyon|Bordeaux|Lille|Paris)/i.exec(a.centro) || [, ''])[1], origen = e => ({ Madrid: 'Madrid', Valencia: 'Valencia', Sevilla: 'Sevilla', Barcelona: 'Barcelona', Murcia: 'Murcia', 'A Coruña': 'A Coruña' })[e.ciudad] || ({ Madrid: 'Madrid', Valencia: 'Valencia', Sevilla: 'Sevilla', Barcelona: 'Barcelona', Murcia: 'Murcia', 'A Coruña': 'A Coruña' })[e.provincia] || 'Madrid';
const ruta_ = (e, a) => { const d = destino(a), n = { Bordeaux: 'Burdeos', Paris: 'París' }[d] || d; return [`${origen(e)} – ${n || 'Francia'}, desde el ${fechaES(a.inicio)}`, `${origen(e)} – ${d || 'France'}, from ${fechaES(a.inicio)}`]; };
const clip = a => { const p = norm(a.puesto), n = /SOLDA/.test(p) ? 'soldador' : /CARRET|PEDIDO|ALMAC/.test(p) ? 'almacen' : /AGRIC|PODA|VEND/.test(p) ? '' : /OBRA|ALBAN/.test(p) ? 'obra' : 'montaje'; return n ? `<video muted loop playsinline ${matchMedia('(prefers-reduced-motion:reduce)').matches ? '' : 'autoplay'} poster="../media/${n}.jpg" src="../media/${n}.mp4"></video>` : '<img src="../media/vina.jpg" alt="">'; };
const mapaC = document.createElement('div'); mapaC.className = 'caja3d'; mapaC.innerHTML = `<canvas role="img" aria-label="Mapa 3D"></canvas>`; let mapa, mapaK = '';
async function pon_mapa() {
  const r = $('.mapa3'); if (!r) return; r.append(mapaC); const G = st.empleados.map(e => ({ e, a: ultimos(e) })).filter(x => x.a && destino(x.a)).map(({ e, a }) => ({ id: e.id, foto: new URL(`../img/av/${e.avatar % 10}.jpg`, location.href).href, origen: origen(e), destino: destino(a) })), k = JSON.stringify(G);
  if (k !== mapaK) { mapaK = k; const viejo = mapa; mapa = null; if (viejo) { viejo.destruir(); $('canvas', mapaC).replaceWith($('canvas', mapaC).cloneNode()); } try { await document.fonts.load('700 46px Bricolage'); const m = await (await import('./tresd.js')).crearMapa($('canvas', mapaC), { modo: 'panel', gente: G, fijo: matchMedia('(prefers-reduced-motion:reduce)').matches, alElegir: id => { st.sel = id; guardar(); pinta(); } }); if (mapaK !== k) return m.destruir(); mapa = m; mapaC.dataset.listo = 1; } catch (x) { console.warn('3D no disponible', x); mapaK = ''; mapaC.classList.add('sin3d'); } }
  mapa?.foco(sel()?.id);
}
const V = {
  inicio() {
    const T = todas(), hoy = isoDia(), e = sel(), a = e && ultimos(e), act = T.filter(x => x.a.inicio <= hoy && x.a.fin >= hoy).length, pn = T.filter(x => !completa(x.a)).length;
    const tile = (r, c, i, n, t) => `<a class="tile ${c}" href="#${r}"><span class="ti">${ico(i)}</span><span><b data-cuenta="${n}">${n}</b>${t}</span>${ico('arrow-right', 'fl')}</a>`;
    return `<section class="tiles">${tile('empleados', 'azul', 'users', st.empleados.length, L('Empleados', 'Employees'))}${tile('contratos', 'ok', 'check', act, L('Trabajando hoy', 'Working today'))}${tile('ss', 'aviso', 'clock', pn, L('Expedientes en curso', 'Files in progress'))}${tile('documentos', 'viol', 'file-text', st.docs.length, L('PDF archivados', 'PDFs filed'))}</section>
    <section class="p mapa"><div class="mapa3"></div><div class="mtx"><h2>${L('Quién trabaja dónde', 'Who works where')}</h2>${a ? `<p><b>${esc(nom(e))}</b><br>${esc(L(...ruta_(e, a)))}</p>${pilEmp(e)}` : ''}<small>${L('Pulse una foto para elegir a la persona. Arrastre para girar el mapa.', 'Click a photo to choose the person. Drag to turn the map.')}</small></div></section>
    <div class="g1"><div class="col"><section class="p"><div class="pt"><h2>${L('Gestión de empleados', 'Employee management')}</h2>${buscador()}</div><div id="tabla" data-n="5">${tablaEmp(5)}</div></section>
    <div class="g2">${e ? `<section class="p"><div class="pt"><h2>${L('Ficha del empleado', 'Employee details')}</h2></div><div class="det"><img src="../img/av/${e.avatar % 10}.jpg" alt="" width="190" height="220"><div><h3>${esc(nom(e))}</h3>${ficha(e)}</div></div><div class="pie izq">${btn('editar', L('Editar', 'Edit'), 'pencil', '', `data-e="${e.id}"`)}${btn('ver', L('Abrir ficha', 'Open record'), 'folder-open', 'sec', `data-e="${e.id}"`)}</div></section>` : ''}
    <section class="p"><div class="pt"><h2>${L('Acciones rápidas', 'Quick actions')}</h2></div><div class="rap">${[['nueva', 'upload', 'azul', L('Subir documento', 'Upload document')], ['ss', 'search', 'verde', L('Consultar NAF', 'Look up NAF')], ['contratos', 'file-signature', 'viol', L('Generar contratos', 'Generate contracts')], ['a1', 'shield-check', 'aviso', L('Gestionar A1', 'Manage A1')], ['documentos', 'files', 'verde', L('Unir PDF', 'Merge PDFs')], ['informes', 'chart-column', 'azul', L('Ver informes', 'View reports')]].map(x => `<a href="#${x[0]}" class="${x[2]}">${ico(x[1])}<span>${x[3]}</span></a>`).join('')}</div></section></div></div>
    ${e && a ? `<section class="p fl3"><div class="pt"><h2>${L('Estado del proceso', 'Workflow status')}</h2><a href="#empleado/${e.id}">${esc(e.nombre)}</a></div><div class="ranura"></div>${flujo(e, a)}<div class="pie">${siguiente(e, a)}</div></section>` : `<section class="p">${nada(L('Todavía no hay asignaciones.', 'There are no assignments yet.'))}</section>`}</div>`;
  },
  empleados: () => `<section class="p"><div class="pt">${buscador()}<a class="b" href="#nueva">${ico('user-plus')}<span>${L('Nueva asignación', 'New assignment')}</span></a></div><div id="tabla" data-n="10">${tablaEmp(10)}</div></section>`,
  empleado() {
    const e = emp(ruta[1]); if (!e) return nada(L('Esta ficha ya no existe.', 'This record no longer exists.'), `<a class="b" href="#empleados">${L('Ver empleados', 'View employees')}</a>`);
    const a = asg(e, ruta[2]); st.sel = e.id;
    return `<div class="g1"><div class="col"><section class="p conv">${a ? `<div class="oficio">${clip(a)}<h2>${esc(a.puesto)}<span>${esc(a.cliente)}</span></h2></div>` : ''}<div class="det"><img src="../img/av/${e.avatar % 10}.jpg" alt="" width="190" height="220"><div>${ficha(e)}</div></div><div class="pie izq">${btn('editar', L('Editar ficha', 'Edit record'), 'pencil', 'sec', `data-e="${e.id}"`)}</div></section>
    <section class="p"><div class="pt"><h2>${L('Asignaciones', 'Assignments')}</h2><span>${L('El historial se conserva siempre', 'History is always kept')}</span></div><div class="asgs">${[...e.asignaciones].reverse().map(x => `<a href="#empleado/${e.id}/${x.id}" class="${x.id === a?.id ? 'on' : ''}"><b>${esc(x.cliente)}</b><span>${esc(x.puesto)}</span><span class="num">${fechaES(x.inicio)} – ${fechaES(x.fin)}</span>${x.paquete ? pil('hecho') : `<span class="pil aviso">${L('En curso', 'In progress')}</span>`}</a>`).join('')}</div></section>
    ${a ? `<section class="p"><div class="pt"><h2>${L('Documentos', 'Documents')}</h2><label class="b sec">${ico('upload')}<span>${L('Añadir PDF', 'Add PDF')}</span><input type="file" accept="application/pdf" hidden data-ch="subepdf" data-e="${e.id}" data-a="${a.id}"></label></div>${listaDocs(docsDe(e, a))}</section>` : ''}</div>
    ${a ? `<section class="p fl3"><div class="pt"><h2>${esc(a.cliente)}</h2></div><div class="ranura"></div>${flujo(e, a)}<div class="pie">${siguiente(e, a)}</div></section>` : ''}</div>`;
  },
  nueva() {
    const c = (id, t, tipo = 'text', w = '') => `<label class="${w}">${t}<input name="${id}" type="${tipo}" autocomplete="off"></label>`;
    return `<div class="g3"><section class="p"><div class="pt"><h2>${L('1. Documento', '1. Document')}</h2></div><label class="suelta" id="suelta">${ico('scan-text')}<b>${L('Arrastre una foto o pulse aquí', 'Drop a photo or click here')}</b><span>JPG, PNG, WebP</span><input type="file" id="foto" accept="image/jpeg,image/png,image/webp" class="sr"></label>
    <p class="mini">${L('Use solo documentos inventados en esta demo.', 'Use only invented documents in this demo.')}</p><div class="ej">${btn('ej', L('Ejemplo: persona nueva', 'Sample: new person'), 'file-text', 'sec', 'data-n="0"')}${btn('ej', L('Ejemplo: persona ya registrada', 'Sample: person already on file'), 'copy-check', 'sec', 'data-n="1"')}</div><div id="ocr"></div></section>
    <form class="p" id="fnueva" novalidate><div class="pt"><h2>${L('2. Datos leídos', '2. Extracted data')}</h2><span>${L('Todo se puede corregir', 'Everything can be corrected')}</span></div><div id="dup"></div><div class="campos">${c('nombre', L('Nombre', 'First name'))}${c('apellidos', L('Apellidos', 'Surname'))}${c('nie', 'NIE')}${c('caducidad', L('Caducidad', 'Expiry date'), 'date')}${c('nacimiento', L('Nacimiento', 'Date of birth'), 'date')}${c('nacionalidad', L('Nacionalidad', 'Nationality'))}${c('lugarNac', L('Lugar de nacimiento', 'Place of birth'))}${c('paisNac', L('País de nacimiento', 'Country of birth'))}${c('pasaporte', L('Pasaporte', 'Passport'))}${c('direccion', L('Dirección', 'Address'))}${c('cp', L('Código postal', 'Postcode'))}${c('ciudad', L('Ciudad', 'City'))}${c('provincia', L('Provincia', 'Province'))}</div>
    <div class="pt sep"><h2>${L('3. Asignación en Francia', '3. Assignment in France')}</h2></div><div class="campos">${c('cliente', L('Empresa cliente', 'Client company'))}${c('puesto', L('Puesto', 'Job'))}${c('centro', L('Dirección del centro', 'Workplace address'), 'text', 'w')}${c('inicio', L('Inicio', 'Start'), 'date')}${c('fin', L('Fin', 'End'), 'date')}</div><div id="errs" role="alert"></div><div class="pie"><button class="b">${ico('check')}<span>${L('Guardar y abrir expediente', 'Save and open file')}</span></button></div></form></div>`;
  },
  documentos: () => `<section class="p"><div class="pt"><h2>${L('Marque los PDF que quiere unir', 'Tick the PDFs you want to merge')}</h2>${btn('unir', L('Unir selección', 'Merge selection'), 'files')}</div>${st.docs.length ? listaDocs([...st.docs].reverse(), true) : nada(L('Todavía no hay documentos.', 'There are no documents yet.'))}</section>`,
  ss: () => `<section class="p"><div class="pt"><h2>${L('NAF y altas', 'NAF and registrations')}</h2>${btn('recibir', L('Recibir respuestas', 'Receive replies'), 'inbox')}</div>${tablaAsig([['NAF', x => x.a.naf === 'error' ? pil('error') : verNaf(x.e.naf) || pil(x.a.naf)], [L('Alta', 'Registration'), x => pil(x.a.alta.estado) + (x.a.alta.msg ? `<small>${esc(x.a.alta.msg)}</small>` : '')], [L('Inicio', 'Start'), x => fechaES(x.a.inicio)]], x => !x.e.naf ? btn('op', L('Consultar NAF', 'Look up NAF'), 'search', 'sec', `data-o="naf"${ID(x)}`) : x.a.alta.estado === 'dudosa' ? btn('consulta', L('Consultar situación', 'Check status'), 'search', 'sec', ID(x)) : ['pendiente', 'rechazada', 'error'].includes(x.a.alta.estado) ? btn('op', L('Enviar alta', 'Send registration'), 'send', 'sec', `data-o="alta"${ID(x)}`) : '')}<p class="mini">${ico('lock')} ${L('Un alta enviada queda bloqueada hasta leer su respuesta. La misma persona, CCC y fecha no se puede enviar dos veces.', 'A sent registration stays locked until its reply is read. The same person, CCC and date cannot be sent twice.')}</p></section>`,
  contratos: () => `<section class="p">${tablaAsig([[L('Empresa cliente', 'Client company'), x => esc(x.a.cliente)], [L('Periodo', 'Period'), x => fechaES(x.a.inicio) + ' – ' + fechaES(x.a.fin)], [L('Contratos', 'Contracts'), x => pil(x.a.contrato)]], x => x.a.contrato !== 'hecho' ? btn('op', L('Generar', 'Generate'), 'file-signature', 'sec', `data-o="contrato"${ID(x)}`) : '')}</section>`,
  a1: () => `<section class="p">${tablaAsig([[L('Destino', 'Destination'), x => esc(x.a.centro)], [L('Alta', 'Registration'), x => pil(x.a.alta.estado)], ['A1', x => pil(x.a.a1.estado) + (x.a.a1.msg ? `<small>${esc(x.a.a1.msg)}</small>` : '')]], x => ['presentada', 'tramite'].includes(x.a.a1.estado) ? btn('op', L('Consultar estado', 'Check status'), 'refresh-cw', 'sec', `data-o="a1e"${ID(x)}`) : x.a.a1.estado === 'rechazada' ? btn('ta300', L('Preparar TA.300', 'Prepare TA.300'), 'file-text', 'sec', ID(x)) : ['pendiente', 'preparada', 'error'].includes(x.a.a1.estado) ? btn('op', L('Solicitar A1', 'Request A1'), 'send', 'sec', `data-o="a1"${ID(x)}`) : '')}</section>`,
  sipsi: () => `<section class="p">${tablaAsig([[L('Empresa usuaria', 'User company'), x => esc(x.a.cliente)], ['SIPSI', x => pil(x.a.sipsi.estado)], [L('Referencia', 'Reference'), x => esc(x.a.sipsi.ref || '-')]], x => x.a.sipsi.estado === 'pendiente' ? btn('fsipsi', L('Preparar datos', 'Prepare data'), 'file-text', 'sec', ID(x)) : x.a.sipsi.estado === 'ficha' ? btn('sipsi', L('Marcar como hecho', 'Mark as done'), 'check', 'sec', ID(x)) : '')}</section>`,
  informes: () => `<section class="p"><div class="pt"><h2>${L('Registro de actividad', 'Activity log')}</h2><div class="gr">${btn('csv', 'CSV', 'download', 'sec')}${btn('errinf', L('Informe de errores sin datos personales', 'Error report without personal data'), 'shield-check')}</div></div>${st.log.length ? `<ul class="log">${st.log.slice(0, 60).map(x => `<li class="${x.tipo}"><time>${hora(x.t)}</time><code>${esc(x.cod)}</code><span>${esc(en ? x.en : x.es)}</span></li>`).join('')}</ul>` : nada(L('Procese un expediente y aquí verá cada paso.', 'Process a file and every step will appear here.'))}</section>`,
  ajustes: () => `<div class="g4"><section class="p"><h2>${L('Situación simulada', 'Simulated situation')}</h2><p>${L('Pruebe cómo responde la aplicación cuando algo falla.', 'See how the app reacts when something fails.')}</p>${selEsc('esc2')}<label class="fila">${L('Velocidad del robot', 'Robot speed')}<select data-ch="vel">${[[.6, L('Lenta', 'Slow')], [1, L('Normal', 'Normal')], [3, L('Rápida', 'Fast')]].map(x => `<option value="${x[0]}" ${st.conf.velocidad === x[0] ? 'selected' : ''}>${x[1]}</option>`).join('')}</select></label></section>
    <section class="p"><h2>${L('Copia de seguridad', 'Backup')}</h2><p>${L('Un archivo con las fichas y todos los PDF.', 'One file with the records and all PDFs.')}</p><div class="gr">${btn('copia', L('Guardar copia', 'Save backup'), 'hard-drive-download')}<label class="b sec">${ico('upload')}<span>${L('Restaurar', 'Restore')}</span><input type="file" accept="application/json" hidden data-ch="restaura"></label></div></section>
    <section class="p"><h2>${L('Empezar de nuevo', 'Start again')}</h2><p>${L('Borra los cambios y vuelve a los datos de ejemplo.', 'Clears your changes and brings back the sample data.')}</p>${btn('reset', L('Restablecer demo', 'Reset demo'), 'rotate-ccw', 'sec')}</section></div>`
};
const ID = x => ` data-e="${x.e.id}" data-a="${x.a.id}"`;
const tablaAsig = (cols, acc) => `<div class="tw"><table><thead><tr><th>${L('Trabajador', 'Worker')}</th>${cols.map(c => `<th>${c[0]}</th>`).join('')}<th><span class="sr">${L('Acción', 'Action')}</span></th></tr></thead><tbody>${todas().filter(x => x.a === ultimos(x.e) || !completa(x.a)).map(x => `<tr><td>${persona(x.e)}</td>${cols.map(c => `<td class="num">${c[1](x)}</td>`).join('')}<td class="acc">${acc(x)}</td></tr>`).join('')}</tbody></table></div>`;
const listaDocs = (l, chk) => l.length ? `<ul class="docs">${l.map(d => `<li>${chk ? `<input type="checkbox" value="${d.id}" aria-label="${L('Marcar', 'Select')} ${esc(d.nombre)}">` : ''}<span class="pdf">PDF</span><div><b>${esc(d.nombre)}</b><small>${chk && emp(d.emp) ? esc(nom(emp(d.emp))) + ' · ' : ''}${hora(d.fecha)} · ${d.kb} KB</small></div><button class="ib" data-act="verdoc" data-d="${d.id}" aria-label="${L('Ver', 'View')} ${esc(d.nombre)}">${ico('eye')}</button><button class="ib" data-act="bajadoc" data-d="${d.id}" aria-label="${L('Descargar', 'Download')} ${esc(d.nombre)}">${ico('download')}</button></li>`).join('')}</ul>` : nada(L('Aún no hay documentos en esta asignación.', 'There are no documents in this assignment yet.'));

// ---------- 3D persistente ----------
const caja = document.createElement('div'); caja.className = 'caja3d'; caja.innerHTML = '<canvas aria-hidden="true"></canvas>'; let tresd;
async function pon3d() {
  const r = $('.ranura'); if (!r) return; r.append(caja);
  if (tresd === undefined) { tresd = null; try { await document.fonts.load('700 62px Bricolage'); tresd = (await import('./tresd.js')).crearExpediente($('canvas', caja), { fijo: matchMedia('(prefers-reduced-motion:reduce)').matches }); } catch { caja.classList.add('sin3d'); } }
  const e = ruta[0] === 'empleado' ? emp(ruta[1]) : sel(), a = e && (ruta[0] === 'empleado' ? asg(e, ruta[2]) : ultimos(e)); if (!a || !tresd) return;
  let n = 0; for (const s of pasosDe(e, a).slice(0, 6)) if (buenos.includes(s[2]) || (n === 5 && s[2] === 'ficha')) n++; tresd.progreso(n);
}
function pinta(entra) {
  marco(); const f = () => { $('#vista').innerHTML = V[ruta[0]](); $('#vista').className = 'v-' + ruta[0] ; pon3d(); if (ruta[0] === 'nueva') montaNueva(); pon_mapa(); for (const x of trasPintar) x(); };
  f();
}
function navega(primera) { const r = location.hash.slice(1).split('/'); ruta = V[r[0]] ? r : ['inicio']; document.body.classList.remove('abierto'); const f = () => { pinta(true); scrollTo(0, 0); }; if (!primera && document.startViewTransition && !matchMedia('(prefers-reduced-motion:reduce)').matches) document.startViewTransition(f); else f(); if (!primera) $('#vista').focus({ preventScroll: true }); }

// ---------- alta de asignación con OCR ----------
function montaNueva() {
  const F = $('#fnueva'), S = $('#suelta'), hoy = isoDia(), D = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDia(d); };
  Object.assign(F.elements.cliente, { value: 'Acme France' }); F.elements.centro.value = '12 rue du Port, 69002 Lyon'; F.elements.puesto.value = 'Operario de montaje'; F.elements.inicio.value = D(12); F.elements.fin.value = D(102); F.elements.inicio.min = hoy;
  $('#foto').onchange = ev => ev.target.files[0] && sube(ev.target.files[0]);
  S.ondragover = ev => { ev.preventDefault(); S.classList.add('sobre'); }; S.ondragleave = () => S.classList.remove('sobre'); S.ondrop = ev => { ev.preventDefault(); S.classList.remove('sobre'); ev.dataTransfer.files[0] && sube(ev.dataTransfer.files[0]); };
  F.addEventListener('input', ev => { ev.target.classList.remove('duda'); if (ev.target.name === 'nie') { ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } duplicado(); });
  F.onsubmit = async ev => { ev.preventDefault(); await guardaNueva(Object.fromEntries([...new FormData(F)].map(([k, v]) => [k, v.trim()]))); };
}
const CAMPOS = ['nombre', 'apellidos', 'caducidad', 'nacimiento', 'nacionalidad', 'lugarNac', 'paisNac', 'pasaporte', 'direccion', 'cp', 'ciudad', 'provincia'];
const cambios = (e, d) => CAMPOS.filter(k => d[k] && norm(d[k]) !== norm(e[k]));
function duplicado() {
  const F = $('#fnueva'), nie = F.elements.nie.value, e = st.empleados.find(x => x.nie === nie), d = Object.fromEntries(new FormData(F)); const caja = $('#dup'); const antes = $('#act')?.checked ?? true;
  if (!nie) return caja.innerHTML = ''; if (!nieValido(nie)) return caja.innerHTML = `<div class="nota mal">${L('La letra del NIE no coincide con el número. Corríjalo antes de guardar.', 'The NIE letter does not match the number. Correct it before saving.')}</div>`;
  if (!e) return caja.innerHTML = `<div class="nota ok">${L('NIE correcto. No existe ninguna ficha con este número.', 'Valid NIE. There is no record with this number.')}</div>`;
  const c = cambios(e, d); caja.innerHTML = `<div class="nota aviso"><b>${L('Esta persona ya existe', 'This person is already on file')}: ${esc(nom(e))}</b><br>${L('Se reutiliza su ficha y se añade otra asignación. El historial no se toca.', 'The record is reused and a new assignment is added. History stays untouched.')}${c.length ? `<ul>${c.map(k => `<li>${esc(e[k].includes?.('-') && /^\d{4}-/.test(e[k]) ? fechaES(e[k]) : e[k] || '-')} → <b>${esc(/^\d{4}-/.test(d[k]) ? fechaES(d[k]) : d[k])}</b></li>`).join('')}</ul><label class="chk"><input type="checkbox" id="act" ${antes ? 'checked' : ''}> ${L('Actualizar la ficha con estos cambios', 'Update the record with these changes')}</label>` : ''}</div>`;
}
let turno = 0;
async function sube(f) { if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return aviso(L('Use una imagen JPG, PNG o WebP.', 'Use a JPG, PNG or WebP image.'), 'mal'); if (f.size > 12e6) return aviso(L('La imagen pesa más de 12 MB.', 'The image is over 12 MB.'), 'mal'); const u = await new Promise(r => { const x = new FileReader(); x.onload = () => r(x.result); x.readAsDataURL(f); }); await pasaOcr(u); }
async function pasaOcr(url) {
  const t = ++turno, c = $('#ocr'); c.innerHTML = `<div class="lee"><img src="${url}" alt="${L('Documento subido', 'Uploaded document')}"><i></i></div><div class="prog"><span></span></div><p class="mini" id="ocrt">${L('Leyendo el documento en este equipo', 'Reading the document on this computer')}</p>`;
  try { const r = await leer(url, p => { const s = $('.prog span'); if (t === turno && s) s.style.transform = `scaleX(${p})`; }); if (t !== turno || ruta[0] !== 'nueva') return;
    const F = $('#fnueva'); let n = 0; for (const [k, v] of Object.entries(r.datos)) { const el = F.elements[k]; if (!el) continue; el.value = v; el.classList.remove('leido', 'duda'); if (r.dudas.includes(k)) el.classList.add('duda'); if (v) { n++; setTimeout(() => el.classList.add('leido'), n * 70); } }
    $('.lee').classList.add('fin'); $('#ocrt').innerHTML = `<b>${L(`${n} campos leídos`, `${n} fields read`)}</b>, ${L('confianza', 'confidence')} ${r.confianza}%. ${r.dudas.length ? L(`Revise ${r.dudas.length === 1 ? 'el campo marcado' : 'los ' + r.dudas.length + ' campos marcados'}.`, `Check the ${r.dudas.length} highlighted field${r.dudas.length > 1 ? 's' : ''}.`) : L('Revise los datos antes de guardar.', 'Check the data before saving.')}`; duplicado(); await log('OCR-OK', `Documento leído, ${n} campos`, `Document read, ${n} fields`);
  } catch (x) { console.error(x); if (t === turno && $('#ocrt')) $('#ocrt').textContent = L('No se pudo leer. Escriba los datos a mano o pruebe con otra foto.', 'Could not read it. Type the data or try another photo.'); }
}
async function guardaNueva(d) {
  const er = []; const req = { nombre: L('nombre', 'first name'), apellidos: L('apellidos', 'surname'), cliente: L('empresa cliente', 'client company'), centro: L('dirección del centro', 'workplace address'), puesto: L('puesto', 'job'), inicio: L('inicio', 'start'), fin: L('fin', 'end') };
  for (const k in req) if (!d[k]) er.push(L('Falta: ', 'Missing: ') + req[k]); if (!nieValido(d.nie)) er.push(L('El NIE no es correcto.', 'The NIE is not valid.')); if (d.fin && d.inicio && d.fin < d.inicio) er.push(L('El fin es anterior al inicio.', 'The end is before the start.')); if (d.caducidad && d.inicio && d.caducidad < d.inicio) er.push(L('El documento caduca antes del inicio.', 'The document expires before the start.')); if (d.cp && !/^\d{5}$/.test(d.cp)) er.push(L('El código postal tiene 5 cifras.', 'The postcode has 5 digits.'));
  let e = st.empleados.find(x => x.nie === d.nie); if (e?.asignaciones.some(a => a.inicio === d.inicio && norm(a.cliente) === norm(d.cliente))) er.push(L('Ya existe esta misma asignación.', 'This same assignment already exists.'));
  $('#errs').innerHTML = er.length ? `<div class="nota mal">${er.map(esc).join('<br>')}</div>` : ''; if (er.length) return;
  const a = nuevaAsig({ cliente: d.cliente, centro: d.centro, puesto: d.puesto, inicio: d.inicio, fin: d.fin });
  if (e) { if ($('#act')?.checked) for (const k of cambios(e, d)) e[k] = d[k]; if (e.naf) a.naf = 'hecho'; e.asignaciones.push(a); await log('EMP-REU', `Ficha reutilizada, ${nom(e)}`, `Record reused, ${nom(e)}`); }
  else { e = { id: uid(), avatar: st.empleados.length % 10, nie: d.nie, naf: '', asignaciones: [a] }; for (const k of CAMPOS) e[k] = d[k] || ''; st.empleados.unshift(e); await log('EMP-NEW', `Ficha creada, ${nom(e)}`, `Record created, ${nom(e)}`); }
  st.sel = e.id; await guardar(); location.hash = `empleado/${e.id}/${a.id}`; aviso(L('Expediente guardado. Ya puede procesarlo.', 'File saved. You can process it now.'));
}
async function editar(e) {
  const c = [['nombre', L('Nombre', 'First name')], ['apellidos', L('Apellidos', 'Surname')], ['nie', 'NIE'], ['nacionalidad', L('Nacionalidad', 'Nationality')], ['nacimiento', L('Nacimiento', 'Date of birth'), 'date'], ['caducidad', L('Caducidad', 'Expiry'), 'date'], ['pasaporte', L('Pasaporte', 'Passport')], ['lugarNac', L('Lugar de nacimiento', 'Place of birth')], ['direccion', L('Dirección', 'Address')], ['cp', L('Código postal', 'Postcode')], ['ciudad', L('Ciudad', 'City')], ['provincia', L('Provincia', 'Province')]];
  const p = dialogo(`<h2>${L('Editar ficha', 'Edit record')}</h2><div id="fed" class="campos">${c.map(x => `<label>${x[1]}<input name="${x[0]}" type="${x[2] || 'text'}" value="${esc(e[x[0]])}"></label>`).join('')}</div><div id="ferr" role="alert"></div><div class="pie">${btn('dlg', L('Cancelar', 'Cancel'), '', 'sec', 'data-v=""')}${btn('guardaed', L('Guardar cambios', 'Save changes'), 'check', '', `data-e="${e.id}"`)}</div>`, 'ancho'); return p;
}

// ---------- acciones ----------
const A = {
  menu: () => document.body.classList.toggle('abierto'), dlg: b => cierra(b.dataset.v), pag: b => { pag = +b.dataset.n; pinta(); },
  idioma: () => { if (ruta[0] === 'nueva' && $('#fnueva').elements.nie.value) { const g = Object.fromEntries(new FormData($('#fnueva'))); en = !en; pinta(); for (const k in g) $('#fnueva').elements[k].value = g[k]; duplicado(); } else { en = !en; pinta(); } localStorage.setItem('lang', en ? 'en' : 'es'); },
  ver: b => { location.hash = 'empleado/' + b.dataset.e; }, editar: b => editar(emp(b.dataset.e)),
  async guardaed(b) { const e = emp(b.dataset.e), d = Object.fromEntries($$('#fed input').map(i => [i.name, i.value.trim()])), er = []; d.nie = d.nie.toUpperCase(); if (!d.nombre || !d.apellidos) er.push(L('Nombre y apellidos son obligatorios.', 'First name and surname are required.')); if (!nieValido(d.nie)) er.push(L('La letra del NIE no coincide.', 'The NIE letter does not match.')); if (st.empleados.some(x => x !== e && x.nie === d.nie)) er.push(L('Otro empleado ya tiene ese NIE.', 'Another employee already has that NIE.')); if (er.length) return $('#ferr').innerHTML = `<div class="nota mal">${er.join('<br>')}</div>`; Object.assign(e, d); await log('EMP-EDI', `Ficha editada, ${nom(e)}`, `Record edited, ${nom(e)}`); cierra(''); pinta(); aviso(L('Cambios guardados.', 'Changes saved.')); },
  async borrar(b) { const e = emp(b.dataset.e); if (!await preguntar(L('¿Borrar la ficha?', 'Delete the record?'), `${esc(nom(e))}. ${L('Se quitan también sus asignaciones y documentos.', 'Its assignments and documents are removed too.')}`, L('Borrar ficha', 'Delete record'))) return; st.empleados = st.empleados.filter(x => x !== e); st.docs = st.docs.filter(d => d.emp !== e.id); await log('EMP-DEL', 'Ficha borrada', 'Record deleted'); if (ruta[0] === 'empleado') location.hash = 'empleados'; pinta(); aviso(L('Ficha borrada.', 'Record deleted.')); },
  todo: b => { const e = emp(b.dataset.e), a = asg(e, b.dataset.a); return lanza(e, a, faltan(a)); }, op: b => { const e = emp(b.dataset.e); return lanza(e, asg(e, b.dataset.a), [b.dataset.o]); },
  cierraRob: b => { rob.close(); const h = `empleado/${b.dataset.e}/${b.dataset.a}`; if (location.hash.slice(1) === h) pinta(); else location.hash = h; },
  async recibir() { const n = st.buzon.filter(x => !x.leido).length, r = await recoge(); pinta(); if (r.length) aviso(L(`${r.length} respuesta(s) leída(s). `, `${r.length} reply(ies) read. `) + r.map(x => `${nom(x.e)}: ${L(...EST[x.a.alta.estado].slice(1))}`).join(', '), r.some(x => x.a.alta.estado === 'rechazada') ? 'mal' : 'ok'); else aviso(n ? L('Todavía no hay respuesta. No se ha reenviado nada.', 'No reply yet. Nothing was sent again.') : L('No hay respuestas pendientes.', 'There are no pending replies.'), n ? 'mal' : 'ok'); },
  async consulta(b) { const e = emp(b.dataset.e), a = asg(e, b.dataset.a); const m = st.buzon.find(x => x.ref === a.alta.ref); if (m) { m.listo = 0; await recoge(); aviso(L('El alta sí había llegado. No hace falta reenviarla.', 'The registration had arrived. No need to resend it.')); } else { a.alta = { estado: 'pendiente' }; await guardar(); aviso(L('No consta el alta. Ya puede enviarla de nuevo.', 'No registration found. You can send it again.'), 'mal'); } pinta(); },
  ta300: b => { const e = emp(b.dataset.e); return ta300(e, asg(e, b.dataset.a)); },
  async fsipsi(b) { const e = emp(b.dataset.e); await pSipsi(e, asg(e, b.dataset.a)); await guardar(); pinta(); aviso(L('Hoja de datos SIPSI guardada.', 'SIPSI data sheet saved.')); },
  async sipsi(b) { const e = emp(b.dataset.e), a = asg(e, b.dataset.a); let ref = ''; const p = dialogo(`<h2>${L('SIPSI hecho a mano', 'SIPSI done by hand')}</h2><p>${L('Escriba la referencia que le dio la web SIPSI.', 'Type the reference the SIPSI website gave you.')}</p><label class="fila">${L('Referencia', 'Reference')}<input id="sref" value="SIPSI-DEMO-${String(Date.now()).slice(-4)}"></label><div class="pie">${btn('dlg', L('Cancelar', 'Cancel'), '', 'sec', 'data-v=""')}${btn('dlg', L('Marcar como hecho', 'Mark as done'), 'check', '', 'data-v="si"')}</div>`); const i = $('#sref'); if (await p !== 'si') return; ref = i.value.trim(); if (!ref) return aviso(L('Falta la referencia.', 'The reference is missing.'), 'mal'); a.sipsi = { estado: 'hecho', ref }; await log('SIP-OK', `SIPSI marcado, ${nom(e)}`, `SIPSI marked, ${nom(e)}`); pinta(); },
  paquete: async b => { const e = emp(b.dataset.e), d = await paquete(e, asg(e, b.dataset.a)); if (d) setTimeout(() => A.verdoc({ dataset: { d: d.id } }), 1700); },
  verpaq: b => { const d = st.docs.filter(x => x.emp === b.dataset.e && x.asg === b.dataset.a && x.tipo === 'paquete').at(-1); return d ? A.verdoc({ dataset: { d: d.id } }) : A.paquete(b); },
  async verdoc(b) { const d = st.docs.find(x => x.id === b.dataset.d), y = await archivo.leer(d.id), u = URL.createObjectURL(new Blob([y], { type: 'application/pdf' })); await dialogo(`<h2>${esc(d.nombre)}</h2><iframe class="visor" src="${u}#toolbar=0&navpanes=0&view=FitH" title="${esc(d.nombre)}"></iframe><div class="pie"><a class="b sec" href="${u}" target="_blank" rel="noopener">${L('Abrir en otra pestaña', 'Open in a new tab')}</a>${btn('bajadoc', L('Descargar', 'Download'), 'download', '', `data-d="${d.id}"`)}</div>`, 'ancho'); setTimeout(() => URL.revokeObjectURL(u), 60000); },
  async bajadoc(b) { const d = st.docs.find(x => x.id === b.dataset.d); bajar(await archivo.leer(d.id), d.nombre); },
  async unir() { const ids = $$('.docs input:checked').map(x => x.value), ds = ids.map(i => st.docs.find(d => d.id === i)); if (ids.length < 2) return aviso(L('Marque al menos dos PDF.', 'Tick at least two PDFs.'), 'mal'); if (new Set(ds.map(d => d.emp)).size > 1) return aviso(L('Elija documentos de una sola persona, para no mezclar expedientes.', 'Choose documents of one person only, so files are not mixed.'), 'mal'); const e = emp(ds[0].emp), d = await paquete(e, asg(e, ds[0].asg), ids); if (d) A.verdoc({ dataset: { d: d.id } }); },
  ej: async b => pasaOcr(await dibujar(EJEMPLOS[+b.dataset.n])),
  csv: () => bajar('\ufeff' + [['fecha', 'codigo', 'detalle'], ...st.log.map(x => [new Date(x.t).toISOString(), x.cod, x.es])].map(r => r.map(c => `"${String(c).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`).join(';')).join('\r\n'), 'registro.csv', 'text/csv'),
  async errinf() { const r = { app: 'ETT Admin Pro demo', fecha: new Date().toISOString(), situacion: st.conf.escenario, navegador: navigator.userAgent, totales: { fichas: st.empleados.length, documentos: st.docs.length }, estados: todas().map(({ a }, i) => ({ exp: i + 1, naf: a.naf, contrato: a.contrato, alta: a.alta.estado, a1: a.a1.estado, sipsi: a.sipsi.estado })), eventos: st.log.slice(0, 80).map(x => ({ t: new Date(x.t).toISOString(), cod: x.cod, tipo: x.tipo })) }, t = JSON.stringify(r, null, 2); const v = await dialogo(`<h2>${L('Informe sin datos personales', 'Report without personal data')}</h2><p>${L('Solo códigos y estados. Sin nombres, NIE ni documentos.', 'Only codes and statuses. No names, NIE or documents.')}</p><pre>${esc(t)}</pre><div class="pie">${btn('dlg', L('Descargar informe', 'Download report'), 'download', '', 'data-v="si"')}</div>`, 'ancho'); if (v === 'si') bajar(t, 'informe_errores.json', 'application/json'); },
  async copia() { const pdf = {}; for (const d of st.docs) { const y = await archivo.leer(d.id); let s = ''; for (let i = 0; i < y.length; i += 8192) s += String.fromCharCode(...y.subarray(i, i + 8192)); pdf[d.id] = btoa(s); } bajar(JSON.stringify({ v: 1, estado: st, pdf }), `copia_${isoDia()}.json`, 'application/json'); aviso(L('Copia guardada.', 'Backup saved.')); },
  async reset() { if (!await preguntar(L('¿Restablecer la demo?', 'Reset the demo?'), L('Se pierden los cambios que haya hecho.', 'The changes you made will be lost.'), L('Restablecer', 'Reset'))) return; localStorage.removeItem('portal'); await archivo.vaciar(); await poner(semilla()); await docsSemilla(); location.hash = 'inicio'; pinta(true); aviso(L('Demo restablecida.', 'Demo reset.')); },
  campana: () => { const p = pend(); return dialogo(`<h2>${L('Pendiente de atención', 'Needs attention')}</h2>${p.length ? `<ul class="log">${p.map(({ e, a }) => `<li><a href="#empleado/${e.id}/${a.id}" data-act="irp">${esc(nom(e))}</a><span>${L('Alta', 'Registration')} ${pil(a.alta.estado)}</span><span>A1 ${pil(a.a1.estado)}</span></li>`).join('')}</ul>` : nada(L('Todo al día.', 'All up to date.'))}`); },
  irp: b => { cierra(''); location.hash = b.getAttribute('href').slice(1); }
};
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act]'); if (b) { if (b.tagName === 'A') ev.preventDefault(); Promise.resolve(A[b.dataset.act](b)).catch(x => { console.error(x); aviso(L('Algo falló. Pruebe otra vez.', 'Something failed. Try again.'), 'mal'); }); return; }
  if (document.body.classList.contains('abierto') && !ev.target.closest('#lado')) document.body.classList.remove('abierto');
  const s = ev.target.closest('tr[data-sel]'); if (s && !ev.target.closest('a')) { st.sel = s.dataset.sel; guardar(); if (ruta[0] === 'inicio') pinta(); else location.hash = 'empleado/' + s.dataset.sel; }
});
document.addEventListener('input', ev => { if (ev.target.id === 'q') { busca = ev.target.value; pag = 0; $('#tabla').innerHTML = tablaEmp(+$('#tabla').dataset.n); } });
document.addEventListener('change', async ev => { const t = ev.target, k = t.dataset.ch; if (!k) return;
  if (k === 'esc') { st.conf.escenario = t.value; await guardar(); $$('[data-ch=esc]').forEach(x => { x.value = t.value; }); aviso(L('Situación simulada: ', 'Simulated situation: ') + t.selectedOptions[0].text); }
  if (k === 'vel') { st.conf.velocidad = +t.value; await guardar(); }
  if (k === 'subepdf') { const f = t.files[0]; if (!f) return; const y = new Uint8Array(await f.arrayBuffer()); try { if (f.size > 15e6) throw 0; await unirPdf([y]); } catch { return aviso(L('Ese archivo no es un PDF válido o pesa más de 15 MB.', 'That file is not a valid PDF or is over 15 MB.'), 'mal'); } const e = emp(t.dataset.e); await guardaDoc(e, asg(e, t.dataset.a), 'otro', f.name, y); pinta(); aviso(L('PDF añadido al expediente.', 'PDF added to the file.')); }
  if (k === 'restaura') { try { const j = JSON.parse(await t.files[0].text()); if (j.v !== 1 || !Array.isArray(j.estado?.empleados)) throw 0; await archivo.vaciar(); for (const [i, s] of Object.entries(j.pdf)) await archivo.poner(i, Uint8Array.from(atob(s), c => c.charCodeAt(0))); await poner(j.estado); pinta(true); aviso(L('Copia restaurada.', 'Backup restored.')); } catch { aviso(L('Ese archivo no es una copia de esta aplicación.', 'That file is not a backup from this app.'), 'mal'); } }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') document.body.classList.remove('abierto'); });
async function docsSemilla() {
  for (const { e, a } of todas()) { const base = [['Trabajador', nom(e)], ['NIE', e.nie], ['Empresa cliente', a.cliente], ['Periodo', fechaES(a.inicio) + ' - ' + fechaES(a.fin)]]; const h = [];
    if (a.contrato === 'hecho') h.push(['contrato', 'Contrato_trabajo.pdf', 'Contrato de trabajo'], ['mission', 'Contrat_de_mission.pdf', 'Contrat de mission'], ['cpd', 'CPD.pdf', 'Contrato de puesta a disposición (CPD)']); if (a.alta.estado === 'confirmada') h.push(['fra', 'Respuesta_alta_FRA.pdf', 'Respuesta de afiliación (simulada)']); if (a.a1.estado === 'emitida') h.push(['a1', 'Certificado_A1.pdf', 'Certificado A1 (simulación)']);
    for (const [t, n, ti] of h) await guardaDoc(e, a, t, n, await crearPdf({ titulo: ti, filas: base })); }
}
const trasPintar = [];
if (window.escritorio) (await import('./escritorio.js')).montar({ V, A, RUTAS, SUB, ico, btn, nom, emp, asg, sel, guardaDoc, log, aviso, pinta, dialogo, clave, todas, docsDe, trasPintar });
await iniciar(); if (!st.docs.length && !st.log.length) await docsSemilla();
navega(true); addEventListener('hashchange', () => navega()); document.documentElement.dataset.listo = '1';
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('../sw.js').catch(() => {});
