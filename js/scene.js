// 3D-сцена в минималистичном стиле: поле на весь экран, посередине ромашка, пчёлы летают по всему полю лицом к зрителю.
(() => {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    document.body.innerHTML = "<p>Этот браузер не показывает 3D. Попробуй открыть страницу в Chrome или Safari.</p>";
    return;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#a0bf5d");
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute("role", "img");
  renderer.domElement.setAttribute("aria-label", "Зелёное поле, посередине ромашка, по всему полю летают пчёлы с лицами друзей");
  document.body.append(renderer.domElement);

  // Сама пчёлка и её голова — в файле пчёлка.js, им же пользуется редактор
  const { paint, add, point, ball, tube, yellow, white, makeBee, LITE } = window.Пчёлка;

  // ---------- Камера и свет ----------

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  camera.position.set(60, 27.6, 60); // среднее число — высота: меньше = ниже угол
  camera.lookAt(0, 2.1, 0);
  camera.updateMatrixWorld();
  // Стороны экрана на поле: вправо, вверх и прочь от зрителя
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const upward = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  const away = new THREE.Vector3(0, 1, 0).cross(right).normalize();

  scene.add(new THREE.HemisphereLight("#fff8e8", "#a9b877", 1.9));
  const sun = new THREE.DirectionalLight("#fff0d0", 2.4);
  sun.position.set(-25, 55, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(LITE ? 1024 : 2048);
  sun.shadow.radius = 4;
  sun.shadow.normalBias = LITE ? 0.12 : 0.03;
  scene.add(sun);

  // ---------- Поле ----------

  // Земля намного больше экрана
  add(scene, new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2), paint("#8fb35a")).castShadow = false;

  // Трава. Места всегда одинаковые, вокруг цветка пусто
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const ACROSS = 22; // докуда растёт трава вбок и вдаль: с запасом за краями экрана
  const DEEP = 62;
  const blade = new THREE.ConeGeometry(0.035, 0.3, LITE ? 3 : 5, 1, LITE).translate(0, 0.13, 0);
  // Свет на травинки падает как на землю, иначе они выглядят тёмными колючками
  const up = blade.attributes.normal;
  for (let i = 0; i < up.count; i++) up.setXYZ(i, 0, 1, 0);
  const grass = new THREE.InstancedMesh(blade, paint("#a9cb74"), 21000);
  const spot = new THREE.Object3D();
  for (let i = 0; i < grass.count; ) {
    const x = (random() * 2 - 1) * ACROSS;
    const z = (random() * 2 - 1) * DEEP;
    if (Math.hypot(x, z) < 0.5) continue;
    spot.position.copy(right).multiplyScalar(x).addScaledVector(away, z);
    spot.rotation.set((random() - 0.5) * 0.6, 0, (random() - 0.5) * 0.6);
    spot.scale.setScalar(0.6 + random() * 0.6);
    spot.updateMatrix();
    grass.setMatrixAt(i++, spot.matrix);
  }
  scene.add(grass);

  // ---------- Ромашка ----------

  const green = paint("#5d8a3c");
  const stem = [point(0, -0.05, 0), point(-0.08, 0.9, -0.04), point(0.05, 2.1, 0.05)];
  tube(scene, stem, 0.075, green);

  const leaf = ball(0.2, 0.04, 0.48).translate(0, 0, 0.46);
  for (const [turn, y] of [[-0.5, 0.5], [2.3, 0.75]]) {
    const mesh = add(scene, leaf, green);
    mesh.position.set(-0.05, y, -0.02);
    mesh.rotation.set(-0.55, turn, 0, "YXZ");
  }

  const flower = new THREE.Group();
  flower.position.copy(stem[2]);
  flower.rotation.set(0.32, Math.PI / 4, 0, "YXZ"); // повёрнут к зрителю
  scene.add(flower);
  const petal = ball(0.25, 0.07, 0.48).translate(0, 0, 0.68);
  for (let i = 0; i < 9; i++) {
    add(flower, petal, white).rotation.set(-0.16, (i / 9) * Math.PI * 2, 0.12, "YXZ");
  }
  add(flower, ball(0.36, 0.216, 0.36).translate(0, 0.08, 0), yellow);

  // ---------- Пчёлы ----------

  // По пчеле на каждого друга; если фото нет — одна с нарисованной головой
  const friends = window.ЛИЦА && window.ЛИЦА.length ? window.ЛИЦА : [null];
  const bees = friends.map((friend) => makeBee(friend));
  // Когда голова готова, показываем её, даже если полёт стоит на паузе
  for (const bee of bees) bee.userData.ready.then(() => renderer.render(scene, camera));
  scene.add(...bees);

  // ---------- Полёт ----------

  const flight = window.Полёт.makeFlight(bees.length, { slope: away.dot(upward), rise: upward.y, middle: 2.1 });

  // Качается и кувыркается пчела вокруг своей середины, а не вокруг хвоста
  const CENTRE = new THREE.Vector3(0, 0.45, 0.55);
  const before3 = new THREE.Vector3();
  const after3 = new THREE.Vector3();

  // Касания, тряска и маленькие пчёлки — в файле игра.js
  const play = window.Игра.start({ canvas: renderer.domElement, scene, camera, right, away, flight, bees, wake });

  function pose() {
    flight.bees.forEach((fly, i) => {
      const bee = bees[i];
      const t = time + i * 1.7; // чтобы не качались одинаково
      const x = right.x * Math.sin(fly.look) + away.x * Math.cos(fly.look); // куда смотрит
      const z = right.z * Math.sin(fly.look) + away.z * Math.cos(fly.look);
      // Голова впереди тела, поэтому сдвигаем назад: на маршруте остаётся лицо, край экрана его не режет
      bee.position.copy(right).multiplyScalar(fly.x).addScaledVector(away, fly.away);
      bee.position.x -= x * 0.75;
      bee.position.z -= z * 0.75;
      bee.position.y = fly.height + 0.12 * Math.sin(t * 2.3) + 0.04 * Math.sin(t * 5.1);
      bee.rotation.set(-0.15 * Math.cos(t * 2.3) - 0.1 * fly.lift, Math.atan2(x, z), 0.15 * fly.spin * fly.free, "YXZ");
      before3.copy(CENTRE).applyEuler(bee.rotation);
      const spun = 1 - fly.flip; // кувырок: от 0 до 1
      bee.rotation.z += fly.roll + (fly.flip ? Math.PI * 2 * spun * spun * (3 - 2 * spun) : 0);
      bee.scale.set(1 - fly.squash * 0.7, 1 + fly.squash, 1 - fly.squash * 0.7);
      after3.copy(CENTRE).multiply(bee.scale).applyEuler(bee.rotation);
      bee.position.add(before3).sub(after3);
      bee.position.y += 0.5 * Math.sin(Math.PI * spun) * (fly.flip ? 1 : 0);
      for (const { root, side } of bee.userData.wings) root.rotation.z = side * (0.45 * Math.sin(t * 48) - 0.2);
    });
    play.draw(time);
  }

  // ---------- Показ ----------

  let sharp = LITE ? 3 : 2; // чёткость картинки: на слабом телефоне снижается сама

  // Поле заполняет любой экран, цветок посередине
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!w || !h) return;
    // Чем больше пчёл, тем больше поля видно
    const { half, side, wide, tall } = window.Полёт.view(bees.length, w / h);
    camera.left = -side;
    camera.right = side;
    camera.top = half;
    camera.bottom = -half;
    flight.resize(wide, tall);
    // Тени нужны на всём видимом поле
    const reach = Math.hypot(side, half / upward.dot(away)) + 3;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 140 });
    sun.shadow.camera.updateProjectionMatrix();
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, sharp));
    renderer.setSize(w, h);
    pose();
    renderer.render(scene, camera);
  }
  window.addEventListener("resize", resize);

  // Если телефон не успевает, картинка становится чуть проще, зато движется плавно
  let ready = false;
  Promise.allSettled(bees.map((bee) => bee.userData.ready)).then(() => (ready = true));
  let slow = 0;
  let frames = 0;
  let before = 0; // сколько длился кадр до снижения чёткости
  let settled = false;
  function watch(gap) {
    if (settled || gap > 250) return; // большой перерыв: страницу сворачивали
    slow += gap;
    if (++frames < 90) return;
    const now = slow / frames;
    slow = frames = 0;
    if (before && now > before * 0.9) {
      // Не помогло: телефон не слабый, а бережёт заряд и сам показывает меньше кадров. Возвращаем чёткость
      sharp += 0.5;
      settled = true;
      resize();
    } else if (now > 26 && sharp > 1.5) {
      before = now;
      sharp -= 0.5;
      resize();
    } else before = 0;
  }

  let time = 0;
  let last = 0;
  function tick(now) {
    if (LITE && ready) watch(now - last);
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    time += dt;
    last = now;
    flight.step(dt, calm.matches);
    pose();
    renderer.render(scene, camera);
    if (calm.matches && !flight.busy()) renderer.setAnimationLoop(null);
  }

  // Если в системе включено «уменьшить движение», пчёлы висят на месте, пока их не тронут
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  function wake() {
    renderer.setAnimationLoop(tick);
  }
  function start() {
    resize();
    wake();
  }
  calm.addEventListener("change", start);
  start();
})();
