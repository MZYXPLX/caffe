// Put in front of the test bundle by `run.mjs --measure`, never in the app: counts the work the
// JavaScript does, without a change to the app's code. e2e/measure.mjs reads what it logs.
//
// React tells its developer tools of every commit, in a release build too, so a stand-in for them
// can count which components rendered. The bundler hands every module to `__d`, so a wrapper can
// count which ones ran, and when.
(function () {
  var g = globalThis;
  var started = Date.now();
  var clock = function () {
    return g.performance && g.performance.now ? g.performance.now() : Date.now();
  };
  var say = function (kind, value) {
    if (g.nativeLoggingHook) g.nativeLoggingHook('MEASURE ' + kind + ' ' + JSON.stringify(value), 1);
  };
  say('bundle', { at: started });

  // Modules: how many there are, how many ran, and the ones that took long themselves.
  var made = 0;
  var ran = 0;
  var inside = [];
  var slow = {};
  var define;
  Object.defineProperty(g, '__d', {
    configurable: true,
    get: function () {
      return define;
    },
    set: function (real) {
      define = function (factory, id) {
        made += 1;
        var args = Array.prototype.slice.call(arguments);
        args[0] = function () {
          ran += 1;
          var from = clock();
          inside.push(0);
          try {
            return factory.apply(this, arguments);
          } finally {
            var all = clock() - from;
            var own = all - inside.pop();
            if (inside.length) inside[inside.length - 1] += all;
            if (own > 2) slow[id] = Math.round(own);
          }
        };
        return real.apply(this, args);
      };
    },
  });

  // Timers: how often each fires, by the functions that asked for it.
  var timers = {};
  var ready = false;
  var asker = function () {
    return String(new Error().stack)
      .split('\n')
      .slice(3, 6)
      .map(function (line) {
        return line.trim().replace(/^at /, '').replace(/ \(.*/, '').replace(/^address at.*/, '?');
      })
      .join(' < ');
  };
  var prepare = function () {
    if (ready || typeof g.setInterval !== 'function' || typeof g.setTimeout !== 'function') return;
    ready = true;
    g.setInterval(tell, 1000);
    g.setTimeout(function () {
      say('slow', slow);
    }, 5000);
    ['setTimeout', 'setInterval', 'requestAnimationFrame'].forEach(function (name) {
      var real = g[name];
      g[name] = function (call) {
        var who = name + ' ' + asker();
        var args = Array.prototype.slice.call(arguments);
        args[0] = function () {
          timers[who] = (timers[who] || 0) + 1;
          return typeof call === 'function' ? call.apply(this, arguments) : undefined;
        };
        return real.apply(this, args);
      };
    });
  };
  var required;
  Object.defineProperty(g, '__r', {
    configurable: true,
    get: function () {
      return required;
    },
    set: function (real) {
      required = function () {
        var out = real.apply(this, arguments);
        prepare();
        return out;
      };
      Object.keys(real).forEach(function (key) {
        required[key] = real[key];
      });
    },
  });

  // Commits: which components ran in each, and how many native views it made.
  var total = { commits: 0, rendered: 0, mounted: 0, own: 0 };
  var names = {};
  // Function, class, context reader, forwardRef, memo, simple memo; and a native view.
  var RUNS = { 0: 1, 1: 1, 9: 1, 11: 1, 14: 1, 15: 1 };
  var HOST = 5;
  var nameOf = function (type) {
    if (!type) return '?';
    if (typeof type === 'string') return type;
    return type.displayName || type.name || nameOf(type.render || type.type);
  };
  var count = function (fiber) {
    total.rendered += 1;
    var name = nameOf(fiber.type);
    names[name] = (names[name] || 0) + 1;
  };
  // As React's own tools tell a render from a skipped one: by the flag, and by the same child.
  var walk = function (first, isNew) {
    for (var fiber = first; fiber; fiber = fiber.sibling) {
      var before = isNew ? null : fiber.alternate;
      if (!before) {
        if (fiber.tag === HOST) total.mounted += 1;
        if (RUNS[fiber.tag]) count(fiber);
        walk(fiber.child, true);
      } else {
        if (RUNS[fiber.tag] && fiber.flags & 1) count(fiber);
        if (fiber.child !== before.child) walk(fiber.child, false);
      }
    }
  };
  var nothing = function () {};
  g.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers: new Map(),
    supportsFiber: true,
    isDisabled: false,
    checkDCE: nothing,
    inject: function () {
      return 1;
    },
    onScheduleFiberRoot: nothing,
    onCommitFiberUnmount: nothing,
    onPostCommitFiberRoot: nothing,
    onCommitFiberRoot: function (id, root) {
      var from = clock();
      var rendered = total.rendered;
      var mounted = total.mounted;
      total.commits += 1;
      var top = root.current;
      if (!top.alternate) walk(top.child, true);
      else if (top.child !== top.alternate.child) walk(top.child, false);
      total.own += clock() - from;
      say('commit', {
        after: Date.now() - started,
        rendered: total.rendered - rendered,
        mounted: total.mounted - mounted,
        modules: ran,
      });
    },
  };

  // All counts so far, each second in which one has changed: the reader takes differences.
  var last = '';
  function tell() {
    var now = JSON.stringify([total, ran, timers]);
    if (now === last) return;
    last = now;
    var parts = [];
    [['names', names], ['timers', timers]].forEach(function (pair) {
      var list = Object.keys(pair[1]).map(function (key) {
        return key + '=' + pair[1][key];
      });
      // A line of the phone's log holds about 4,000 letters.
      for (var i = 0; i < list.length; i += 40) parts.push([pair[0], list.slice(i, i + 40)]);
    });
    parts.forEach(function (part) {
      say(part[0], part[1]);
    });
    say('total', { total: total, made: made, ran: ran });
  }
})();
