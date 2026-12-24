// The sender's half of the test (#334): every button does one thing, and everything that happens is written down.
const CHANNEL = 'urn:x-cast:com.impressivelyadequate.onair';
const $ = (id) => document.getElementById(id);
const began = Date.now();

function log(event, more = {}) {
  const said = { from: 'sender', event, ...more };
  $('log').textContent = `${((Date.now() - began) / 1000).toFixed(1)} ${JSON.stringify(said)}\n${$('log').textContent}`;
  fetch('/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(said) }).catch(() => {});
}

let app = '';
const context = () => window.cast?.framework?.CastContext.getInstance();
const session = () => context()?.getCurrentSession();

function send(what) {
  const to = session();
  if (!to) return log('no session');
  to.sendMessage(CHANNEL, what).then(() => log('sent', { do: what.do }), (e) => log('not sent', { error: String(e?.code ?? e) }));
}

async function choose() {
  if (!context()) return log('no script yet');
  const asked = Date.now();
  const active = navigator.userActivation?.isActive;
  try {
    await context().requestSession();
  } catch (e) {
    log('no TV', { error: String(e?.code ?? e), after: Date.now() - asked, active });
  }
}

function ready() {
  context().setOptions({ receiverApplicationId: app, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
  const types = cast.framework.CastContextEventType;
  context().addEventListener(types.CAST_STATE_CHANGED, (e) => log('cast state', { state: e.castState }));
  context().addEventListener(types.SESSION_STATE_CHANGED, (e) => {
    log('session', { state: e.sessionState, error: e.errorCode });
    const to = session();
    if (!to || !/STARTED|RESUMED/.test(e.sessionState)) return;
    localStorage.setItem('session', to.getSessionId());
    to.addMessageListener(CHANNEL, (_, text) => log('TV says', { said: JSON.parse(text) }));
  });
}

function load(then) {
  const asked = Date.now();
  window.__onGCastApiAvailable = (available, why) => {
    log('script', { available, why, after: Date.now() - asked });
    if (!available) return;
    ready();
    then?.();
  };
  const script = document.createElement('script');
  script.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
  script.onerror = () => log('script blocked');
  document.head.append(script);
}

$('load').onclick = () => {
  $('load').disabled = true;
  load(choose);
};
$('choose').onclick = choose;
$('leave').onclick = () => context()?.endCurrentSession(false);
$('end').onclick = () => context()?.endCurrentSession(true);
$('hello').onclick = () => send({ do: 'hello' });
$('rejoin').onclick = () => {
  const id = localStorage.getItem('session');
  if (!id || !window.chrome?.cast?.requestSessionById) return log('nothing to rejoin, or no script yet');
  log('rejoining');
  chrome.cast.requestSessionById(id);
};
for (const name of ['visibilitychange', 'freeze', 'resume']) {
  document.addEventListener(name, () => log(name, { hidden: document.hidden }));
}

fetch('/stations').then((r) => r.json()).then((answer) => {
  app = answer.app;
  if (!app) log('no app id: start the tool with --app');
  const player = () => document.querySelector('[name=player]:checked').value;
  const key = (label, press) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = press;
    $('stations').append(b);
  };
  key('Stop', () => send({ do: 'stop' }));
  for (const st of answer.stations) key(st.name, () => send({ do: 'play', player: player(), ...st }));
  // As a page that was casting a moment ago would: straight away, with no tap.
  if (new URLSearchParams(location.search).has('auto')) load();
});
