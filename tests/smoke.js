// Гоняем логику игры без браузера: канва и звук — заглушки, кадры двигаем сами.
// Запуск: qjs tests/smoke.js  (движок quickjs, только для проверки, игре не нужен)
const html = std.loadFile("static/index.html");
const script = html.split("<script>\n")[1].split("</script>")[0];

const noop = () => {};
const ctx = new Proxy({
  createLinearGradient: () => ({ addColorStop: noop }),
  measureText: () => ({ width: 10 }),
}, { get: (t, k) => (k in t ? t[k] : noop), set: (t, k, v) => (t[k] = v, true) });

const handlers = {};
const on = (t) => (name, fn) => ((t[name] = t[name] || []).push(fn));
const canvasEvents = {};
const canvas = {
  style: {}, width: 480, height: 720,
  getContext: () => ctx,
  addEventListener: on(canvasEvents),
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 480, height: 720 }),
};

globalThis.window = { devicePixelRatio: 1, innerWidth: 480, innerHeight: 728 };
globalThis.document = { getElementById: () => canvas, addEventListener: on(handlers), hidden: false };
globalThis.addEventListener = on(handlers);
globalThis.localStorage = { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); } };
globalThis.performance = { now: () => nowMs };
globalThis.setTimeout = (fn) => fn();
let rafCb = null;
globalThis.requestAnimationFrame = (fn) => (rafCb = fn);
globalThis.CanvasRenderingContext2D = { prototype: {} };
let nowMs = 0;

eval(script + "\n;globalThis.__game = game;");
const game = globalThis.__game;

let autoserve = false;
function step(n) {
  for (let i = 0; i < n; i++) {
    nowMs += 1000 / 60;
    const cb = rafCb; rafCb = null;
    cb(nowMs);
    // «Игрок»: жмёт пуск, когда мяч ждёт, и ведёт ракетку под нижний мяч.
    if (game.phase === "serve" && autoserve) handlers["keydown"][0]({ key: " ", code: "Space", preventDefault: noop });
    if (game.balls.length) {
      let target = game.balls[0];
      for (const b of game.balls) if (b.y > target.y) target = b;
      game.pointer = target.x;
    }
    for (const b of game.balls) {
      if (!isFinite(b.x) || !isFinite(b.y) || !isFinite(b.vx) || !isFinite(b.vy)) {
        throw new Error("мяч улетел в NaN на кадре " + i);
      }
      if (b.x < -20 || b.x > 500) throw new Error("мяч вышел за поле: x=" + b.x);
    }
  }
}

const fail = [];
const check = (name, cond) => { print((cond ? "  ok  " : " FAIL ") + name); if (!cond) fail.push(name); };

step(2);
check("стартовый экран", game.phase === "title");

// Пробел — начать игру, потом пуск мяча.
const keydown = handlers["keydown"][0];
keydown({ key: " ", code: "Space", preventDefault: noop });
step(2);
check("игра началась, мяч на ракетке", game.phase === "serve" && game.balls.length === 1);
const bricks0 = game.bricks.length;
keydown({ key: " ", code: "Space", preventDefault: noop });
step(2);
check("мяч запущен", game.phase === "play" && game.balls[0].vy < 0);

autoserve = true;
step(60 * 60);                       // минута игры
check("кирпичи ломаются", game.bricks.length < bricks0);
check("очки идут", game.score > 0);
check("не потерял все жизни сразу", game.lives >= 1 || game.phase === "over");

step(60 * 240);                      // ещё четыре минуты
check("уровень сменился", game.level > 1);
check("живой после 5 минут", game.phase !== "over");
check("частиц не накапливается", game.bits.length < 400);

autoserve = false;
// Уход со вкладки посреди полёта.
document.hidden = true;
handlers["visibilitychange"][0]();
step(5);
check("пауза при уходе со вкладки", game.phase === "serve" && game.balls.every((b) => b.stuck));
document.hidden = false;
keydown({ key: " ", code: "Space", preventDefault: noop });
step(30);
check("после паузы мячи разлетелись", new Set(game.balls.map((b) => b.vx)).size === game.balls.length);

// Все мячи мимо — должна списаться жизнь, а на нуле игра кончиться.
const lives = game.lives;
for (const b of game.balls) b.y = 900;
game.phase = "play"; game.balls.forEach((b) => (b.stuck = false));
step(3);
check("потеря мяча стоит жизни", game.lives === lives - 1);

game.lives = 1; game.phase = "play";
game.balls.forEach((b) => { b.stuck = false; b.y = 900; });
step(3);
check("конец игры и рекорд", game.phase === "over" && localStorage.getItem("otskok.best") !== null);

keydown({ key: " ", code: "Space", preventDefault: noop });
step(2);
check("новая игра с нуля", game.score === 0 && game.lives === 3 && game.level === 1);

print(fail.length ? "\nпровалов: " + fail.length : "\nвсё хорошо");
std.exit(fail.length ? 1 : 0);
