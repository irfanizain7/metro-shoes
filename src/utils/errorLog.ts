const KEY = 'ms_error_log';

/**
 * Records a problem the customer could not be shown in detail (NFR6-NFR8).
 * It is kept in the browser (the last 50 entries) and sent to the server when
 * the server can be reached.
 */
export function logClientError(message: string, details = ''): void {
  try {
    const entries = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    entries.push({ at: new Date().toISOString(), message, details });
    localStorage.setItem(KEY, JSON.stringify(entries.slice(-50)));
  } catch {
    /* storage unavailable: nothing more can be saved locally */
  }
  fetch('/api/log-error/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, details }),
  }).catch(() => {
    /* the server is unreachable: the local copy above is kept */
  });
}
