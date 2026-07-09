export async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  const payload = await response.json();

  if (!response.ok) {
    const error = new Error(payload.error || `HTTP ${response.status} from ${url}`);
    error.status = response.status;
    error.payload = payload;
    throw error;
  }

  return payload;
}
