import { db } from "@/lib/db";
import CategoriesClient from "./categories-client";

/**
 * C1: صفحة خادم رفيعة — شجرة الأقسام + أحدث المنتجات من DB (ISR 300s)،
 * والمكوّن العميل الحالي يبقى كما هو للتفاعل والتحديث اللحظي.
 */
export const revalidate = 300;

type CategoryRow = {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  image: string | null;
  parentId: string | null;
  _count: { products: number };
};
type CategoryNode = Omit<CategoryRow, "_count" | "image"> & {
  image?: string;
  productCount: number;
  _count: { products: number };
  children: CategoryNode[];
};

function buildTree(rows: CategoryRow[]): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      id: row.id,
      name: row.name,
      nameAr: row.nameAr,
      slug: row.slug,
      image: row.image ?? undefined,
      parentId: row.parentId,
      _count: row._count,
      productCount: row._count.products,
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
    const childTotal = node.children.reduce((sum, child) => sum + aggregate(child), 0);
    node.productCount = node._count.products + childTotal;
    return node.productCount;
  };
  roots.forEach(aggregate);
  return roots;
}

export default async function CategoriesPage() {
  let initialCategories: CategoryNode[] | undefined;
  let initialProducts:
    | Array<{
        id: string;
        name: string;
        nameAr: string;
        price: number;
        originalPrice?: number;
        mainImage: string;
        stock: number;
        isFeatured: boolean;
        categoryId?: string;
      }>
    | undefined;

  try {
    const [categoryRows, productRows] = await Promise.all([
      db.category.findMany({
        select: {
          id: true,
          name: true,
          nameAr: true,
          slug: true,
          image: true,
          parentId: true,
          _count: { select: { products: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
      db.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          nameAr: true,
          price: true,
          originalPrice: true,
          mainImage: true,
          stock: true,
          isFeatured: true,
          categoryId: true,
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    initialCategories = buildTree(categoryRows);
    initialProducts = productRows.map((p) => ({
      id: p.id,
      name: p.name,
      nameAr: p.nameAr,
      price: p.price,
      originalPrice: p.originalPrice ?? undefined,
      mainImage: p.mainImage,
      stock: p.stock,
      isFeatured: p.isFeatured,
      categoryId: p.categoryId ?? undefined,
    }));
  } catch {
    // Fail-Open: العميل يجلب بنفسه كما كان سابقاً.
    initialCategories = undefined;
    initialProducts = undefined;
  }

  return (
    <CategoriesClient
      initialCategories={initialCategories}
      initialProducts={initialProducts}
    />
  );
}
