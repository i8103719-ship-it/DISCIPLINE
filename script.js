/* ==========================================================
   DISCIPLINE — базовая логика каркаса
   Нижняя навигация, переключение экранов
   и вывод тестовой серии на экране HOME.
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

  // Порядок вкладок: по нему определяется направление анимации
  var ORDER = ["home", "planner", "streaks", "stats"];

  var DEFAULT_SCREEN = "home";

  // Насколько сдвинут экран в начале анимации (px)
  var ENTER_SHIFT = 28;

  /* ---------- Тестовые данные ---------- */
  // Временное значение. Позже серия будет приходить из механики серий.
  var TEST_STREAK_DAYS = 24;

  /* ---------- Состояние ---------- */
  var currentScreen = null;

  /* ---------- Элементы ---------- */
  var navItems = document.querySelectorAll(".nav-item");
  var screens = document.querySelectorAll(".screen");
  var contentEl = document.getElementById("content");
  var screenTitle = document.getElementById("screenTitle");
  var streakCount = document.getElementById("streakCount");
  var streakUnit = document.getElementById("streakUnit");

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
  function showScreen(name, animate) {
    if (!SCREENS[name]) {
      name = DEFAULT_SCREEN;
    }

    // Повторное нажатие на уже открытую вкладку ничего не делает
    if (name === currentScreen) {
      return name;
    }

    // Направление: вправо по порядку вкладок — экран въезжает справа
    var dir = 1;
    if (currentScreen !== null) {
      dir = ORDER.indexOf(name) > ORDER.indexOf(currentScreen) ? 1 : -1;
    }
    if (contentEl) {
      contentEl.style.setProperty("--enter-x", dir * ENTER_SHIFT + "px");
    }

    currentScreen = name;

    var target = null;

    screens.forEach(function (screen) {
      var isTarget = screen.dataset.screen === name;
      screen.classList.remove("is-entering");
      screen.classList.toggle("is-active", isTarget);
      if (isTarget) {
        target = screen;
      }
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

    if (target) {
      target.scrollTop = 0;

      // Плавное появление (не при первой загрузке)
      if (animate) {
        void target.offsetWidth; // перезапуск анимации
        target.classList.add("is-entering");
      }
    }

    return name;
  }

  /* ---------- Навигация ---------- */
  function initNavigation() {
    navItems.forEach(function (item) {
      item.addEventListener("click", function () {
        showScreen(item.dataset.target, true);
      });
    });

    // Убираем служебный класс анимации, когда она закончилась
    screens.forEach(function (screen) {
      screen.addEventListener("animationend", function (e) {
        if (e.target === screen) {
          screen.classList.remove("is-entering");
        }
      });
    });
  }

  /* ---------- PLANNER: только визуальная часть ---------- */
  // Галочки, счётчик и выбор даты работают без сохранения данных.
  function initPlanner() {
    var root = document.getElementById("screen-planner");
    if (!root) {
      return;
    }

    var checks = root.querySelectorAll(".task__input");
    var doneEl = document.getElementById("plannerDone");
    var totalEl = document.getElementById("plannerTotal");
    var barEl = document.getElementById("plannerBar");
    var labelEl = document.getElementById("plannerDateLabel");
    var todayEl = document.getElementById("plannerToday");
    var bodyEl = document.getElementById("plannerBody");
    var dayBtns = root.querySelectorAll(".planner-day");

    function updateProgress() {
      var total = checks.length;
      var done = 0;
      checks.forEach(function (c) {
        if (c.checked) {
          done += 1;
        }
      });
      if (doneEl) { doneEl.textContent = String(done); }
      if (totalEl) { totalEl.textContent = String(total); }
      if (barEl) {
        barEl.style.width = (total ? (done / total) * 100 : 0) + "%";
      }
    }

    checks.forEach(function (c) {
      c.addEventListener("change", updateProgress);
    });

    dayBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        if (btn.classList.contains("is-selected")) {
          return;
        }
        dayBtns.forEach(function (b) {
          var on = b === btn;
          b.classList.toggle("is-selected", on);
          b.setAttribute("aria-pressed", on ? "true" : "false");
        });
        if (labelEl) { labelEl.textContent = btn.dataset.label || ""; }
        if (todayEl) {
          todayEl.classList.toggle("is-visible", btn.dataset.today === "true");
        }
        // Повторное плавное появление списка
        if (bodyEl) {
          bodyEl.classList.remove("is-replay");
          void bodyEl.offsetWidth;
          bodyEl.classList.add("is-replay");
        }
      });
    });

    if (todayEl) { todayEl.classList.add("is-visible"); }
    updateProgress();
  }

  /* ---------- Capacitor (заготовка) ---------- */
  // Когда добавите Capacitor, здесь можно будет подключить:
  //  - кнопку «Назад» Android (App.addListener("backButton", ...))
  //  - лёгкую вибрацию при переключении вкладок (Haptics)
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
    initPlanner();
    showScreen(DEFAULT_SCREEN, false);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
