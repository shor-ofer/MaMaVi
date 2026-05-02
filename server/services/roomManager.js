const { readSheet, writeSheet } = require('./googleSheets');

/**
 * Room manager — manages in-memory state for each sheetId.
 *
 * Each room holds:
 * - items: [{ id, name, user }]  — one row per slot
 * - A set of connected WebSocket clients
 * - Dirty flag + periodic flush timer
 */

const rooms = new Map(); // sheetId -> Room

const FLUSH_INTERVAL_MS = 60_000;

class Room {
  constructor(sheetId, sheetTitle, sheetGid, title, nameLabel, items, empty) {
    this.sheetId = sheetId;
    this.sheetTitle = sheetTitle;
    this.sheetGid = sheetGid;
    this.title = title;
    this.nameLabel = nameLabel;
    this.items = items;
    this.empty = empty;
    this.clients = new Set();
    this.dirty = false;
    this.flushing = false;

    this.flushTimer = setInterval(() => {
      if (this.dirty && !this.flushing) {
        this.flush().catch((err) => console.error(`Periodic flush error [${sheetId}]:`, err.message));
      }
    }, FLUSH_INTERVAL_MS);
  }

  addClient(ws) {
    this.clients.add(ws);
  }

  removeClient(ws) {
    this.clients.delete(ws);
  }

  getState() {
    return {
      title: this.title,
      nameLabel: this.nameLabel,
      items: this.items,
      empty: this.empty,
    };
  }

  broadcast(message, exclude) {
    const data = JSON.stringify(message);
    for (const client of this.clients) {
      if (client !== exclude && client.readyState === 1) {
        client.send(data);
      }
    }
  }

  broadcastAll(message) {
    const data = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === 1) {
        client.send(data);
      }
    }
  }

  markDirty() {
    this.dirty = true;
  }

  async flush() {
    if (!this.dirty || this.flushing) return;
    this.flushing = true;
    try {
      await writeSheet(this.sheetId, this.sheetTitle, this.sheetGid, this.items);
      this.dirty = false;
      console.log(`Flushed to sheet [${this.sheetId}]`);
    } finally {
      this.flushing = false;
    }
  }

  destroy() {
    clearInterval(this.flushTimer);
  }
}

/**
 * Get or create a room for the given sheetId.
 */
async function getOrCreateRoom(sheetId) {
  if (rooms.has(sheetId)) {
    const room = rooms.get(sheetId);

    if (!room.dirty && !room.flushing) {
      try {
        console.log(`Refreshing sheet [${sheetId}]...`);
        const { title, sheetTitle, sheetGid, nameLabel, items, empty } = await readSheet(sheetId);
        room.title = title;
        room.sheetTitle = sheetTitle;
        room.sheetGid = sheetGid;
        room.nameLabel = nameLabel;
        room.items = items;
        room.empty = empty;
      } catch (err) {
        console.error(`Refresh error [${sheetId}]:`, err.message);
      }
    }

    return room;
  }

  console.log(`Loading sheet [${sheetId}]...`);
  const { title, sheetTitle, sheetGid, nameLabel, items, empty } = await readSheet(sheetId);
  const room = new Room(sheetId, sheetTitle, sheetGid, title, nameLabel, items, empty);
  rooms.set(sheetId, room);
  console.log(`Room created [${sheetId}]: ${items.length} items`);
  return room;
}

/**
 * Remove a client from their room. Flush and cleanup if empty.
 */
async function leaveRoom(sheetId, ws) {
  const room = rooms.get(sheetId);
  if (!room) return;

  room.removeClient(ws);

  if (room.clients.size === 0) {
    try {
      await room.flush();
    } catch (err) {
      console.error(`Flush on leave error [${sheetId}]:`, err.message);
    }
    room.destroy();
    rooms.delete(sheetId);
    console.log(`Room destroyed [${sheetId}]`);
  }
}

/**
 * Flush all rooms (e.g., on server shutdown).
 */
async function flushAll() {
  const promises = [];
  for (const room of rooms.values()) {
    promises.push(room.flush().catch((err) => console.error(`Shutdown flush error:`, err.message)));
  }
  await Promise.all(promises);
}

function getRoom(sheetId) {
  return rooms.get(sheetId);
}

module.exports = { getOrCreateRoom, leaveRoom, flushAll, getRoom };
