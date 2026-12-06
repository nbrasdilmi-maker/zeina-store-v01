import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { sendNotificationToAdmins } from "@/lib/notifications";
import { ownershipError, resolveProductWriter } from "@/lib/product-auth";
import { requirePermission } from "@/lib/admin-api";
import { parseJsonField } from "@/lib/product-json";

interface RouteParams {
  params: Promise<{ id: string }>;
}

const updateSchema = z
  .strictObject({
    // يرسله نموذج المنتج الحالي؛ يُتحقق من تطابقه مع معرّف المسار.
    id: z.string().optional(),
    name: z.string().min(1).optional(),
    nameAr: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    descriptionAr: z.string().nullable().optional(),
    price: z.coerce.number().positive().optional(),
    originalPrice: z.union([z.coerce.number(), z.null()]).optional(),
    mainImage: z.string().optional(),
    images: z.union([z.string(), z.array(z.string())]).optional(),
    stock: z.coerce.number().int().nonnegative().optional(),
    categoryId: z.string().nullable().optional(),
    brandId: z.string().nullable().optional(),
    agentId: z.string().optional(),
    merchantId: z.string().optional(),
    isFeatured: z.boolean().optional(),
    // يرسله نموذج المنتج الحالي؛ مقبول ومُهمَل كما كان سابقاً.
    isActive: z.boolean().optional(),
    colors: z
      .union([z.string(), z.array(z.unknown()), z.record(z.string(), z.unknown()), z.null()])
      .optional(),
    sizes: z
      .union([z.string(), z.array(z.unknown()), z.record(z.string(), z.unknown()), z.null()])
      .optional(),
    videoUrl: z.string().nullable().optional(),
    featuresAr: z.string().nullable().optional(),
    usageAr: z.string().nullable().optional(),
    ingredientsAr: z.string().nullable().optional(),
    inStock: z.boolean().optional(),
    estimatedDays: z.union([z.coerce.number().int(), z.null()]).optional(),
  });

/** يُستخدم لـ images (حقل نصي) فقط — colors/sizes صارا Json عبر parseJsonField. */
function serialize(
  value: string | string[] | Record<string, unknown> | undefined,
): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" ? value : JSON.stringify(value);
}

// PUT /api/products/[id] — ADMIN / owner MERCHANT / owner AGENT only.
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const writer = await resolveProductWriter(request);
    if (!writer.ok) return writer.response;

    if (writer.role !== "MERCHANT") {
      const guard = await requirePermission(request, "catalog.products.update");
      if (!guard.ok) return guard.response;
    }

    const { id } = await params;
    const existing = await db.product.findUnique({
      where: { id },
      select: {
        id: true,
        merchantId: true,
        agentId: true,
        isFeatured: true,
        inStock: true,
        estimatedDays: true,
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    // التحقق من الملكية قبل أي تعديل.
    const denied = ownershipError(writer, existing);
    if (denied) return denied;

    const raw = await request.json().catch(() => null);
    const parsed = updateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات المنتج غير صالحة" },
        { status: 400 },
      );
    }
    const body = parsed.data;

    if (body.id !== undefined && body.id !== id) {
      return NextResponse.json(
        { error: "معرّف المنتج غير مطابق" },
        { status: 400 },
      );
    }

    // منع تغيير الملكية عبر الجسم.
    if (body.merchantId !== undefined) {
      return NextResponse.json(
        { error: "لا يمكن تغيير المتجر من الطلب" },
        { status: 400 },
      );
    }

    let agentId: string | undefined;
    if (body.agentId !== undefined) {
      if (writer.isAdmin) {
        agentId = body.agentId;
      } else if (writer.role === "AGENT") {
        if (body.agentId !== writer.userId) {
          return NextResponse.json(
            { error: "لا يمكن تغيير المساعد من الطلب" },
            { status: 400 },
          );
        }
        agentId = writer.userId;
      } else if (body.agentId !== existing.agentId) {
        // MERCHANT: لا يغيّر الإسناد؛ الإرسال المختلف مرفوض.
        return NextResponse.json(
          { error: "لا يمكن تغيير المساعد من الطلب" },
          { status: 400 },
        );
      }
    } else if (writer.role === "AGENT") {
      agentId = writer.userId;
    }

    if (body.brandId) {
      const brand = await db.brand.findUnique({
        where: { id: body.brandId },
        select: { id: true },
      });
      if (!brand) {
        return NextResponse.json(
          { error: "الماركة المحددة غير موجودة" },
          { status: 400 },
        );
      }
    }

    const updatedProduct = await db.product.update({
      where: { id },
      data: {
        name: body.name,
        nameAr: body.nameAr,
        description: body.description,
        descriptionAr: body.descriptionAr,
        price: body.price,
        originalPrice: body.originalPrice ?? null,
        mainImage: body.mainImage,
        images:
          body.images !== undefined ? serialize(body.images) : undefined,
        stock: body.stock,
        categoryId:
          body.categoryId === undefined
            ? undefined
            : body.categoryId === ""
              ? null
              : body.categoryId,
        brandId:
          body.brandId === undefined
            ? undefined
            : body.brandId === ""
              ? null
              : body.brandId,
        agentId,
        isFeatured: body.isFeatured ?? existing.isFeatured,
        colors: parseJsonField(body.colors),
        sizes: parseJsonField(body.sizes),
        videoUrl: body.videoUrl,
        featuresAr: body.featuresAr,
        usageAr: body.usageAr,
        ingredientsAr: body.ingredientsAr,
        inStock: body.inStock ?? existing.inStock,
        estimatedDays:
          body.estimatedDays !== undefined
            ? body.estimatedDays
            : existing.estimatedDays,
      },
      include: {
        category: true,
        brand: true,
        agent: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    // إشعار الإدارة بالتحديث
    await sendNotificationToAdmins({
      type: "SYSTEM",
      title: "✏️ تم تحديث منتج",
      message: `تم تحديث المنتج "${updatedProduct.nameAr}"`,
      data: { productId: updatedProduct.id },
    });

    // تحديث الواجهة عبر Pusher
    await broadcastStoreUpdate({ type: "products" });

    return NextResponse.json({ success: true, product: updatedProduct });
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث المنتج" },
      { status: 500 },
    );
  }
}
