/* ==========================================================
   DISCIPLINE — базовая логика каркаса
   Переключение экранов, тестовая серия на HOME
   и анимация огня (Canvas, система частиц).
   ========================================================== */

(function () {
  "use strict";

  /* ---------- Конфигурация экранов ---------- */
  var SCREENS = {
    home: "HOME",
    planner: "PLANNER",
    streaks: "STREAKS",
    stats: "STATS"
  };

  var DEFAULT_SCREEN = "home";

  /* ---------- Тестовые данные ---------- */
  // Временное значение. Позже серия будет приходить из механики серий.
  var TEST_STREAK_DAYS = 24;

  /* ---------- Элементы ---------- */
  var navItems = document.querySelectorAll(".nav-item");
  var screens = document.querySelectorAll(".screen");
  var screenTitle = document.getElementById("screenTitle");
  var streakCount = document.getElementById("streakCount");
  var streakUnit = document.getElementById("streakUnit");

  /* ==========================================================
     ОГОНЬ
     Частицы трёх слоёв (внешний, средний, ядро) рисуются
     аддитивно («lighter») готовыми мягкими спрайтами.
     Единицы параметров — «условные пиксели» дизайна:
     огонь шириной 240 = 1 единица на 1/240 ширины огня.
     ========================================================== */
  var Fire = (function () {
    var STAGES = 24;      // количество цветовых стадий спрайта
    var SPRITE = 64;      // размер спрайта в пикселях
    var EMBER_MAX = 16;

    /* Слои пламени (от внешнего к ядру) */
    var LAYERS = [
      { rate: 48, size: 46, life: 1.25, speed: 215, alpha: 0.20, shift: 0.22, spread: 30, tongueScale: 1.0,  max: 120 },
      { rate: 42, size: 34, life: 1.05, speed: 205, alpha: 0.24, shift: 0.05, spread: 20, tongueScale: 0.75, max: 100 },
      { rate: 30, size: 22, life: 0.78, speed: 190, alpha: 0.30, shift: -0.15, spread: 9, tongueScale: 0,    max: 70 }
    ];

    /* Языки пламени: у каждого своя «сила», которая плавно меняется */
    var TONGUES = [
      { x: -36, weight: 0.8, phase: 0.0, speed: 1.35, lean: -0.35 },
      { x: 0,   weight: 1.4, phase: 2.1, speed: 0.95, lean: 0.0 },
      { x: 34,  weight: 0.9, phase: 4.2, speed: 1.65, lean: 0.35 }
    ];

    var container = null;
    var canvas = null;
    var ctx = null;
    var glow = null;
    var floorGlow = null;

    var W = 0, H = 0;       // размер canvas в CSS-пикселях
    var u = 1;              // пикселей на одну условную единицу
    var baseX = 0, baseY = 0;
    var dpr = 1;

    var sprites = [];
    var embers = [];
    var emberAcc = 0;
    var emberCursor = 0;

    var tonguePower = [0.5, 0.5, 0.5];
    var time = 0;
    var wind = 0;
    var windForce = 0;
    var lick = 0;
    var nextLick = 1.5;
    var intensity = 1;

    var quality = 1;
    var perfAcc = 0;
    var perfFrames = 0;

    var running = false;
    var wantActive = false;
    var warmed = false;
    var reduced = false;
    var rafId = 0;
    var lastTs = 0;

    /* ---------- Вспомогательное ---------- */
    function clamp(v, a, b) {
      return v < a ? a : (v > b ? b : v);
    }

    function gauss() {
      return (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
    }

    function lerp(a, b, t) {
      return a + (b - a) * t;
    }

    /* Цвет по стадии: 0 — раскалённый, 1 — тёмно-красный */
    function stageColor(t) {
      var keys = [
        { t: 0.00, c: [255, 238, 170] },
        { t: 0.30, c: [255, 178, 56] },
        { t: 0.65, c: [255, 98, 22] },
        { t: 1.00, c: [200, 40, 12] }
      ];
      for (var i = 1; i < keys.length; i++) {
        if (t <= keys[i].t) {
          var a = keys[i - 1];
          var b = keys[i];
          var k = (t - a.t) / (b.t - a.t);
          return [
            Math.round(lerp(a.c[0], b.c[0], k)),
            Math.round(lerp(a.c[1], b.c[1], k)),
            Math.round(lerp(a.c[2], b.c[2], k))
          ];
        }
      }
      return keys[keys.length - 1].c;
    }

    /* Спрайты создаются один раз, дальше только копируются на canvas */
    function buildSprites() {
      var half = SPRITE / 2;
      for (var i = 0; i < STAGES; i++) {
        var c = document.createElement("canvas");
        c.width = SPRITE;
        c.height = SPRITE;
        var g = c.getContext("2d");
        var rgb = stageColor(i / (STAGES - 1));
        var col = rgb[0] + "," + rgb[1] + "," + rgb[2];
        var grad = g.createRadialGradient(half, half, 0, half, half, half);
        grad.addColorStop(0, "rgba(" + col + ",1)");
        grad.addColorStop(0.22, "rgba(" + col + ",0.75)");
        grad.addColorStop(0.55, "rgba(" + col + ",0.25)");
        grad.addColorStop(1, "rgba(" + col + ",0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, SPRITE, SPRITE);
        sprites.push(c);
      }
    }

    function makePool(n) {
      var arr = [];
      for (var i = 0; i < n; i++) {
        arr.push({
          active: false,
          x: 0, y: 0, vx: 0, vy: 0,
          age: 0, life: 1, size: 1, seed: 0, home: 0
        });
      }
      return arr;
    }

    /* ---------- Размеры ---------- */
    function resize() {
      if (!canvas || !container) return false;

      var cw = canvas.clientWidth;
      var ch = canvas.clientHeight;
      if (!cw || !ch) return false;

      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var pw = Math.round(cw * dpr);
      var ph = Math.round(ch * dpr);

      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      W = cw;
      H = ch;
      u = container.clientWidth / 240;
      baseX = W / 2;
      baseY = H - container.clientHeight * 0.09;
      return true;
    }

    /* ---------- Создание частиц ---------- */
    function pickTongue(L) {
      if (L.tongueScale === 0) return 1;

      var w0 = TONGUES[0].weight * (0.25 + tonguePower[0]);
      var w1 = TONGUES[1].weight * (0.25 + tonguePower[1]);
      var w2 = TONGUES[2].weight * (0.25 + tonguePower[2]);
      var r = Math.random() * (w0 + w1 + w2);

      if (r < w0) return 0;
      if (r < w0 + w1) return 1;
      return 2;
    }

    function spawn(L) {
      var pool = L.pool;
      var n = pool.length;
      var p = null;

      for (var k = 0; k < n; k++) {
        var idx = (L.cursor + k) % n;
        if (!pool[idx].active) {
          p = pool[idx];
          L.cursor = (idx + 1) % n;
          break;
        }
      }
      if (!p) return;

      var t = pickTongue(L);
      var tg = TONGUES[t];
      var power = tonguePower[t];
      var center = (t === 1) ? 1 : 0;

      var lifeMul = 0.7 + 0.55 * power + 0.22 * lick * center;
      var speedMul = 0.88 + 0.28 * power + 0.18 * lick * center;

      p.home = tg.x * L.tongueScale * u;
      p.x = baseX + p.home + gauss() * L.spread * u;
      p.y = baseY + Math.random() * 6 * u;
      p.vx = tg.lean * 30 * u + gauss() * 10 * u;
      p.vy = -L.speed * speedMul * u * (0.92 + Math.random() * 0.16);
      p.life = L.life * lifeMul * (0.9 + Math.random() * 0.2);
      p.age = 0;
      p.size = L.size * (0.85 + Math.random() * 0.3) * u;
      p.seed = Math.random() * 6.283;
      p.active = true;
    }

    function spawnEmber() {
      for (var k = 0; k < EMBER_MAX; k++) {
        var idx = (emberCursor + k) % EMBER_MAX;
        var e = embers[idx];
        if (!e.active) {
          emberCursor = (idx + 1) % EMBER_MAX;
          e.x = baseX + (Math.random() - 0.5) * 70 * u;
          e.y = baseY - (20 + Math.random() * 110) * u;
          e.vx = (Math.random() - 0.5) * 26 * u;
          e.vy = -(60 + Math.random() * 80) * u;
          e.life = 1.8 + Math.random() * 1.8;
          e.age = 0;
          e.size = (4 + Math.random() * 4.5) * u;
          e.seed = Math.random() * 6.283;
          e.active = true;
          return;
        }
      }
    }

    /* ---------- Обновление ---------- */
    function updateLayer(L, dt) {
      var pool = L.pool;
      var tipRef = 300 * u;

      for (var i = 0; i < pool.length; i++) {
        var p = pool[i];
        if (!p.active) continue;

        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          continue;
        }

        var f = p.age / p.life;
        var hRel = (baseY - p.y) / tipRef;

        // Бегущая вверх волна + индивидуальная турбулентность
        var wave =
          0.65 * Math.sin(time * 5.2 - hRel * 6.0 + p.home / (60 * u)) +
          0.35 * Math.sin(p.age * 8 + p.seed);
        var turb = wave * 620 * u * (0.2 + f);

        // Ветер сильнее изгибает верх пламени; пружина тянет к оси языка
        var target = baseX + p.home * (1 - 0.55 * f);
        var ax = windForce * (0.25 + f) + turb - (p.x - target) * 3.2;

        p.vx += ax * dt;
        p.vx *= (1 - 1.6 * dt);
        p.x += p.vx * dt;

        p.vy *= (1 + 0.16 * dt);
        p.y += p.vy * dt;
      }
    }

    function updateEmbers(dt) {
      for (var i = 0; i < EMBER_MAX; i++) {
        var e = embers[i];
        if (!e.active) continue;

        e.age += dt;
        if (e.age >= e.life) {
          e.active = false;
          continue;
        }

        e.vx += (windForce * 0.5 + Math.sin(e.age * 3.2 + e.seed) * 70 * u) * dt;
        e.vx *= (1 - 0.9 * dt);
        e.x += e.vx * dt;
        e.y += e.vy * dt;
      }
    }

    function step(dt) {
      time += dt;

      // Плавный ветер из суммы синусов с разными периодами
      wind =
        0.5 * Math.sin(time * 0.9) +
        0.3 * Math.sin(time * 1.7 + 1.3) +
        0.2 * Math.sin(time * 0.37 + 0.6);
      windForce = wind * 150 * u;

      // Сила каждого языка пламени
      for (var i = 0; i < TONGUES.length; i++) {
        var tg = TONGUES[i];
        tonguePower[i] =
          0.5 + 0.5 * (
            0.6 * Math.sin(time * tg.speed + tg.phase) +
            0.4 * Math.sin(time * tg.speed * 2.3 + tg.phase * 1.7)
          );
      }

      // Редкие резкие выбросы пламени вверх
      lick = Math.max(0, lick - dt * 1.5);
      nextLick -= dt;
      if (nextLick <= 0) {
        lick = 1;
        nextLick = 1.4 + Math.random() * 2.2;
      }

      intensity =
        0.78 +
        0.22 * ((tonguePower[0] * 0.8 + tonguePower[1] * 1.4 + tonguePower[2] * 0.9) / 3.1) +
        0.12 * lick;

      // Создание новых частиц
      for (var j = 0; j < LAYERS.length; j++) {
        var L = LAYERS[j];
        L.acc += L.rate * quality * dt;
        while (L.acc >= 1) {
          L.acc -= 1;
          spawn(L);
        }
        updateLayer(L, dt);
      }

      emberAcc += 3.4 * quality * dt;
      while (emberAcc >= 1) {
        emberAcc -= 1;
        spawnEmber();
      }
      updateEmbers(dt);
    }

    /* ---------- Отрисовка ---------- */
    function drawLayer(L, alphaComp) {
      var pool = L.pool;
      var last = STAGES - 1;

      for (var i = 0; i < pool.length; i++) {
        var p = pool[i];
        if (!p.active) continue;

        var f = p.age / p.life;
        var rise = Math.min(1, f / 0.14);
        var decay = Math.pow(1 - f, 1.35);
        var r = p.size * (1 - 0.72 * Math.pow(f, 0.85));
        var si = clamp((f + L.shift) * last, 0, last) | 0;

        ctx.globalAlpha = L.alpha * rise * decay * alphaComp;
        // Спрайт чуть вытянут вверх — языки выглядят острее
        ctx.drawImage(sprites[si], p.x - r * 0.9, p.y - r * 1.3, r * 1.8, r * 2.6);
      }
    }

    function drawEmbers() {
      var last = STAGES - 1;

      for (var i = 0; i < EMBER_MAX; i++) {
        var e = embers[i];
        if (!e.active) continue;

        var f = e.age / e.life;
        var a =
          Math.min(1, e.age / 0.25) *
          Math.pow(1 - f, 1.2) *
          (0.65 + 0.35 * Math.sin(e.age * 18 + e.seed));
        var r = e.size * (1 - 0.4 * f);
        var si = ((0.10 + 0.55 * f) * last) | 0;

        ctx.globalAlpha = clamp(a, 0, 1) * 0.95;
        ctx.drawImage(sprites[si], e.x - r, e.y - r, r * 2, r * 2);
      }
    }

    function render() {
      if (!ctx) return;

      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";

      var alphaComp = 1 / (0.5 + 0.5 * quality);

      // Подсветка у основания
      ctx.globalAlpha = 0.28 * intensity;
      ctx.drawImage(sprites[4], baseX - 80 * u, baseY - 22 * u, 160 * u, 44 * u);

      for (var i = 0; i < LAYERS.length; i++) {
        drawLayer(LAYERS[i], alphaComp);
      }
      drawEmbers();

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      // Яркость свечения следует за силой огня (композитное свойство)
      var g = 0.62 + 0.38 * clamp((intensity - 0.78) / 0.34, 0, 1);
      if (glow) glow.style.opacity = g.toFixed(3);
      if (floorGlow) floorGlow.style.opacity = g.toFixed(3);
    }

    /* ---------- Цикл ---------- */
    function frame(ts) {
      if (!running) return;
      rafId = requestAnimationFrame(frame);

      if (!lastTs) {
        lastTs = ts;
        return;
      }

      var raw = (ts - lastTs) / 1000;
      lastTs = ts;
      var dt = Math.min(raw, 0.05);

      // Адаптивное качество: если кадры проседают, частиц становится меньше
      perfAcc += Math.min(raw, 0.1);
      perfFrames++;
      if (perfAcc >= 1) {
        var avg = perfAcc / perfFrames;
        if (avg > 0.024 && quality > 0.5) {
          quality = Math.max(0.5, quality - 0.15);
        } else if (avg < 0.0185 && quality < 1) {
          quality = Math.min(1, quality + 0.05);
        }
        perfAcc = 0;
        perfFrames = 0;
      }

      step(dt);
      render();
    }

    function prewarm() {
      // Прогрев: огонь сразу «горит», а не разгорается с нуля
      for (var i = 0; i < 45; i++) {
        step(1 / 30);
      }
      warmed = true;
    }

    function start() {
      if (running || !canvas) return;
      if (!resize()) return; // экран скрыт — запустимся позже по ResizeObserver

      if (!warmed) prewarm();

      if (reduced) {
        render();
        return;
      }

      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function sync() {
      if (wantActive && !document.hidden) {
        start();
      } else {
        stop();
      }
    }

    function onResize() {
      var ok = resize();
      if (!ok) return;
      if (reduced && warmed) {
        render();
      } else if (wantActive && !document.hidden && !running) {
        start();
      }
    }

    /* ---------- Публичный интерфейс ---------- */
    function init() {
      container = document.getElementById("fire");
      canvas = document.getElementById("fireCanvas");
      glow = document.getElementById("fireGlow");
      floorGlow = document.getElementById("fireFloor");

      if (!container || !canvas || !canvas.getContext) return;
      ctx = canvas.getContext("2d");
      if (!ctx) return;

      reduced =
        !!(window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches);

      buildSprites();

      for (var i = 0; i < LAYERS.length; i++) {
        LAYERS[i].pool = makePool(LAYERS[i].max);
        LAYERS[i].acc = 0;
        LAYERS[i].cursor = 0;
      }
      embers = makePool(EMBER_MAX);

      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(onResize).observe(container);
      } else {
        window.addEventListener("resize", onResize);
        window.addEventListener("orientationchange", onResize);
      }

      // Пауза при сворачивании приложения
      document.addEventListener("visibilitychange", sync);
    }

    function setActive(flag) {
      wantActive = !!flag;
      sync();
    }

    return {
      init: init,
      setActive: setActive
    };
  })();

  /* ---------- HOME: отображение серии ---------- */
  function renderStreak(days) {
    if (streakCount) {
      streakCount.textContent = String(days);
    }
    if (streakUnit) {
      streakUnit.textContent = days === 1 ? "DAY" : "DAYS";
    }
  }

  /* ---------- Переключение экрана ---------- */
  function showScreen(name) {
    if (!SCREENS[name]) {
      name = DEFAULT_SCREEN;
    }

    screens.forEach(function (screen) {
      screen.classList.toggle("is-active", screen.dataset.screen === name);
    });

    navItems.forEach(function (item) {
      var isActive = item.dataset.target === name;
      item.classList.toggle("is-active", isActive);
      if (isActive) {
        item.setAttribute("aria-current", "page");
      } else {
        item.removeAttribute("aria-current");
      }
    });

    if (screenTitle) {
      screenTitle.textContent = SCREENS[name];
    }

    var active = document.querySelector('.screen[data-screen="' + name + '"]');
    if (active) {
      active.scrollTop = 0;
    }

    // Огонь анимируется только на экране HOME
    Fire.setActive(name === "home");

    return name;
  }

  /* ---------- Навигация ---------- */
  function initNavigation() {
    navItems.forEach(function (item) {
      item.addEventListener("click", function () {
        showScreen(item.dataset.target);
      });
    });
  }

  /* ---------- Capacitor (заготовка) ---------- */
  // Когда добавите Capacitor, здесь можно будет подключить:
  //  - кнопку «Назад» Android (App.addListener("backButton", ...))
  //  - App.addListener("appStateChange", ...) для паузы огня
  //  - StatusBar, SplashScreen и другие плагины
  function initPlatform() {
    var isNative =
      typeof window.Capacitor !== "undefined" &&
      typeof window.Capacitor.isNativePlatform === "function" &&
      window.Capacitor.isNativePlatform();

    document.documentElement.classList.toggle("is-native", isNative);
  }

  /* ---------- Запуск ---------- */
  function init() {
    initPlatform();
    initNavigation();
    renderStreak(TEST_STREAK_DAYS);
    Fire.init();
    showScreen(DEFAULT_SCREEN);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
