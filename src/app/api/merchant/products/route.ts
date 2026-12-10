import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { deleteBlobImage } from "@/lib/blob-server";
import { requireMerchant } from "@/lib/merchant-auth";
import { parseJsonField } from "@/lib/product-json";
import { uniqueProductSlug } from "@/lib/product-slug";

export const dynamic = "force-dynamic";

// GET - جلب منتجات التاجر (مقيّدة بملف التاجر الموثّق)
export async function GET(request: NextRequest) {
  try {
    const auth = await requireMerchant(request);
    if (!auth.ok) return auth.response;

    const products = await db.product.findMany({
      where: { merchantId: auth.merchant.id },
      include: {
        category: { select: { id: true, name: true, nameAr: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ success: true, products });
  } catch (error) {
    console.error("Merchant products error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ في الخادم" },
      { status: 500 },
    );
  }
}

// POST - إضافة منتج جديد
export async function POST(request: NextRequest) {
  try {
    const auth = await requireMerchant(request);
    if (!auth.ok) return auth.response;

    if (!auth.merchant.isApproved) {
      return NextResponse.json(
        { success: false, error: "لم يتم تفعيل حسابك بعد" },
        { status: 403 },
      );
    }

    const body = await request.json();
    const {
      name, nameAr, description, descriptionAr, price,
      originalPrice, images, mainImage, stock, sku, colors,
      inStock, estimatedDays, categoryId,
    } = body;

    if (!name || !nameAr || !price || !mainImage) {
      return NextResponse.json(
        { success: false, error: "يرجى ملء جميع الحقول المطلوبة" },
        { status: 400 },
      );
    }

    const slug = await uniqueProductSlug(name, nameAr);
    const product = await db.product.create({
      data: {
        name,
        nameAr,
        slug,
        description,
        descriptionAr,
        price: parseFloat(price),
        originalPrice: originalPrice ? parseFloat(originalPrice) : null,
        images: images || "[]",
        mainImage,
        stock: stock ? parseInt(stock) : 0,
        sku,
        colors,
        inStock: inStock !== undefined ? inStock : true,
        estimatedDays: estimatedDays ? parseInt(estimatedDays) : null,
        categoryId,
        agentId: auth.userId,
        merchantId: auth.merchant.id,
      },
    });

    return NextResponse.json({
      success: true,
      product,
      message: "تم إضافة المنتج بنجاح",
    });
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ في الخادم" },
      { status: 500 },
    );
  }
}

// PUT - تحديث منتج
export async function PUT(request: NextRequest) {
  try {
    const auth = await requireMerchant(request);
    if (!auth.ok) return auth.response;

    const body = await request.json();
    const { id, ...updateData } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "معرف المنتج مطلوب" },
        { status: 400 },
      );
    }

    const existingProduct = await db.product.findFirst({
      where: { id, merchantId: auth.merchant.id },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, error: "المنتج غير موجود" },
        { status: 404 },
      );
    }

    const updatedProduct = await db.product.update({
      where: { id },
      data: {
        name: updateData.name,
        nameAr: updateData.nameAr,
        description: updateData.description,
        descriptionAr: updateData.descriptionAr,
        price: updateData.price ? parseFloat(updateData.price) : undefined,
        originalPrice: updateData.originalPrice
          ? parseFloat(updateData.originalPrice)
          : null,
        images: updateData.images,
        mainImage: updateData.mainImage,
        stock: updateData.stock ? parseInt(updateData.stock) : undefined,
        sku: updateData.sku,
        colors: parseJsonField(updateData.colors),
        inStock: updateData.inStock,
        estimatedDays: updateData.estimatedDays
          ? parseInt(updateData.estimatedDays)
          : null,
        categoryId: updateData.categoryId,
        isActive: updateData.isActive,
        isFeatured: updateData.isFeatured,
      },
    });

    return NextResponse.json({
      success: true,
      product: updatedProduct,
      message: "تم تحديث المنتج بنجاح",
    });
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ في الخادم" },
      { status: 500 },
    );
  }
}

// DELETE - حذف منتج
export async function DELETE(request: NextRequest) {
  try {
    const auth = await requireMerchant(request);
    if (!auth.ok) return auth.response;

    const { searchParams } = new URL(request.url);
    const productId = searchParams.get("id");

    if (!productId) {
      return NextResponse.json(
        { success: false, error: "معرف المنتج مطلوب" },
        { status: 400 },
      );
    }

    const existingProduct = await db.product.findFirst({
      where: { id: productId, merchantId: auth.merchant.id },
      select: { id: true, mainImage: true, images: true },
    });

    if (!existingProduct) {
      return NextResponse.json(
        { success: false, error: "المنتج غير موجود أو لا تملك صلاحية حذفه" },
        { status: 404 },
      );
    }

    if (existingProduct.mainImage) {
      await deleteBlobImage(existingProduct.mainImage);
    }

    if (existingProduct.images) {
      try {
        const additionalImages = JSON.parse(existingProduct.images);
        if (Array.isArray(additionalImages)) {
          for (const imgUrl of additionalImages) {
            if (imgUrl !== existingProduct.mainImage) {
              await deleteBlobImage(imgUrl);
            }
          }
        }
      } catch (e) {
        console.error("Error deleting gallery images from cloud:", e);
      }
    }

    try {
      await db.product.delete({ where: { id: productId } });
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

    return NextResponse.json({ success: true, message: "تمت عملية الحذف بنجاح" });
  } catch (error) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { success: false, error: "حدث خطأ في الخادم أثناء عملية الحذف" },
      { status: 500 },
    );
  }
}
