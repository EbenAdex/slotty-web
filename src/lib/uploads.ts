import { apiRequest } from "@/lib/api-client";

export type UploadFolder = "events" | "avatars" | "banners";

export interface UploadSignatureDto {
  uploadUrl: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  allowedFormats: string; // Informational only — DO NOT send to Cloudinary
  maxFileSizeBytes: number;
}

interface CloudinaryUploadResult {
  secure_url?: string;
  error?: { message?: string };
}

export async function uploadImageToCloudinary(
  file: File,
  folder: UploadFolder = "events"
): Promise<string> {
  const ticket = await apiRequest<UploadSignatureDto>(
    "/api/v1/uploads/signature",
    {
      method: "POST",
      body: JSON.stringify({ folder }),
    }
  );

  // Enforce allowedFormats & maxFileSizeBytes client-side (backend re-checks on save)
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowed = ticket.allowedFormats
    .split(",")
    .map((f) => f.trim().toLowerCase())
    .filter(Boolean);
  if (allowed.length > 0 && ext && !allowed.includes(ext)) {
    throw new Error(`Allowed formats: ${allowed.join(", ")}.`);
  }
  if (file.size > ticket.maxFileSizeBytes) {
    const maxMb = (ticket.maxFileSizeBytes / (1024 * 1024)).toFixed(1);
    throw new Error(`Image must be ${maxMb} MB or smaller.`);
  }

  // Send ONLY these 5 fields — never append allowed_formats
  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", ticket.apiKey);
  formData.append("timestamp", String(ticket.timestamp));
  formData.append("signature", ticket.signature);
  formData.append("folder", ticket.folder);

  const res = await fetch(ticket.uploadUrl, {
    method: "POST",
    body: formData,
  });

  const data = (await res.json().catch(() => ({}))) as CloudinaryUploadResult;
  if (!res.ok || !data.secure_url) {
    throw new Error(data.error?.message || "Image upload failed.");
  }

  return data.secure_url;
}