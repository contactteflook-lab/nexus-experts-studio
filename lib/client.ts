export function apiErrorMessage(result: { error?: unknown; code?: unknown } | null, fallback: string) {
  const message = typeof result?.error === "string" ? result.error : fallback;
  return typeof result?.code === "string" ? `${message} (${result.code})` : message;
}

export async function apiResult<T>(url: string, body: BodyInit, headers?: HeadersInit): Promise<T> {
  const response = await fetch(url, { method: "POST", body, headers });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(apiErrorMessage(result, "The request could not be completed. Please try again."));
  if (!result) throw new Error("The server returned an empty response. Please try again.");
  return result as T;
}
