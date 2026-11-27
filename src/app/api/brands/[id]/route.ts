import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

interface RouteParams {
  params: Promise<{ id: string }>;
}

function toLatinSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function uniqueSlug(value: string, excludeId: string): Promise<string> {
  const base = toLatinSlug(value) || `brand-${Date.now().toString(36)}`;
  let candidate = base;
  let counter = 2;
  while (
    await db.brand.findFirst({
      where: { slug: candidate, id: { not: excludeId } },
      select: { id: true },
    })
  ) {
    candidate = `${base}-${counter}`;
    counter += 1;
  }
  return candidate;
}

// Update brand — ADMIN only.
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    if (authUser.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const { id } = await params;
    const existing = await db.brand.findUnique({ where: { id }, select: { id: true } });
    if (!existing) {
      return NextResponse.json({ error: "الماركة غير موجودة" }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const data: {
      name?: string;
      nameAr?: string;
      slug?: string;
      logo?: string | null;
    } = {};

    if (body?.name !== undefined) {
      const name = String(body.name).trim();
      if (!name) {
        return NextResponse.json({ error: "الاسم الإنجليزي مطلوب" }, { status: 400 });
      }
      data.name = name;
    }
    if (body?.nameAr !== undefined) {
      const nameAr = String(body.nameAr).trim();
      if (!nameAr) {
        return NextResponse.json({ error: "الاسم العربي مطلوب" }, { status: 400 });
      }
      data.nameAr = nameAr;
    }
    if (body?.logo !== undefined) data.logo = body.logo ? String(body.logo) : null;
    if (body?.slug !== undefined || body?.name !== undefined) {
      data.slug = await uniqueSlug(String(body?.slug || body?.name || ""), id);
    }

    const brand = await db.brand.update({ where: { id }, data });
    await broadcastStoreUpdate({ type: "products" });
    return NextResponse.json({ success: true, brand });
  } catch (error) {
    console.error("Update brand error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث الماركة" },
      { status: 500 },
    );
  }
}

// Delete brand — ADMIN only. Blocked while products are linked.
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    if (authUser.role !== "ADMIN") {
      return NextResponse.json(
        { error: "حذف الماركات متاح للمدير فقط" },
        { status: 403 },
      );
    }

    const { id } = await params;
    const brand = await db.brand.findUnique({
      where: { id },
      select: { id: true, nameAr: true, _count: { select: { products: true } } },
    });
    if (!brand) {
      return NextResponse.json({ error: "الماركة غير موجودة" }, { status: 404 });
    }

    if (brand._count.products > 0) {
      return NextResponse.json(
        {
          error: `لا يمكن حذف «${brand.nameAr}» لأنها مرتبطة بـ ${brand._count.products} منتج. أزل الماركة من المنتجات أولاً.`,
          reason: "HAS_PRODUCTS",
        },
        { status: 409 },
      );
    }

    await db.brand.delete({ where: { id } });
    await broadcastStoreUpdate({ type: "products" });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete brand error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف الماركة" },
      { status: 500 },
    );
  }
}
