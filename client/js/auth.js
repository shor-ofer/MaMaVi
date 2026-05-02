/**
 * Auth module — manages user identity via localStorage.
 */
const Auth = (() => {
  const STORAGE_KEY = 'mamavi_user';

  function getSheetId() {
    const params = new URLSearchParams(window.location.search);
    return params.get('sheetId') || '';
  }

  function getUser() {
    return localStorage.getItem(STORAGE_KEY) || null;
  }

  function setUser(name) {
    localStorage.setItem(STORAGE_KEY, name);
  }

  function clearUser() {
    localStorage.removeItem(STORAGE_KEY);
  }

  return { getSheetId, getUser, setUser, clearUser };
})();
