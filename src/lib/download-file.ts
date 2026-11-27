const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "https://slotty-web.onrender.com"
).replace(/\/$/, "");

function getStoredAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return (
    window.localStorage.getItem("slotty_access_token") ||
    window.localStorage.getItem("accessToken") ||
    window.localStorage.getItem("token") ||
    null
  );
}

export async function downloadProtectedFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const token = getStoredAccessToken();
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;

  const res = await fetch(url, {
    method: "GET",
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }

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