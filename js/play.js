// Игра с пчёлами: щёлкнуть, потащить, бросить, столкнуть, потрясти телефон.
// Как пчёлы при этом летят, считает полёт.js. Здесь касания, датчик движения и маленькие пчёлки над головой.
window.Игра = (() => {
  const { paint, add, ball, pack, yellow, white } = window.Пчёлка;
  const SMALL = 3; // сколько маленьких пчёлок кружит над одной головой
  const SHAKE = 14; // такой рывок телефона раскидывает пчёл, слабее — только качает
  const HEAD = 0.6; // голова выше середины пчелы

  function start({ canvas, scene, camera, right, away, flight, bees, wake }) {
    // ---------- Касания ----------

    const hands = new Map(); // палец → пчела, можно двумя сразу
    const spot = (event) => [
      camera.left + (event.clientX / window.innerWidth) * (camera.right - camera.left),
      camera.top - (event.clientY / window.innerHeight) * (camera.top - camera.bottom),
    ];
    function under(event) {
      const [x, y] = spot(event);
      const finger = (event.pointerType === "touch" ? 34 : 12) * (camera.right - camera.left) / window.innerWidth;
      let best = null;
      let near = Math.max(1, finger);
      for (const bee of flight.bees) {
        const far = Math.hypot(bee.x - x, flight.onScreen(bee) + HEAD - y);
        if (bee.mode !== "held" && far < near) [best, near] = [bee, far];
      }
      return best;
    }

    canvas.addEventListener("pointerdown", (event) => {
      if (event.button) return;
      const bee = under(event);
      if (!bee) return;
      const [x, y] = spot(event);
      flight.grab(bee);
      hands.set(event.pointerId, { bee, dx: bee.holdX - x, dy: bee.holdY - y, fromX: event.clientX, fromY: event.clientY, since: event.timeStamp, moved: false });
      canvas.setPointerCapture(event.pointerId);
      canvas.style.cursor = "grabbing";
      wake();
    });
    canvas.addEventListener("pointermove", (event) => {
      const hand = hands.get(event.pointerId);
      if (!hand) {
        if (event.pointerType === "mouse") canvas.style.cursor = under(event) ? "grab" : "";
        return;
      }
      if (Math.hypot(event.clientX - hand.fromX, event.clientY - hand.fromY) > 8) hand.moved = true;
      const [x, y] = spot(event);
      flight.hold(hand.bee, x + hand.dx, y + hand.dy);
    });
    function drop(event) {
      const hand = hands.get(event.pointerId);
      if (!hand) return;
      hands.delete(event.pointerId);
      canvas.style.cursor = "";
      flight.release(hand.bee);
      if (event.type === "pointerup" && !hand.moved && event.timeStamp - hand.since < 350) flight.tickle(hand.bee);
    }
    for (const kind of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(kind, drop);

    // ---------- Тряска телефона ----------

    const slow = { x: 0, y: 0 }; // если телефон не отделяет тяготение, вычитаем его сами
    let lastShake = 0;
    function moved(event) {
      let { x, y } = event.acceleration || {};
      if (x == null || y == null) {
        const whole = event.accelerationIncludingGravity;
        if (!whole || whole.x == null) return;
        slow.x += (whole.x - slow.x) * 0.1;
        slow.y += (whole.y - slow.y) * 0.1;
        [x, y] = [whole.x - slow.x, whole.y - slow.y];
      }
      // Телефон могли повернуть боком
      const turn = ((screen.orientation ? screen.orientation.angle : window.orientation) || 0) * Math.PI / 180;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      [x, y] = [-(x * c + y * s), -(y * c - x * s)]; // пчёл бросает в обратную сторону
      const power = Math.hypot(x, y);
      if (power > SHAKE) {
        if (event.timeStamp - lastShake < 140) return;
        lastShake = event.timeStamp;
        const k = Math.min(10, power * 0.4) / power;
        flight.shake(x * k, y * k);
        wake();
      } else if (power > 3) {
        flight.sway((x + y) * 0.25);
        wake();
      }
    }
    const Motion = window.DeviceMotionEvent;
    const listen = () => {
      window.removeEventListener("devicemotion", moved);
      window.addEventListener("devicemotion", moved);
    };
    if (Motion) listen();
    if (Motion && Motion.requestPermission) {
      // iPhone спрашивает разрешение на датчик, и только после касания
      document.addEventListener("touchend", () => Motion.requestPermission().then((answer) => answer === "granted" && listen()).catch(() => {}), { once: true });
    }

    // ---------- Маленькие пчёлки над головой ----------

    // Все пчёлки рисуются двумя большими деталями: тушки и крылья
    const model = new THREE.Group();
    const dark = paint("#33241a");
    const rings = [0, 0.3, 0.45, 0.6, 0.75, 1]; // полоски, как у больших
    for (let i = 0; i < rings.length - 1; i++) {
      const ring = new THREE.SphereGeometry(1, 14, 5, 0, Math.PI * 2, rings[i] * Math.PI, (rings[i + 1] - rings[i]) * Math.PI);
      add(model, ring.rotateX(Math.PI / 2).scale(0.115, 0.11, 0.17), i % 2 ? dark : yellow);
    }
    for (const side of [-1, 1]) {
      add(model, ball(0.018, 0.024, 0.014).translate(side * 0.045, 0.03, 0.145), dark);
      add(model, new THREE.CylinderGeometry(0.008, 0.008, 0.09, 5).rotateX(0.5).translate(side * 0.035, 0.12, 0.13), dark);
      add(model, ball(0.018, 0.018, 0.018).translate(side * 0.035, 0.165, 0.155), dark);
    }
    pack(model, [...model.children]);
    const many = (geometry, material, count) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    };
    const bodies = many(model.children[0].geometry, model.children[0].material, bees.length * SMALL);
    const wings = many(ball(0.12, 0.015, 0.07).translate(0.12, 0, 0), white, bees.length * SMALL * 2);

    const shown = bees.map(() => 0); // насколько пчёлки видны: появляются и исчезают плавно
    const tiny = new THREE.Object3D();
    const wing = new THREE.Object3D();
    tiny.add(wing);
    const middle = new THREE.Vector3();
    let before = 0;
    function draw(time) {
      const dt = time - before;
      before = time;
      let n = 0;
      let w = 0;
      flight.bees.forEach((fly, i) => {
        shown[i] += ((fly.dizzy > 0 ? 1 : 0) - shown[i]) * Math.min(1, dt * 9);
        if (shown[i] < 0.02) return;
        const head = bees[i].userData.head;
        head.getWorldPosition(middle);
        middle.y += head.position.y > 0.3 ? 1 : 0.5;
        for (let k = 0; k < SMALL; k++) {
          const angle = time * 4.2 + i + (k / SMALL) * Math.PI * 2;
          const [x, z] = [Math.cos(angle) * 0.78, Math.sin(angle) * 0.78];
          tiny.position.copy(middle).addScaledVector(right, x).addScaledVector(away, z);
          tiny.position.y += 0.07 * Math.sin(time * 9 + k * 2);
          // Головой по ходу полёта
          const gx = -Math.sin(angle) * right.x + Math.cos(angle) * away.x;
          const gz = -Math.sin(angle) * right.z + Math.cos(angle) * away.z;
          tiny.rotation.set(0, Math.atan2(gx, gz), 0);
          tiny.scale.setScalar(1.25 * shown[i]);
          for (const side of [-1, 1]) {
            wing.position.set(side * 0.03, 0.09, 0);
            wing.scale.set(side, 1, 1);
            wing.rotation.z = side * (0.6 + 0.5 * Math.sin(time * 40 + k));
            tiny.updateMatrixWorld(true);
            wings.setMatrixAt(w++, wing.matrixWorld);
          }
          bodies.setMatrixAt(n++, tiny.matrixWorld);
        }
      });
      bodies.count = n;
      wings.count = w;
      bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
    }

    return { draw };
  }

  return { start };
})();
