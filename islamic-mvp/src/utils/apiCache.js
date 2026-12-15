export async function fetchWithCache(key, url, ttlMinutes = 1440) {
  const isForever = ttlMinutes === null;
  const now = Date.now();

  try {
    const raw = window.localStorage.getItem(key);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && 'data' in parsed) {
        if (isForever || (typeof parsed.expiry === 'number' && now < parsed.expiry)) {
          return parsed.data;
        }
      }
    }
  } catch {
    // Ignore storage read/parse errors and fall back to network fetch
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`);
  }

  const data = await response.json();
  const expiry = isForever ? null : now + ttlMinutes * 60 * 1000;

  try {
    window.localStorage.setItem(key, JSON.stringify({ data, expiry }));
  } catch {
    // Safely handle QuotaExceededError without crashing
  }

  return data;
}