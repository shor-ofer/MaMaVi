const fs = require('fs');
const path = require('path');

let credentials = null;

if (process.env.GOOGLE_CREDENTIALS) {
  // Production (Render): credentials stored as env var (JSON string)
  credentials = JSON.parse(process.env.GOOGLE_CREDENTIALS);
  console.log('GOOGLE_CREDENTIALS env var found and parsed OK, client_email:', credentials.client_email);
} else {
  // Local: read from file
  const credPath = path.resolve(process.env.GOOGLE_CREDENTIALS_PATH || './credentials.json');
  if (fs.existsSync(credPath)) {
    credentials = JSON.parse(fs.readFileSync(credPath, 'utf-8'));
    console.log('Credentials file loaded and parsed OK, client_email:', credentials.client_email);
  }
}

module.exports = {
  google: {
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  },
  port: process.env.PORT || 3000,
};
