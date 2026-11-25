import { getTrustedClientIp } from "@/lib/client-ip";
/**
 * Security API Routes — SEC-009
 *
 * POST is intentionally public (browsers report CSP/XSS events before login)
 * but heavily bounded: rate limit, same-origin check, fixed schema and capped
 * payload sizes. GET requires a verified ADMIN identity.
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyAuth } from "@/lib/auth";
import { checkRateLimit, logSecurityEvent } from "@/lib/security";

export const dynamic = "force-dynamic";

const EVENT_TYPES = [
  "CSP_VIOLATION",
  "XSS_ATTEMPT",
  "SQL_INJECTION",
  "RATE_LIMIT",
  "SUSPICIOUS_ACTIVITY",
] as const;

// Security event schema
const securityEventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  details: z.record(z.string(), z.unknown()).optional(),
  url: z.string().max(2048).optional(),
  userAgent: z.string().max(512).optional(),
});

// In-memory security events log (use database in production)
const securityEvents: Array<{
  id: string;
  timestamp: Date;
  ip: string;
  type: string;
  details?: Record<string, unknown>;
}> = [];

const MAX_EVENTS = 1000;
const MAX_DETAILS_KEYS = 20;
const MAX_DETAILS_BYTES = 2000;

// Get client IP
function getClientIP(request: NextRequest): string {
  return getTrustedClientIp(request);
}

/**
 * Reject cross-origin writes. A missing Origin (curl, server-to-server) is
 * allowed because the endpoint must stay usable for browser beacons that omit
 * it in some legacy engines; the rate limit still bounds abuse.
 */
function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;

  const host = request.headers.get("host");
  if (!host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * POST /api/security/report
 * Report security events from the client
 */
export async function POST(request: NextRequest) {
  try {
    const ip = getClientIP(request);

    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
    }

    const rateLimit = await checkRateLimit(`security_report_${ip}`, 20, 60000);
    if (!rateLimit.allowed) {
      logSecurityEvent({
        action: "SECURITY_REPORT_RATE_LIMITED",
        ip,
        userAgent: request.headers.get("user-agent") || "unknown",
        status: "BLOCKED",
        details: "security report rate limit exceeded",
      });
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    // Validate input
    const parsed = securityEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    const validated = parsed.data;

    const details = validated.details ?? {};
    if (
      Object.keys(details).length > MAX_DETAILS_KEYS ||
      Buffer.byteLength(JSON.stringify(details), "utf8") > MAX_DETAILS_BYTES
    ) {
      return NextResponse.json(
        { error: "Details payload too large" },
        { status: 413 },
      );
    }

    // Log the event
    const event = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`,
      timestamp: new Date(),
      ip,
      type: validated.type,
      details: {
        ...details,
        url: validated.url?.slice(0, 2048),
        userAgent: validated.userAgent?.slice(0, 512),
      },
    };

    securityEvents.push(event);

    // Keep only the most recent events in memory
    if (securityEvents.length > MAX_EVENTS) {
      securityEvents.shift();
    }

    console.warn("[SECURITY EVENT]", JSON.stringify(event));

    return NextResponse.json({ success: true, eventId: event.id });
  } catch (error) {
    console.error("[SECURITY API ERROR]", error);
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

/**
 * GET /api/security/report
 * Get recent security events (verified ADMIN only)
 */
export async function GET(request: NextRequest) {
  const authUser = await verifyAuth(request);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (authUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type");

  if (type && !EVENT_TYPES.includes(type as (typeof EVENT_TYPES)[number])) {
    return NextResponse.json({ error: "Invalid type" }, { status: 400 });
  }

  const rawLimit = parseInt(searchParams.get("limit") || "50", 10);
  const limit = Number.isFinite(rawLimit)
    ? Math.min(Math.max(rawLimit, 1), 200)
    : 50;

  let filteredEvents = securityEvents;
  if (type) {
    filteredEvents = securityEvents.filter((e) => e.type === type);
  }

  return NextResponse.json({
    events: filteredEvents.slice(-limit),
    total: securityEvents.length,
  });
}
