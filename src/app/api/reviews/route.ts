import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";

// SEC-006 — الهوية دائماً من verifyAuth، لا من جسم الطلب.
const createSchema = z
  .object({
    productId: z.string().min(1),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional(),
  })
  .strict();

const deleteSchema = z.object({ reviewId: z.string().min(1) }).strict();

// 1. جلب التعليقات (عام)
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "معرف المنتج مطلوب" }, { status: 400 });
    }

    const where: Record<string, unknown> = { productId, isActive: true };
    const reviews = await db.review.findMany({
      where,
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ reviews });
  } catch {
    return NextResponse.json({ error: "فشل جلب التقييمات" }, { status: 500 });
  }
}

// 2. إضافة تقييم
export async function POST(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات التقييم غير صالحة" },
        { status: 400 },
      );
    }
    const { productId, rating, comment } = parsed.data;

    const product = await db.product.findUnique({
      where: { id: productId },
      select: { id: true },
    });
    if (!product) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    // قفل استشاري على (المستخدم + المنتج) داخل المعاملة ⇒ منع التزامن
    // حتى قبل وجود قيد فريد في قاعدة البيانات.
    const outcome = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"review:" + user.id + ":" + productId})::bigint)`;
      const existing = await tx.review.findFirst({
        where: { userId: user.id, productId },
        select: { id: true },
      });
      if (existing) return { conflict: true as const };

      const review = await tx.review.create({
        data: { productId, userId: user.id, rating, comment },
        include: {
          user: { select: { name: true } },
          product: {
            select: { id: true, nameAr: true, merchantId: true, agentId: true },
          },
        },
      });
      return { conflict: false as const, review };
    });

    if (outcome.conflict) {
      return NextResponse.json(
        { error: "لقد قيّمت هذا المنتج مسبقاً" },
        { status: 409 },
      );
    }

    return NextResponse.json({ success: true, review: outcome.review });
  } catch (error) {
    console.error("POST Review Error:", error);
    return NextResponse.json({ error: "فشل العملية" }, { status: 500 });
  }
}

// 3. حذف تقييم — المالك أو ADMIN أو تاجر يملك المنتج فقط
export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyAuth(request);
    if (!user) {
      return NextResponse.json(
        { error: "بيانات غير مكتملة أو غير مصرح لك" },
        { status: 401 },
      );
    }

    const parsed = deleteSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "بيانات الطلب غير صالحة" }, { status: 400 });
    }

    const review = await db.review.findUnique({
      where: { id: parsed.data.reviewId },
      include: { product: { select: { merchantId: true } } },
    });
    if (!review) {
      return NextResponse.json({ error: "التقييم غير موجود" }, { status: 404 });
    }

    let allowed = review.userId === user.id || user.role === "ADMIN";
    if (!allowed && user.role === "MERCHANT") {
      const merchant = await db.merchant.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      allowed = !!merchant && review.product.merchantId === merchant.id;
    }

    if (!allowed) {
      return NextResponse.json({ error: "لا تملك صلاحية الحذف" }, { status: 403 });
    }

    await db.review.delete({ where: { id: review.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("🔥 سبب الخطأ 500 هو:", error);
    return NextResponse.json({ error: "فشل في السيرفر" }, { status: 500 });
  }
}
