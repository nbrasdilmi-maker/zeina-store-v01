import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

function toLatinSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function uniqueSlug(value: string, excludeId?: string): Promise<string> {
  const base = toLatinSlug(value) || `brand-${Date.now().toString(36)}`;
  let candidate = base;
  let counter = 2;
  while (
    await db.brand.findFirst({
      where: {
        slug: candidate,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    })
  ) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

// Global brand list — public, with product counts.
export async function GET() {
  try {
    const brands = await db.brand.findMany({
      include: {
        _count: { select: { products: true } },
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json({
      brands: brands.map((brand) => ({
        ...brand,
        productCount: brand._count.products,
      })),
    });
  } catch (error) {
    console.error("Get brands error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب الماركات" },
      { status: 500 },
    );
  }
}

// Create brand — ADMIN only.
export async function POST(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    if (authUser.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const name = String(body?.name || "").trim();
    const nameAr = String(body?.nameAr || "").trim();
    const logo = body?.logo ? String(body.logo) : null;

    if (!name || !nameAr) {
      return NextResponse.json(
        { error: "اسم الماركة بالعربي والإنجليزي مطلوب" },
        { status: 400 },
      );
    }

    const slug = await uniqueSlug(String(body?.slug || name));
    const brand = await db.brand.create({
      data: { name, nameAr, slug, logo },
    });

    await broadcastStoreUpdate({ type: "products" });
    return NextResponse.json({ success: true, brand });
  } catch (error) {
    console.error("Create brand error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء الماركة" },
      { status: 500 },
    );
  }
}
