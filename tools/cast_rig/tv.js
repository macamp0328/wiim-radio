// The TV's half of the test (#334). Old JavaScript on purpose: what the TV's browser can do is a question here.
(function () {
  var CHANNEL = 'urn:x-cast:com.impressivelyadequate.onair';
  var $ = function (id) { return document.getElementById(id); };
  var own = $('own');
  var google = $('google');
  var joiner = $('joiner');
  var reader = null;
  var dead; // the ordinary player ran dry, and is given a while to come back
  var now = { station: null, player: null };
  var frames = 0;
  // Two TVs may be tried at once: which one this is, until its page is opened again.
  var me = (/Android/.test(navigator.userAgent) ? 'android-' : /CrKey/.test(navigator.userAgent) ? 'chromecast-' : 'browser-') +
    Math.random().toString(36).slice(2, 6);
  var context = null;
  var players = null;

  function log(event, more) {
    var said = { from: 'tv', tv: me, event: event };
    for (var key in more || {}) said[key] = more[key];
    var ask = new XMLHttpRequest();
    ask.open('POST', '/log');
    ask.setRequestHeader('Content-Type', 'application/json');
    ask.send(JSON.stringify(said));
    if (context && event !== 'beat') {
      try { context.sendCustomMessage(CHANNEL, undefined, said); } catch (e) { /* nobody is connected */ }
    }
  }
  window.onerror = function (message) { log('error', { message: String(message) }); };

  function can(name, value) {
    return Boolean(window.CSS && CSS.supports && CSS.supports(name, value));
  }
  var about = {
    agent: navigator.userAgent,
    width: innerWidth, height: innerHeight, ratio: devicePixelRatio,
    round: can('width', 'round(down, 5px, 2px)'),
    container: can('container-type', 'size'),
    oklch: can('color', 'oklch(0.5 0.1 90)'),
    mix: can('color', 'color-mix(in oklab, red, blue)'),
    has: Boolean(window.CSS && CSS.supports && CSS.supports('selector(:has(a))')),
    translate: can('translate', '1px'),
    modules: 'noModule' in document.createElement('script'),
    storage: (function () { try { var was = localStorage.getItem('seen'); localStorage.setItem('seen', '1'); return was; } catch (e) { return 'refused'; } })()
  };
  $('about').textContent = about.agent + ' ' + about.width + 'x' + about.height + ' @' + about.ratio;

  function sounding() { return { google: google, joiner: joiner, both: joiner }[now.player] || own; }
  function say(words) { $('state').textContent = words; }

  function quiet() {
    clearTimeout(dead);
    own.pause(); own.removeAttribute('src'); own.load();
    if (reader) reader.stop();
    reader = null;
    if (players && now.player === 'google') players.stop();
  }

  function play(said) {
    quiet();
    now = { station: said.name, player: said.player };
    $('station').textContent = said.name;
    say('tuning');
    log('asked', now);
    if (said.player === 'google') {
      var request = new cast.framework.messages.LoadRequestData();
      request.media = new cast.framework.messages.MediaInformation();
      request.media.contentId = request.media.contentUrl = said.url;
      request.media.contentType = /mp3/i.test(said.quality) ? 'audio/mpeg' : 'audio/aac';
      request.media.streamType = cast.framework.messages.StreamType.LIVE;
      request.autoplay = true;
      players.load(request).catch(function (e) { log('refused', { message: String(e && (e.reason || e.message || e)) }); });
      return;
    }
    own.muted = joiner.muted = Boolean(said.quiet);
    // "both": the same station twice, side by side. With sound, only the joiner is heard.
    if (said.player === 'both') own.muted = true;
    if (said.player !== 'joiner') start(own, said.url);
    if (said.player !== 'own') {
      reader = createReader(joiner, said.url, said.quality, function (event, more) {
        log(event, Object.assign({ station: now.station, player: 'joiner' }, more));
      });
      start(joiner);
    }
  }

  function start(element, url) {
    if (url) element.src = url;
    var asked = element.play();
    if (asked) asked.catch(function (e) {
      if (e.name !== 'AbortError') log('refused', { player: element.id, message: String(e) });
    });
  }

  /** The ordinary player never comes back by itself: after five seconds it is started again, so that the run goes on. */
  function watch(name) {
    clearTimeout(dead);
    if (name !== 'waiting' && name !== 'error' && name !== 'ended') return;
    var url = own.src;
    dead = setTimeout(function () { log('started again', { station: now.station, player: 'own' }); start(own, url); }, 5000);
  }

  [own, google, joiner].forEach(function (element) {
    ['playing', 'waiting', 'stalled', 'pause', 'ended', 'error'].forEach(function (name) {
      element.addEventListener(name, function () {
        var on = element === sounding() || (now.player === 'both' && element !== google);
        if (!on || !now.station || !element.getAttribute('src')) return;
        say(name);
        log(name, {
          station: now.station, player: element.id, time: Math.round(element.currentTime * 10) / 10,
          code: element.error && element.error.code
        });
        if (element === own) watch(name);
      });
    });
  });
  document.addEventListener('visibilitychange', function () { log('visibility', { hidden: document.hidden }); });

  (function count() { frames++; requestAnimationFrame(count); })();
  var last = Date.now();
  setInterval(function () {
    var ms = Date.now() - last;
    last = Date.now();
    var element = sounding();
    log('beat', {
      station: now.station, player: now.player, time: Math.round(element.currentTime * 10) / 10,
      hand: reader && reader.hand(), other: now.player === 'both' ? Math.round(own.currentTime * 10) / 10 : null,
      paused: element.paused, ready: element.readyState, hidden: document.hidden,
      senders: context ? context.getSenders().length : null, fps: Math.round(frames * 1000 / ms)
    });
    frames = 0;
  }, 30000);
  setInterval(function () { $('clock').textContent = new Date().toLocaleTimeString(); }, 1000);

  log('start', { about: about });
  // In a browser with no TV: `/tv?try=KEXP&cut=15` plays it without a sound, and cuts its line every 15 seconds.
  var wish = new URLSearchParams(location.search);
  if (wish.has('try')) {
    fetch('/stations').then(function (r) { return r.json(); }).then(function (all) {
      var st = all.stations.filter(function (s) { return s.name.indexOf(wish.get('try')) === 0; })[0];
      play({ name: st.name, url: st.url, quality: st.quality, player: wish.get('player') || 'both', quiet: true });
      if (Number(wish.get('cut'))) setInterval(function () { if (reader) reader.cut(); }, wish.get('cut') * 1000);
    });
    return;
  }
  if (!window.cast || !cast.framework) { say('no Cast here'); return; }
  context = cast.framework.CastReceiverContext.getInstance();
  players = context.getPlayerManager();
  var types = cast.framework.system.EventType;
  context.addEventListener(types.READY, function () { log('ready', {}); });
  context.addEventListener(types.SHUTDOWN, function () { log('shutdown', {}); });
  context.addEventListener(types.SENDER_CONNECTED, function () { log('sender came', { senders: context.getSenders().length }); });
  context.addEventListener(types.SENDER_DISCONNECTED, function (e) {
    log('sender went', { reason: e.reason, senders: context.getSenders().length });
  });
  context.addCustomMessageListener(CHANNEL, function (event) {
    var said = event.data;
    if (said.do === 'play') play(said);
    else if (said.do === 'stop') { quiet(); now = { station: null, player: null }; $('station').textContent = 'Quiet'; say(''); log('stopped', {}); }
    else if (said.do === 'hello') log('hello', now);
  });
  var options = new cast.framework.CastReceiverOptions();
  options.disableIdleTimeout = true;
  options.skipPlayersLoad = true;
  options.mediaElement = google;
  options.customNamespaces = {};
  options.customNamespaces[CHANNEL] = cast.framework.system.MessageType.JSON;
  context.start(options);
})();
