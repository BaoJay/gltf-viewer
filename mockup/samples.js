// Model mẫu dựng bằng code, chỉ dùng cho mockup.
import * as THREE from 'three';
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .7, ...o });
const add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
const box = (...a) => new THREE.BoxGeometry(...a);

export const samples = {
  shelter() {
    const g = new THREE.Group(), steel = mat(0x4d5a5e, { metalness: .3 }), wood = mat(0xa9794f), roof = mat(0x3d6b57);
    const glass = mat(0xb9d4d8, { transparent: true, opacity: .4, roughness: .1 });
    for (const x of [-1.9, 0, 1.9]) { add(g, box(.09, 2.45, .09), steel, x, 1.225, -.6); add(g, box(.08, .08, 1.3), steel, x, 2.46, -.05); }
    add(g, box(4.2, .15, 1.6), roof, 0, 2.575, 0);
    add(g, box(3.7, 1.7, .02), glass, 0, 1.3, -.6);
    add(g, box(.02, 1.7, 1), glass, -1.9, 1.3, -.1);
    for (const z of [-.42, -.28, -.14]) add(g, box(2.6, .05, .12), wood, .2, .45, z);
    for (const x of [-.9, 1.3]) add(g, box(.07, .43, .4), steel, x, .215, -.28);
    return { name: 'nha-cho-xe-buyt.glb', object: g };
  },
  chair() {
    const g = new THREE.Group(), w = mat(0xb5835a), c = mat(0x5f7a68);
    for (const x of [-.19, .19]) { add(g, box(.04, .44, .04), w, x, .22, .2); add(g, box(.04, .86, .04), w, x, .43, -.22); }
    add(g, box(.44, .05, .48), c, 0, .455, 0);
    for (const y of [.62, .72, .82]) add(g, box(.36, .05, .02), w, 0, y, -.22);
    return { name: 'ghe-go.glb', object: g };
  },
  lamp() {
    const g = new THREE.Group(), s = mat(0x434b4d, { metalness: .3 }), l = mat(0xf3e2b0);
    add(g, new THREE.CylinderGeometry(.16, .2, .4, 24), s, 0, .2, 0);
    add(g, new THREE.CylinderGeometry(.05, .08, 5.4, 24), s, 0, 3.1, 0);
    add(g, box(1.5, .07, .07), s, .7, 5.8, 0);
    add(g, box(.6, .1, .24), s, 1.4, 5.75, 0);
    add(g, box(.5, .03, .18), l, 1.4, 5.69, 0);
    g.position.y = .35;
    return { name: 'den-duong-pho.glb', object: g };
  },
};
