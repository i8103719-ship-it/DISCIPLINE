/* ==========================================================
   DISCIPLINE — базовая логика каркаса
   Переключение экранов через нижнюю навигацию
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
    showScreen(DEFAULT_SCREEN);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
