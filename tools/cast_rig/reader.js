// A player that reads the stream itself (#334), to try on the TV before it is built for listeners. When the line goes
// quiet it opens a second one, finds the last bytes it has in what that brings, and goes on from the next one.
(function () {
  var QUIET_MS = 1000; // nothing new for this long: open another line
  var NEXT_MS = 6000; // and one more when that does not help either
  var TAIL = 2048; // bytes looked for in the new line
  var KEEP_S = 30; // sound already heard that is kept

  function join(a, b) {
    var out = new Uint8Array(a.length + b.length);
    out.set(a);
    out.set(b, a.length);
    return out;
  }
  function find(hay, needle) {
    var last = hay.length - needle.length;
    outer: for (var i = hay.indexOf(needle[0]); i >= 0 && i <= last; i = hay.indexOf(needle[0], i + 1)) {
      for (var n = 1; n < needle.length; n++) if (hay[i + n] !== needle[n]) continue outer;
      return i;
    }
    return -1;
  }

  /** `log(event, more)` hears what it does. */
  window.createReader = function (el, url, quality, log) {
    var over = false, tail = new Uint8Array(0), queue = [], buffer = null, lines = [], main = null;
    var last = 0, opened = 0, timer, least = Infinity, count = 0;
    var media = new MediaSource();
    var address = URL.createObjectURL(media);

    function ahead() {
      var b = el.buffered;
      return b.length ? b.end(b.length - 1) - el.currentTime : 0;
    }
    function pump() {
      if (over || !buffer || buffer.updating) return;
      if (queue.length) buffer.appendBuffer(queue.shift());
      else if (el.currentTime > KEEP_S * 2 && buffer.buffered.length && buffer.buffered.start(0) < el.currentTime - KEEP_S * 2) {
        buffer.remove(0, el.currentTime - KEEP_S);
      }
    }
    function take(bytes) {
      if (!bytes.length) return;
      last = performance.now();
      queue.push(bytes);
      tail = join(tail.subarray(-TAIL), bytes).slice(-TAIL);
      pump();
    }
    function drop(line) {
      line.stop.abort();
      lines = lines.filter(function (l) { return l !== line; });
    }
    function open() {
      var line = { id: ++count, stop: new AbortController(), head: new Uint8Array(0), asked: performance.now() };
      opened = line.asked;
      lines.push(line);
      fetch(url, { signal: line.stop.signal, cache: 'no-store' }).then(function (answer) {
        var from = answer.body.getReader();
        return (function next() {
          return from.read().then(function (piece) {
            if (over || lines.indexOf(line) < 0) return;
            if (piece.done) throw new Error('ended');
            if (line === main) take(piece.value);
            else if (!tail.length) { main = line; take(piece.value); }
            else {
              line.head = join(line.head, piece.value);
              var at = find(line.head, tail);
              if (at >= 0) {
                var was = main;
                main = line;
                log('joined', { after: Math.round(performance.now() - line.asked), left: Math.round(ahead() * 10) / 10, line: line.id });
                take(line.head.slice(at + tail.length));
                line.head = null;
                lines.slice().forEach(function (l) { if (l !== line) drop(l); });
                if (was && was !== line) drop(was);
              }
            }
            return next();
          });
        })();
      }).catch(function (e) {
        if (over || lines.indexOf(line) < 0) return;
        drop(line);
        if (main === line) main = null;
        log('line lost', { why: String(e && e.message || e), line: line.id });
      });
    }

    media.addEventListener('sourceopen', function () {
      URL.revokeObjectURL(address);
      buffer = media.addSourceBuffer(/AAC/i.test(quality) ? 'audio/aac' : 'audio/mpeg');
      buffer.addEventListener('updateend', pump);
      buffer.addEventListener('error', function () { log('buffer error'); });
      open();
      timer = setInterval(function () {
        var now = performance.now();
        if (el.currentTime > 1) least = Math.min(least, ahead());
        // One that came back by itself needs no other.
        if (main && now - last < 300 && lines.length > 1) {
          log('came back', { line: main.id });
          lines.slice().forEach(function (l) { if (l !== main) drop(l); });
        }
        if (now - Math.max(last, opened) < (lines.length > 1 || !last ? NEXT_MS : QUIET_MS)) return;
        log('quiet', { left: Math.round(ahead() * 10) / 10 });
        if (lines.length > 2) drop(lines[lines.length - 1]);
        open();
      }, 100);
    }, { once: true });
    el.src = address;

    return {
      /** Sound in hand now, and the least of it since the last time this was asked, in seconds. */
      hand: function () {
        var said = { ahead: Math.round(ahead() * 10) / 10, least: least === Infinity ? null : Math.round(least * 10) / 10 };
        least = Infinity;
        return said;
      },
      /** For a test: the line in use falls silent, and stays open, as on the TV. */
      cut: function () {
        if (!main) return;
        var line = main;
        main = { id: line.id, stop: line.stop };
        lines = lines.filter(function (l) { return l !== line; }).concat(main);
      },
      stop: function () {
        over = true;
        clearInterval(timer);
        lines.slice().forEach(drop);
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
    };
  };
})();
