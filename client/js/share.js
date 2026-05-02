/**
 * Share module — copy link and WhatsApp integration.
 */
const Share = (() => {
  function getShareUrl() {
    const sheetId = Auth.getSheetId();
    return `${window.location.origin}/?sheetId=${encodeURIComponent(sheetId)}`;
  }

  async function copyLink() {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      // Fallback
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      return true;
    }
  }

  function openWhatsApp() {
    const url = getShareUrl();
    const message = `הי! בואו תבחרו מה אתם מביאים לאירוע 🎉\n${url}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank');
  }

  return { copyLink, openWhatsApp };
})();
