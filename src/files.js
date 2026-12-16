// Gom file từ thao tác kéo thả hoặc hộp chọn file, rồi đọc thành scene three.js.
import { LoadingManager } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Lỗi có câu giải thích cho người dùng
export class FileError extends Error {
  constructor(title, note) { super(title); this.note = note; }
}

const walk = async (entry, path, out) => {
  if (entry.isFile) {
    out.set(path + entry.name, await new Promise((ok, no) => entry.file(ok, no)));
    return;
  }
  const reader = entry.createReader();
  for (;;) { // readEntries chỉ trả tối đa 100 mục mỗi lần
    const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
    if (!batch.length) return;
    for (const e of batch) await walk(e, `${path}${entry.name}/`, out);
  }
};

const walkHandle = async (handle, path, out) => {
  if (handle.kind === 'file') { out.set(path + handle.name, await handle.getFile()); return; }
  for await (const h of handle.values()) await walkHandle(h, `${path}${handle.name}/`, out);
};

export async function filesFromDrop(dataTransfer) {
  // Phải lấy hết ngay tại đây, dataTransfer rỗng sau await đầu tiên.
  // Chrome chặn webkitGetAsEntry().file() trên trang file://, nên ưu tiên getAsFileSystemHandle.
  const items = [...dataTransfer.items].filter(i => i.kind === 'file').map(i => {
    const entry = i.webkitGetAsEntry?.();
    return { entry, file: entry?.isDirectory ? null : i.getAsFile(), handle: entry?.isDirectory ? i.getAsFileSystemHandle?.() : null };
  });
  const out = new Map();
  for (const { entry, file, handle } of items) {
    if (file) out.set(file.name, file);
    else try { handle ? await walkHandle(await handle, '', out) : await walk(entry, '', out); }
    catch (e) {
      console.error(e);
      throw new FileError('Trình duyệt không cho đọc thư mục này', 'Hãy bấm Chọn file rồi chọn cùng lúc file .gltf, .bin và các ảnh. Hoặc dùng Chrome, Edge.');
    }
  }
  return out;
}

export const filesFromInput = input => new Map([...input.files].map(f => [f.name, f]));

// Chọn file model nằm ngoài cùng
export function pickModel(files) {
  const models = [...files.keys()].filter(p => /\.(glb|gltf)$/i.test(p))
    .sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  if (!models.length) {
    const only = files.size === 1 && [...files.keys()][0];
    throw new FileError(only ? `Không mở được ${only}` : 'Không thấy file .glb hay .gltf nào',
      only ? 'Chỉ đọc được .glb và .gltf. Hãy xuất lại file sang glTF 2.0.' : 'Hãy kéo file model hoặc thư mục có chứa model vào.');
  }
  return { path: models[0], count: models.length };
}

function readJson(buffer, name) {
  const broken = new FileError(`Không đọc được ${name}`, 'File bị hỏng hoặc chưa tải về đủ. Hãy xuất hoặc tải lại file.');
  const old = new FileError(`${name} là glTF bản cũ`, 'Chỉ đọc được glTF 2.0. Hãy xuất lại file theo bản 2.0.');
  let text;
  if (buffer.byteLength >= 20 && new DataView(buffer).getUint32(0, true) === 0x46546c67) {
    const v = new DataView(buffer);
    if (v.getUint32(4, true) < 2) throw old;
    if (v.getUint32(8, true) > buffer.byteLength || 20 + v.getUint32(12, true) > buffer.byteLength) throw broken;
    text = new TextDecoder().decode(new Uint8Array(buffer, 20, v.getUint32(12, true)));
  } else text = new TextDecoder().decode(buffer);
  let json;
  try { json = JSON.parse(text); } catch { throw broken; }
  if (!json?.asset) throw broken;
  if (parseFloat(json.asset.version) < 2) throw old;
  return json;
}

const clean = p => {
  const out = [];
  for (const s of p.split('/')) if (s === '..') out.pop(); else if (s && s !== '.') out.push(s);
  return out.join('/');
};
const decode = u => { try { return decodeURIComponent(u); } catch { return u; } };

let draco, ktx2;

export async function loadModel(files, path, renderer) {
  const name = path.split('/').pop(), dir = path.slice(0, path.length - name.length);
  const buffer = await files.get(path).arrayBuffer();
  const json = readJson(buffer, name);

  const find = uri => files.get(clean(dir + decode(uri)));
  const uris = [...(json.buffers ?? []), ...(json.images ?? [])].map(x => x.uri).filter(u => u && !/^(data|blob|https?):/i.test(u));
  const missing = [...new Set(uris)].filter(u => !find(u)).map(decode);
  if (missing.length) {
    const more = missing.length > 3 ? ` và ${missing.length - 3} file khác` : '';
    throw new FileError(`${name} thiếu file đi kèm`, `Không thấy ${missing.slice(0, 3).join(', ')}${more}. Hãy kéo cả thư mục vào.`);
  }

  const urls = [], manager = new LoadingManager();
  manager.setURLModifier(u => {
    const f = /^(data|blob|https?):/i.test(u) ? null : find(u);
    if (!f) return u;
    const url = URL.createObjectURL(f); urls.push(url); return url;
  });
  draco ??= new DRACOLoader();
  ktx2 ??= new KTX2Loader().detectSupport(renderer);
  const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(ktx2).setMeshoptDecoder(MeshoptDecoder);
  try {
    const gltf = await loader.parseAsync(buffer, '');
    return { name, object: gltf.scene ?? gltf.scenes[0] };
  } catch (e) {
    console.error(e);
    const unknown = (json.extensionsRequired ?? []).filter(x => String(e.message).includes(x));
    throw new FileError(`Không đọc được ${name}`, unknown.length
      ? `File dùng phần mở rộng chưa hỗ trợ: ${unknown.join(', ')}.`
      : `Dữ liệu trong file có lỗi. Chi tiết: ${e.message}`);
  } finally {
    urls.forEach(u => URL.revokeObjectURL(u));
  }
}
