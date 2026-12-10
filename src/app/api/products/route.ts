import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { cachedJson } from "@/lib/cache";
import { descendantIds } from "@/lib/catalog-tree";
import { broadcastStoreUpdate } from "@/lib/realtime-server";
import { sendNotificationToAdmins } from "@/lib/notifications";
import { deleteBlobImage } from "@/lib/blob-server";
import { verifyAuth } from "@/lib/auth";
import { requirePermission } from "@/lib/admin-api";
import { ownershipError, resolveProductWriter } from "@/lib/product-auth";
import { parseJsonField } from "@/lib/product-json";
import { uniqueProductSlug } from "@/lib/product-slug";

const productSchema = z
  .strictObject({
    name: z.string().min(1),
    nameAr: z.string().min(1),
    description: z.string().nullable().optional(),
    descriptionAr: z.string().nullable().optional(),
    price: z.coerce.number().positive(),
    originalPrice: z.union([z.coerce.number(), z.null()]).optional(),
    mainImage: z.string().min(1),
    images: z.union([z.string(), z.array(z.string())]).optional(),
    stock: z.coerce.number().int().nonnegative().optional(),
    categoryId: z.string().nullable().optional(),
    brandId: z.string().nullable().optional(),
    // الملكية لا تُؤخذ من الجسم؛ agentId مقبول فقط ضمن قواعد SEC-005 أدناه.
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

// Get all products - filtered by demo session for data isolation
export async function GET(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get("categoryId");
    const brandParam = searchParams.get("brandId") || searchParams.get("brand");
    const agentId = searchParams.get("agentId");
    const isFeatured = searchParams.get("isFeatured");
    const all = searchParams.get("all");
    const search = searchParams.get("search")?.trim();
    const minPrice = Number(searchParams.get("minPrice"));
    const maxPrice = Number(searchParams.get("maxPrice"));
    const inStock = searchParams.get("inStock");
    const sort = searchParams.get("sort");

    // H2: تقسيم إلزامي — حد أقصى 100 وافتراضي 100 كي لا تختفي منتجات
    // من الواجهات التي لم تضف بعد زر «الصفحة التالية».
    const limitParam = searchParams.get("limit") ?? searchParams.get("pageSize");
    const limit = Math.min(100, Math.max(1, Number(limitParam) || 100));
    const page = Math.max(1, Number(searchParams.get("page")) || 1);

    // N-1A-02: "all=true" ليس للزائر؛ الإدارة ترى الكل، والتاجر متجره فقط.
    const wantsAll = all === "true";
    const where: Record<string, unknown> = wantsAll ? {} : { isActive: true };

    if (wantsAll) {
      if (!authUser) {
        return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
      }
      if (authUser.role === "MERCHANT") {
        const merchant = await db.merchant.findUnique({
          where: { userId: authUser.id },
          select: { id: true },
        });
        if (!merchant) {
          return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
        }
        where.merchantId = merchant.id;
      } else if (authUser.role !== "ADMIN") {
        return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
      }
    }

    // Filter by demo session for data isolation.
    // Unauthenticated/regular visitors only see the base catalog.

    if (categoryId) {
      // Accept either a category id or slug, and include every descendant
      // category at any depth when a parent category is selected.
      const category = await db.category.findFirst({
        where: { OR: [{ id: categoryId }, { slug: categoryId }] },
        select: { id: true },
      });

      if (category) {
        const ids = await descendantIds(category.id);
        where.categoryId = { in: ids };
      } else {
        where.categoryId = categoryId;
      }
    }

    if (brandParam) {
      const brand = await db.brand.findFirst({
        where: { OR: [{ id: brandParam }, { slug: brandParam }] },
        select: { id: true },
      });
      where.brandId = brand?.id ?? "__none__";
    }

    if (agentId) where.agentId = agentId;
    if (isFeatured === "true") where.isFeatured = true;
    if (inStock === "true") where.inStock = true;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: "insensitive" } },
        { nameAr: { contains: search, mode: "insensitive" } },
        { description: { contains: search, mode: "insensitive" } },
        { descriptionAr: { contains: search, mode: "insensitive" } },
        { sku: { contains: search, mode: "insensitive" } },
        {
          brand: {
            is: {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { nameAr: { contains: search, mode: "insensitive" } },
              ],
            },
          },
        },
        {
          category: {
            is: {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { nameAr: { contains: search, mode: "insensitive" } },
              ],
            },
          },
        },
      ];
    }

    if (searchParams.get("minPrice") !== null || searchParams.get("maxPrice") !== null) {
      const price: Record<string, number> = {};
      if (Number.isFinite(minPrice)) price.gte = minPrice;
      if (Number.isFinite(maxPrice) && maxPrice > 0) price.lte = maxPrice;
      where.price = price;
    }

    const orderBy: Record<string, "asc" | "desc"> =
      sort === "price-low"
        ? { price: "asc" }
        : sort === "price-high"
          ? { price: "desc" }
          : sort === "name"
            ? { nameAr: "asc" }
            : { createdAt: "desc" };

    const loadProducts = () =>
      db.product.findMany({
        where,
        include: {
          category: true,
          brand: true,
          agent: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      });

    // C1b: النسخة العامة (!wantsAll) لا تعتمد على المستخدم إطلاقاً ⇒
    // كاش مشترك واحد للزائر والمسجّل. نسخة all=true تبقى بلا كاش دائماً.
    const products =
      !wantsAll
        ? await cachedJson(
            `products:${request.nextUrl.search}`,
            60,
            loadProducts,
          )
        : await loadProducts();

    const total = await db.product.count({ where });
    return NextResponse.json({
      products,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Get products error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب المنتجات" },
      { status: 500 },
    );
  }
}

// Create product — ADMIN / MERCHANT(own store) / AGENT(self) only.
export async function POST(request: NextRequest) {
  try {
    const writer = await resolveProductWriter(request);
    if (!writer.ok) return writer.response;

    // المساعد يحتاج صلاحية النشر؛ الأدمن يمرّ ضمناً، والتاجر يبقى ضمن متجره.
    if (writer.role !== "MERCHANT") {
      const guard = await requirePermission(request, "catalog.products.create");
      if (!guard.ok) return guard.response;
    }

    const raw = await request.json().catch(() => null);
    const parsed = productSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "بيانات المنتج غير صالحة" },
        { status: 400 },
      );
    }
    const body = parsed.data;

    // الملكية تُستخرج من الهوية المصادق عليها، لا من جسم الطلب.
    if (body.merchantId !== undefined) {
      return NextResponse.json(
        { error: "لا يمكن تحديد المتجر من الطلب" },
        { status: 400 },
      );
    }
    if (body.agentId !== undefined && !writer.isAdmin && body.agentId !== writer.userId) {
      return NextResponse.json(
        { error: "لا يمكن تحديد المساعد من الطلب" },
        { status: 400 },
      );
    }

    const agentId = writer.isAdmin ? body.agentId : writer.userId;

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

    const slug = await uniqueProductSlug(body.name, body.nameAr);
    const product = await db.product.create({
      data: {
        name: body.name,
        nameAr: body.nameAr,
        slug,
        description: body.description,
        descriptionAr: body.descriptionAr,
        price: body.price,
        originalPrice: body.originalPrice ?? null,
        mainImage: body.mainImage,
        images:
          serialize(body.images) ?? JSON.stringify([body.mainImage]),
        stock: body.stock ?? 0,
        categoryId:
          body.categoryId === undefined || body.categoryId === ""
            ? null
            : body.categoryId,
        brandId:
          body.brandId === undefined || body.brandId === ""
            ? null
            : body.brandId,
        merchantId: writer.merchantId,
        agentId,
        isFeatured: body.isFeatured ?? false,
        colors: parseJsonField(body.colors),
        sizes: parseJsonField(body.sizes),
        videoUrl: body.videoUrl,
        featuresAr: body.featuresAr,
        usageAr: body.usageAr,
        ingredientsAr: body.ingredientsAr,
        inStock: body.inStock ?? true,
        estimatedDays: body.estimatedDays ?? null,
      },
    });

    await sendNotificationToAdmins({
      type: "SYSTEM",
      title: "منتج جديد تمت إضافته 🏷️",
      message: `تم إضافة منتج جديد بعنوان: ${product.nameAr}، يرجى مراجعته.`,
      data: { productId: product.id },
    });

    await broadcastStoreUpdate({ type: "products" });

    return NextResponse.json({ success: true, product });
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء المنتج" },
      { status: 500 },
    );
  }
}

// Delete product — ADMIN / owner MERCHANT / owner AGENT only.
export async function DELETE(request: NextRequest) {
  try {
    const writer = await resolveProductWriter(request);
    if (!writer.ok) return writer.response;

    if (writer.role !== "MERCHANT") {
      const guard = await requirePermission(request, "catalog.products.delete");
      if (!guard.ok) return guard.response;
    }

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("productId");

    if (!productId) {
      return NextResponse.json({ error: "معرف المنتج مطلوب" }, { status: 400 });
    }

    const productData = await db.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        mainImage: true,
        images: true,
        merchantId: true,
        agentId: true,
      },
    });

    if (!productData) {
      return NextResponse.json({ error: "المنتج غير موجود" }, { status: 404 });
    }

    // التحقق من الملكية قبل أي حذف (صور أو صف).
    const denied = ownershipError(writer, productData);
    if (denied) return denied;

    if (productData.mainImage) {
      await deleteBlobImage(productData.mainImage);
    }

    if (productData.images) {
      try {
        const additionalImages = JSON.parse(productData.images);
        if (Array.isArray(additionalImages)) {
          for (const imgUrl of additionalImages) {
            if (imgUrl !== productData.mainImage) {
              await deleteBlobImage(imgUrl);
            }
          }
        }
      } catch (e) {
        console.error("Error parsing/deleting gallery images:", e);
      }
    }

    try {
      await db.product.delete({
        where: { id: productId },
      });
    } catch (error: any) {
      if (error.code === "P2003") {
        await db.product.update({
          where: { id: productId },
          data: { isActive: false },
        });
      } else {
        throw error;
      }
    }

    await broadcastStoreUpdate({ type: "products" });

    return NextResponse.json({
      success: true,
      message: "تم حذف المنتج وصوره نهائياً",
    });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف المنتج" },
      { status: 500 },
    );
  }
}
