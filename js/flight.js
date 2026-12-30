// Полёт пчёл: поле поделено на участки, на каждом не больше одной пчелы. Она кружит у себя,
// а время от времени перелетает на свободный участок рядом. Ромашку и соседей облетает,
// а лицо всё время держит к зрителю, куда бы ни летела.
// Здесь только числа, без рисования: x — вправо, away — от зрителя, height — над землёй.
(() => {
  const SPEED = 1.9; // как быстро летят
  const LOOK = 0.75; // насколько сильно отворачиваются от зрителя вслед за полётом: 0 — смотрят прямо на него
  const TURN = 1.7; // как круто поворачивают
  const SPACE = 2.9; // ближе этого пчёлы начинают расходиться
  const FLOWER = 2.5; // а от ромашки держатся на таком расстоянии
  const LOW = 1.7; // выше и ниже не залетают
  const HIGH = 4.6;

  // Игра: пчёл можно таскать, бросать и сталкивать
  const TOUCH = 1.45; // с какого расстояния головы стукаются
  const KNOCK = 4; // удар сильнее этого — нокаут, над головой кружат пчёлки
  const DIZZY = 3.5; // сколько секунд кружится голова
  const BOUNCE = 0.8; // как упруго отскакивают
  const FASTEST = 15; // быстрее не летят, как ни бросай

  const PER_BEE = 13; // сколько места на экране у каждой пчелы: меньше = крупнее, но теснее
  const PER_BEE_TALL = 10; // то же для телефона, который держат вертикально

  // Сколько поля видно: half и side — от середины экрана до верха и до бока, wide и tall — докуда летают.
  // aspect — ширина экрана, делённая на высоту
  function view(count, aspect) {
    const upright = aspect < 0.75;
    const half = Math.max(5.5, Math.sqrt(((upright ? PER_BEE_TALL : PER_BEE) * count) / 4 / aspect));
    const side = half * aspect;
    return { half, side, wide: Math.max(1, side - (upright ? 1 : 1.4)), tall: half - 1.4 };
  }

  // Куда смотрит лицо (π — прямо на зрителя): немного вбок по ходу полёта, но никогда не затылком
  const face = (turn) => {
    const aside = Math.sin(turn);
    return Math.PI - (LOOK * aside) / Math.sqrt(aside * aside + 0.3);
  };

  // slope и rise — на сколько точка поднимается на экране, если отлетает от зрителя и если взлетает;
  // middle — высота, которая приходится на середину экрана
  function makeFlight(count, { slope, rise, middle }) {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let wide = 1; // границы полёта: от середины экрана вбок и вверх
    let tall = 1;
    let plots = []; // середины участков
    let cell = { x: 1, y: 1 }; // половина участка
    const bees = [];

    const onScreen = (bee) => slope * bee.away + rise * (bee.height - middle);

    // Участков чуть больше, чем пчёл, чтобы было куда перелетать; над ромашкой участка нет
    function divide() {
      const need = count + Math.max(2, Math.round(count * 0.12));
      for (let total = need; ; total++) {
        const columns = Math.max(1, Math.round(Math.sqrt((total * wide) / tall)));
        const rows = Math.ceil(total / columns);
        cell = { x: wide / columns, y: tall / rows };
        plots = [];
        for (let i = 0; i < columns * rows; i++) {
          const x = (2 * (i % columns) + 1) * cell.x - wide;
          const y = (2 * Math.floor(i / columns) + 1) * cell.y - tall;
          if (Math.hypot(x, y) > FLOWER * 0.75) plots.push({ x, y, bee: null });
        }
        if (plots.length >= need) return;
      }
    }

    function settle(bee, plot) {
      if (bee.plot) bee.plot.bee = null;
      bee.plot = plot;
      plot.bee = bee;
      bee.patience = 5 + random() * 8;
      wander(bee);
    }

    // Следующая точка на своём участке
    function wander(bee) {
      bee.goalX = bee.plot.x + (random() * 2 - 1) * cell.x * 0.55;
      bee.goalY = bee.plot.y + (random() * 2 - 1) * cell.y * 0.55;
    }

    function move(bee) {
      const near = plots.filter((plot) => !plot.bee && Math.abs(plot.x - bee.plot.x) < cell.x * 2.5 && Math.abs(plot.y - bee.plot.y) < cell.y * 2.5);
      settle(bee, near.length ? near[Math.floor(random() * near.length)] : bee.plot);
    }

    // Скорость на экране: вправо и вверх
    const speedOf = (bee) => bee.mode === "fly"
      ? [Math.sin(bee.turn) * SPEED + bee.sideX, Math.cos(bee.turn) * SPEED * slope]
      : [bee.vx, bee.vy];

    function loose(bee, vx, vy) {
      const k = Math.min(1, FASTEST / Math.max(0.01, Math.hypot(vx, vy)));
      bee.vx = vx * k;
      bee.vy = vy * k;
      if (bee.mode !== "held") bee.mode = "loose";
    }

    // Летит туда, куда бросили, и отскакивает от краёв. Пришла в себя — снова летает сама
    function coast(bee, dt) {
      let x = bee.x + bee.vx * dt;
      let y = onScreen(bee) + bee.vy * dt;
      const top = bee.dizzy > 0 ? Math.max(0, tall - 0.9) : tall; // место для маленьких пчёлок
      if (Math.abs(x) > wide) {
        x = Math.sign(x) * wide;
        if (bee.vx * x > 0) { bee.squashV -= Math.abs(bee.vx) * 0.25; bee.vx *= -BOUNCE; }
      }
      if (y < -tall) {
        y = -tall;
        if (bee.vy < 0) bee.vy *= -BOUNCE;
      } else if (y > top) {
        if (bee.vy > 0) bee.vy *= -BOUNCE;
        y = Math.max(top, Math.min(tall, y) - 3 * dt);
      }
      place(bee, x, y);
      const slower = Math.exp(-2 * dt);
      bee.vx *= slower;
      bee.vy *= slower;
      if (bee.dizzy > 0 || Math.hypot(bee.vx, bee.vy) > 1.5) return;
      bee.mode = "fly";
      bee.turn = Math.atan2(bee.vx, bee.vy / slope);
      bee.spin = bee.sideX = bee.lift = 0;
      const far = (plot) => Math.hypot(plot.x - x, plot.y - y);
      settle(bee, plots.filter((plot) => !plot.bee || plot.bee === bee).reduce((a, b) => (far(b) < far(a) ? b : a)));
    }

    // Пчела в руке тянется за пальцем
    function follow(bee, dt) {
      const [x, y] = [bee.x, onScreen(bee)];
      const pull = 1 - Math.exp(-24 * dt);
      const top = bee.dizzy > 0 ? Math.max(0, tall - 0.6) : tall;
      const dx = (Math.max(-wide, Math.min(wide, bee.holdX)) - x) * pull;
      const dy = (Math.max(-tall, Math.min(top, bee.holdY)) - y) * pull;
      bee.height += (HIGH - bee.height) * Math.min(1, dt * 6); // ближе к зрителю, чтобы её не закрывали
      place(bee, x + dx, y + dy);
      if (!dt) return;
      const fresh = Math.min(1, dt * 18);
      bee.vx += (dx / dt - bee.vx) * fresh;
      bee.vy += (dy / dt - bee.vy) * fresh;
    }

    // Качка, сплющивание и кувырок
    function wobble(bee, dt) {
      bee.dizzy = Math.max(0, bee.dizzy - dt);
      bee.sway += dt * 5;
      const lean = (bee.dizzy > 0 ? 0.32 * Math.sin(bee.sway) * Math.min(1, bee.dizzy) : 0)
        - (bee.mode === "held" ? Math.max(-0.5, Math.min(0.5, bee.vx * 0.05)) : 0);
      bee.rollV += ((lean - bee.roll) * 60 - bee.rollV * 6) * dt;
      bee.rollV = Math.max(-14, Math.min(14, bee.rollV)); // чтобы не раскрутило от частых ударов
      bee.roll += bee.rollV * dt;
      bee.squashV += (-bee.squash * 260 - bee.squashV * 11) * dt;
      bee.squash = Math.max(-0.3, Math.min(0.3, bee.squash + bee.squashV * dt));
      bee.flip = Math.max(0, bee.flip - dt / 0.7);
      bee.free += ((bee.mode === "fly" ? 1 : 0) - bee.free) * Math.min(1, dt * 5);
    }

    // Стукаются только те, кого бросили или держат; сами по себе пчёлы облетают друг друга
    function collide() {
      for (let i = 0; i < bees.length; i++) for (let k = i + 1; k < bees.length; k++) {
        const [a, b] = [bees[i], bees[k]];
        if (a.mode === "fly" && b.mode === "fly") continue;
        const [ay, by] = [onScreen(a), onScreen(b)];
        let nx = a.x - b.x;
        let ny = ay - by;
        const far = Math.hypot(nx, ny);
        if (far >= TOUCH) continue;
        if (far < 0.001) nx = 1; else { nx /= far; ny /= far; }
        // Ту, что в руке, не сдвинуть; если в руках обе, расходятся поровну
        const both = a.mode === "held" && b.mode === "held";
        const [wa, wb] = both ? [0.5, 0.5] : a.mode === "held" ? [0, 1] : b.mode === "held" ? [1, 0] : [0.5, 0.5];
        const deep = TOUCH - far;
        const inside = (v, edge) => Math.max(-edge, Math.min(edge, v));
        place(a, inside(a.x + nx * deep * wa, wide), inside(ay + ny * deep * wa, tall));
        place(b, inside(b.x - nx * deep * wb, wide), inside(by - ny * deep * wb, tall));
        const [avx, avy] = speedOf(a);
        const [bvx, bvy] = speedOf(b);
        const hit = -((avx - bvx) * nx + (avy - bvy) * ny);
        if (hit <= 0) continue;
        const push = (1 + BOUNCE) * hit;
        if (both || wa) loose(a, avx + nx * push * wa, avy + ny * push * wa);
        if (both || wb) loose(b, bvx - nx * push * wb, bvy - ny * push * wb);
        for (const [bee, side] of [[a, 1], [b, -1]]) {
          bee.squashV -= Math.min(5, hit * 0.5);
          bee.rollV -= side * Math.sign(nx || 1) * Math.min(9, hit);
          if (hit > KNOCK) bee.dizzy = DIZZY;
        }
      }
    }

    // still — «уменьшить движение»: сами не летают, но на прикосновения отвечают
    function step(dt, still) {
      for (const bee of bees) {
        wobble(bee, dt);
        if (bee.mode === "held") follow(bee, dt);
        else if (bee.mode === "loose") coast(bee, dt);
        else if (!still) fly(bee, dt);
        bee.look = Math.PI + (face(bee.turn) - Math.PI) * bee.free;
      }
      collide();
    }

    function fly(bee, dt) {
      const y = onScreen(bee);
      bee.patience -= dt;
      if (bee.patience < 0) move(bee);
      else if (Math.hypot(bee.goalX - bee.x, bee.goalY - y) < 0.6) wander(bee);

      // Расходимся с теми, кто рядом на экране
      let pushX = 0;
      let pushY = 0;
      const avoid = (dx, dy, space) => {
        const far = Math.hypot(dx, dy);
        if (far >= space) return;
        const force = (1 - far / space) / Math.max(far, 0.01);
        pushX += dx * force;
        pushY += dy * force;
      };
      for (const other of bees) if (other !== bee && other.mode === "fly") avoid(bee.x - other.x || 0.01, y - onScreen(other), SPACE);
      avoid(bee.x, y, FLOWER);

      // Поворачиваем плавно: к цели и прочь от соседей
      const goalX = bee.goalX - bee.x;
      const goalAway = (bee.goalY - y) / slope;
      const far = Math.hypot(goalX, goalAway) || 1;
      const want = Math.atan2(goalX / far + pushX * 2.5, goalAway / far + pushY * 2.5);
      const off = Math.atan2(Math.sin(want - bee.turn), Math.cos(want - bee.turn));
      const spin = Math.max(-TURN, Math.min(TURN, off * 2));
      bee.spin += (spin - bee.spin) * Math.min(1, dt * 4);
      bee.turn += bee.spin * dt;

      // Летим вперёд и немного сдвигаемся вбок и по высоте, если тесно
      bee.sideX += (pushX * 5 - bee.sideX) * Math.min(1, dt * 3);
      bee.lift += (pushY * 5 + (bee.home - bee.height) * 0.5 - bee.lift) * Math.min(1, dt * 3);
      bee.x += (Math.sin(bee.turn) * SPEED + bee.sideX) * dt;
      bee.away += Math.cos(bee.turn) * SPEED * dt;
      bee.height = Math.max(LOW, Math.min(HIGH, bee.height + bee.lift * dt));

      // За край экрана не вылетаем
      bee.x = Math.max(-wide, Math.min(wide, bee.x));
      bee.away += (Math.max(-tall, Math.min(tall, onScreen(bee))) - onScreen(bee)) / slope;
    }

    // ---------- Что можно делать с пчёлами ----------

    const hold = (bee, x, y) => { bee.holdX = x; bee.holdY = y; };
    function grab(bee) {
      const [vx, vy] = speedOf(bee);
      Object.assign(bee, { mode: "held", vx, vy });
      hold(bee, bee.x, onScreen(bee));
    }
    function release(bee) {
      bee.mode = "loose";
      loose(bee, bee.vx, bee.vy);
    }
    // Щёлкнули: кувырок
    function tickle(bee) {
      if (!bee.flip) bee.flip = 1;
      bee.squashV += 5;
    }
    // Тряхнули телефон: всех бросает в одну сторону, но каждую немного по-своему
    function shake(vx, vy) {
      const power = Math.hypot(vx, vy);
      for (const bee of bees) {
        if (bee.mode === "held") continue;
        const [x, y] = speedOf(bee);
        const k = 0.6 + random() * 0.8;
        loose(bee, x + vx * k + (random() - 0.5) * power, y + vy * k + (random() - 0.5) * power);
        bee.rollV += (random() - 0.5) * power;
      }
    }
    // Телефон качнули слегка: пчёлы только покачиваются
    function sway(power) {
      for (const bee of bees) bee.rollV += power * (0.7 + random() * 0.6);
    }
    const busy = () => bees.some((bee) => bee.mode !== "fly" || bee.flip || Math.abs(bee.rollV) > 0.05 || Math.abs(bee.squashV) > 0.05);

    const place = (bee, x, y) => {
      bee.x = x;
      bee.away = (y - rise * (bee.height - middle)) / slope;
    };

    // Новый размер экрана: заново делим поле, каждая пчела занимает ближайший свободный участок
    function resize(newWide, newTall) {
      if (bees.length && newWide === wide && newTall === tall) return;
      const before = bees.map((bee) => [(bee.x * newWide) / wide, (onScreen(bee) * newTall) / tall]);
      wide = newWide;
      tall = newTall;
      divide();
      const first = !bees.length;
      for (let i = 0; i < count; i++) {
        if (first) {
          const home = 2.1 + random() * 1.6;
          bees.push({ home, height: home, turn: random() * Math.PI * 2, spin: 0, sideX: 0, lift: 0,
            mode: "fly", vx: 0, vy: 0, holdX: 0, holdY: 0, dizzy: 0, sway: i, roll: 0, rollV: 0, squash: 0, squashV: 0, flip: 0, free: 1 });
        } else place(bees[i], ...before[i]);
        bees[i].plot = null;
      }
      for (const bee of bees) {
        const free = plots.filter((plot) => !plot.bee);
        const far = (plot) => Math.hypot(plot.x - bee.x, plot.y - onScreen(bee));
        settle(bee, first ? free[Math.floor(random() * free.length)] : free.reduce((a, b) => (far(b) < far(a) ? b : a)));
        if (first) place(bee, bee.plot.x, bee.plot.y);
      }
      if (first) for (let i = 0; i < 300; i++) step(1 / 60); // чтобы начало не было ровным строем
    }

    return { bees, step, resize, onScreen, grab, hold, release, tickle, shake, sway, busy };
  }

  globalThis.Полёт = { view, makeFlight };
})();
