# MaMaVi — מה מביאים?

Event item assignment manager. Share a Google Doc with participants, and let each person claim what they'll bring.

## Setup

### 1. Google API Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/).
2. Create a project (or use an existing one).
3. Enable the **Google Docs API**.
4. Create a **Service Account** and download the JSON credentials file.
5. Share your Google Document with the service account email (with Editor permissions).
6. Place the credentials file as `credentials.json` in the project root.

### 2. Install & Run

```bash
npm install
cp .env.example .env   # Edit if needed
npm start
```

The server starts at `http://localhost:3000`.

### 3. Google Document Format

Your Google Doc should follow this format:

```
names
עופר
חגית
רביד

list
10 בקבוקים
1 מחצלת
5 כסאות
30 לחמניות
30 נקניקיות
```

### 4. Share the Link

Open in browser:
```
http://localhost:3000/?docId=YOUR_GOOGLE_DOC_ID
```

Use the **Share** button in the app to copy or send via WhatsApp.

## Features

- Trello-like card interface (RTL/Hebrew)
- Quantity splitting — multiple people can claim portions of an item
- Real-time sync with Google Docs
- CSV export
- WhatsApp sharing
- Auto-refresh every 30 seconds
