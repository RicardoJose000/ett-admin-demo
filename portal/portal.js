// Portal simulado: una web independiente con sus formularios, su validación y su propio registro.
import { esc, sleep, crearPdf, nafFicticio, nieValido, verNaf, fechaES, norm } from '../js/comun.js';
const q = new URLSearchParams(location.search), tarea = q.get('t') || 'acceso', esc_ = q.get('e') || 'normal', vel = Number(q.get('v') || 1);
const m = document.getElementById('m');
const db = () => JSON.parse(localStorage.getItem('portal') || '{"trab":{},"a1":{}}'), guarda = d => localStorage.setItem('portal', JSON.stringify(d));
const ref = p => p + '-' + Date.now().toString().slice(-8);
const c = (id, t, x = '', w = '') => `<label class="${w}">${t}<input id="${id}" name="${id}" autocomplete="off" ${x}></label>`;
const pinta = (h, p, f, b) => { m.innerHTML = `<h1>${h}</h1><p>${p}</p><form novalidate>${f}<div class="w"><button id="enviar">${b}</button></div></form><div id="r"></div>`; };
const pdfUrl = async o => URL.createObjectURL(new Blob([await crearPdf(o)], { type: 'application/pdf' }));
const ok = (txt, datos = {}, pdfs = []) => { r.innerHTML = `<div class="res" data-resultado="ok" data-json="${esc(JSON.stringify(datos))}">${txt}${pdfs.map(p => `<br><a data-pdf="${esc(p.tipo)}" download="${esc(p.nombre)}" href="${p.url}">Descargar ${esc(p.nombre)}</a>`).join('')}</div>`; };
const mal = (txt, cod) => { r.innerHTML = `<div class="res mal" data-resultado="error" data-json="${esc(JSON.stringify({ cod, msg: txt }))}">${esc(txt)}</div>`; };
let r;

const T = {
  naf: {
    v() { pinta('Consulta de NAF por identificador', 'Escriba el documento y los apellidos.', c('ipf', 'NIE / DNI') + c('ape1', 'Primer apellido') + c('ape2', 'Segundo apellido', '', 'w'), 'Consultar'); },
    async s(d) {
      if (!nieValido(d.ipf)) return mal('El identificador no es correcto.', 'IPF');
      if (!d.ape1) return mal('Falta el primer apellido.', 'APE');
      const naf = nafFicticio(d.ipf), rf = ref('NAF');
      ok(`NAF localizado: <b>${verNaf(naf)}</b>`, { naf, ref: rf }, [{ tipo: 'naf', nombre: 'Justificante_NAF.pdf', url: await pdfUrl({ titulo: 'Justificante de consulta de NAF', ref: rf, filas: [['Identificador', d.ipf], ['Apellidos', d.ape1 + ' ' + d.ape2], ['NAF', verNaf(naf)]] }) }]);
    }
  },
  buscar: {
    v() { pinta('Trabajadores', 'Busque por documento antes de crear una ficha.', c('ipf', 'NIE / DNI', '', 'w'), 'Buscar'); },
    async s(d) { const t = db().trab[d.ipf]; ok(t ? `Trabajador encontrado: <b>${esc(t)}</b>` : 'No existe ninguna ficha con ese documento.', { existe: !!t }); }
  },
  crear: {
    v() { pinta('Nueva ficha de trabajador', 'Todos los campos son obligatorios.', c('ipf', 'NIE / DNI') + c('nombre', 'Nombre') + c('apellidos', 'Apellidos', '', 'w') + c('nacimiento', 'Fecha de nacimiento') + c('naf', 'NAF') + c('direccion', 'Dirección', '', 'w'), 'Guardar ficha'); },
    async s(d) { if (!d.nombre || !d.apellidos) return mal('Faltan datos obligatorios.', 'DAT'); const b = db(); b.trab[d.ipf] = d.nombre + ' ' + d.apellidos; guarda(b); ok('Ficha creada.', { ref: ref('TRA') }); }
  },
  contrato: {
    v() { pinta('Generar contratos', 'Contrato de trabajo, contrat de mission y CPD.', c('ipf', 'NIE / DNI') + c('trabajador', 'Trabajador') + c('cliente', 'Empresa cliente') + c('centro', 'Centro de trabajo') + c('inicio', 'Inicio') + c('fin', 'Fin') + c('puesto', 'Puesto', '', 'w'), 'Generar PDF'); },
    async s(d) {
      if (!db().trab[d.ipf]) return mal('El trabajador no existe en el portal.', 'TRA');
      const rf = ref('CON'), base = [['Trabajador', d.trabajador], ['Documento', d.ipf], ['Empresa cliente', d.cliente], ['Centro de trabajo', d.centro], ['Puesto', d.puesto], ['Inicio', d.inicio], ['Fin', d.fin]];
      ok('Contratos generados.', { ref: rf }, [
        { tipo: 'contrato', nombre: 'Contrato_trabajo.pdf', url: await pdfUrl({ titulo: 'Contrato de trabajo', sub: 'Trabajador puesto a disposición', ref: rf, filas: base, texto: ['Las partes acuerdan el presente contrato de prueba con los datos indicados. En la aplicación final se usan las plantillas reales de la empresa.', 'Firma de la empresa:                                                   Firma del trabajador:'] }) },
        { tipo: 'mission', nombre: 'Contrat_de_mission.pdf', url: await pdfUrl({ titulo: 'Contrat de mission', sub: 'Salarié mis à disposition en France', ref: rf, filas: [['Salarié', d.trabajador], ['Document', d.ipf], ['Entreprise utilisatrice', d.cliente], ['Lieu de travail', d.centro], ['Poste', d.puesto], ['Début', d.inicio], ['Fin', d.fin]], texto: ['Document de test sans valeur juridique.'] }) },
        { tipo: 'cpd', nombre: 'CPD.pdf', url: await pdfUrl({ titulo: 'Contrato de puesta a disposición (CPD)', sub: 'Entre la ETT y la empresa usuaria', ref: rf, filas: [['Empresa usuaria', d.cliente], ['Trabajador', d.trabajador], ['Documento', d.ipf], ['Centro de trabajo', d.centro], ['Puesto', d.puesto], ['Inicio', d.inicio], ['Fin', d.fin]], texto: ['Documento de prueba sin validez.'] }) }]);
    }
  },
  a1: {
    v() { pinta('Solicitud A1, trabajador desplazado', 'Desplazamiento inicial a Francia.', c('ipf', 'NIE / DNI') + c('naf', 'NAF') + c('trabajador', 'Trabajador', '', 'w') + c('ccc', 'CCC de la empresa') + `<label>País<select id="pais" name="pais"><option value="">Elija país</option><option value="FR">Francia</option><option value="BE">Bélgica</option></select></label>` + c('cliente', 'Empresa de destino') + c('centro', 'Dirección del centro') + c('inicio', 'Inicio') + c('fin', 'Fin'), 'Presentar solicitud'); },
    async s(d) {
      if (!d.pais) return mal('Elija el país.', 'PAI');
      if (esc_ === 'rechazo') return mal('Solicitud no admitida: el trabajador no cumple el mes previo de alta. Use la vía alternativa.', 'A1-021');
      const rf = ref('A1'), b = db(); b.a1[rf] = { d, listo: Date.now() + (esc_ === 'lenta' ? 45000 : 4000) }; guarda(b);
      ok('Solicitud presentada. Pendiente de resolución.', { ref: rf }, [{ tipo: 'acuse', nombre: 'Acuse_A1.pdf', url: await pdfUrl({ titulo: 'Acuse de recibo, solicitud A1', ref: rf, filas: [['Trabajador', d.trabajador], ['NAF', d.naf], ['Empresa de destino', d.cliente], ['Periodo', d.inicio + ' - ' + d.fin], ['Estado', 'Pendiente de resolución']], texto: ['Este acuse no es el certificado A1.'] }) }]);
    }
  },
  a1estado: {
    v() { pinta('Estado de una solicitud A1', 'Consulte con la referencia del acuse.', c('ref', 'Referencia', '', 'w'), 'Consultar'); },
    async s(d) {
      const x = db().a1[d.ref]; if (!x) return mal('Referencia no encontrada.', 'REF');
      if (Date.now() < x.listo) return ok('La solicitud sigue pendiente.', { estado: 'pendiente' });
      ok('Certificado A1 emitido.', { estado: 'emitida', ref: d.ref }, [{ tipo: 'a1', nombre: 'Certificado_A1.pdf', url: await pdfUrl({ titulo: 'Certificado A1 (simulación)', ref: d.ref, filas: [['Trabajador', x.d.trabajador], ['Documento', x.d.ipf], ['NAF', x.d.naf], ['Empresa de destino', x.d.cliente], ['Lugar', x.d.centro], ['Periodo', x.d.inicio + ' - ' + x.d.fin]], texto: ['Imitación simplificada para probar la descarga y el archivo automáticos. El A1 real solo lo emite la TGSS.'] }) }]);
    }
  }
};
const t = T[tarea];
if (!t) m.innerHTML = '<h1>Portal de pruebas</h1><p>Esta web la maneja la aplicación de forma automática.</p>';
else {
  t.v(); r = document.getElementById('r');
  document.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault(); const b = document.getElementById('enviar'); b.disabled = true;
    await sleep(500 / vel);
    if (esc_ === 'caida') mal('El servicio no está disponible en este momento.', '503');
    else await t.s(Object.fromEntries([...new FormData(e.target)].map(([k, v]) => [k, v.trim()])));
    b.disabled = false;
  });
  document.documentElement.dataset.listo = '1';
}
