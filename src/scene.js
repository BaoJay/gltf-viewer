import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { humanGeometry } from './human.js';

// Đọc màu oklch từ token CSS
const token = name => {
  const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name);
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
};

export function createScene(canvas, tagEls) {
  const stage = canvas.parentElement;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .75;
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4;
  scene.add(sun, sun.target);
  const camera = new THREE.PerspectiveCamera(35, 1, .01, 1000);
  const controls = new OrbitControls(camera, canvas);

  const grid = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { cell: { value: 1 }, fade: { value: 10 }, thin: { value: token('--color-contour') }, thick: { value: token('--color-muted') } },
    vertexShader: 'varying vec2 p; void main(){ vec4 w = modelMatrix * vec4(position,1.); p = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec2 p; uniform float cell, fade; uniform vec3 thin, thick;
      float line(float s, float w){ vec2 q = p / s, d = fwidth(q); vec2 a = abs(fract(q - .5) - .5) / d; float k = 1. - smoothstep(0., w, min(a.x, a.y)); return k * (1. - smoothstep(.25, .6, max(d.x, d.y))); }
      void main(){ float a = line(cell, 1.2) * .34, b = line(cell * 10., 1.6) * .5; float f = 1. - smoothstep(fade * .35, fade, length(p));
        gl_FragColor = vec4(mix(thin, thick, step(a, b)), max(a, b) * f); if (gl_FragColor.a < .004) discard;
        #include <colorspace_fragment>
      }`,
  }));
  const shadow = new THREE.Mesh(grid.geometry, new THREE.ShadowMaterial({ opacity: .16, depthWrite: false }));
  shadow.receiveShadow = true; shadow.renderOrder = -1;
  scene.add(grid, shadow);

  const lineMat = new LineMaterial({ color: token('--color-ink'), linewidth: 1.5 });
  let lines = null, anchors = [], quad = '';
  const human = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ color: token('--color-water'), roughness: .85 }));
  human.castShadow = human.receiveShadow = true; human.visible = false;
  scene.add(human);

  let model = null, baseY = 0, size = new THREE.Vector3(), box = new THREE.Box3(), labels = [], queued = false, anim = 0;
  // Phần bên phải bị panel che, để canh model vào giữa phần còn trống
  const covered = () => matchMedia('(max-width: 60rem)').matches ? 0 : 364;
  const maxDim = () => Math.max(size.x, size.y, size.z);

  function dispose(root) {
    root.traverse(o => {
      o.geometry?.dispose();
      for (const m of [o.material ?? []].flat()) {
        for (const t of Object.values(m)) if (t?.isTexture) { t.source.data?.close?.(); t.dispose(); }
        m.dispose();
      }
    });
  }
  function measure() { model.updateMatrixWorld(true); box.setFromObject(model, true); box.getSize(size); }

  function drawDims() {
    const sx = camera.position.x - controls.target.x >= 0 ? 1 : -1, sz = camera.position.z - controls.target.z >= 0 ? 1 : -1;
    if (quad === sx + ',' + sz) return;
    quad = sx + ',' + sz;
    const g = maxDim() * .05, t = g * .45, { min, max } = box;
    const X = sx > 0 ? max.x : min.x, Z = sz > 0 ? max.z : min.z, Zb = sz > 0 ? min.z : max.z, y = min.y, hx = X + sx * g, hz = Zb - sz * g * .4;
    const p = [
      min.x, y, Z + sz * g, max.x, y, Z + sz * g,
      min.x, y, Z + sz * (g - t), min.x, y, Z + sz * (g + t), max.x, y, Z + sz * (g - t), max.x, y, Z + sz * (g + t),
      X + sx * g, y, min.z, X + sx * g, y, max.z,
      X + sx * (g - t), y, min.z, X + sx * (g + t), y, min.z, X + sx * (g - t), y, max.z, X + sx * (g + t), y, max.z,
      hx, min.y, hz, hx, max.y, hz,
      hx - t, min.y, hz, hx + t, min.y, hz, hx - t, max.y, hz, hx + t, max.y, hz,
    ];
    if (lines) { scene.remove(lines); lines.geometry.dispose(); }
    lines = new LineSegments2(new LineSegmentsGeometry().setPositions(p), lineMat);
    scene.add(lines);
    anchors = [new THREE.Vector3((min.x + max.x) / 2, y, Z + sz * g), new THREE.Vector3(X + sx * g, y, (min.z + max.z) / 2), new THREE.Vector3(hx, (min.y + max.y) / 2, hz)];
  }

  function render() {
    queued = false;
    if (!model || !stage.clientWidth) return;
    const d = camera.position.distanceTo(controls.target);
    camera.near = d / 200; camera.far = d * 60; camera.updateProjectionMatrix();
    drawDims();
    renderer.render(scene, camera);
    const px = p => { const v = p.clone().project(camera); return { x: (v.x + 1) / 2 * stage.clientWidth, y: (1 - v.y) / 2 * stage.clientHeight, back: v.z > 1 }; };
    const c = px(box.getCenter(new THREE.Vector3())), placed = [];
    // Nhãn nằm phía ngoài đường đo, không đè lên model
    anchors.forEach((a, i) => {
      const el = tagEls[i], q = px(a);
      if (el.innerHTML !== labels[i]) el.innerHTML = labels[i];
      const w = el.offsetWidth / 2, h = el.offsetHeight / 2, l = Math.hypot(q.x - c.x, q.y - c.y) || 1;
      const ux = (q.x - c.x) / l, uy = (q.y - c.y) / l, push = Math.min(w / (Math.abs(ux) || 1e-6), h / (Math.abs(uy) || 1e-6)) + 10;
      const r = { x: q.x + ux * push, y: q.y + uy * push, w, h };
      r.x = Math.min(Math.max(r.x, w + 8), stage.clientWidth - w - 8);
      for (const o of placed) if (Math.abs(r.x - o.x) < w + o.w + 4 && Math.abs(r.y - o.y) < h + o.h + 4) r.y = o.y + (r.y < o.y - h ? -1 : 1) * (h + o.h + 4);
      placed.push(r);
      el.style.visibility = q.back ? 'hidden' : 'visible';
      el.style.transform = `translate(${r.x - w}px, ${r.y - h}px)`;
    });
  }
  const draw = () => { if (!queued) { queued = true; requestAnimationFrame(render); } };
  controls.addEventListener('change', draw);
  controls.addEventListener('start', () => cancelAnimationFrame(anim));

  function resize() {
    if (!stage.clientWidth) return;
    renderer.setSize(stage.clientWidth, stage.clientHeight, false);
    const w = stage.clientWidth, h = stage.clientHeight;
    camera.aspect = w / h; camera.setViewOffset(w, h, covered() / 2, 0, w, h); draw();
  }
  new ResizeObserver(resize).observe(stage);

  function layout() {
    const m = maxDim();
    quad = '';
    human.position.set(box.min.x - Math.max(.45 * human.scale.y / 1.7, m * .12) - .1, 0, Math.max(box.max.z - .3, (box.min.z + box.max.z) / 2));
    const all = box.clone(); if (human.visible) all.expandByObject(human); all.expandByPoint(new THREE.Vector3(0, 0, 0));
    const r = all.getSize(new THREE.Vector3()).length() / 2, u = grid.material.uniforms;
    u.cell.value = 10 ** (Math.floor(Math.log10(r * 2)) - 1); u.fade.value = r * 7;
    if (r * 2 / u.cell.value > 45) u.cell.value *= 10;
    grid.scale.setScalar(r * 7); shadow.scale.setScalar(r * 7);
    sun.position.set(r * 1.2, r * 3, r * 1.6); sun.target.position.set(0, 0, 0);
    Object.assign(sun.shadow.camera, { left: -r * 2, right: r * 2, top: r * 2, bottom: -r * 2, near: r * .1, far: r * 8 });
    sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = r * .004;
    return all;
  }

  // Đưa camera về vừa khung. keep: giữ hướng đang nhìn
  function frame(keep, jump) {
    const all = layout(), c = all.getCenter(new THREE.Vector3());
    const dir = keep ? camera.position.clone().sub(controls.target).normalize() : new THREE.Vector3(.62, .36, 1).normalize();
    const cam = camera.clone(); cam.position.copy(dir); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const inv = cam.quaternion.clone().invert(), tv = Math.tan(camera.fov * Math.PI / 360), th = tv * camera.aspect * (1 - covered() / stage.clientWidth);
    let dist = 0; // khoảng cách nhỏ nhất để cả 8 góc nằm trong 78% khung hình
    for (let i = 0; i < 8; i++) {
      const p = new THREE.Vector3(i & 1 ? all.max.x : all.min.x, i & 2 ? all.max.y : all.min.y, i & 4 ? all.max.z : all.min.z).sub(c).applyQuaternion(inv);
      dist = Math.max(dist, p.z + Math.abs(p.x) / (th * .78), p.z + Math.abs(p.y) / (tv * .74));
    }
    const to = c.clone().addScaledVector(dir, dist), from = camera.position.clone(), t0 = controls.target.clone(), start = performance.now();
    cancelAnimationFrame(anim);
    const still = jump || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = now => {
      const k = still ? 1 : Math.min(1, (now - start) / 320), e = 1 - (1 - k) ** 3;
      camera.position.lerpVectors(from, to, e); controls.target.lerpVectors(t0, c, e); controls.update(); draw();
      if (k < 1) anim = requestAnimationFrame(step);
    };
    step(start);
  }

  return {
    renderer,
    setModel(object) {
      if (model) { scene.remove(model); dispose(model); }
      model = object; scene.add(model);
      model.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
      measure();
      const c = box.getCenter(new THREE.Vector3());
      model.position.x -= c.x; model.position.z -= c.z; // chỉ canh giữa ngang, giữ nguyên độ cao gốc
      measure();
      let triangles = 0;
      model.traverse(o => { if (o.isMesh) triangles += (o.geometry.index ?? o.geometry.attributes.position).count / 3 * (o.count ?? 1); });
      resize(); frame(false, true);
      return { x: size.x, y: size.y, z: size.z, bottom: box.min.y, triangles };
    },
    setLabels(l) { labels = l; draw(); },
    setBottom(y, jump) { model.position.y += y - box.min.y; measure(); frame(!jump, jump); },
    setHuman(on, cm) {
      if (on && !human.geometry.attributes.position) human.geometry = humanGeometry();
      human.visible = on; human.scale.setScalar(cm / 100); human.updateMatrixWorld();
      frame(true);
    },
    reset() { frame(false); },
    cell: () => grid.material.uniforms.cell.value,
  };
}
