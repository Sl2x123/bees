// Пчёлка с головой друга. Общая часть: её используют сайт (сцена.js) и редактор (редактор.js).
window.Пчёлка = (() => {
  // На телефоне пчёлки маленькие, а сил у него меньше: головы проще, картинки мельче, пряди реже
  const LITE = window.matchMedia("(pointer: coarse)").matches;

  const paint = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const add = (parent, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const point = (x, y, z) => new THREE.Vector3(x, y, z);
  const ball = (x, y, z) => new THREE.SphereGeometry(1, LITE ? 16 : 32, LITE ? 12 : 24).scale(x, y, z);
  const tube = (parent, points, radius, material) =>
    add(parent, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), LITE ? 16 : 32, radius, LITE ? 6 : 12), material);

  const white = paint("#fffaf0");
  const yellow = paint("#f7b41c");

  // Склеивает неподвижные одноцветные детали в несколько больших: рисовать одну проще, чем двадцать мелких.
  // Свой цвет у каждой детали остаётся
  function pack(group, parts) {
    group.updateWorldMatrix(true, true);
    const home = group.matrixWorld.clone().invert();
    const kinds = new Map(); // детали с одинаковым блеском и свечением
    for (const mesh of parts) {
      const m = mesh.material;
      if (mesh.isInstancedMesh || m.map || m.transparent) continue;
      const kind = [m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity].join();
      kinds.set(kind, [...(kinds.get(kind) || []), mesh]);
    }
    for (const meshes of kinds.values()) {
      const position = [];
      const normal = [];
      const color = [];
      const index = [];
      const p = new THREE.Vector3();
      for (const mesh of meshes) {
        const { geometry, material } = mesh;
        const place = home.clone().multiply(mesh.matrixWorld);
        const turn = new THREE.Matrix3().getNormalMatrix(place);
        const start = position.length / 3;
        const { position: at, normal: out } = geometry.attributes;
        for (let i = 0; i < at.count; i++) {
          position.push(...p.fromBufferAttribute(at, i).applyMatrix4(place).toArray());
          normal.push(...p.fromBufferAttribute(out, i).applyMatrix3(turn).normalize().toArray());
          color.push(...material.color.toArray());
        }
        const order = Array.from(geometry.index.array, (i) => i + start);
        // У зеркальных деталей (левое ухо) стороны вывернуты
        if (place.determinant() < 0) for (let i = 0; i < order.length; i += 3) [order[i], order[i + 1]] = [order[i + 1], order[i]];
        for (const i of order) index.push(i);
      }
      const shape = new THREE.BufferGeometry();
      shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      shape.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      shape.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
      shape.setIndex(index);
      const material = meshes[0].material.clone();
      material.color.set("#ffffff");
      material.vertexColors = true;
      const whole = add(group, shape, material);
      whole.castShadow = meshes.some((mesh) => mesh.castShadow);
      for (const mesh of meshes) mesh.removeFromParent();
    }
  }

  const meshesOf = (group) => {
    const found = [];
    group.traverse((part) => part.isMesh && found.push(part));
    return found;
  };

  // ---------- Пчела ----------
  // Внутри группы: вперёд +z, вверх +y

  const FACE = 1.6; // высота головы друга: больше = крупнее

  // Объёмная голова друга. Ширину даёт силуэт с фото, глубину — средняя форма головы,
  // нос, глаза и губы вылеплены по точкам с фото.
  // Возвращает функцию: угол вокруг головы и высота (0 макушка, 1 подбородок) → точка
  function headSurface(face, hairAt) {
    const smooth = THREE.MathUtils.smoothstep;
    const hill = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
    const [eyeA, eyeB] = face.глаза;
    const [noseX, noseY] = face.нос;
    const [mouthX, mouthY] = face.рот;
    const eyeY = (eyeA[1] + eyeB[1]) / 2;
    const both = (f) => f(eyeA) + f(eyeB);
    // Настоящий объём лица (если снят по фото): сетка поворот × высота, насколько лицо выступает
    const volume = face.объём;
    const volumeAt = (angle, v) => {
      const last = volume.length - 1;
      const [x, y] = [(angle / Math.PI + 0.5) * last, v * last];
      const [i, j] = [Math.min(last - 1, Math.floor(x)), Math.min(last - 1, Math.floor(y))];
      const line = (row) => THREE.MathUtils.lerp(row[i], row[i + 1], x - i);
      return THREE.MathUtils.lerp(line(volume[j]), line(volume[j + 1]), y - j) / 2000;
    };
    return (angle, v) => {
      const k = v * (face.края.length - 1);
      const [a, b] = [face.края[Math.floor(k)], face.края[Math.ceil(k)]];
      const left = THREE.MathUtils.lerp(a[0], b[0], k % 1);
      const right = THREE.MathUtils.lerp(a[1], b[1], k % 1);
      const top = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / 0.34)) ** 2));
      const bottom = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.86) / 0.14) ** 2));
      const hair = hairAt(angle, v) * Math.min(1, v / 0.06);
      const half = ((right - left) / 2) * Math.min(1, Math.sqrt(Math.min(v, 1 - v) / 0.035));
      const front = 0.335 * top * bottom;
      const behind = 0.43 * top * bottom * (1 - 0.5 * smooth(v, 0.55, 0.95));
      const shift = 0.085 * smooth(v, 0.8, 1); // подбородок выступает вперёд
      const c = Math.cos(angle);
      const x = (left + right) / 2 + (half + 0.012 * hair) * Math.sin(angle);
      let z = (c > 0 ? front * c ** 0.8 : behind * c) + shift + 0.028 * hair * c;
      if (c > 0 && volume) {
        z += volumeAt(angle, v);
      } else if (c > 0) {
        const ridge = smooth(v, eyeY - 0.03, noseY - 0.03) * (1 - smooth(v, noseY - 0.02, noseY + 0.03));
        z += Math.min(1, c * 2.5) * bottom * (
          // нос: спинка, кончик, крылья и впадины ноздрей
          0.05 * ridge * Math.exp(-(((x - noseX) / 0.055) ** 2))
          + 0.028 * hill(x, v, noseX, noseY - 0.045, 0.05, 0.04)
          + 0.022 * (hill(x, v, noseX - 0.065, noseY - 0.035, 0.03, 0.028) + hill(x, v, noseX + 0.065, noseY - 0.035, 0.03, 0.028))
          - 0.012 * (hill(x, v, noseX - 0.032, noseY - 0.002, 0.018, 0.01) + hill(x, v, noseX + 0.032, noseY - 0.002, 0.018, 0.01))
          // глаза: впадина, само глазное яблоко, надбровье
          + both((e) => -0.04 * hill(x, v, e[0], e[1], 0.085, 0.045)
            + 0.02 * hill(x, v, e[0], e[1], 0.05, 0.02)
            + 0.018 * hill(x, v, e[0], e[1] - 0.09, 0.1, 0.028))
          // щёки, поднятые улыбкой, и складки от носа к губам
          + 0.024 * (hill(x, v, noseX - 0.2, noseY - 0.03, 0.08, 0.075) + hill(x, v, noseX + 0.2, noseY - 0.03, 0.08, 0.075))
          - 0.008 * (hill(x, v, noseX - 0.125, noseY + 0.03, 0.022, 0.05) + hill(x, v, noseX + 0.125, noseY + 0.03, 0.022, 0.05))
          // губы и подбородок
          + 0.028 * hill(x, v, mouthX, mouthY, 0.16, 0.075)
          + 0.012 * hill(x, v, mouthX, mouthY - 0.037, 0.12, 0.013)
          + 0.016 * hill(x, v, mouthX, mouthY + 0.04, 0.1, 0.016)
          - 0.01 * hill(x, v, mouthX, mouthY + 0.085, 0.09, 0.02)
          + 0.014 * hill(x, v, mouthX, 0.94, 0.08, 0.04));
      }
      return point(x * FACE, (0.5 - v) * FACE, z * FACE);
    };
  }

  function headShape(surface) {
    const COLS = LITE ? 112 : 224;
    const ROWS = LITE ? 80 : 160;
    const position = [];
    const uv = [];
    const index = [];
    for (let j = 0; j <= ROWS; j++) {
      const v = (1 - Math.cos((j / ROWS) * Math.PI)) / 2;
      for (let i = 0; i <= COLS; i++) {
        position.push(...surface((i / COLS) * Math.PI * 2 - Math.PI, v).toArray());
        uv.push(i / COLS, 1 - v);
        if (i < COLS && j < ROWS) {
          const n = j * (COLS + 1) + i;
          index.push(n, n + COLS + 1, n + 1, n + 1, n + COLS + 1, n + COLS + 2);
        }
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    shape.setIndex(index);
    shape.computeVertexNormals();
    // Убираем шов на затылке
    const normal = shape.attributes.normal;
    for (let j = 0; j <= ROWS; j++) {
      const [a, b] = [j * (COLS + 1), j * (COLS + 1) + COLS];
      const n = point(normal.getX(a) + normal.getX(b), normal.getY(a) + normal.getY(b), normal.getZ(a) + normal.getZ(b)).normalize();
      normal.setXYZ(a, n.x, n.y, n.z);
      normal.setXYZ(b, n.x, n.y, n.z);
    }
    return shape;
  }

  // Нижний край кепки: надо лбом выше, к вискам и затылку опускается
  function capEdge(face, angle) {
    const a = Math.abs(angle);
    const smooth = THREE.MathUtils.smoothstep;
    return face.кепка.край + 0.13 * smooth(a, 0.1, 1.15) + 0.04 * smooth(a, 1.4, 2.6);
  }

  // Кепка: ткань одного цвета, спереди рисунок с фото, козырёк отдельной деталью
  function addCap(head, face, surface, photo) {
    const smooth = THREE.MathUtils.smoothstep;
    const { цвет, край } = face.кепка;
    const [w, h] = [1024, 600];
    const layer = () => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      return [canvas, canvas.getContext("2d", { willReadFrequently: true })];
    };
    const [front, frontPen] = layer();
    frontPen.drawImage(photo, 0, 0, w, h);
    const print = frontPen.getImageData(0, 0, w, h);
    const [cloth, pen] = layer();
    pen.fillStyle = цвет;
    pen.fillRect(0, 0, w, h);
    const base = pen.getImageData(0, 0, 1, 1).data;
    pen.fillStyle = "rgba(0, 0, 0, 0.3)";
    for (const turn of [-2, -1, 1, 2, 2.996]) pen.fillRect((turn / 6 + 0.5) * w, 0, 2, h); // швы
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      const high = smooth(v, 0.045, 0.09) * (1 - smooth(v, край - 0.06, край - 0.04));
      for (let x = 0; x < w; x++) {
        const angle = Math.abs((x + 0.5) / w - 0.5) * Math.PI * 2;
        const i = (y * w + x) * 4;
        // Берём с фото только рисунок: сама ткань уже нужного цвета
        const other = Math.hypot(print.data[i] - base[0], print.data[i + 1] - base[1], print.data[i + 2] - base[2]);
        print.data[i + 3] = 255 * high * (1 - smooth(angle, 0.45, 0.75)) * smooth(other, 45, 110);
      }
    }
    frontPen.putImageData(print, 0, 0);
    pen.drawImage(front, 0, 0);
    const map = new THREE.Texture(cloth);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;

    const grid = (cols, rows, at, uvAt, material) => {
      const position = [];
      const uv = [];
      const index = [];
      for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
          position.push(...at(i / cols, j / rows, j).toArray());
          uv.push(...uvAt(i / cols, j / rows));
          if (i < cols && j < rows) {
            const n = j * (cols + 1) + i;
            index.push(n, n + cols + 1, n + 1, n + 1, n + cols + 1, n + cols + 2);
          }
        }
      }
      const shape = new THREE.BufferGeometry();
      shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      shape.setIndex(index);
      shape.computeVertexNormals();
      return add(head, shape, material);
    };

    // Точка на кепке: немного снаружи головы
    const above = (angle, v, gap) => {
      const p = surface(angle, v);
      const out = point(p.x, Math.max(0, p.y - 0.1 * FACE), p.z).normalize();
      return p.addScaledVector(out, gap * FACE);
    };
    const ROWS = 48;
    const height = (angle, t) => Math.min(1, t * ROWS / (ROWS - 1)) * capEdge(face, angle);
    const turn = (s) => (s * 2 - 1) * Math.PI;
    grid(160, ROWS,
      (s, t, j) => above(turn(s), height(turn(s), t), j === ROWS ? 0.002 : 0.03), // последний ряд подвёрнут внутрь
      (s, t) => [s, 1 - height(turn(s), t)],
      new THREE.MeshStandardMaterial({
        map, roughness: 0.9, side: THREE.DoubleSide,
        color: "#7a7a7a", emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.6,
      }));

    const tone = new THREE.Color(цвет).multiplyScalar(0.7);
    const brim = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.9, side: THREE.DoubleSide, emissive: tone, emissiveIntensity: 0.3 });
    // Козырёк идёт вперёд от края и чуть вниз; верх и низ сходятся по кромке
    for (const thick of [0, 0.012]) {
      grid(64, 12, (s, t) => {
        const side = s * 2 - 1;
        const angle = side * 1.05;
        const reach = 0.2 * FACE * (1 - Math.abs(side) ** 2.6) * t;
        const p = above(angle, capEdge(face, angle) - 0.008, 0.028);
        return p.add(point(0, -0.22 * reach - thick * FACE * Math.sqrt(1 - t * t), reach));
      }, (s, t) => [s, t], brim);
    }
  }

  // Пряди только сзади и по бокам. Спереди остаётся настоящая причёска с фото: по ней узнают человека
  function addHair(head, face, surface, hairAt, colorAt) {
    // Пряди у каждой головы всегда ложатся одинаково
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const COUNT = LITE ? 5000 : 7500;
    const way = face.чёлка || -1; // куда зачёсана чёлка: -1 влево, 1 вправо
    const strand = new THREE.ConeGeometry((LITE ? 0.0092 : 0.0075) * FACE, 1, LITE ? 3 : 5, LITE ? 2 : 3, LITE).translate(0, 0.5, 0);
    // Кончик пряди загибается к голове
    const p = strand.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 0.022 * p.getY(i) ** 2);
    strand.computeVertexNormals();
    const locks = new THREE.InstancedMesh(strand, new THREE.MeshStandardMaterial({ roughness: 0.62 }), COUNT);
    const basis = new THREE.Matrix4();
    let made = 0;
    for (let tries = 0; made < COUNT && tries < COUNT * 12; tries++) {
      const angle = (random() * 2 - 1) * Math.PI;
      const v = 0.004 + 0.72 * random() ** 1.25;
      if (hairAt(angle, v) < 0.6) continue;
      if (face.кепка && v < capEdge(face, angle) - 0.03) continue; // под кепкой волос не видно
      if (random() > THREE.MathUtils.smoothstep(Math.abs(angle), 0.7, 1.45)) continue;
      const fringe = 1 - THREE.MathUtils.smoothstep(Math.abs(angle), 0.7, 1.35); // 1 — чёлка, 0 — бока
      // Прядь чёлки не должна заходить на лоб
      if (fringe > 0 && (hairAt(angle, v + 0.05) < 0.5 || hairAt(angle + 0.12 * way, v + 0.03) < 0.5)) continue;
      const at = surface(angle, v);
      const down = surface(angle, v + 0.01).sub(at).normalize();
      const across = surface(angle + 0.02, v).sub(at).normalize();
      const out = down.clone().cross(across).normalize();
      if (out.dot(at) < 0) out.negate();
      const sweep = (random() - 0.5) * 0.7 + way * 1.5 * fringe * THREE.MathUtils.smoothstep(v, 0.02, 0.12);
      // Собранные волосы зачёсаны от лица к затылку
      if (face.назад) down.multiplyScalar(0.35).addScaledVector(across, Math.sign(angle) * 1.2 * Math.min(1, (Math.PI - Math.abs(angle)) * 2));
      const along = down.addScaledVector(across, face.назад ? sweep * 0.25 : sweep).addScaledVector(out, 0.1 + 0.14 * random()).normalize();
      const right = along.clone().cross(out).normalize();
      const normal = right.clone().cross(along).normalize();
      const length = FACE * (0.06 + 0.05 * random()) * (v > 0.45 ? 0.6 : 1);
      basis.makeBasis(right, along.clone().multiplyScalar(length), normal).setPosition(at.addScaledVector(out, -0.004));
      locks.setMatrixAt(made, basis);
      locks.setColorAt(made, colorAt(angle, v).multiplyScalar(1.05 + 0.85 * random() ** 1.5));
      made++;
    }
    locks.count = made;
    locks.castShadow = locks.receiveShadow = true;
    head.add(locks);
  }

  // Длинные волосы: от пробора спадают по бокам лица и сзади ниже подбородка
  function addLongHair(head, face, surface, picture) {
    const { край, проём, низ, шапка, запас = 0.02 } = face.длинные; // запас — просвет между лицом и волосами
    const smooth = THREE.MathUtils.smoothstep;
    const ROWS = LITE ? 75 : 150;
    const COLS = LITE ? 64 : 128;
    const at = (list, v) => {
      const k = Math.min(1, v / низ) * (list.length - 1);
      const [a, b] = [list[Math.floor(k)], list[Math.ceil(k)]];
      return [0, 1].map((i) => THREE.MathUtils.lerp(a[i], b[i], k % 1));
    };
    // Полуширина головы под волосами, чтобы волосы нигде не проваливались внутрь
    const under = (v) => surface(Math.PI / 2, v).x / FACE;
    const position = [];
    const uv = [];
    const index = [];
    for (let j = 0; j <= ROWS; j++) {
      for (let i = 0; i <= COLS; i++) {
        const s = i / COLS;
        const tip = 1 - 0.022 * (1 + Math.sin(s * 19 + 1)) - 0.008 * Math.sin(s * 67); // концы чуть неровные
        const v = (1 - Math.cos((j / ROWS) * Math.PI * 0.5)) * низ * tip;
        const [left, right] = at(край, v);
        const [faceLeft, faceRight] = at(проём, v);
        const hat = шапка ? 0.03 * (1 - smooth(v, шапка - 0.004, шапка + 0.008)) : 0; // шапка толще волос
        const lift = (0.018 + hat) * Math.min(1, v / 0.12);
        const middle = (left + right) / 2;
        const half = (right - left) / 2;
        const arc = (x) => Math.asin(THREE.MathUtils.clamp((x - middle) / half, -1, 1));
        const from = arc(faceRight);
        const angle = from + s * (Math.PI * 2 + arc(faceLeft) - from);
        const c = Math.cos(angle);
        const top = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / 0.34)) ** 2));
        const round = Math.min(1, Math.sqrt(v / 0.035));
        const x = middle + (half * round + lift) * Math.sin(angle);
        const front = 0.335 - 0.11 * smooth(v, 0.2, 0.65) - 0.09 * smooth(v, 0.8, 1.2);
        const behind = 0.43 - 0.1 * smooth(v, 0.45, 0.95);
        let z = (c > 0 ? front * c ** 0.8 : behind * c) * top + lift * c;
        const wide = under(Math.min(v, 0.97));
        if (c > 0 && v < 0.97 && Math.abs(x) < wide) {
          z = Math.max(z, surface(Math.asin(x / wide), v).z / FACE + (запас + hat) * Math.min(1, v / 0.12));
        }
        position.push(x * FACE, (0.5 - v) * FACE, z * FACE);
        uv.push(s, 1 - v / низ);
        if (i < COLS && j < ROWS) {
          const n = j * (COLS + 1) + i;
          index.push(n, n + 1, n + COLS + 1, n + 1, n + COLS + 2, n + COLS + 1);
        }
      }
    }
    const shape = new THREE.BufferGeometry();
    shape.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    shape.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    shape.setIndex(index);
    shape.computeVertexNormals();
    const map = new THREE.Texture(picture);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.needsUpdate = true;
    const hair = add(head, shape, new THREE.MeshStandardMaterial({
      map, bumpMap: map, bumpScale: 1.2, roughness: 0.6, side: THREE.DoubleSide,
      color: "#8c8c8c", emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.55,
    }));
    hair.userData.long = true;
  }

  function addHoop(parent, face) {
    const [tone, size] = face.серьги;
    const metal = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.3, metalness: 0.4 });
    return add(parent, new THREE.TorusGeometry(size, 0.006, 10, 40), metal);
  }

  // Под длинными волосами ушей не видно: серьга висит у края волос, рядом со щекой
  function addLooseHoop(head, face, surface, side) {
    const { проём, низ } = face.длинные;
    const size = face.серьги[1];
    const v = 0.71;
    const edge = проём[Math.round((v / низ) * (проём.length - 1))][side < 0 ? 0 : 1];
    const wide = Math.abs(surface(side * Math.PI / 2, v).x) / FACE;
    const spot = surface(side * Math.asin(Math.min(0.99, Math.abs(edge) / wide)), v);
    const hoop = addHoop(head, face);
    hoop.scale.setScalar(FACE);
    hoop.position.set(spot.x + side * 0.03 * FACE, spot.y - size * FACE, spot.z - 0.025 * FACE);
    hoop.rotation.y = side * 0.5;
  }

  // Ухо: раковина, завиток по краю, внутренняя складка и мочка
  function addEar(head, face, surface, side) {
    const skin = (light) => {
      const tone = new THREE.Color(face.уши[side < 0 ? 0 : 1]).multiplyScalar(light);
      return new THREE.MeshStandardMaterial({ color: tone, roughness: 0.8, emissive: face.уши[side < 0 ? 0 : 1], emissiveIntensity: 0.25 });
    };
    const ear = new THREE.Group();
    add(ear, ball(0.02, 0.078, 0.045), skin(0.8));
    const rim = (scale, x) => [[0.042, -0.035], [0.05, 0.02], [0.03, 0.075], [-0.012, 0.088], [-0.046, 0.055], [-0.048, 0], [-0.03, -0.055], [0.006, -0.085]]
      .map(([z, y]) => point(x, y * scale, z * scale));
    tube(ear, rim(1, 0.012), 0.0115, skin(1.04));
    tube(ear, rim(0.6, 0.016), 0.008, skin(0.98));
    add(ear, ball(0.016, 0.026, 0.022), skin(1.02)).position.set(0.008, -0.082, 0.012);
    add(ear, ball(0.012, 0.018, 0.012), skin(1)).position.set(0.014, -0.012, 0.04);
    if (face.серьги) {
      const hoop = addHoop(ear, face);
      hoop.position.set(0.02, -0.095 - face.серьги[1], 0.012);
      hoop.rotation.y = 0.9;
    }
    ear.scale.set(side * FACE, FACE, FACE);
    ear.position.copy(surface(side * 1.5, 0.61));
    ear.position.x += side * 0.012 * FACE;
    ear.rotation.set(-0.12, side * -0.38, 0);
    head.add(ear);
  }

  // Очки: две линзы по контуру с фото, перемычка и дужки до ушей
  function addGlasses(head, face, surface) {
    const [tone, thick] = face.оправа || ["#1d1c20", 0.0055];
    const metal = new THREE.MeshStandardMaterial({ color: tone, roughness: 0.35, metalness: 0.3 });
    const glass = new THREE.MeshStandardMaterial({
      color: "#ffffff", roughness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide,
    });
    const middle = (face.глаза[0][0] + face.глаза[1][0]) / 2;
    const lens = face.очки;
    // Насколько оправа огибает лицо: подбираем, чтобы она прилегала
    const skins = lens.flatMap(([x, v]) => [-1, 1].map((side) => {
      const wide = Math.abs(surface(Math.PI / 2, v).x) / FACE;
      return [x, surface(Math.asin(Math.min(0.97, x / wide)) * side, v).z / FACE];
    }));
    let bend = 1.1;
    let loose = Infinity;
    for (let b = 0.8; b <= 2.6; b += 0.1) {
      const most = Math.max(...skins.map(([x, z]) => z + b * x * x));
      const gap = skins.reduce((sum, [x, z]) => sum + most - b * x * x - z, 0);
      if (gap < loose) [loose, bend] = [gap, b];
    }
    // Оправа стоит чуть впереди самого выступающего места под ней
    const inner = lens.reduce((a, b) => (b[0] < a[0] ? b : a));
    const bridge = surface(0, inner[1] - 0.012).z / FACE;
    const front = Math.max(bridge, ...skins.map(([x, z]) => z + bend * x * x)) + 0.012;
        const at = (x, v) => point((middle + x) * FACE, (0.5 - v) * FACE, (front - bend * x * x) * FACE);
    const outer = lens.reduce((a, b) => (b[0] > a[0] ? b : a));
    const top = Math.min(...lens.map((p) => p[1]));
    for (const side of [-1, 1]) {
      const rim = lens.map(([x, v]) => at(side * x, v));
      const loop = new THREE.CatmullRomCurve3(rim, true);
      add(head, new THREE.TubeGeometry(loop, LITE ? 48 : 96, thick * FACE, LITE ? 5 : 8, true), metal);
      const centre = rim.reduce((sum, p) => sum.add(p), point(0, 0, 0)).divideScalar(rim.length);
      const pane = [];
      const edge = loop.getPoints(48);
      for (let i = 0; i < 48; i++) pane.push(...centre.toArray(), ...edge[i].toArray(), ...edge[i + 1].toArray());
      const sheet = new THREE.BufferGeometry();
      sheet.setAttribute("position", new THREE.Float32BufferAttribute(pane, 3));
      sheet.computeVertexNormals();
      const mesh = add(head, sheet, glass);
      mesh.castShadow = mesh.receiveShadow = false;

      const hinge = top + 0.03;
      // Дужка лежит на виске; под пышной причёской она прячется в волосы
      const beside = (angle, v, gap) => {
        const spot = surface(side * angle, v);
        const temple = Math.abs(surface(side * angle, 0.62).x) + 0.045 * FACE;
        spot.x = side * Math.min(Math.abs(spot.x) + gap * FACE, temple);
        return spot;
      };
      tube(head, [
        at(side * (outer[0] - 0.004), hinge),
        at(side * (outer[0] + 0.03), hinge),
        beside(1.12, hinge + 0.005, 0.035),
        beside(1.4, hinge + 0.015, 0.035),
        beside(1.66, hinge + 0.06, 0.03),
      ], thick * 1.45 * FACE, metal);
    }
    const nose = inner[1] - 0.012;
    tube(head, [at(-inner[0], nose), at(0, nose - 0.008), at(inner[0], nose)], thick * 1.2 * FACE, metal);
  }

  // Картинка приходит строкой (сайт) или уже готовым холстом (редактор)
  const loadPicture = (source) => typeof source !== "string" ? Promise.resolve(source) : new Promise((done, fail) => {
    const picture = new Image();
    picture.onload = () => done(picture);
    picture.onerror = fail;
    picture.src = source;
  });

  // На телефоне большие картинки забивают память, и страница может закрыться
  function fit(picture, width) {
    if (!LITE || picture.width <= width) return picture;
    const canvas = Object.assign(document.createElement("canvas"), { width, height: Math.round((picture.height * width) / picture.width) });
    canvas.getContext("2d").drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  async function addFace(head, face) {
    const [photo, relief] = await Promise.all([
      loadPicture(face.фото).then((picture) => fit(picture, 1024)),
      loadPicture(face.рельеф).then((picture) => fit(picture, 512)),
    ]);
    const texture = (picture) => {
      const map = new THREE.Texture(picture);
      map.anisotropy = 8;
      map.needsUpdate = true;
      return map;
    };
    const map = texture(photo);
    map.colorSpace = THREE.SRGBColorSpace;

    // Уменьшенные копии картинок, чтобы узнавать цвет и где волосы (1 — волосы, 0 — кожа)
    const [w, h] = [256, 150];
    const reader = (picture) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const pen = canvas.getContext("2d");
      pen.drawImage(picture, 0, 0, w, h);
      const pixels = pen.getImageData(0, 0, w, h).data;
      return (angle, v) => {
        const x = Math.min(w - 1, Math.max(0, Math.floor((angle / (Math.PI * 2) + 0.5) * w)));
        const y = Math.min(h - 1, Math.max(0, Math.floor(v * h)));
        return pixels.subarray((y * w + x) * 4, (y * w + x) * 4 + 3);
      };
    };
    const reliefAt = reader(relief);
    const photoAt = reader(photo);
    const hairAt = (angle, v) => reliefAt(angle, v)[1] / 255;
    const colorAt = (angle, v) => {
      const [r, g, b] = photoAt(angle, v);
      return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    };

    const surface = headSurface(face, face.длинные ? () => 0 : hairAt);
    // Часть цвета светится сама, чтобы тень не искажала лицо
    const skull = add(head, headShape(surface), new THREE.MeshStandardMaterial({
      map, bumpMap: texture(relief), bumpScale: 0.5, roughness: 0.85,
      color: "#5c5c5c", emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.74,
    }));
    if (face.длинные) {
      addLongHair(head, face, surface, fit(await loadPicture(face.длинные.фото), 768));
      if (face.серьги) for (const side of [-1, 1]) addLooseHoop(head, face, surface, side);
    } else {
      addHair(head, face, surface, hairAt, colorAt);
      addEar(head, face, surface, -1);
      addEar(head, face, surface, 1);
    }
    if (face.кепка) addCap(head, face, surface, photo);
    if (face.очки) addGlasses(head, face, surface);
    head.userData.map = map;
    // Мелочи тени почти не добавляют, а считать её приходится для каждой
    if (LITE) {
      const parts = meshesOf(head);
      for (const part of parts) part.castShadow = part === skull || !!part.userData.long;
      pack(head, parts);
    }
  }

  function makeBee(friend) {
    const bee = new THREE.Group();
    bee.userData.wings = [];
    const dark = paint("#33241a");

    // Тело: одно яйцо из жёлтых и тёмных колец
    const rings = [0, 0.2, 0.36, 0.5, 0.64, 0.78, 1];
    for (let i = 0; i < rings.length - 1; i++) {
      const ring = new THREE.SphereGeometry(1, 40, 10, 0, Math.PI * 2, rings[i] * Math.PI, (rings[i + 1] - rings[i]) * Math.PI);
      add(bee, ring.rotateX(Math.PI / 2).scale(0.4, 0.39, 0.6), i % 2 ? dark : yellow);
    }
    add(bee, new THREE.ConeGeometry(0.05, 0.16, 16).rotateX(-Math.PI / 2).translate(0, 0, -0.65), dark);

    if (LITE) pack(bee, meshesOf(bee));

    // Голова: лицо друга из фото, а если фото нет — нарисованная
    const head = new THREE.Group();
    bee.add(head);
    bee.userData.head = head;
    bee.userData.ready = friend ? addFace(head, friend) : Promise.resolve();
    if (!friend) add(head, ball(0.27, 0.27, 0.25), yellow);
    head.position.set(0, friend ? 0.62 : 0.07, friend ? 0.78 : 0.58);
    const antenna = friend
      ? [[0.18, 0.7, 0.02], [0.23, 0.94, 0.06], [0.36, 1.03, 0.14]]
      : [[0.08, 0.22, 0.06], [0.12, 0.38, 0.1], [0.2, 0.45, 0.2]];
    for (const side of [-1, 1]) {
      if (!friend) add(head, ball(0.045, 0.06, 0.03).translate(side * 0.11, 0.04, 0.225), dark);
      const line = antenna.map(([x, y, z]) => point(side * x, y, z));
      tube(head, line, 0.018, dark);
      add(head, ball(0.045, 0.045, 0.045), dark).position.copy(line[2]);

      // Крылья: большое и маленькое
      for (const [size, z, sweep] of [[1, 0.08, 0.25], [0.7, -0.08, 0.75]]) {
        const root = new THREE.Group();
        root.position.set(side * 0.09, 0.33, z);
        root.scale.set(side * size, size, size);
        add(root, ball(0.36, 0.03, 0.19).translate(0.34, 0, 0), white).rotation.set(0, sweep, 1.15, "YZX");
        if (LITE) for (const wing of root.children) wing.castShadow = false;
        bee.add(root);
        bee.userData.wings.push({ root, side });
      }
    }
    return bee;
  }

  return { LITE, FACE, paint, pack, add, point, ball, tube, yellow, white, headSurface, headShape, makeBee };
})();
