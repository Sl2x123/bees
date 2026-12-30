// Музыка: песни играют по очереди и по кругу.
// Браузер разрешает звук только после первого нажатия на страницу, поэтому ждём его.
(() => {
  const SONGS = ["music/1.mp3"]; // вторую песню добавить так: ["music/1.mp3", "music/2.mp3"]
  const audio = new Audio();
  let song = 0;
  let broken = 0; // сколько песен подряд не открылось

  const button = document.createElement("button");
  button.type = "button";
  button.id = "sound";
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V5.5l10-2v12"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/><path class="off" d="M3 3l18 18"/></svg>`;
  document.body.append(button);

  function show() {
    button.classList.toggle("on", !audio.paused);
    button.setAttribute("aria-label", audio.paused ? "Включить музыку" : "Выключить музыку");
  }

  const play = () => audio.play().catch(() => {}); // запрет браузера — не ошибка, ждём нажатия
  function next() {
    song = (song + 1) % SONGS.length;
    audio.src = SONGS[song];
    play();
  }

  audio.addEventListener("ended", next);
  audio.addEventListener("playing", () => (broken = 0));
  audio.addEventListener("error", () => {
    if (++broken < SONGS.length) next();
    else button.remove(); // играть нечего
  });
  for (const change of ["play", "pause"]) audio.addEventListener(change, show);

  // Первое нажатие в любом месте включает музыку; саму кнопку обрабатываем отдельно
  const WAKE = ["touchend", "click", "keydown"]; // iPhone не сообщает о click по полю, только о касании
  function first(event) {
    if (!button.contains(event.target)) play();
  }
  const started = () => {
    for (const kind of WAKE) document.removeEventListener(kind, first);
  };
  for (const kind of WAKE) document.addEventListener(kind, first);
  audio.addEventListener("playing", started, { once: true });

  button.addEventListener("click", () => (audio.paused ? play() : audio.pause()));

  // Свернули страницу или заблокировали телефон — тишина, вернулись — играет дальше
  let waiting = false;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      waiting = !audio.paused;
      audio.pause();
    } else if (waiting) play();
  });

  audio.src = SONGS[song];
  show();
  play();
})();
