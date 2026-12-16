import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/latin-500.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-500.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/red-hat-mono/latin-500.css';
import './style.css';
import { FileError, filesFromDrop, filesFromInput, loadModel, pickModel } from './files.js';
import { createScene } from './scene.js';

const $ = id => document.getElementById(id);
const vi = (n, d) => n.toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
const ASK = ['Kéo file glTF 2.0 vào đây', 'Nhận .glb, .gltf hoặc cả thư mục'];
let view = null, info = null, unit = null, snapped = false, opened = false, job = 0;

// Cả ba số đo dùng chung một đơn vị để so được với nhau
const pickUnit = m => m >= 1 ? ['m', 1, 2] : m >= .1 ? ['cm', 100, 1] : ['mm', 1000, 1];
const fmt = v => `${vi(v * unit[1], unit[2])} ${unit[0]}`;
const short = v => v >= 1 ? `${vi(v, 0)} m` : v >= .01 ? `${vi(v * 100, 0)} cm` : `${vi(v * 1000, 0)} mm`;

function showStart(state, [title, note] = ASK) {
  document.body.dataset.screen = state;
  $('dropTitle').textContent = title; $('dropNote').textContent = note;
  $('pick').style.visibility = state === 'loading' ? 'hidden' : 'visible';
}
function overlay(text) { $('overlay').hidden = !text; $('overlayText').textContent = text ?? ''; }
function notice(bad, title, note) {
  $('notice').hidden = !title; $('notice').classList.toggle('bad', bad);
  const strong = document.createElement('strong'), p = document.createElement('p');
  strong.textContent = title ?? ''; p.textContent = note ?? '';
  $('notice').replaceChildren(strong, p);
}

// Đang xem model mà mở file lỗi thì giữ nguyên model cũ, chỉ báo trong panel
async function open(getFiles) {
  const id = ++job;
  try {
    const files = await getFiles();
    if (!files.size || id !== job) { if (id === job) idle(); return; }
    const { path, count } = pickModel(files), name = path.split('/').pop();
    opened ? overlay(`Đang đọc ${name}`) : showStart('loading', [`Đang đọc ${name}`, 'File lớn có thể mất vài giây']);
    await new Promise(r => setTimeout(r, 50)); // để chữ "Đang đọc" kịp hiện trước khi máy bận
    try { view ??= createScene($('canvas'), [...$('tags').children]); }
    catch { throw new FileError('Trình duyệt chưa hiện được 3D', 'Hãy bật tăng tốc phần cứng (WebGL) trong cài đặt trình duyệt rồi mở lại.'); }
    const model = await loadModel(files, path, view.renderer);
    if (id !== job) return;
    if (!hasShape(model.object)) throw new FileError(`${name} không có hình khối nào`, 'File đọc được nhưng bên trong không chứa mesh.');
    showModel(model);
    notice(false, ...(count > 1 ? [`Thư mục có ${count} model`, `Đang xem ${path}. Muốn xem model khác, hãy kéo riêng file đó vào.`] : []));
    overlay();
  } catch (e) {
    if (id !== job) return;
    if (!(e instanceof FileError)) { console.error(e); e = new FileError('Không mở được file', `Chi tiết: ${e.message}`); }
    overlay();
    opened ? notice(true, e.message, e.note) : showStart('error', [e.message, e.note]);
  }
}
const idle = () => { overlay(); if (!opened) showStart('empty'); };
const hasShape = root => { let n = 0; root.traverse(o => { n += o.geometry?.attributes.position?.count ?? 0; }); return n > 0; };

function showModel({ name, object }) {
  opened = true;
  document.body.dataset.screen = 'viewer'; document.title = `${name} - glTF viewer`;
  $('start').hidden = true; $('viewer').hidden = false;
  info = view.setModel(object);
  const max = Math.max(info.x, info.y, info.z);
  unit = pickUnit(max);
  const long = info.x >= info.z, L = Math.max(info.x, info.z), W = Math.min(info.x, info.z);
  $('fileName').textContent = name;
  $('vL').textContent = fmt(L); $('vW').textContent = fmt(W); $('vH').textContent = fmt(info.y);
  $('vT').textContent = vi(info.triangles, 0);
  const tag = (t, v) => `${t} <b>${fmt(v)}</b>`;
  view.setLabels([tag(long ? 'Dài' : 'Rộng', info.x), tag(long ? 'Rộng' : 'Dài', info.z), tag('Cao', info.y)]);
  $('ground').hidden = Math.abs(info.bottom) <= .005 * max;
  snapped = Math.abs(info.bottom) > 2 * max; // lệch quá xa thì tự hạ xuống nền, nếu không model chỉ còn một chấm
  ground(); human();
  view.setBottom(snapped ? 0 : info.bottom, true); scale();
}
const scale = () => { $('scale').textContent = `1 ô lưới = ${short(view.cell())}`; };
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
  scale();
}

$('pick').onclick = $('other').onclick = () => $('file').click();
$('file').onchange = () => { const files = filesFromInput($('file')); $('file').value = ''; open(() => files); };
$('reset').onclick = () => view.reset();
$('snap').onclick = () => { snapped = !snapped; view.setBottom(snapped ? 0 : info.bottom); ground(); scale(); };
$('human').onchange = human;
$('height').oninput = human;

let depth = 0;
const hasFiles = e => e.dataTransfer?.types.includes('Files');
const dragging = on => {
  if (opened) overlay(on ? 'Thả để mở file này' : null);
  else showStart(on ? 'drag' : 'empty', on ? ['Thả để mở file', ASK[1]] : ASK);
};
addEventListener('dragenter', e => { if (hasFiles(e)) { e.preventDefault(); if (!depth++) dragging(true); } });
addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
addEventListener('dragleave', e => { if (hasFiles(e) && !--depth) dragging(false); });
addEventListener('drop', e => {
  if (!hasFiles(e)) return;
  e.preventDefault(); depth = 0;
  const files = filesFromDrop(e.dataTransfer);
  open(() => files);
});

showStart('empty');
