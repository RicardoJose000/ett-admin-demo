// Almacén local: el estado y los PDF viven en IndexedDB, en el equipo del usuario.
import { letraDoc, nafFicticio, uid, isoDia } from './comun.js';
const abrir = () => new Promise((ok, ko) => { const r = indexedDB.open('ett-demo', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('pdf'); }; r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
let bd; const tx = async (s, modo, f) => { bd ??= await abrir(); return new Promise((ok, ko) => { const t = bd.transaction(s, modo), r = f(t.objectStore(s)); t.oncomplete = () => ok(r?.result); t.onerror = () => ko(t.error); }); };
export const archivo = { leer: k => tx('pdf', 'readonly', s => s.get(k)), poner: (k, v) => tx('pdf', 'readwrite', s => s.put(v, k)), vaciar: () => tx('pdf', 'readwrite', s => s.clear()) };
export let st;
let cola = Promise.resolve();
export const guardar = () => { const copia = structuredClone(st); return cola = cola.then(() => tx('kv', 'readwrite', s => s.put(copia, 'estado'))); };
export const poner = n => { st = n; return guardar(); };
export const nuevaAsig = d => ({ id: uid(), creada: isoDia(), cliente: '', centro: '', puesto: '', inicio: '', fin: '', regimen: 'General (0111)', ccc: '0111 28 123456789', naf: 'pendiente', contrato: 'pendiente', alta: { estado: 'pendiente' }, a1: { estado: 'pendiente' }, sipsi: { estado: 'pendiente' }, paquete: false, ...d });
const mas = n => { const d = new Date(); d.setDate(d.getDate() + n); return isoDia(d); };
export function semilla() {
  const f = (i, nombre, apellidos, cuerpo, nac, nacim, dir, cp, ciudad, prov, asg, extra = {}) => { const nie = cuerpo + letraDoc(cuerpo); return { id: 'e' + i, avatar: i, nombre, apellidos, nie, naf: extra.sinNaf ? '' : nafFicticio(nie), nacionalidad: nac, nacimiento: nacim, caducidad: extra.cad || mas(700 + i * 40), pasaporte: 'DEMO' + (4410 + i * 37), direccion: dir, cp, ciudad, provincia: prov, paisNac: nac, lugarNac: extra.lugar || '', asignaciones: asg.map(a => nuevaAsig(a)), }; };
  const hecho = { naf: 'hecho', contrato: 'hecho', alta: { estado: 'confirmada', ref: 'AFI-DEMO-1' } };
  const E = [
    f(0, 'María', 'García Soto', 'X1234567', 'Colombia', '1995-05-12', 'Calle Mayor 1', '28013', 'Madrid', 'Madrid', [{ cliente: 'Acme France', centro: '12 rue du Port, 69002 Lyon', puesto: 'Operaria de montaje', inicio: mas(8), fin: mas(188), naf: 'hecho' }], { lugar: 'Medellín' }),
    f(1, 'Juan', 'López Marín', 'Y7654321', 'Perú', '1988-02-03', 'Avenida del Sur 24', '28041', 'Madrid', 'Madrid', [{ cliente: 'Ateliers du Rhône', centro: '3 quai Perrache, 69002 Lyon', puesto: 'Soldador', inicio: mas(-190), fin: mas(-10), ...hecho, a1: { estado: 'emitida' }, sipsi: { estado: 'hecho' }, paquete: true }, { cliente: 'Acme France', centro: '12 rue du Port, 69002 Lyon', puesto: 'Soldador', inicio: mas(5), fin: mas(95), ...hecho, a1: { estado: 'pendiente' } }]),
    f(2, 'Ana', 'Torres Vidal', 'Z9876543', 'Ecuador', '1992-11-21', 'Calle Luna 8', '46003', 'Valencia', 'Valencia', [{ cliente: 'Vignes Dorées', centro: 'Route de Pauillac, 33250 Bordeaux', puesto: 'Peón agrícola', inicio: mas(15), fin: mas(75) }], { sinNaf: true }),
    f(3, 'Carlos', 'Ruiz Peña', 'X1122334', 'Venezuela', '1979-08-30', 'Plaza Nueva 5', '41001', 'Sevilla', 'Sevilla', [{ cliente: 'Logistique Nord', centro: '40 rue de Lille, 59000 Lille', puesto: 'Carretillero', inicio: mas(-30), fin: mas(60), ...hecho, a1: { estado: 'emitida' }, sipsi: { estado: 'hecho' }, paquete: true }]),
    f(4, 'Laura', 'Sánchez Gil', 'Y5566778', 'Argentina', '1990-04-17', 'Calle Prado 31', '08012', 'Barcelona', 'Barcelona', [{ cliente: 'Logistique Nord', centro: '40 rue de Lille, 59000 Lille', puesto: 'Preparadora de pedidos', inicio: mas(3), fin: mas(63), naf: 'hecho', contrato: 'hecho', alta: { estado: 'rechazada', msg: 'Fecha de alta fuera de plazo' } }]),
    f(5, 'Omar', 'Benali', 'X3344556', 'Marruecos', '1985-01-09', 'Calle Olmo 14', '30002', 'Murcia', 'Murcia', [{ cliente: 'Vignes Dorées', centro: 'Route de Pauillac, 33250 Bordeaux', puesto: 'Podador', inicio: mas(-12), fin: mas(110), ...hecho, a1: { estado: 'emitida' }, sipsi: { estado: 'pendiente' } }], { cad: mas(24) }),
    f(6, 'Inés', 'Costa Rey', 'Y2233445', 'Portugal', '1998-07-26', 'Calle Faro 2', '15003', 'A Coruña', 'A Coruña', [{ cliente: 'Ateliers du Rhône', centro: '3 quai Perrache, 69002 Lyon', puesto: 'Técnica de calidad', inicio: mas(20), fin: mas(200) }], { sinNaf: true }),
  ];
  return { v: 1, sel: 'e0', empleados: E, docs: [], log: [], buzon: [], conf: { escenario: 'normal', velocidad: 1 } };
}
export async function iniciar() { st = await tx('kv', 'readonly', s => s.get('estado')); if (!st?.v) { st = semilla(); await guardar(); } return st; }
