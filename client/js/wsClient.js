/**
 * WebSocket client wrapper — manages connection and message handling.
 */
const WsClient = (() => {
  let ws = null;
  let messageHandlers = {};
  let reconnectTimer = null;
  let sheetId = null;

  function connect(id) {
    sheetId = id;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}`;

    ws = new WebSocket(url);

    ws.addEventListener('open', () => {
      console.log('WebSocket connected');
      clearReconnectTimer();
      // Join the room
      send({ type: 'join', sheetId });
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      const handler = messageHandlers[msg.type];
      if (handler) handler(msg);
    });

    ws.addEventListener('close', () => {
      console.log('WebSocket disconnected');
      scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      // Will trigger close event
    });
  }

  function send(data) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  function on(type, handler) {
    messageHandlers[type] = handler;
  }

  function scheduleReconnect() {
    if (reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (sheetId) connect(sheetId);
    }, 3000);
  }

  function clearReconnectTimer() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function close() {
    clearReconnectTimer();
    if (ws) {
      ws.close();
      ws = null;
    }
  }

  return { connect, send, on, close };
})();
