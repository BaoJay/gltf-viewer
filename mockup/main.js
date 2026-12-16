import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/red-hat-mono/latin-500.css';
import './style.css';
import { samples } from './samples.js';
import { createScene } from './scene.js';

const $ = id => document.getElementById(id);
const vi = (n, d) => n.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const START = {
  empty: ['Kéo file glTF 2.0 vào đây', 'Nhận .glb, .gltf hoặc cả thư mục'],
  drag: ['Thả để mở file', 'Nhận .glb, .gltf hoặc cả thư mục'],
  loading: ['Đang đọc nha-cho-xe-buyt.glb', 'File lớn có thể mất vài giây'],
  error: ['Không mở được ban-lam-viec.fbx', 'Chỉ đọc được .glb và .gltf. Hãy xuất lại file sang glTF 2.0.'],
};
let view = null, info = null, unit = null, timer = 0, snapped = false;

// Cả ba số đo dùng chung một đơn vị để so được với nhau
const pickUnit = m => m >= 1 ? ['m', 1, 2] : m >= .1 ? ['cm', 100, 1] : ['mm', 1000, 1];
const fmt = v => `${vi(v * unit[1], unit[2])} ${unit[0]}`;
const short = v => v >= 1 ? `${vi(v, 0)} m` : v >= .01 ? `${vi(v * 100, 0)} cm` : `${vi(v * 1000, 0)} mm`;

function mark(name) {
  document.querySelectorAll('[data-go]').forEach(b => b.setAttribute('aria-current', b.dataset.go === name));
}
function showStart(name) {
  clearTimeout(timer);
  document.body.dataset.screen = name;
  $('viewer').hidden = true; $('start').hidden = false;
  [$('dropTitle').textContent, $('dropNote').textContent] = START[name];
  $('pick').style.visibility = name === 'loading' ? 'hidden' : 'visible';
  mark(name);
}
function showModel(key) {
  clearTimeout(timer);
  document.body.dataset.screen = 'viewer';
  $('start').hidden = true; $('viewer').hidden = false;
  view ??= createScene($('canvas'), [...$('tags').children]);
  const { name, object } = samples[key]();
  info = view.setModel(object);
  unit = pickUnit(Math.max(info.x, info.y, info.z));
  const long = info.x >= info.z, L = Math.max(info.x, info.z), W = Math.min(info.x, info.z);
  $('fileName').textContent = name;
  $('vL').textContent = fmt(L); $('vW').textContent = fmt(W); $('vH').textContent = fmt(info.y);
  $('vT').textContent = vi(info.triangles, 0);
  const tag = (t, v) => `${t} <b>${fmt(v)}</b>`;
  view.setLabels([tag(long ? 'Dài' : 'Rộng', info.x), tag(long ? 'Rộng' : 'Dài', info.z), tag('Cao', info.y)]);
  $('ground').hidden = Math.abs(info.bottom) <= .005 * Math.max(info.x, info.y, info.z);
  snapped = false; ground();
  human(); mark(key);
}
function ground() {
  const gap = fmt(Math.abs(info.bottom)), up = info.bottom > 0;
  $('groundText').textContent = snapped
    ? `Đang xem ở vị trí chạm nền. File gốc vẫn ${up ? 'lơ lửng' : 'chìm'} ${gap}.`
    : up ? `Model đang lơ lửng, cách mặt nền ${gap}.` : `Model đang chìm ${gap} dưới mặt nền.`;
  $('snap').textContent = snapped ? 'Về vị trí gốc' : 'Xem khi chạm nền';
}
function human() {
  const on = $('human').checked, cm = $('height').valueAsNumber;
  $('humanMore').hidden = !on;
  if (!$('height').validity.valid || !cm) { $('ratio').textContent = 'Nhập từ 50 đến 250 cm.'; return; }
  view.setHuman(on, cm);
  const r = info.y / (cm / 100);
  $('ratio').textContent = Math.abs(r - 1) < .05 ? 'Model cao gần bằng người.' : r > 1 ? `Model cao gấp ${vi(r, 1)} lần người.` : `Model cao bằng ${vi(r * 100, 0)}% người.`;
  $('scale').textContent = `1 ô lưới = ${short(view.cell())}`;
}
const load = () => { showStart('loading'); timer = setTimeout(showModel, 900, 'shelter'); };

$('pick').onclick = load;
$('other').onclick = load;
$('reset').onclick = () => view.reset();
$('snap').onclick = () => { snapped = !snapped; view.setBottom(snapped ? 0 : info.bottom); ground(); };
$('human').onchange = human;
$('height').oninput = human;
$('mockbtns').onclick = e => {
  const go = e.target.dataset.go;
  if (go) samples[go] ? showModel(go) : showStart(go);
};

// Kéo thả thật để cảm nhận thao tác, nhưng luôn mở model mẫu
let depth = 0;
const dragging = on => {
  if (!$('viewer').hidden) { $('overlay').hidden = !on; return; }
  showStart(on ? 'drag' : 'empty');
};
addEventListener('dragenter', e => { e.preventDefault(); if (!depth++) dragging(true); });
addEventListener('dragover', e => e.preventDefault());
addEventListener('dragleave', () => { if (!--depth) dragging(false); });
addEventListener('drop', e => { e.preventDefault(); depth = 0; $('overlay').hidden = true; load(); });

showStart('empty');
