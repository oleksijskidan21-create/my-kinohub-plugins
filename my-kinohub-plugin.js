(function () {
  'use strict';

  var PLUGIN_ID = 'my_kinohub_companion';
  var PLUGIN_VERSION = '1.0.0';

  // Свій Telegram-бот (заміни username на свій, без @)
  var TELEGRAM_BOT_USERNAME = 'YOUR_BOT_USERNAME';

  // Поточний API-сервер (можна залишити порожнім до підключення Render/Railway)
  var SYNC_API_URL = '';

  // Генерація простого 6-значного коду для прив'язки TV через Telegram
  function generatePairCode() {
    var code = '';
    for (var i = 0; i < 6; i++) {
      code += Math.floor(Math.random() * 10);
    }
    return code;
  }

  // Збереження/читання локального коду прив'язки
  function getOrCreateDeviceCode() {
    try {
      var saved = Lampa.Storage.get('my_kinohub_pair_code', '');
      if (saved && String(saved).length === 6) return String(saved);
      var fresh = generatePairCode();
      Lampa.Storage.set('my_kinohub_pair_code', fresh);
      return fresh;
    } catch (e) {
      return generatePairCode();
    }
  }

  // Формування посилання на QR-код (безкоштовний сервіс, працює без ключів)
  function buildQrUrl(text) {
    return (
      'https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=10&data=' +
      encodeURIComponent(text)
    );
  }

  // Відкриття модального вікна «Вхід через Telegram» (зручно для Google TV)
  function openTelegramLoginModal() {
    var code = getOrCreateDeviceCode();
    var botReady = TELEGRAM_BOT_USERNAME && TELEGRAM_BOT_USERNAME !== 'YOUR_BOT_USERNAME';
    var deepLink = botReady
      ? 'https://t.me/' + TELEGRAM_BOT_USERNAME + '?start=tv_' + code
      : 'https://t.me/';

    var html = $(
      '<div class="about" style="text-align:center; padding:1.2em;">' +
        '<div style="font-size:1.35em; font-weight:700; margin-bottom:0.4em;">' +
          'Підключення Telegram' +
        '</div>' +
        '<div style="opacity:0.85; margin-bottom:1em; line-height:1.4;">' +
          'Відскануй QR-код камерою телефону або введи код у боті, щоб синхронізувати закладки та історію між смартфоном і Google TV.' +
        '</div>' +
        '<div style="display:inline-block; background:#fff; padding:8px; border-radius:12px; margin-bottom:1em;">' +
          '<img src="' + buildQrUrl(deepLink) + '" alt="Telegram QR" style="width:180px; height:180px; display:block;" />' +
        '</div>' +
        '<div style="font-size:1.8em; letter-spacing:0.25em; font-weight:700; margin-bottom:0.6em;">' +
          code +
        '</div>' +
        '<div style="font-size:0.9em; opacity:0.75;">' +
          (botReady
            ? 'Бот: @' + TELEGRAM_BOT_USERNAME
            : 'Вкажи свій TELEGRAM_BOT_USERNAME у файлі my-kinohub-plugin.js') +
        '</div>' +
        (SYNC_API_URL
          ? '<div style="font-size:0.85em; opacity:0.6; margin-top:0.3em;">Сервер: ' + SYNC_API_URL + '</div>'
          : '<div style="font-size:0.85em; color:#ffd166; margin-top:0.3em;">Режим: демо-код (бекенд ще не підключено)</div>') +
      '</div>'
    );

    Lampa.Modal.open({
      title: 'Мій Кінохаб — Вхід через Telegram',
      html: html,
      size: 'medium',
      buttons: [
        {
          name: 'Оновити код',
          onSelect: function () {
            Lampa.Storage.set('my_kinohub_pair_code', generatePairCode());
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
  }

  // Швидкий підбір фільмів за настроєм (відкриває вбудований каталог / пошук Lampa)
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
          Lampa.Search.open({
            input: item.query
          });
        }
      },
      onBack: function () {
        Lampa.Controller.toggle('menu');
      }
    });
  }

  // Головне меню нашого плагіна (працює з пультом Google TV і дотиком на телефоні)
  function openHubMenu() {
    var items = [
      {
        title: 'Вхід через Telegram (QR для TV)',
        subtitle: 'Синхронізація між телефоном і телевізором',
        action: 'telegram'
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

  // Додаємо кнопку у головне бокове меню Lampa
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

  // Безпечний запуск після ініціалізації Lampa
  function startPlugin() {
    if (window[PLUGIN_ID + '_loaded']) return;
    window[PLUGIN_ID + '_loaded'] = true;

    Lampa.Listener.follow('app', function (e) {
      if (e.type === 'ready') {
        addMenuButton();
      }
    });

    // На випадок, якщо app:ready уже спрацював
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
