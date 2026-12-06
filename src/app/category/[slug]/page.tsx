import { db } from "@/lib/db";
import { descendantIds } from "@/lib/catalog-tree";
import CategoryClient from "./slug-client";

/**
 * C1: صفحة خادم رفيعة — تجلب منتجات القسم الأولى من DB (ISR 300s عبر layout)
 * والمكوّن العميل الحالي يبقى كما هو للتفاعل والسلة والإشعارات اللحظية.
 */
export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  let initialProducts: Array<{
    id: string;
    name: string;
    nameAr: string;
    price: number;
    originalPrice?: number;
    mainImage: string;
    stock: number;
    isFeatured: boolean;
    category?: { nameAr: string } | undefined;
  }> = [];
  let initialCategoryName = "";
  let initialCategoryId: string | undefined;

  try {
    const category = await db.category.findFirst({
      where: { OR: [{ id: slug }, { slug }] },
      select: { id: true, nameAr: true },
    });
    if (category) {
      initialCategoryName = category.nameAr;
      initialCategoryId = category.id;
      const ids = await descendantIds(category.id);
      const rows = await db.product.findMany({
        where: { isActive: true, categoryId: { in: ids } },
        select: {
          id: true,
          name: true,
          nameAr: true,
          price: true,
          originalPrice: true,
          mainImage: true,
          stock: true,
          isFeatured: true,
          category: { select: { nameAr: true } },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      initialProducts = rows.map((p) => ({
        id: p.id,
        name: p.name,
        nameAr: p.nameAr,
        price: p.price,
        originalPrice: p.originalPrice ?? undefined,
        mainImage: p.mainImage,
        stock: p.stock,
        isFeatured: p.isFeatured,
        category: p.category ?? undefined,
      }));
    }
  } catch {
    // عند أي فشل: العميل يجلب بنفسه كما كان سابقاً (Fail-Open).
    initialProducts = [];
    initialCategoryId = undefined;
  }

  return (
    <CategoryClient
      initialProducts={initialProducts}
      initialCategoryName={initialCategoryName}
      initialCategoryId={initialCategoryId}
    />
  );
}
