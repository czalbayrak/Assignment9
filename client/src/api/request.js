const API_URL = import.meta.env.VITE_API_URL;

let authToken = null;
let unauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

function apiError(message, status, details = []) {
  const err = new Error(message);
  err.status = status;
  err.details = details;
  return err;
}

export async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = {};
  const sentToken = authToken;

  if (sentToken) {
    headers.Authorization = `Bearer ${sentToken}`;
  }
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const options = { method, signal, headers };
  if (body !== undefined) {
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw apiError('Cannot reach the server. Is it running?', 0);
  }

  if (response.status === 401 && sentToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  if (response.status === 204) {
    return { data: null, headers: response.headers };
  }

  const data = await response.json();

  if (!response.ok) {
    throw apiError(
      data.error || `Request failed with status ${response.status}`,
      response.status,
      data.details ?? []
    );
  }
  return { data, headers: response.headers };
}
