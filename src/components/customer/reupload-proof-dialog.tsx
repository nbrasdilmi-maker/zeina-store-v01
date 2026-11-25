"use client";

import { useState, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, Loader2, CheckCircle, AlertCircle, Send } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { uploadImage } from "@/lib/upload";
import { fetchWithAuth } from "@/lib/api-client";
import { ScrollArea } from "@/components/ui/scroll-area";
import { OptimizedImage } from "@/components/ui/optimized-image";
import styles from "./reupload-proof-dialog.module.css";

interface ReuploadProofDialogProps {
  isOpen: boolean;
  onClose: () => void;
  order: any;
  onSuccess: () => void;
}

export function ReuploadProofDialog({
  isOpen,
  onClose,
  order,
  onSuccess,
}: ReuploadProofDialogProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [newProofImage, setNewProofImage] = useState("");
  const [newTransferNumber, setNewTransferNumber] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!order) return null;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const userId = order.customerId || order.userId;
      const folderPath = `/Payment_Proofs/User_${userId}`;
      const result = await uploadImage(file, folderPath);
      if (result.success && result.url) {
        setNewProofImage(result.url);
        toast({ title: "تم الرفع", description: "تم حفظ الصورة في السحابة." });
      } else {
        throw new Error("فشل الرفع");
      }
    } catch (error) {
      toast({ title: "خطأ", description: "فشل رفع الصورة، حاول مرة أخرى", variant: "destructive" });
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!newProofImage && !newTransferNumber) {
      toast({ title: "تنبيه", description: "يرجى إرفاق إثبات جديد (صورة أو رقم حوالة)", variant: "destructive" });
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: {
        orderId: string;
        proofImage?: string;
        transferNumber?: string;
      } = { orderId: order.id };
      if (newProofImage) payload.proofImage = newProofImage;
      if (newTransferNumber) payload.transferNumber = newTransferNumber;

      const response = await fetchWithAuth(`/api/orders/payment-proof`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        toast({ title: "تم بنجاح", description: "تم إرسال الإثبات الجديد للمراجعة." });
        onSuccess();
        onClose();
      } else {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || "فشل التحديث");
      }
    } catch (error) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "حدث خطأ أثناء إرسال البيانات",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openFilePicker = () => {
    if (!isUploading) fileInputRef.current?.click();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className={styles.dialog}>
        <DialogHeader className={styles.header}>
          <DialogTitle className={styles.title}>
            <AlertCircle className="ml-2 inline h-5 w-5" />
            تصحيح إثبات الدفع
          </DialogTitle>
          <DialogDescription className={styles.description}>
            للطلب رقم: #{order.id.slice(-8)}
          </DialogDescription>
        </DialogHeader>

        <ScrollArea className={styles.scroll}>
          <div className={styles.body}>
            <div className={styles.notice}>
              <span className={styles.noticeIcon}>
                <AlertCircle className="h-4 w-4" />
              </span>
              <p>
                تأكدي من وضوح صورة الحوالة الجديدة وظهور كامل البيانات (المبلغ،
                التاريخ، واسم المستلم) لتفادي رفض الطلب مرة أخرى.
              </p>
            </div>

            <div>
              <Label htmlFor="proof-transfer-number" className={styles.fieldLabel}>
                رقم الحوالة الجديد (إن وجد)
              </Label>
              <Input
                id="proof-transfer-number"
                inputMode="numeric"
                placeholder="أدخل رقم الحوالة الصحيح هنا..."
                value={newTransferNumber}
                onChange={(e) => setNewTransferNumber(e.target.value)}
                className={styles.field}
              />
            </div>

            <div>
              <span id="proof-upload-label" className={styles.fieldLabel}>
                صورة الإثبات الجديدة (أو رقم حوالة)
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                ref={fileInputRef}
                aria-labelledby="proof-upload-label"
                aria-describedby="proof-upload-hint"
                onChange={handleImageUpload}
              />
              <div
                role="button"
                tabIndex={isUploading ? -1 : 0}
                aria-label="رفع صورة إثبات الدفع"
                aria-describedby="proof-upload-hint"
                aria-disabled={isUploading}
                data-uploaded={newProofImage ? "true" : "false"}
                onClick={openFilePicker}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openFilePicker();
                  }
                }}
                className={styles.uploadZone}
              >
                {isUploading ? (
                  <Loader2 className="h-10 w-10 animate-spin text-[var(--z-accent)]" />
                ) : newProofImage ? (
                  <>
                    <div className={styles.preview}>
                      <OptimizedImage
                        src={newProofImage}
                        fill
                        sizes="(max-width: 767px) 90vw, 400px"
                        className="object-contain rounded-lg"
                        alt="صورة إثبات الدفع الجديدة"
                      />
                      <span className={styles.previewOk}>
                        <CheckCircle className="h-4 w-4" />
                      </span>
                    </div>
                    <p className={`${styles.uploadTitle} text-[var(--z-success)]`}>
                      تم اختيار صورة الحوالة بنجاح
                    </p>
                  </>
                ) : (
                  <>
                    <span className={styles.uploadIcon}>
                      <Upload className="h-6 w-6" />
                    </span>
                    <p className={styles.uploadTitle}>اضغط أو ادخل لرفع صورة الحوالة</p>
                  </>
                )}
              </div>
              <p id="proof-upload-hint" className={styles.uploadHint}>
                التنسيقات المدعومة: JPG, PNG, WebP أو GIF — الحد الأقصى 5MB
              </p>
            </div>

            <div className={styles.actions}>
              <Button
                className={`${styles.actionBtn} ${styles.primaryBtn}`}
                onClick={handleSubmit}
                disabled={isSubmitting || isUploading}
              >
                {isSubmitting ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <>
                    <Send className="h-4 w-4 ml-2" /> إرسال للمراجعة
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                className={`${styles.actionBtn} ${styles.secondaryBtn}`}
                onClick={onClose}
              >
                إلغاء
              </Button>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
