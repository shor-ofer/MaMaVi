const { getOrCreateRoom, leaveRoom, getRoom } = require('../services/roomManager');

function isValidSheetId(sheetId) {
  return typeof sheetId === 'string' && /^[\w-]{10,}$/.test(sheetId);
}

function sanitizeString(str, maxLen = 100) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

/**
 * Handle a new WebSocket connection.
 */
function handleConnection(ws) {
  let clientSheetId = null;

  ws.on('message', async (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return sendError(ws, 'Invalid message format');
    }

    const { type } = msg;

    try {
      switch (type) {
        case 'join':
          await handleJoin(ws, msg);
          clientSheetId = msg.sheetId;
          break;
        case 'claim':
          handleClaim(ws, msg);
          break;
        case 'unclaim':
          handleUnclaim(ws, msg);
          break;
        case 'save':
          await handleSave(ws, msg);
          break;
        default:
          sendError(ws, `Unknown message type: ${type}`);
      }
    } catch (err) {
      console.error(`WS handler error [${type}]:`, err.message);
      sendError(ws, err.message);
    }
  });

  ws.on('close', async () => {
    if (clientSheetId) {
      try {
        await leaveRoom(clientSheetId, ws);
      } catch (err) {
        console.error('Leave room error:', err.message);
      }
    }
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
  });
}

async function handleJoin(ws, msg) {
  const sheetId = sanitizeString(msg.sheetId);
  if (!isValidSheetId(sheetId)) {
    return sendError(ws, 'Invalid sheetId');
  }

  let room;
  try {
    room = await getOrCreateRoom(sheetId);
  } catch (err) {
    const message = err.message || '';
    if (message.includes('permission') || message.includes('403')) {
      return send(ws, { type: 'noPermission', sheetId });
    }
    if (message.includes('not found') || message.includes('404')) {
      return sendError(ws, 'הגיליון לא נמצא. יש לוודא שהקישור תקין.');
    }
    return sendError(ws, `שגיאה בטעינת הגיליון: ${message}`);
  }

  room.addClient(ws);
  send(ws, { type: 'state', ...room.getState() });
}

/**
 * Claim an item slot — attach user name to an unclaimed row.
 * msg: { sheetId, itemId, user }
 */
function handleClaim(ws, msg) {
  const sheetId = sanitizeString(msg.sheetId);
  const room = getRoom(sheetId);
  if (!room) return sendError(ws, 'Room not found');

  const itemId = parseInt(msg.itemId, 10);
  const user = sanitizeString(msg.user);

  if (!user) return sendError(ws, 'Missing user name');
  if (!Number.isFinite(itemId) || itemId < 0 || itemId >= room.items.length) {
    return sendError(ws, 'Invalid item');
  }

  const item = room.items[itemId];
  if (item.user) {
    return sendError(ws, `הפריט כבר תפוס על ידי ${item.user}`);
  }

  item.user = user;
  room.markDirty();

  // Broadcast updated state to all clients
  room.broadcastAll({ type: 'state', ...room.getState() });
}

/**
 * Unclaim an item slot — remove user name from a row.
 * msg: { sheetId, itemId, user }
 */
function handleUnclaim(ws, msg) {
  const sheetId = sanitizeString(msg.sheetId);
  const room = getRoom(sheetId);
  if (!room) return sendError(ws, 'Room not found');

  const itemId = parseInt(msg.itemId, 10);
  const user = sanitizeString(msg.user);

  if (!user) return sendError(ws, 'Missing user name');
  if (!Number.isFinite(itemId) || itemId < 0 || itemId >= room.items.length) {
    return sendError(ws, 'Invalid item');
  }

  const item = room.items[itemId];
  if (item.user !== user) {
    return sendError(ws, 'אפשר לבטל רק פריטים שלך');
  }

  item.user = null;
  room.markDirty();

  room.broadcastAll({ type: 'state', ...room.getState() });
}

async function handleSave(ws, msg) {
  const sheetId = sanitizeString(msg.sheetId);
  const room = getRoom(sheetId);
  if (!room) return sendError(ws, 'Room not found');

  await room.flush();
  room.broadcastAll({ type: 'saved', timestamp: new Date().toISOString() });
}

function send(ws, data) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(data));
  }
}

function sendError(ws, message) {
  send(ws, { type: 'error', message });
}

module.exports = { handleConnection };
