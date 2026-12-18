/** Errore con stato HTTP, restituito al client come { error: { message, details } }. */
export function httpError(status, message, details) {
  const error = new Error(message);
  error.status = status;
  if (details !== undefined) error.details = details;
  return error;
}

/** Gestore async per Express 4: gli errori arrivano al gestore centrale (index.js). */
export const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
