(function () {
  'use strict';

  var PLUGIN_ID = 'my_kinohub_companion';
  var PLUGIN_VERSION = '1.1.0';

  // --- НАЛАШТУВАННЯ (заповни після створення бота та деплою на Render/Railway) ---
  var TELEGRAM_BOT_USERNAME = 'YOUR_BOT_USERNAME'; // без @
  var SYNC_API_URL = ''; // наприклад: 'https://my-kinohub-api.onrender.com' (без слеша в кінці)

  var pollTimer = null;

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function apiBase() {
    return (SYNC_API_URL || '').replace(/\/+$/, '');
  }

  function generatePairCode() {
    var code = '';
    for (var i = 0; i < 6; i++) {
      code += Math.floor(Math.random() * 10);
    }
    return code;
  }

  function getSavedAuth() {
    try {
      return Lampa.Storage.get('my_kinohub_auth', null);
    } catch (e) {
      return null;
    }
  }

  function saveAuth(data) {
    try {
      Lampa.Storage.set('my_kinohub_auth', data);
    } catch (e) {}
  }

  function clearAuth() {
    try {
      Lampa.Storage.set('my_kinohub_auth', null);
    } catch (e) {}
  }

  function buildQrUrl(text) {
    return (
      'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=' +
      encodeURIComponent(text)
    );
  }

  // Реєструємо код на нашому бекенді (якщо SYNC_API_URL уже задано)
  function registerCodeOnServer(code, callback) {
    var base = apiBase();
    if (!base) {
      callback(false);
      return;
    }

    fetch(base + '/api/pair/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: code })
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (res) {
        callback(Boolean(res && res.code));
      })
      .catch(function () {
        callback(false);
      });
  }

  // Перевіряємо, чи користувач уже підтвердив код у Telegram
  function startPairPolling(code, statusEl) {
    stopPolling();
    var base = apiBase();
    if (!base) return;

    pollTimer = setInterval(function () {
      fetch(base + '/api/pair/status/' + code)
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .then(function (res) {
          if (!res) return;
          if (res.status === 'linked' && res.token) {
            stopPolling();
            saveAuth({ token: res.token, user: res.user || {} });
            if (statusEl && statusEl.text) {
              statusEl.text('Успішно підключено!');
            }
            Lampa.Noty.show(
              'Вітаємо, ' + ((res.user && res.user.first_name) || 'користувач') + '! Telegram підключено.'
            );
            setTimeout(function () {
              Lampa.Modal.close();
              Lampa.Controller.toggle('menu');
            }, 900);
          } else if (res.status === 'expired') {
            stopPolling();
            if (statusEl && statusEl.text) {
              statusEl.text('Код протерміновано. Натисни «Оновити код».');
            }
          }
        })
        .catch(function () {});
    }, 3000);
  }

  function openTelegramLoginModal() {
    stopPolling();

    var auth = getSavedAuth();
    if (auth && auth.token) {
      var u = auth.user || {};
      var label = u.first_name || 'Користувач';
      if (u.username) label += ' (@' + u.username + ')';

      Lampa.Modal.open({
        title: 'Мій Кінохаб — Акаунт Telegram',
        html: $(
          '<div class="about" style="text-align:center; padding:1.4em;">' +
            '<div style="font-size:1.3em; font-weight:700; margin-bottom:0.5em;">Telegram підключено</div>' +
            '<div style="opacity:0.9; margin-bottom:0.8em;">' + label + '</div>' +
            '<div style="font-size:0.9em; opacity:0.7;">Закладки та список «Дивитися пізніше» синхронізуються через твого бота.</div>' +
          '</div>'
        ),
        size: 'medium',
        buttons: [
          {
            name: 'Вийти з акаунта',
            onSelect: function () {
              clearAuth();
              Lampa.Noty.show('Вихід виконано');
              Lampa.Modal.close();
              openTelegramLoginModal();
            }
          },
          {
            name: 'Закрити',
            onSelect: function () {
              Lampa.Modal.close();
              Lampa.Controller.toggle('menu');
            }
          }
        ],
        onBack: function () {
          Lampa.Modal.close();
          Lampa.Controller.toggle('menu');
        }
      });
      return;
    }

    var code = generatePairCode();
    var botReady = TELEGRAM_BOT_USERNAME && TELEGRAM_BOT_USERNAME !== 'YOUR_BOT_USERNAME';
    var deepLink = botReady
      ? 'https://t.me/' + TELEGRAM_BOT_USERNAME + '?start=tv_' + code
      : 'https://t.me/';

    var statusText = apiBase()
      ? 'Очікуємо підтвердження у Telegram…'
      : 'Режим: демо-код (додай SYNC_API_URL для авто-входу)';

    var statusEl = $(
      '<div style="font-size:0.9em; color:#ffd166; margin-top:0.5em;">' + statusText + '</div>'
    );

    var html = $(
      '<div class="about" style="text-align:center; padding:1.2em;">' +
        '<div style="font-size:1.35em; font-weight:700; margin-bottom:0.4em;">' +
          'Підключення Telegram' +
        '</div>' +
        '<div style="opacity:0.85; margin-bottom:1em; line-height:1.4;">' +
          'Відскануй QR-код камерою телефону або надішли 6-значний код боту, щоб прив’язати цей пристрій.' +
        '</div>' +
        '<div style="display:inline-block; background:#fff; padding:8px; border-radius:12px; margin-bottom:1em;">' +
          '<img src="' + buildQrUrl(deepLink) + '" alt="Telegram QR" style="width:180px; height:180px; display:block;" />' +
        '</div>' +
        '<div style="font-size:1.8em; letter-spacing:0.25em; font-weight:700; margin-bottom:0.4em;">' +
          code +
        '</div>' +
        '<div style="font-size:0.9em; opacity:0.75;">' +
          (botReady ? 'Бот: @' + TELEGRAM_BOT_USERNAME : 'Вкажи TELEGRAM_BOT_USERNAME у плагіні') +
        '</div>' +
      '</div>'
    );
    html.append(statusEl);

    Lampa.Modal.open({
      title: 'Мій Кінохаб — Вхід через Telegram',
      html: html,
      size: 'medium',
      buttons: [
        {
          name: 'Оновити код',
          onSelect: function () {
            stopPolling();
            Lampa.Modal.close();
            openTelegramLoginModal();
          }
        },
        {
          name: 'Закрити',
          onSelect: function () {
            stopPolling();
            Lampa.Modal.close();
            Lampa.Controller.toggle('menu');
          }
        }
      ],
      onBack: function () {
        stopPolling();
        Lampa.Modal.close();
        Lampa.Controller.toggle('menu');
      }
    });

    if (apiBase()) {
      registerCodeOnServer(code, function (ok) {
        if (ok) {
          startPairPolling(code, statusEl);
        } else {
          statusEl.text('Не вдалося з’єднатися із сервером синхронізації.');
        }
      });
    }
  }

  // Перегляд синхронізованого списку «Дивитися пізніше» з Telegram-бота
  function openWatchlist() {
    var auth = getSavedAuth();
    var base = apiBase();

    if (!base || !auth || !auth.token) {
      Lampa.Noty.show('Спочатку підключи Telegram у меню «Мій Кінохаб»');
      openTelegramLoginModal();
      return;
    }

    fetch(base + '/api/watchlist', {
      headers: { Authorization: 'Bearer ' + auth.token }
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (res) {
        if (!res || !res.items || !res.items.length) {
          Lampa.Noty.show('Список поки порожній. Додай фільм у боті: /add Назва');
          return;
        }

        var items = res.items.map(function (entry) {
          return {
            title: entry.title,
            subtitle: 'Натисни, щоб знайти',
            query: entry.title
          };
        });

        Lampa.Select.show({
          title: 'Дивитися пізніше (Telegram)',
          items: items,
          onSelect: function (item) {
            Lampa.Search.open({ input: item.query });
          },
          onBack: function () {
            Lampa.Controller.toggle('menu');
          }
        });
      })
      .catch(function () {
        Lampa.Noty.show('Помилка зв’язку із сервером');
      });
  }

  function openMoodPicker() {
    var moods = [
      { title: 'Фільми на вечір (комедія)', query: 'комедія' },
      { title: 'Гостросюжетний трилер', query: 'трилер' },
      { title: 'Фантастика та космос', query: 'фантастика' },
      { title: 'Сімейний перегляд', query: 'сімейний' },
      { title: 'Популярні серіали', action: 'tv' }
    ];

    Lampa.Select.show({
      title: 'Що подивитися сьогодні?',
      items: moods,
      onSelect: function (item) {
        if (item.action === 'tv') {
          Lampa.Activity.push({
            url: '',
            title: 'Популярні серіали',
            component: 'category',
            source: 'tmdb',
            page: 1,
            type: 'tv'
          });
        } else {
          Lampa.Search.open({ input: item.query });
        }
      },
      onBack: function () {
        Lampa.Controller.toggle('menu');
      }
    });
  }

  function openHubMenu() {
    var auth = getSavedAuth();
    var tgSubtitle =
      auth && auth.user && auth.user.first_name
        ? 'Підключено: ' + auth.user.first_name
        : 'Синхронізація між телефоном і телевізором';

    var items = [
      {
        title: 'Вхід через Telegram (QR для TV)',
        subtitle: tgSubtitle,
        action: 'telegram'
      },
      {
        title: 'Дивитися пізніше (Telegram)',
        subtitle: 'Синхронізований список із твого бота',
        action: 'watchlist'
      },
      {
        title: 'Що подивитися сьогодні?',
        subtitle: 'Швидкий підбір за настроєм',
        action: 'mood'
      },
      {
        title: 'Про плагін',
        subtitle: 'Версія ' + PLUGIN_VERSION,
        action: 'about'
      }
    ];

    Lampa.Select.show({
      title: 'Мій Кінохаб',
      items: items,
      onSelect: function (item) {
        if (item.action === 'telegram') {
          openTelegramLoginModal();
        } else if (item.action === 'watchlist') {
          openWatchlist();
        } else if (item.action === 'mood') {
          openMoodPicker();
        } else if (item.action === 'about') {
          Lampa.Noty.show('Мій Кінохаб v' + PLUGIN_VERSION + ' — працює!');
        }
      },
      onBack: function () {
        Lampa.Controller.toggle('menu');
      }
    });
  }

  function addMenuButton() {
    if ($('.menu__item[data-action="' + PLUGIN_ID + '"]').length) return;

    var icon =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
      'stroke-linecap="round" stroke-linejoin="round">' +
      '<rect x="2" y="4" width="20" height="16" rx="2"></rect>' +
      '<polygon points="10 9 15 12 10 15 10 9"></polygon>' +
      '</svg>';

    var item = $(
      '<li class="menu__item selector" data-action="' + PLUGIN_ID + '">' +
        '<div class="menu__ico">' + icon + '</div>' +
        '<div class="menu__text">Мій Кінохаб</div>' +
      '</li>'
    );

    item.on('hover:enter', openHubMenu);
    item.on('click', openHubMenu);

    var menuList = $('.menu .menu__list').eq(0);
    if (menuList.length) {
      menuList.append(item);
    }
  }

  function startPlugin() {
    if (window[PLUGIN_ID + '_loaded']) return;
    window[PLUGIN_ID + '_loaded'] = true;

    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') addMenuButton();
    });

    setTimeout(addMenuButton, 800);
  }

  if (window.appready) {
    startPlugin();
  } else {
    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') startPlugin();
    });
  }
})();