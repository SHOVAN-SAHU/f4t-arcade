const DEV_APP_ORIGIN = 'http://localhost:4173';
const DEV_PARENT_ORIGIN = 'http://localhost:4174';
const PROD_PARENT_ORIGIN = 'https://www.free4talk.com';

const ALLOWED_PROFILE_STYLES = new Set([
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing',
  'color', 'textAlign', 'textDecoration', 'textDecorationColor', 'textDecorationStyle',
  'textDecorationThickness', 'textUnderlineOffset', 'textTransform', 'textShadow',
  'whiteSpace', 'wordBreak', 'overflowWrap', 'textOverflow',
  'width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight', 'overflow',
]);

const CMD_TO_EVENT = {
  ME: 'me',
  PARTICIPANT_LIST: 'participants',
  DISPLAY_MODE: 'displayMode',
  READY: 'ready',
  MESSAGE: 'message',
};

export function createF4TBridge() {
  const isDev = window.location.origin === DEV_APP_ORIGIN;
  const parentOrigin = isDev ? DEV_PARENT_ORIGIN : PROD_PARENT_ORIGIN;
  const inIframe = window.parent !== window;

  const listeners = new Map();
  let sentReady = false;

  if (!inIframe) {
    console.warn('[F4T] Running outside an iframe — run `npm run dev` and open http://localhost:4174/');
  }

  function emit(eventName, payload) {
    const handlers = listeners.get(eventName);
    if (!handlers) return;
    for (const fn of handlers) fn(payload);
  }

  function onMessage(event) {
    if (event.source !== window.parent) return;
    if (event.origin !== parentOrigin) return;

    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;

    const eventName = CMD_TO_EVENT[msg.cmd];
    if (!eventName) return;

    emit(eventName, { from: msg.from, data: msg.data });
  }

  window.addEventListener('message', onMessage);

  function post(payload) {
    if (!inIframe) return;
    window.parent.postMessage(payload, parentOrigin);
  }

  function on(eventName, handler) {
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(handler);
    return () => listeners.get(eventName)?.delete(handler);
  }

  function ready() {
    if (sentReady) return;
    sentReady = true;
    post({ cmd: 'READY' });
  }

  function send(to, data, protocol = 'TCP') {
    const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
    if (!recipients.length) return;

    post({
      cmd: 'MESSAGE',
      protocol: protocol === 'UDP' ? 'UDP' : 'TCP',
      to: recipients.join('|'),
      data,
    });
  }

  function createProfileFrame(type, id, styles = {}) {
    const params = new URLSearchParams({ type, id });
    for (const [key, value] of Object.entries(styles)) {
      if (ALLOWED_PROFILE_STYLES.has(key) && value !== '' && value != null) {
        params.set(key, String(value));
      }
    }

    const iframe = document.createElement('iframe');
    iframe.src = `${parentOrigin}/external-app-client.html?${params.toString()}`;
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    iframe.style.border = 'none';
    iframe.style.background = 'transparent';
    return iframe;
  }

  function destroy() {
    window.removeEventListener('message', onMessage);
    listeners.clear();
  }

  return {
    on,
    ready,
    sendTcp: (to, data) => send(to, data, 'TCP'),
    sendUdp: (to, data) => send(to, data, 'UDP'),
    createProfileFrame,
    destroy,
  };
}
