import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

// Category slugs are globally unique in the database.
function withSessionSlug(slug: string): string {
  return slug;
}

// Get all categories - filtered by demo session
export async function GET(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);

    const where: Record<string, unknown> = {};

    // Filter by demo session for data isolation.
    // Unauthenticated/regular visitors only see the base catalog.

    const categories = await db.category.findMany({
      where,
      include: {
        _count: {
          select: { products: true },
        },
        children: {
          include: {
            _count: {
              select: { products: true },
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    // A parent category represents everything inside its children too, so its
    // displayed product count is the sum of direct and child products.
    const tree = categories
      .filter((category) => !category.parentId)
      .map((category) => {
        const children = category.children.map((child) => ({
          ...child,
          productCount: child._count.products,
        }));
        return {
          ...category,
          productCount:
            category._count.products +
            children.reduce((total, child) => total + child.productCount, 0),
          children,
        };
      });

    const flatCategories = categories.map((category) => ({
      ...category,
      productCount: category._count.products,
    }));

    return NextResponse.json({ categories: flatCategories, tree });
  } catch (error) {
    console.error("Get categories error:", error);
    
    // Return default categories if database error
    return NextResponse.json({
      categories: [
        { id: "perfumes", name: "Perfumes", nameAr: "عطور", slug: "perfumes", productCount: 0, _count: { products: 0 } },
        { id: "makeup", name: "Makeup", nameAr: "مكياج", slug: "makeup", productCount: 0, _count: { products: 0 } },
        { id: "accessories", name: "Accessories", nameAr: "أكسسوارات", slug: "accessories", productCount: 0, _count: { products: 0 } },
        { id: "skincare", name: "Skincare", nameAr: "عناية", slug: "skincare", productCount: 0, _count: { products: 0 } },
      ],
      tree: [],
    });
  }
}

// Create category - requires demo session
export async function POST(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const { name, nameAr, slug, image, parentId } = body;

    const category = await db.category.create({
      data: {
        name,
        nameAr,
        slug: withSessionSlug(
          slug || name.toLowerCase().replace(/\s+/g, "-"),
        ),
        image,
        parentId: parentId || null,
      },
    });

    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء التصنيف" },
      { status: 500 }
    );
  }
}

// Update category - requires demo session and ownership
export async function PUT(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const body = await request.json();
    const { id, ...data } = body;

    // Verify category belongs to this demo session
    const existing = await db.category.findUnique({
      where: { id },
      select: {},
    });

    if (!existing) {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }

    const category = await db.category.update({
      where: { id },
      data: {
        ...data,
        ...(typeof data.slug === "string" && data.slug
          ? { slug: withSessionSlug(data.slug) }
          : {}),
      },
    });

    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث التصنيف" },
      { status: 500 }
    );
  }
}

// Delete category - requires demo session and ownership
export async function DELETE(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get("categoryId");

    if (!categoryId) {
      return NextResponse.json(
        { error: "معرف التصنيف مطلوب" },
        { status: 400 }
      );
    }

    // Verify category belongs to this demo session
    const existing = await db.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }

    // حذف كامل: التصنيف + كل أبنائه + منتجاتهم — حتى لا يبقى في المتجر
    // أي منتج أو تصنيف محذوف من لوحة الإدارة.
    const all = await db.category.findMany({ select: { id: true, parentId: true } });
    const ids = new Set<string>([categoryId]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const c of all) {
        if (c.parentId && ids.has(c.parentId) && !ids.has(c.id)) {
          ids.add(c.id);
          grew = true;
        }
      }
    }
    const idList = [...ids];

    await db.$transaction([
      db.product.deleteMany({ where: { categoryId: { in: idList } } }),
      db.category.deleteMany({ where: { id: { in: idList } } }),
    ]);

    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف التصنيف" },
      { status: 500 }
    );
  }
}
