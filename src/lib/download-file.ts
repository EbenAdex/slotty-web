import { API_BASE_URL, getStoredTokens, rotateAccessToken } from "@/lib/api-client";

async function fetchAuthorizedAsset(
  path: string,
  _retried = false
): Promise<Response> {
  const { accessToken } = getStoredTokens();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = path.startsWith("http") ? path : `${API_BASE_URL}${normalizedPath}`;

  const res = await fetch(url, {
    method: "GET",
    credentials: "include",
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
  });

  if (res.status === 401 && !_retried) {
    const newAccessToken = await rotateAccessToken();
    if (newAccessToken) {
      return fetchAuthorizedAsset(path, true);
    }
  }

  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }

  return res;
}

export async function fetchProtectedObjectUrl(path: string): Promise<string> {
  const res = await fetchAuthorizedAsset(path);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadProtectedFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const res = await fetchAuthorizedAsset(path);
  const blob = await res.blob();

  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
  const filename = match?.[1]?.replace(/['"]/g, "") || fallbackFilename;

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}