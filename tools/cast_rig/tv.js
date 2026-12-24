// The TV's half of the test (#334). Old JavaScript on purpose: what the TV's browser can do is a question here.
(function () {
  var CHANNEL = 'urn:x-cast:com.impressivelyadequate.onair';
  var $ = function (id) { return document.getElementById(id); };
  var own = $('own');
  var google = $('google');
  var now = { station: null, player: null };
  var frames = 0;
  var context = null;
  var players = null;

  function log(event, more) {
    var said = { from: 'tv', event: event };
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

  function sounding() { return now.player === 'google' ? google : own; }
  function say(words) { $('state').textContent = words; }

  function quiet() {
    own.pause(); own.removeAttribute('src'); own.load();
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
    own.src = said.url;
    var asked = own.play();
    if (asked) asked.catch(function (e) { log('refused', { message: String(e) }); });
  }

  [own, google].forEach(function (element) {
    ['playing', 'waiting', 'stalled', 'pause', 'ended', 'error'].forEach(function (name) {
      element.addEventListener(name, function () {
        if (element !== sounding() || !now.station) return;
        say(name);
        log(name, { station: now.station, player: now.player, code: element.error && element.error.code });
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
      paused: element.paused, ready: element.readyState, hidden: document.hidden,
      senders: context ? context.getSenders().length : null, fps: Math.round(frames * 1000 / ms)
    });
    frames = 0;
  }, 30000);
  setInterval(function () { $('clock').textContent = new Date().toLocaleTimeString(); }, 1000);

  log('start', { about: about });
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
