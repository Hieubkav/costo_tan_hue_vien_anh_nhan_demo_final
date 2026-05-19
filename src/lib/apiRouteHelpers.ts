import { NextResponse } from "next/server";
import { api } from "../../convex/_generated/api";
import { getConvexClient, paged, parsePage } from "@/lib/convexServer";

export { api, getConvexClient, paged, parsePage };

export function jsonError(error: unknown, status = 500) {
  const message = error instanceof Error ? error.message : String(error);
  return NextResponse.json({ error: message }, { status });
}

export function idFromParams(params: { id: string } | Promise<{ id: string }>) {
  return Promise.resolve(params).then((p) => p.id);
}

export function optionalConvexId(value: string | null | undefined) {
  return value && /^[a-z0-9]{32}$/.test(value) ? value : undefined;
}
