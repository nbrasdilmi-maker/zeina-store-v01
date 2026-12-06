import { db } from "@/lib/db";
import ProductsClient from "./products-client";

/**
 * C1: صفحة خادم رفيعة — أول 100 منتج نشط + شجرة الأقسام من DB (ISR 300s)،
 * والمكوّن العميل الحالي يبقى كما هو للفلاتر والسلة والتحديث اللحظي.
 */
export const revalidate = 300;

type CategoryRow = {
  id: string;
  name: string;
  nameAr: string;
  slug: string;
  parentId: string | null;
  _count: { products: number };
};
type CategoryNode = Omit<CategoryRow, "_count"> & {
  productCount: number;
  _count: { products: number };
  children: CategoryNode[];
};

function buildTree(rows: CategoryRow[]): CategoryNode[] {
  const nodes = new Map<string, CategoryNode>();
  for (const row of rows) {
    nodes.set(row.id, {
      ...row,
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

export default async function ProductsPage() {
  let initialProducts:
    | Array<{
        id: string;
        name: string;
        nameAr: string;
        descriptionAr?: string;
        sku?: string;
        price: number;
        originalPrice?: number;
        mainImage: string;
        stock: number;
        inStock?: boolean;
        isFeatured: boolean;
        categoryId?: string;
        category?: { id: string; nameAr: string; slug: string; parentId?: string | null };
        brandId?: string | null;
        brand?: { id: string; name: string; nameAr: string; slug: string } | null;
      }>
    | undefined;
  let initialCategories: CategoryNode[] | undefined;

  try {
    const [productRows, categoryRows] = await Promise.all([
      db.product.findMany({
        where: { isActive: true },
        select: {
          id: true,
          name: true,
          nameAr: true,
          descriptionAr: true,
          sku: true,
          price: true,
          originalPrice: true,
          mainImage: true,
          stock: true,
          inStock: true,
          isFeatured: true,
          categoryId: true,
          brandId: true,
          category: {
            select: { id: true, nameAr: true, slug: true, parentId: true },
          },
          brand: {
            select: { id: true, name: true, nameAr: true, slug: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.category.findMany({
        select: {
          id: true,
          name: true,
          nameAr: true,
          slug: true,
          parentId: true,
          _count: { select: { products: true } },
        },
        orderBy: { createdAt: "asc" },
      }),
    ]);

    initialProducts = productRows.map((p) => ({
      id: p.id,
      name: p.name,
      nameAr: p.nameAr,
      descriptionAr: p.descriptionAr ?? undefined,
      sku: p.sku ?? undefined,
      price: p.price,
      originalPrice: p.originalPrice ?? undefined,
      mainImage: p.mainImage,
      stock: p.stock,
      inStock: p.inStock,
      isFeatured: p.isFeatured,
      categoryId: p.categoryId ?? undefined,
      category: p.category ?? undefined,
      brandId: p.brandId,
      brand: p.brand,
    }));
    initialCategories = buildTree(categoryRows);
  } catch {
    // Fail-Open: العميل يجلب بنفسه كما كان سابقاً.
    initialProducts = undefined;
    initialCategories = undefined;
  }

  return (
    <ProductsClient
      initialProducts={initialProducts}
      initialCategories={initialCategories}
    />
  );
}
