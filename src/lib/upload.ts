/**
 * Internal media upload service.
 * Uploads images and videos to the app's own API route, which stores them on
 * the server disk under a nested catalog folder and records them in MediaAsset.
 */
import { getAuthToken } from "@/lib/client-session";

export interface UploadResult {
  success: boolean;
  url?: string;
  error?: string;
  kind?: "image" | "video";
}

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/webm"];

/** Convert Arabic / Latin text to a safe ASCII folder segment. */
export function toFolderSegment(value: string, fallback = "general"): string {
  const segment = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return segment || fallback;
}

/** Build the nested catalog path: category → subcategory → product. */
export function buildCatalogFolder(parts: {
  category?: string | null;
  subcategory?: string | null;
  product?: string | null;
}): string {
  const segments = [
    toFolderSegment(parts.category || "", "uncategorized"),
    parts.subcategory ? toFolderSegment(parts.subcategory, "general") : "",
    parts.product ? toFolderSegment(parts.product, "product") : "",
  ].filter(Boolean);
  return `/products/${segments.join("/")}`;
}

async function uploadFile(
  file: File,
  folderPath: string,
  kind: "image" | "video",
  links?: { productId?: string; categoryId?: string },
): Promise<UploadResult> {
  const isImage = kind === "image";
  const maxBytes = isImage ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES;
  const allowed = isImage ? IMAGE_TYPES : VIDEO_TYPES;

  if (!allowed.includes(file.type)) {
    return {
      success: false,
      error: isImage
        ? "نوع الصورة غير مدعوم (JPG أو PNG أو WebP)"
        : "نوع الفيديو غير مدعوم (MP4 أو WebM)",
    };
  }

  if (file.size > maxBytes) {
    return {
      success: false,
      error: isImage
        ? "حجم الصورة كبير جداً (الحد الأقصى 5 ميجابايت)"
        : "حجم الفيديو كبير جداً (الحد الأقصى 50 ميجابايت)",
    };
  }

  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folderPath", folderPath);
    if (links?.productId) formData.append("productId", links.productId);
    if (links?.categoryId) formData.append("categoryId", links.categoryId);

    const token = getAuthToken();
    const response = await fetch("/api/upload/upload", {
      method: "POST",
      body: formData,
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success || !result?.url) {
      return {
        success: false,
        error: result?.error || "تعذّر رفع الملف، يرجى المحاولة مرة أخرى",
      };
    }

    return { success: true, url: result.url, kind };
  } catch (error) {
    console.error("[Upload] Error:", error);
    return { success: false, error: "تعذّر الاتصال بخدمة الرفع" };
  }
}

export async function uploadImage(
  file: File,
  folderPath: string = "/products/general",
  links?: { productId?: string; categoryId?: string },
): Promise<UploadResult> {
  return uploadFile(file, folderPath, "image", links);
}

export async function uploadVideo(
  file: File,
  folderPath: string = "/products/general",
  links?: { productId?: string; categoryId?: string },
): Promise<UploadResult> {
  return uploadFile(file, folderPath, "video", links);
}

/** Validate image URL */
export function isValidImageUrl(url: string): boolean {
  try {
    if (url.startsWith("/")) return /\.(jpg|jpeg|png|webp)$/i.test(url);
    new URL(url);
    return /\.(jpg|jpeg|png|webp)$/i.test(url);
  } catch {
    return false;
  }
}

/**
 * Get optimized image URL.
 * Local media is served as-is; Next Image handles resizing.
 */
export function getOptimizedImageUrl(
  url: string,
  _options: {
    width?: number;
    height?: number;
    quality?: number;
  } = {},
): string {
  return url;
}

/**
 * Check whether the local upload service is configured.
 */
export async function checkImageKitConfig(): Promise<{
  configured: boolean;
  publicKey?: string;
  urlEndpoint?: string;
}> {
  return {
    configured: true,
    publicKey: "local-disk",
    urlEndpoint: "/uploads",
  };
}
