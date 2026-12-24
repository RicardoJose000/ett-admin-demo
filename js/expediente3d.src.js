import { WebGLRenderer, Scene, PerspectiveCamera, Group, Mesh, MeshStandardMaterial, MeshPhysicalMaterial, ExtrudeGeometry, Shape, PlaneGeometry, CanvasTexture, SRGBColorSpace, HemisphereLight, DirectionalLight, MeshBasicMaterial, MathUtils, PCFShadowMap, ShadowMaterial, ACESFilmicToneMapping } from 'three';
const placa = (w, h, r, d) => { const s = new Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -d / 2); return g; };
function hoja(titulo, color, i) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 704; const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 704); x.fillStyle = color; x.fillRect(0, 0, 512, 150);
  x.fillStyle = '#fff'; x.font = '700 62px Bricolage, sans-serif'; x.textBaseline = 'middle'; x.fillText(titulo, 38, 80, 436);
  x.fillStyle = '#d5e1f3'; for (let k = 0; k < 7; k++) { x.beginPath(); x.roundRect(38, 200 + k * 46, [410, 330, 436, 280, 390, 436, 210][(k + i) % 7], 16, 8); x.fill(); }
  x.strokeStyle = color; x.lineWidth = 9; x.beginPath(); x.arc(405, 600, 52, 0, 7); x.stroke(); x.lineCap = 'round'; x.beginPath(); x.moveTo(382, 601); x.lineTo(399, 619); x.lineTo(430, 583); x.stroke();
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}
const HOJAS = [['NIE', '#1b62f5'], ['NAF', '#0e9f8e'], ['Contrato', '#6b46e5'], ['Alta', '#12924a'], ['A1', '#e07a08'], ['SIPSI', '#d6336c']];
export function crearExpediente(canvas, { fijo = false } = {}) {
  const R = new WebGLRenderer({ canvas, antialias: true, alpha: true }); R.setPixelRatio(Math.min(devicePixelRatio, 1.75)); R.shadowMap.enabled = true; R.shadowMap.type = PCFShadowMap; R.toneMapping = ACESFilmicToneMapping; R.toneMappingExposure = 1.25;
  const S = new Scene(), C = new PerspectiveCamera(32, 1, .1, 60), G = new Group(); S.add(G);
  S.add(new HemisphereLight('#ffffff', '#bcd4ff', 2.3)); const L = new DirectionalLight('#fff7e8', 3); L.position.set(-3, 6, 6); L.castShadow = true; L.shadow.mapSize.set(1024, 1024); Object.assign(L.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); L.shadow.radius = 6; S.add(L);
  const azul = new MeshPhysicalMaterial({ color: '#2f74ff', roughness: .35, clearcoat: .6 }), vidrio = new MeshPhysicalMaterial({ color: '#8fb8ff', roughness: .15, transparent: true, opacity: .42, clearcoat: 1 });
  const tras = new Mesh(placa(2.5, 3.2, .16, .07), azul); tras.position.z = -.36; tras.castShadow = tras.receiveShadow = true; G.add(tras);
  const tapa = new Group(), tm = new Mesh(placa(2.5, 2.1, .16, .05), vidrio); tm.position.y = 1.05; tapa.position.set(0, -1.6, .42); tapa.add(tm); G.add(tapa);
  const geo = placa(2.1, 2.85, .07, .015), hojas = HOJAS.map(([t, col], i) => {
    const g = new Group(), b = new Mesh(geo, new MeshStandardMaterial({ color: '#fff', roughness: .7 })); b.castShadow = true;
    const p = new Mesh(new PlaneGeometry(2.05, 2.8), new MeshBasicMaterial({ map: hoja(t, col, i), toneMapped: false })); p.position.z = .026; g.add(b, p); G.add(g);
    const a = i / 6 * Math.PI * 2 + .5; return { g, x: Math.cos(a) * 2.75, y: Math.sin(a) * 1.75 + .1, z: -1.2 + (i % 3) * .75, rx: (i % 2 ? .25 : -.2), ry: Math.cos(a) * -.55, rz: Math.sin(i * 2.4) * .3 };
  });
  const suelo = new Mesh(new PlaneGeometry(14, 14), new ShadowMaterial({ opacity: .1, color: '#1b4fb5' })); suelo.position.z = -2.4; suelo.receiveShadow = true; S.add(suelo);
  let meta = 0, p = 0, mx = 0, my = 0, vivo = true, visible = true, w = 0, h = 0;
  const talla = () => { const b = canvas.parentElement.getBoundingClientRect(); if (!b.width || (b.width === w && b.height === h)) return; w = b.width; h = b.height; R.setSize(w, h, false); C.aspect = w / h; C.position.set(0, .1, C.aspect < 1.1 ? 12.5 / Math.max(C.aspect, .62) : 11.2); C.updateProjectionMatrix(); };
  const ro = new ResizeObserver(() => { talla(); if (fijo) dibuja(0); }); ro.observe(canvas.parentElement);
  const io = new IntersectionObserver(e => { visible = e[0].isIntersecting; }); io.observe(canvas);
  const mueve = e => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; }; if (!fijo) addEventListener('pointermove', mueve, { passive: true });
  const suave = t => t * t * t * (t * (t * 6 - 15) + 10);
  function dibuja(t) {
    hojas.forEach((o, i) => { const k = suave(MathUtils.clamp(p - i, 0, 1)), f = 1 - k, arc = Math.sin(k * Math.PI);
      o.g.position.set(o.x * f + Math.sin(t * .6 + i) * .06 * f, (o.y + Math.sin(t * .9 + i * 1.7) * .11) * f + arc * .9 + .16 * k, o.z * f + arc * 1.5 + (-.24 + i * .1) * k);
      o.g.rotation.set(o.rx * f + arc * .3, o.ry * f + arc * .5, o.rz * f + (i - 2.5) * .012 * k); const s = .62 + .38 * k; o.g.scale.setScalar(s); });
    tapa.rotation.x = .75 * (1 - suave(MathUtils.clamp(p - 5.4, 0, .6) / .6));
    G.rotation.y = Math.sin(t * .35) * .12 + mx * .45 - .22 + p * .05; G.rotation.x = my * .22 - .05; R.render(S, C);
  }
  function bucle(ms) { if (!vivo) return; requestAnimationFrame(bucle); if (!visible) return; talla(); p += (meta - p) * .085; dibuja(ms / 1000); }
  talla(); if (fijo) { p = 6; dibuja(0); } else requestAnimationFrame(bucle);
  return { progreso(v) { meta = v; if (fijo) { p = v; dibuja(0); } }, destruir() { vivo = false; ro.disconnect(); io.disconnect(); removeEventListener('pointermove', mueve); R.dispose(); } };
}
