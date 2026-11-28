"use client";

import { Building2, Send, Wallet } from "lucide-react";
import { OptimizedImage } from "@/components/ui/optimized-image";
import type { PaymentOptionAccount } from "./use-payment-options";
import styles from "./payment-account-grid.module.css";

const TYPE_LABEL: Record<PaymentOptionAccount["type"], string> = {
  WALLET: "محفظة",
  BANK: "بنك",
  TRANSFER: "حوالة",
};

function iconFor(type: PaymentOptionAccount["type"]) {
  if (type === "BANK") return <Building2 className="h-5 w-5" aria-hidden="true" />;
  if (type === "TRANSFER") return <Send className="h-5 w-5" aria-hidden="true" />;
  return <Wallet className="h-5 w-5" aria-hidden="true" />;
}

export function PaymentAccountGrid({
  accounts,
  selectedId,
  onSelect,
}: {
  accounts: PaymentOptionAccount[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  if (accounts.length === 0) {
    return (
      <p className={styles.empty} role="status">
        لا توجد محافظ أو بنوك مضافة بعد. يرجى إبلاغ الإدارة لإضافتها.
      </p>
    );
  }

  return (
    <div className={styles.grid} role="group" aria-label="اختر المحفظة أو البنك">
      {accounts.map((account) => {
        const active = account.id === selectedId;
        return (
          <button
            key={account.id}
            type="button"
            className={`${styles.card} ${active ? styles.cardActive : ""}`}
            onClick={() => onSelect(account.id)}
            aria-pressed={active}
            title={account.title}
          >
            <span className={styles.iconWrap}>
              {account.iconUrl ? (
                <OptimizedImage
                  src={account.iconUrl}
                  alt={`أيقونة ${account.title}`}
                  width={42}
                  height={42}
                  className={styles.iconImage}
                />
              ) : (
                iconFor(account.type)
              )}
            </span>
            <span className={styles.name}>{account.title}</span>
            <span className={styles.badge}>{TYPE_LABEL[account.type]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function PaymentAccountDetails({
  account,
}: {
  account: PaymentOptionAccount;
}) {
  return (
    <div className={styles.details}>
      {account.recipientName ? (
        <div className={styles.detail}>
          <span className={styles.detailLabel}>اسم المستلم</span>
          <span className={styles.detailValue}>{account.recipientName}</span>
        </div>
      ) : null}
      {account.phone ? (
        <div className={styles.detail}>
          <span className={styles.detailLabel}>الهاتف</span>
          <span className={`${styles.detailValue} ${styles.ltr}`}>{account.phone}</span>
        </div>
      ) : null}
      {account.accountNumber ? (
        <div className={styles.detail}>
          <span className={styles.detailLabel}>رقم المحفظة / الحساب</span>
          <span className={`${styles.detailValue} ${styles.ltr}`}>{account.accountNumber}</span>
        </div>
      ) : null}
      {account.bankName ? (
        <div className={styles.detail}>
          <span className={styles.detailLabel}>البنك</span>
          <span className={styles.detailValue}>{account.bankName}</span>
        </div>
      ) : null}
      {account.instructions ? (
        <div className={styles.detail}>
          <span className={styles.detailLabel}>تعليمات</span>
          <span className={styles.detailValue}>{account.instructions}</span>
        </div>
      ) : null}
    </div>
  );
}
