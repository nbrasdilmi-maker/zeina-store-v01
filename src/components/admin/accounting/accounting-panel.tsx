"use client";

import { useState } from "react";
import { Boxes, LayoutDashboard, Receipt, Undo2, Wallet } from "lucide-react";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { DeliveredOrdersTab } from "./delivered-orders-tab";
import { InventoryTab } from "./inventory-tab";
import { ReturnsTab } from "./returns-tab";
import { ExpensesTab } from "./expenses-tab";
import { SummaryTab } from "./summary-tab";
import styles from "./accounting-panel.module.css";

/** تبويبات داخلية منظّمة داخل قسم المحاسبة — دون تكديس كل شيء في صفحة واحدة. */
export function AccountingPanel({ initialTab = "delivered" }: { initialTab?: string }) {
  const [tab, setTab] = useState(initialTab);

  return (
    <Tabs value={tab} onValueChange={setTab} dir="rtl" className={styles.panel}>
      <TabsList className={styles.tabList}>
        <TabsTrigger value="delivered" className={styles.tabTrigger}>
          <Receipt aria-hidden="true" />
          الطلبات المسلَّمة
        </TabsTrigger>
        <TabsTrigger value="inventory" className={styles.tabTrigger}>
          <Boxes aria-hidden="true" />
          المخزون
        </TabsTrigger>
        <TabsTrigger value="returns" className={styles.tabTrigger}>
          <Undo2 aria-hidden="true" />
          المرتجعات
        </TabsTrigger>
        <TabsTrigger value="expenses" className={styles.tabTrigger}>
          <Wallet aria-hidden="true" />
          المصروفات
        </TabsTrigger>
        <TabsTrigger value="summary" className={styles.tabTrigger}>
          <LayoutDashboard aria-hidden="true" />
          الملخص
        </TabsTrigger>
      </TabsList>

      <TabsContent value="delivered" className={styles.tabContent}>
        <DeliveredOrdersTab />
      </TabsContent>
      <TabsContent value="inventory" className={styles.tabContent}>
        <InventoryTab />
      </TabsContent>
      <TabsContent value="returns" className={styles.tabContent}>
        <ReturnsTab />
      </TabsContent>
      <TabsContent value="expenses" className={styles.tabContent}>
        <ExpensesTab />
      </TabsContent>
      <TabsContent value="summary" className={styles.tabContent}>
        <SummaryTab />
      </TabsContent>
    </Tabs>
  );
}
