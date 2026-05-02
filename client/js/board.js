/**
 * Board module — renders items list and handles claim/unclaim.
 */
const Board = (() => {
  let currentItems = [];
  let currentTitle = '';
  let isDirty = false;

  // DOM refs
  const namePage = document.getElementById('namePage');
  const boardPage = document.getElementById('boardPage');
  const eventTitle = document.getElementById('eventTitle');
  const boardTitle = document.getElementById('boardTitle');
  const itemsList = document.getElementById('itemsList');
  const currentUserEl = document.getElementById('currentUser');
  const nameInput = document.getElementById('nameInput');
  const nameForm = document.getElementById('nameForm');
  const btnChangeUser = document.getElementById('btnChangeUser');
  const btnCopyLink = document.getElementById('btnCopyLink');
  const btnSave = document.getElementById('btnSave');
  const btnOpenSheet = document.getElementById('btnOpenSheet');
  const toastEl = document.getElementById('toast');
  const spinnerOverlay = document.getElementById('spinnerOverlay');
  const spinnerText = document.getElementById('spinnerText');

  // ===== Spinner =====
  function showSpinner(text = 'טוען...') {
    spinnerText.textContent = text;
    spinnerOverlay.classList.remove('hidden');
  }

  function hideSpinner() {
    spinnerOverlay.classList.add('hidden');
  }

  // ===== Toast =====
  function showToast(msg, duration = 2500) {
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    setTimeout(() => toastEl.classList.add('hidden'), duration);
  }

  // ===== WebSocket message handlers =====
  function setupWsHandlers() {
    WsClient.on('state', (msg) => {
      hideSpinner();
      currentTitle = msg.title || '';
      currentItems = msg.items || [];

      if (currentTitle) {
        eventTitle.textContent = currentTitle;
        boardTitle.textContent = currentTitle;
      }

      // If sheet is empty, show message that template was set up
      if (msg.empty) {
        showInfoPage(
          '✅ הגיליון הוכן!',
          'מילאנו את התבנית בגיליון. עכשיו פתחו אותו והוסיפו פריטים בעמודה A משורה 3.<br>' +
          'כל שורה = פריט אחד. אותו פריט בכמה שורות = כמה אנשים יכולים לבחור אותו.<br><br>' +
          '<a href="https://docs.google.com/spreadsheets/d/' + Auth.getSheetId() + '/edit" target="_blank" class="btn-go" style="display:inline-block;width:auto;padding:10px 24px;text-decoration:none;">📄 פתח את הגיליון</a>' +
          '<br><br>' +
          '<button onclick="location.reload()" class="btn-go" style="background:#0079bf;width:auto;padding:10px 24px;">🔄 סיימתי, רענן</button>'
        );
        return;
      }

      // Use nameLabel from sheet if available
      if (msg.nameLabel) {
        document.getElementById('namePrompt').textContent = 'מה ' + msg.nameLabel + '?';
        nameInput.placeholder = msg.nameLabel + '...';
      }

      const user = Auth.getUser();
      if (user) {
        showBoard();
      } else {
        namePage.classList.remove('hidden');
      }
    });

    WsClient.on('noPermission', async (msg) => {
      hideSpinner();
      // Fetch service account email
      let email = '';
      try {
        const res = await fetch('/api/service-account');
        const data = await res.json();
        email = data.email || '';
      } catch {}

      const sheetUrl = 'https://docs.google.com/spreadsheets/d/' + Auth.getSheetId() + '/edit';
      showInfoPage(
        '🔒 אין הרשאה לגיליון',
        'כדי שהאפליקציה תוכל לעבוד עם הגיליון, יש לשתף אותו:<br><br>' +
        '<strong>אפשרות 1:</strong> שתפו את הגיליון עם "כל מי שיש לו את הקישור" (עורך)<br><br>' +
        '<strong>אפשרות 2:</strong> שתפו עם המייל הבא (עורך):<br>' +
        (email ? '<code style="background:#f0f0f0;padding:4px 8px;border-radius:4px;font-size:0.85rem;word-break:break-all;">' + email + '</code>' : '') +
        '<br><br>' +
        '<a href="' + sheetUrl + '" target="_blank" class="btn-go" style="display:inline-block;width:auto;padding:10px 24px;text-decoration:none;">📄 פתח את הגיליון לעדכון הרשאות</a>' +
        '<br><br>' +
        '<button onclick="location.reload()" class="btn-go" style="background:#0079bf;width:auto;padding:10px 24px;">🔄 עדכנתי, נסה שוב</button>'
      );
    });

    WsClient.on('saved', () => {
      hideSpinner();
      isDirty = false;
      showToast('נשמר בהצלחה ✓');
    });

    WsClient.on('error', (msg) => {
      hideSpinner();
      showInfoPage('❌ שגיאה', msg.message);
    });
  }

  // ===== Show info/message page =====
  function showInfoPage(title, html) {
    namePage.classList.remove('hidden');
    boardPage.classList.add('hidden');
    document.getElementById('sheetPage').classList.add('hidden');
    eventTitle.textContent = title;
    document.getElementById('namePrompt').innerHTML = html;
    document.getElementById('namePrompt').style.color = '#333';
    nameForm.classList.add('hidden');
  }

  // ===== Render items list =====
  function renderItems() {
    const user = Auth.getUser();
    currentUserEl.textContent = user;
    if (currentTitle) boardTitle.textContent = currentTitle;

    itemsList.innerHTML = '';

    for (const item of currentItems) {
      const row = document.createElement('div');
      row.className = 'item-row';

      const isMine = item.user === user;
      const isClaimed = !!item.user;

      if (isMine) {
        row.classList.add('claimed-mine');
      } else if (isClaimed) {
        row.classList.add('claimed-other');
      }

      // Item info
      const info = document.createElement('div');
      info.className = 'item-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'item-name';
      nameEl.textContent = item.name;
      info.appendChild(nameEl);

      if (isClaimed) {
        const userEl = document.createElement('span');
        userEl.className = 'item-user';
        userEl.textContent = item.user;
        info.appendChild(userEl);
      }

      row.appendChild(info);

      // Action
      const action = document.createElement('div');
      action.className = 'item-action';

      if (isMine) {
        const btn = document.createElement('button');
        btn.className = 'btn-unclaim';
        btn.textContent = 'ביטול';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleUnclaim(item.id);
        });
        action.appendChild(btn);
      } else if (!isClaimed) {
        const btn = document.createElement('button');
        btn.className = 'btn-claim';
        btn.textContent = '✋ אני!';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          handleClaim(item.id);
        });
        action.appendChild(btn);

        // Also allow clicking the row itself
        row.addEventListener('click', () => handleClaim(item.id));
      }

      row.appendChild(action);
      itemsList.appendChild(row);
    }
  }

  // ===== Claim / Unclaim =====
  function handleClaim(itemId) {
    const sheetId = Auth.getSheetId();
    const user = Auth.getUser();
    WsClient.send({ type: 'claim', sheetId, itemId, user });
    isDirty = true;
  }

  function handleUnclaim(itemId) {
    const sheetId = Auth.getSheetId();
    const user = Auth.getUser();
    WsClient.send({ type: 'unclaim', sheetId, itemId, user });
    isDirty = true;
  }

  // ===== Show board =====
  function showBoard() {
    namePage.classList.add('hidden');
    boardPage.classList.remove('hidden');
    renderItems();
  }

  // ===== Show name page =====
  function showNamePage() {
    boardPage.classList.add('hidden');
    namePage.classList.remove('hidden');
    const saved = Auth.getUser();
    if (saved) nameInput.value = saved;
  }

  // ===== Enter name =====
  function enterName() {
    const name = nameInput.value.trim();
    if (!name) {
      showToast('נא להזין שם');
      return;
    }
    Auth.setUser(name);
    showBoard();
  }

  // ===== Event listeners =====
  function initListeners() {
    nameForm.addEventListener('submit', (e) => {
      e.preventDefault();
      enterName();
    });

    btnChangeUser.addEventListener('click', () => {
      showNamePage();
    });

    btnCopyLink.addEventListener('click', async () => {
      await Share.copyLink();
      showToast('הקישור הועתק! 📋');
    });

    btnSave.addEventListener('click', () => {
      showSpinner('שומר...');
      const sheetId = Auth.getSheetId();
      WsClient.send({ type: 'save', sheetId });
    });

    btnOpenSheet.addEventListener('click', () => {
      const sheetId = Auth.getSheetId();
      const url = 'https://docs.google.com/spreadsheets/d/' + sheetId + '/edit';
      if (isDirty) {
        if (confirm('יש שינויים שלא נשמרו. לשמור לפני פתיחת הגיליון?')) {
          showSpinner('שומר...');
          WsClient.send({ type: 'save', sheetId });
        }
      }
      window.open(url, '_blank');
    });

    // Flush on page unload
    window.addEventListener('beforeunload', () => {
      const sheetId = Auth.getSheetId();
      if (sheetId) {
        WsClient.send({ type: 'save', sheetId });
      }
    });
  }

  // ===== Init =====
  function init() {
    const sheetId = Auth.getSheetId();
    if (!sheetId) {
      showSheetEntry();
      return;
    }

    document.getElementById('sheetPage').classList.add('hidden');
    showSpinner('טוען נתונים...');
    initListeners();
    setupWsHandlers();
    WsClient.connect(sheetId);

    // If user already has a name stored, skip name page once data arrives
    const savedUser = Auth.getUser();
    if (savedUser) {
      nameInput.value = savedUser;
    }
  }

  function showSheetEntry() {
    document.getElementById('sheetPage').classList.remove('hidden');
    namePage.classList.add('hidden');
    boardPage.classList.add('hidden');

    const sheetForm = document.getElementById('sheetForm');
    const sheetUrlInput = document.getElementById('sheetUrlInput');

    sheetForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const url = sheetUrlInput.value.trim();
      const match = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
      if (!match) {
        showToast('קישור לא תקין');
        return;
      }
      const id = match[1];
      window.location.href = `${window.location.origin}/?sheetId=${encodeURIComponent(id)}`;
    });
  }

  return { init };
})();

document.addEventListener('DOMContentLoaded', Board.init);
