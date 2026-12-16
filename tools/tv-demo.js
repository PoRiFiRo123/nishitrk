/*
 * Sample content for Free My TV's home screen on this website, and the line to the page around it.
 * tools/tv-app.mjs puts it between the app's data.js and home.js; nothing here reaches the network.
 */
(function () {
  'use strict';

  var day = 864e5;
  var now = Date.now();
  var midnight = new Date(now).setHours(0, 0, 0, 0);
  function at(h, m) {
    return new Date(midnight + (h * 60 + m) * 60000).toISOString();
  }

  /* ---------- tonight's films, all made up (drawn by tools/room/art.py) ---------- */

  var FILMS = [
    ['nine-lanterns', 'Nine Lanterns', 'movie', 'genre|Adventure', 2026],
    ['wet-neon', 'Wet Neon', 'tv', 'genre|Crime', 2025],
    ['second-moon', 'Second Moon', 'movie', 'genre|Sci-Fi', 2026],
    ['salt-road', 'Salt Road', 'tv', 'genre|Drama', 2024],
    ['harbour-light', 'Harbour Light', 'movie', 'genre|Mystery', 2025],
    ['first-rain', 'First Rain', 'tv', 'genre|Romance', 2026],
  ].map(function (f) {
    var name = f[3].split('|')[1];
    return {
      id: f[0],
      title: f[1],
      kind: f[2],
      backdrop: f[0],
      poster: '',
      meta: name + ' · ' + f[4],
      app: f[0],
      detailed: true,
    };
  });
  var ORDER = { null: [0, 2, 1, 3, 4], movie: [2, 0, 4, 3, 5], tv: [1, 5, 3, 0, 4] };

  Data.hasKey = function () {
    return true;
  };
  Data.picks = function (kind) {
    return ORDER[kind || null].map(function (i) {
      return FILMS[i];
    });
  };
  Data.showcase = function () {
    return FILMS;
  };
  Data.image = function (path, size) {
    if (!path) return '';
    return '../films/' + path + (size === 'w300' ? '-glow' : size === 'w342' ? '-small' : '') + '.webp';
  };
  Data.usable = function () {
    return true;
  };
  Data.services = function () {
    return [];
  };
  Data.appFor = function (key) {
    return key ? { id: 'film:' + key, title: key } : null;
  };
  Data.refresh = Data.settingsChanged = Data.cityChanged = function () {};
  Data.staleness = function () {
    return '';
  };
  Data.findCity = function (name, done) {
    done(null, [{ label: name, city: name, lat: '0', lon: '0' }]);
  };

  /* ---------- a sample evening's weather ---------- */

  var hour = new Date(now).getHours();
  var isDay = hour >= 6 && hour < 18;
  Object.defineProperty(Data, 'weather', {
    value: {
      temp: 23,
      code: 2,
      isDay: isDay,
      max: 28,
      min: 19,
      sunrise: at(6, 34),
      sunset: at(17, 58),
      hours: [1, 2, 3, 4, 5, 6].map(function (h) {
        var t = new Date(now + h * 36e5),
          o = t.getHours();
        return {
          at: t.setMinutes(0, 0, 0),
          temp: 23 - Math.round(h * 0.6),
          code: [2, 2, 1, 1, 2, 61][h - 1],
          day: o >= 6 && o < 18,
        };
      }),
      days: [1, 2, 3, 4, 5, 6].map(function (d) {
        return {
          at: midnight + d * day,
          max: [28, 27, 25, 26, 28, 29][d - 1],
          min: [19, 19, 18, 18, 19, 20][d - 1],
          code: [2, 61, 63, 3, 1, 1][d - 1],
        };
      }),
    },
  });

  /* ---------- the television's apps: the other projects on this website ---------- */

  TV.apps = function (done) {
    done(window.TV_APPS || []);
  };
  TV.inputs = function (done) {
    done(
      [
        ['live', 'Live TV', 'live_tv'],
        ['hdmi1', 'HDMI 1', 'hdmi'],
        ['hdmi2', 'HDMI 2', 'hdmi'],
      ].map(function (x) {
        return { id: 'input:' + x[0], key: x[0], label: x[1], symbol: x[2], connected: x[0] !== 'hdmi2' };
      }),
    );
  };
  TV.launch = function (id, params, done) {
    say({ open: id });
    if (done) done(true);
  };
  TV.canOpenSettings = false;
  TV.about = function (done) {
    done({ model: 'LG UltraWide', system: 'webOS' });
  };
  TV.back = function () {
    say({ back: true });
  };
  Prefs.set('cards', 5);
  Prefs.set('theme', 'dark');

  /* ---------- the page around it ---------- */

  function say(what) {
    if (window.parent !== window) window.parent.postMessage({ tv: what }, '*');
  }

  window.addEventListener('message', function (e) {
    var ask = e.source === window.parent && e.data && e.data.tv;
    var app = window.FreeMyTV;
    if (!ask || !app) return;
    if (ask.move) app.move(ask.move[0], ask.move[1]);
    if (ask.press === 'ok') app.activate();
    if (ask.press === 'back') app.back();
    if (ask.press === 'home') document.dispatchEvent(new Event('webOSRelaunch'));
    if (ask.look) {
      Prefs.set('theme', ask.look);
      app.checkNight();
    }
    report();
  });

  // Escape belongs to the page: it closes the panel
  window.addEventListener(
    'keydown',
    function (e) {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      e.preventDefault();
      say({ escape: true });
    },
    true,
  );

  // What the wall behind the television needs: its colours at the left, in the middle and at the right; and where the focus is.
  var last = '';
  function report() {
    var night = document.body.className.indexOf('night') >= 0;
    var bg = document.querySelector('#sky canvas.on'),
      colours = [];
    if (bg) {
      var w = bg.width,
        h = bg.height,
        px = bg.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
      for (var c = 0; c < 3; c++) {
        var sum = [0, 0, 0],
          n = 0;
        for (var y = 0; y < h; y += 2) {
          for (var x = Math.floor((w * c) / 3); x < Math.floor((w * (c + 1)) / 3); x += 2) {
            for (var k = 0; k < 3; k++) sum[k] += Math.pow(px[(y * w + x) * 4 + k] / 255, 2.2);
            n++;
          }
        }
        colours.push(
          sum.map(function (v) {
            return Math.round((v / n) * 1000) / 1000;
          }),
        );
      }
    }
    var on = document.querySelector('.sheet.open') || document.querySelector('.focus'),
      box = on && on.getBoundingClientRect();
    var where = box
      ? [(box.left + box.width / 2) / window.innerWidth, (box.top + box.height / 2) / window.innerHeight]
      : [0.5, 0.5];
    var what = {
      light: colours,
      night: night,
      focus: where.map(function (v) {
        return Math.round(v * 100) / 100;
      }),
    };
    var key = JSON.stringify(what);
    if (key === last) return;
    last = key;
    say(what);
  }
  setInterval(report, 160);
  window.addEventListener('load', function () {
    say({ ready: true });
    report();
  });
})();
