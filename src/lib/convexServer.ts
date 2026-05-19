import { ConvexHttpClient } from "convex/browser";

export function getConvexClient() {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL || process.env.CONVEX_URL;
  if (!url) throw new Error("Missing NEXT_PUBLIC_CONVEX_URL");
  return new ConvexHttpClient(url);
}

export function parsePage(url: URL) {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
  const rawLimit = Number(url.searchParams.get("limit") ?? 100);
  const limit = rawLimit >= 999999 ? 999999 : Math.max(1, Math.min(rawLimit, 1000));
  return { page, limit, offset: (page - 1) * limit };
}

export function paged<T>(data: T[], total: number, page: number, limit: number) {
  return {
    data,
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / Math.max(1, limit))),
  };
}
