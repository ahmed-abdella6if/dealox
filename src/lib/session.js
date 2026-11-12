// Anonymous, random visitor id used only to de-duplicate views/clicks.
const KEY = 'dealox-sid';

export function getSessionId() {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = (crypto.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`).replace(/-/g, '');
      localStorage.setItem(KEY, id);
    }
    return id.slice(0, 64);
  } catch {
    return `tmp${Math.random().toString(36).slice(2, 14)}`;
  }
}
