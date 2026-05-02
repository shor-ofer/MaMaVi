const { google } = require('googleapis');
const config = require('../config');

let authClient = null;

async function getAuth() {
  if (authClient) return authClient;

  if (!config.google.credentials) {
    throw new Error(
      'Google credentials not found. Set GOOGLE_CREDENTIALS env var or place credentials.json in the project root.'
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials: config.google.credentials,
    scopes: config.google.scopes,
  });

  authClient = await auth.getClient();
  return authClient;
}

function getSheetsApi(auth) {
  return google.sheets({ version: 'v4', auth });
}

/**
 * Read the sheet — two columns: A = item, B = user (who claimed it).
 * Each row is one "slot". Same item on multiple rows = multiple slots.
 * Returns { title, sheetTitle, sheetGid, items: [{ id, name, user }] }
 */
async function readSheet(sheetId) {
  const auth = await getAuth();
  const sheets = getSheetsApi(auth);

  const meta = await sheets.spreadsheets.get({ spreadsheetId: sheetId, fields: 'properties.title,sheets.properties' });
  const title = meta.data.properties.title || '';
  const firstSheet = meta.data.sheets[0]?.properties || {};
  const firstSheetTitle = firstSheet.title || 'Sheet1';
  const firstSheetGid = firstSheet.sheetId || 0;

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId,
    range: `'${firstSheetTitle}'!A:B`,
  });

  const rows = res.data.values || [];
  if (rows.length < 3 || !hasItems(rows)) {
    // Empty sheet — set up the template automatically
    await setupTemplate(sheets, sheetId, firstSheetTitle, firstSheetGid, title);
    return { title, sheetTitle: firstSheetTitle, sheetGid: firstSheetGid, nameLabel: 'שם', items: [], empty: true };
  }

  // Row 2 (index 1) may contain a label for the user column in B
  const nameLabel = (rows[1] && rows[1][1] || '').trim() || null;

  // Skip first two header rows
  const dataRows = rows.slice(2);
  const items = [];

  for (let i = 0; i < dataRows.length; i++) {
    const row = dataRows[i];
    const itemName = (row[0] || '').trim();
    if (!itemName) continue;
    const user = (row[1] || '').trim() || null;
    items.push({ id: i, name: itemName, user });
  }

  if (items.length === 0) {
    return { title, sheetTitle: firstSheetTitle, sheetGid: firstSheetGid, nameLabel, items: [], empty: true };
  }

  return { title, sheetTitle: firstSheetTitle, sheetGid: firstSheetGid, nameLabel, items, empty: false };
}

/**
 * Check if rows have any items (data starting from row 3)
 */
function hasItems(rows) {
  for (let i = 2; i < rows.length; i++) {
    if (rows[i] && (rows[i][0] || '').trim()) return true;
  }
  return false;
}

/**
 * Set up template headers on an empty sheet.
 * Row 1: title in A1, "מי מביא" in B1 — yellow bg, font size 14, bold
 * Row 2: "mamavi 🙂" in A2, "שם" in B2 — bold, light blue bg
 */
async function setupTemplate(sheets, sheetId, sheetTitle, sheetGid, docTitle) {
  const headerRows = [
    [docTitle || 'פריט', 'מי מביא'],
    ['mamavi 🙂', 'שם'],
  ];

  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId,
    range: `'${sheetTitle}'!A1:B2`,
    valueInputOption: 'RAW',
    requestBody: { values: headerRows },
  });

  // Apply formatting
  const formatRequests = [
    // Row 1: yellow background, bold, font size 14
    {
      repeatCell: {
        range: {
          sheetId: sheetGid,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 1, green: 1, blue: 0.6 },
            textFormat: { bold: true, fontSize: 14 },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // Row 2: light blue background, bold
    {
      repeatCell: {
        range: {
          sheetId: sheetGid,
          startRowIndex: 1,
          endRowIndex: 2,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.8, green: 0.88, blue: 0.95 },
            textFormat: { bold: true },
            horizontalAlignment: 'CENTER',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment)',
      },
    },
    // Set column widths
    {
      updateDimensionProperties: {
        range: {
          sheetId: sheetGid,
          dimension: 'COLUMNS',
          startIndex: 0,
          endIndex: 1,
        },
        properties: { pixelSize: 200 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: {
          sheetId: sheetGid,
          dimension: 'COLUMNS',
          startIndex: 1,
          endIndex: 2,
        },
        properties: { pixelSize: 150 },
        fields: 'pixelSize',
      },
    },
    // Set sheet to RTL
    {
      updateSheetProperties: {
        properties: {
          sheetId: sheetGid,
          rightToLeft: true,
        },
        fields: 'rightToLeft',
      },
    },
  ];

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId: sheetId,
    requestBody: { requests: formatRequests },
  });

  console.log(`Template written to empty sheet [${sheetId}]`);
}

/**
 * Write items back to the sheet — only two columns: A = item, B = user.
 */
async function writeSheet(sheetId, sheetTitle, sheetGid, items) {
  const auth = await getAuth();
  const sheets = getSheetsApi(auth);

  // Build rows: [item, user]
  const rows = items.map((item) => [item.name, item.user || '']);

  const clearEnd = Math.max(rows.length + 10, 100);

  // Clear old data (B3:B) — only clear user column, keep items in A
  await sheets.spreadsheets.values.clear({
    spreadsheetId: sheetId,
    range: `'${sheetTitle}'!B3:B${clearEnd}`,
  });

  // Write user names to column B
  if (rows.length > 0) {
    const userCol = rows.map((r) => [r[1]]);
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId,
      range: `'${sheetTitle}'!B3:B${rows.length + 2}`,
      valueInputOption: 'RAW',
      requestBody: { values: userCol },
    });
  }

  // Apply formatting: highlight claimed rows in green
  const formatRequests = [];

  // Clear old formatting
  formatRequests.push({
    repeatCell: {
      range: {
        sheetId: sheetGid,
        startRowIndex: 2,
        endRowIndex: 2 + clearEnd,
        startColumnIndex: 0,
        endColumnIndex: 2,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: { red: 1, green: 1, blue: 1 },
        },
      },
      fields: 'userEnteredFormat.backgroundColor',
    },
  });

  // Green background for claimed items
  const greenBg = { red: 0.85, green: 0.95, blue: 0.85 };
  for (let i = 0; i < items.length; i++) {
    if (items[i].user) {
      formatRequests.push({
        repeatCell: {
          range: {
            sheetId: sheetGid,
            startRowIndex: 2 + i,
            endRowIndex: 3 + i,
            startColumnIndex: 0,
            endColumnIndex: 2,
          },
          cell: {
            userEnteredFormat: { backgroundColor: greenBg },
          },
          fields: 'userEnteredFormat.backgroundColor',
        },
      });
    }
  }

  if (formatRequests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: sheetId,
      requestBody: { requests: formatRequests },
    });
  }
}

module.exports = { readSheet, writeSheet };
