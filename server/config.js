const fs = require('fs');
const path = require('path');

let credentials = null;

if (process.env.GOOGLE_CREDENTIALS) {
  // Production (Render): credentials stored as env var (JSON string)
  credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS);
} else {
  // Local: read from file
  const credPath = path.resolve(process.env.GOOGLE_CREDENTIALS_PATH || './credentials.json');
  if (fs.existsSync(credPath)) {
    credentials = JSON.parse(fs.readFileSync(credPath, 'utf-8'));
  }
}

module.exports = {
  google: {
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  },
  port: process.env.PORT || 3000,
};
