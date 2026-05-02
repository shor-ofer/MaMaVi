# MaMaVi — Design Document (v3)

## 1. Overview

**MaMaVi** (מה מביאים — "What to Bring") is a lightweight web app for assigning items to people in group events. A **Google Sheet** is the persistent storage — two columns only: **Item** and **User**.

The organizer creates a sheet with items in column A (one per row). Each row is one "slot". Writing the same item on multiple rows means multiple people can claim it. For example, "10 hot dogs" on 3 rows = 30 hot dogs available for 3 people to claim.

Participants open a shared link, type their name, and tap items to claim them. Real-time sync via WebSocket. One flush to the sheet on save.

---

## 2. User Flow

```
┌────────────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  Shared Link           │────▶│  Name Entry      │────▶│   Items List     │
│  ?sheetId=xxx          │     │  (type your name)│     │   (tap to claim) │
└────────────────────────┘     └──────────────────┘     └──────────────────┘
                                     │                         │
                                Stored in                Claim = attach name
                                localStorage             to a free slot
                                                               │
                                                         Server broadcasts
                                                         state via WS
                                                               │
                                                         On save → flush
                                                         to Google Sheet
```

---

## 3. Pages

### 3.1 Name Entry Page

- User types their name in a text input.
- Name stored in `localStorage` — persists across sessions.
- A "Change Name" button on the board page brings back here.

### 3.2 Items Board Page

A simple vertical list of items (rows from the sheet):

| State | Visual |
|-------|--------|
| **Free** | Row with item name + "אני!" (claim) button |
| **Claimed by me** | Green highlight, shows "ביטול" (unclaim) button |
| **Claimed by someone else** | Grayed out, shows their name |

Header: user name, Save button, Share/WhatsApp buttons.

---

## 4. Data Model

### 4.1 Google Sheet Structure

| A (פריט) | B (מי מביא) |
|----------|-------------|
| 10 בקבוקים מים | עופר |
| 10 בקבוקים מים | חגית |
| 10 בקבוקים מים | |
| מחצלת | רביד |
| 30 נקניקיות | |
| 30 נקניקיות | דני |

- **Column A**: Item description (filled by organizer, read-only by app)
- **Column B**: User name who claimed this slot (written by app)
- Row 1 is a header row.

### 4.2 In-Memory State

```
Item {
  id: number    // row index (0-based within data rows)
  name: string  // e.g. "10 בקבוקים מים"
  user: string | null  // who claimed it
}
```

---

## 5. Architecture

```
┌─────────────┐  WebSocket   ┌───────────────────┐  Sheets API   ┌──────────────────┐
│   Browser   │◄────────────▶│  Node.js Server   │◄─────────────▶│  Google Sheet    │
│  (Frontend) │              │  (Express + WS)   │               │  (per event)     │
└─────────────┘              └───────────────────┘               └──────────────────┘
```

### Server Components

| File | Role |
|------|------|
| `server/index.js` | Express + WS server setup |
| `server/config.js` | Google credentials loading |
| `server/services/googleSheets.js` | Read/write sheet (2 columns) |
| `server/services/roomManager.js` | In-memory room state, flush logic |
| `server/ws/handler.js` | WS message handling: join, claim, unclaim, save |

### Client Components

| File | Role |
|------|------|
| `client/index.html` | SPA shell |
| `client/css/style.css` | Styling |
| `client/js/auth.js` | User name in localStorage + sheetId from URL |
| `client/js/wsClient.js` | WebSocket connection manager |
| `client/js/board.js` | Main UI: name entry + items list + claim/unclaim |
| `client/js/share.js` | Copy link / WhatsApp sharing |

---

## 6. WebSocket Messages

| Type | Direction | Payload |
|------|-----------|---------|
| `join` | Client → Server | `{ sheetId }` |
| `claim` | Client → Server | `{ sheetId, itemId, user }` |
| `unclaim` | Client → Server | `{ sheetId, itemId, user }` |
| `save` | Client → Server | `{ sheetId }` |
| `state` | Server → Client | `{ title, items: [{id, name, user}] }` |
| `saved` | Server → Client | `{ timestamp }` |
| `error` | Server → Client | `{ message }` |

---

## 7. Sync Strategy

- On first client connect: read sheet into memory.
- All changes happen in-memory, broadcast to all clients instantly.
- Flush to sheet: on explicit save, on last client disconnect, every 60s if dirty, on server shutdown.
- Only column B is written (user names). Column A (items) is never modified by the app.
