import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { verifyAuth } from "@/lib/auth";
import { broadcastStoreUpdate } from "@/lib/realtime-server";

type CategoryRecord = Prisma.CategoryGetPayload<{
  include: { _count: { select: { products: true } } };
}>;

interface CategoryNode extends CategoryRecord {
  productCount: number;
  children: CategoryNode[];
}

function toLatinSlug(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

async function uniqueSlug(value: string, excludeId?: string): Promise<string> {
  const base = toLatinSlug(value) || `category-${Date.now().toString(36)}`;
  let candidate = base;
  let counter = 2;
  while (
    await db.category.findFirst({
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

async function descendantIds(categoryId: string): Promise<string[]> {
  const all = await db.category.findMany({ select: { id: true, parentId: true } });
  const ids = new Set<string>([categoryId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const category of all) {
      if (category.parentId && ids.has(category.parentId) && !ids.has(category.id)) {
        ids.add(category.id);
        grew = true;
      }
    }
  }
  return [...ids];
}

function buildTree(categories: CategoryRecord[]) {
  const nodes = new Map<string, CategoryNode>();
  for (const category of categories) {
    nodes.set(category.id, {
      ...category,
      productCount: category._count.products,
      children: [],
    });
  }

  const roots: CategoryNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : null;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  const aggregate = (node: CategoryNode): number => {
    const childTotal = node.children.reduce(
      (total, child) => total + aggregate(child),
      0,
    );
    node.productCount = node._count.products + childTotal;
    return node.productCount;
  };

  roots.forEach(aggregate);
  return roots;
}

// Get all categories as a flat list plus an unlimited-depth tree.
export async function GET() {
  try {
    const categories = await db.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: { createdAt: "asc" },
    });

    const tree = buildTree(categories);
    const flatCategories = categories.map((category) => ({
      ...category,
      productCount: category._count.products,
    }));

    return NextResponse.json({ categories: flatCategories, tree });
  } catch (error) {
    console.error("Get categories error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء جلب التصنيفات" },
      { status: 500 },
    );
  }
}

// Create category — ADMIN only.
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
    const image = body?.image ? String(body.image) : null;
    const parentId = body?.parentId ? String(body.parentId) : null;

    if (!name || !nameAr) {
      return NextResponse.json(
        { error: "اسم التصنيف بالعربي والإنجليزي مطلوب" },
        { status: 400 },
      );
    }

    if (parentId) {
      const parent = await db.category.findUnique({
        where: { id: parentId },
        select: { id: true },
      });
      if (!parent) {
        return NextResponse.json(
          { error: "التصنيف الأب غير موجود" },
          { status: 400 },
        );
      }
    }

    const slug = await uniqueSlug(String(body?.slug || name));
    const category = await db.category.create({
      data: { name, nameAr, slug, image, parentId },
    });

    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء إنشاء التصنيف" },
      { status: 500 },
    );
  }
}

// Update category — ADMIN only.
export async function PUT(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    if (authUser.role !== "ADMIN") {
      return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const id = String(body?.id || "");
    if (!id) {
      return NextResponse.json({ error: "معرف التصنيف مطلوب" }, { status: 400 });
    }

    const existing = await db.category.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }

    const data: {
      name?: string;
      nameAr?: string;
      slug?: string;
      image?: string | null;
      parentId?: string | null;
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
    if (body?.image !== undefined) data.image = body.image ? String(body.image) : null;
    if (body?.slug !== undefined || body?.name !== undefined) {
      data.slug = await uniqueSlug(
        String(body?.slug || body?.name || ""),
        id,
      );
    }

    if (body?.parentId !== undefined) {
      const parentId = body.parentId ? String(body.parentId) : null;
      if (parentId) {
        if (parentId === id) {
          return NextResponse.json(
            { error: "لا يمكن أن يكون التصنيف تابعاً لنفسه" },
            { status: 400 },
          );
        }
        const descendants = await descendantIds(id);
        if (descendants.includes(parentId)) {
          return NextResponse.json(
            { error: "لا يمكن نقل التصنيف داخل أحد أبنائه" },
            { status: 400 },
          );
        }
        const parent = await db.category.findUnique({
          where: { id: parentId },
          select: { id: true },
        });
        if (!parent) {
          return NextResponse.json(
            { error: "التصنيف الأب غير موجود" },
            { status: 400 },
          );
        }
      }
      data.parentId = parentId;
    }

    const category = await db.category.update({ where: { id }, data });
    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true, category });
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء تحديث التصنيف" },
      { status: 500 },
    );
  }
}

// Delete category — ADMIN only. Blocked while products or subcategories exist.
export async function DELETE(request: NextRequest) {
  try {
    const authUser = await verifyAuth(request);
    if (!authUser) {
      return NextResponse.json({ error: "غير مصرح" }, { status: 401 });
    }
    if (authUser.role !== "ADMIN") {
      return NextResponse.json(
        { error: "حذف التصنيفات متاح للمدير فقط" },
        { status: 403 },
      );
    }

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get("categoryId");
    if (!categoryId) {
      return NextResponse.json({ error: "معرف التصنيف مطلوب" }, { status: 400 });
    }

    const existing = await db.category.findUnique({
      where: { id: categoryId },
      select: { id: true, nameAr: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "التصنيف غير موجود" }, { status: 404 });
    }

    const ids = await descendantIds(categoryId);
    const [childCount, productCount] = await Promise.all([
      db.category.count({ where: { parentId: categoryId } }),
      db.product.count({ where: { categoryId: { in: ids } } }),
    ]);

    if (childCount > 0) {
      return NextResponse.json(
        {
          error: `لا يمكن حذف «${existing.nameAr}» لأنه يحتوي على ${childCount} تصنيف فرعي. احذف التصنيفات الفرعية أولاً.`,
          reason: "HAS_CHILDREN",
        },
        { status: 409 },
      );
    }

    if (productCount > 0) {
      return NextResponse.json(
        {
          error: `لا يمكن حذف «${existing.nameAr}» لأنه يحتوي على ${productCount} منتج. انقل المنتجات أو احذفها أولاً.`,
          reason: "HAS_PRODUCTS",
        },
        { status: 409 },
      );
    }

    await db.category.delete({ where: { id: categoryId } });
    await broadcastStoreUpdate({ type: "categories" });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete category error:", error);
    return NextResponse.json(
      { error: "حدث خطأ أثناء حذف التصنيف" },
      { status: 500 },
    );
  }
}
