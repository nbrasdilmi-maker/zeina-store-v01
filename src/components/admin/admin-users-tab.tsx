"use client";
import { getAuthToken } from "@/lib/client-session";

import { useState, useEffect } from "react";
import {
    Users,
    Search,
    RefreshCw,
    Eye,
    UserCheck,
    CheckCircle,
    XCircle,
    Mail,
    Phone,
    MapPin,
    UserPlus,
    ShieldCheck   // 👈 موجودة هنا مرة واحدة فقط
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import {
    Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useLuxuryToast } from "@/components/shared/luxury-toaster";
import { roleLabel } from "@/lib/role-labels";
import { useUsersQuery } from "@/hooks/use-users-query";
import { AdminUsersMobileCards } from "./admin-users-mobile-cards";
import { AccountCreateDialog } from "./account-create-dialog";

interface User {
    id: string;
    name: string;
    email: string;
    phone: string;
    address: string | null;
    role: string;
    isVerified: boolean;
    isActive: boolean;
    createdAt: string;
    _count: {
        products: number;
        orders: number;
    };
}

interface AdminUsersTabProps {
    users: User[];
    initialRole?: string;
    onRefresh: () => void;
    handleToggleUserStatus: (userId: string, isActive: boolean) => void;
    handleUpdateRole: (userId: string, newRole: string) => void; // 👈 الدالة الجديدة الشاملة
    formatDate: (date: string) => string;
}
export function AdminUsersTab({
    users,
    initialRole = "",
    onRefresh,
    handleToggleUserStatus,
    handleUpdateRole, // 👈 أضفنا الدالة الجديدة هنا
    formatDate
}: AdminUsersTabProps) {
    const {
        users: queryUsers,
        total,
        totalPages,
        page,
        setPage,
        query: searchTerm,
        setQuery: setSearchTerm,
        loading: usersLoading,
        error: usersError,
        refresh: refreshUsers,
    } = useUsersQuery(initialRole);
    // القائمة القادمة من الخادم (يُحدَّث فوراً عبر Socket عند تغيير المستخدمين)
    const filteredUsers = queryUsers;
    const toast = useLuxuryToast();
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    // حالات التحكم في نوافذ إنشاء الحسابات الجديدة
    const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false); // حالة التحميل أثناء الإنشاء
    // AUD-1A-03: نافذة إعادة إثبات هوية المدير قبل إرسال رمز إعادة التعيين
    const [isResetDialogOpen, setIsResetDialogOpen] = useState(false);
    const [resetTargetEmail, setResetTargetEmail] = useState("");
    const [adminCurrentPassword, setAdminCurrentPassword] = useState("");

    // شارة الدور المعروضة في الجدول وبطاقات الجوال ونافذة التفاصيل
    const getRoleBadge = (role: string) => {
        const roleMap: Record<string, { label: string; className: string }> = {
            ADMIN: { label: "الإدارة", className: "bg-[var(--gold)]" },
            AGENT: { label: roleLabel("AGENT"), className: "bg-purple-500" },
            CUSTOMER: { label: "عميلة", className: "bg-[var(--rose)]" },
        };
        const r = roleMap[role] || { label: role, className: "bg-[var(--z-text-muted)]" };
        return <Badge className={r.className}>{r.label}</Badge>;
    };

    // AUD-1A-03: لا تُولَّد كلمة مرور في المتصفح ولا تُعرض أو تُنسخ.
    // المدير يُعيد إثبات هويته، ثم يُرسل رمز لمرة واحدة إلى بريد المستخدم.
    const openResetPasswordDialog = (email: string) => {
        setResetTargetEmail(email);
        setAdminCurrentPassword("");
        setIsResetDialogOpen(true);
    };

    const handleResetManualPassword = async () => {
        if (!adminCurrentPassword) {
            toast.error("مطلوب تأكيد الهوية", "أدخل كلمة مرور الإدارة الحالية للمتابعة");
            return;
        }

        setIsSubmitting(true);
        try {
            const token = getAuthToken();
            const response = await fetch("/api/admin/reset-manual-password", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                    email: resetTargetEmail,
                    currentPassword: adminCurrentPassword,
                }),
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل إرسال الرمز");
            }

            setIsResetDialogOpen(false);
            setResetTargetEmail("");
            setAdminCurrentPassword("");
            toast.push({
                title: "تم إرسال الرمز",
                description: "إذا كان البريد مسجلاً، أُرسل إليه رمز إعادة تعيين صالح لمرة واحدة لمدة 30 دقيقة.",
                variant: "success",
            });
        } catch {
            toast.error("خطأ", "تعذّر إرسال رمز إعادة التعيين");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <>
            <Card className="border-0 shadow-lg">
                <CardHeader className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <Users className="h-6 w-6 text-[var(--gold)]" />
                        <CardTitle>إدارة مستخدمي النظام</CardTitle>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {/* زر إنشاء حساب موحّد: عميل / مساعد / كابتن */}
                        <Button
                            onClick={() => setIsAccountDialogOpen(true)}
                            className="bg-[var(--z-accent-cta)] hover:bg-[var(--z-accent-cta-hover)] text-[var(--z-on-cta)] shadow-sm gap-2"
                        >
                            <UserPlus className="h-4 w-4" />
                            <span>إنشاء حساب</span>
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center gap-2 mb-4 relative">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--z-text-subtle)]" />
                        <Input
                            placeholder="بحث عن مستخدم..."
                            className="pr-10"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                    </div>
                    <div className="hidden md:block w-full overflow-x-auto h-[600px] overflow-y-auto rounded-lg border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>المستخدم</TableHead>
                                    <TableHead>البريد الإلكتروني</TableHead>
                                    <TableHead>رقم الجوال</TableHead>
                                    <TableHead>الدور</TableHead>
                                    <TableHead>الحالة</TableHead>
                                    <TableHead>تاريخ التسجيل</TableHead>
                                    <TableHead>إجراءات</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredUsers.map((u) => (
                                    <TableRow key={u.id}>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Avatar>
                                                    <AvatarFallback className="bg-[var(--gold)] text-[var(--z-on-accent)]">
                                                        {u.name.charAt(0)}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <span className="font-medium">{u.name}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>{u.email}</TableCell>
                                        <TableCell>{u.phone}</TableCell>
                                        <TableCell>{getRoleBadge(u.role)}</TableCell>
                                        <TableCell>
                                            {u.isVerified ? (
                                                <Badge className="bg-green-500">موثق</Badge>
                                            ) : (
                                                <Badge className="bg-[var(--z-text-subtle)]">غير موثق</Badge>
                                            )}
                                        </TableCell>
                                        <TableCell>{formatDate(u.createdAt)}</TableCell>
                                        <TableCell>
                                            <div className="flex gap-2 flex-wrap">
                                                <Button size="sm" variant="ghost" onClick={() => setSelectedUser(u)}>
                                                    <Eye className="h-4 w-4" />
                                                </Button>
                                                {/* زر إعادة تعيين الباسورد لأي مستخدم في النظام */}
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    title="إعادة تعيين كلمة المرور"
                                                    className="text-orange-600 border-orange-200 hover:bg-orange-50 h-8 w-8 p-0"
                                                    onClick={() => openResetPasswordDialog(u.email)}
                                                >
                                                    <RefreshCw className="h-4 w-4" />
                                                </Button>
                                                <Button size="sm" variant={u.isActive ? "destructive" : "default"} onClick={() => handleToggleUserStatus(u.id, !u.isActive)}>
                                                    {u.isActive ? <XCircle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="md:hidden">
                        <AdminUsersMobileCards
                            users={filteredUsers}
                            formatDate={formatDate}
                            renderRoleBadge={getRoleBadge}
                            onView={(u) => setSelectedUser(u)}
                            onResetPassword={openResetPasswordDialog}
                            onToggleStatus={handleToggleUserStatus}
                        />
                    </div>

                    {usersLoading && (
                        <p className="text-xs text-[var(--z-text-muted)] pt-2">جارٍ تحميل المستخدمين…</p>
                    )}
                    {usersError && (
                        <p className="text-xs text-[var(--z-danger)] pt-2">{usersError}</p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
                        <span className="text-xs text-[var(--z-text-muted)]">
                            الإجمالي: {total} — صفحة {page} من {totalPages}
                        </span>
                        <div className="flex gap-2">
                            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                                السابق
                            </Button>
                            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                                التالي
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <Dialog open={!!selectedUser} onOpenChange={() => setSelectedUser(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>تفاصيل المستخدم</DialogTitle>
                        <DialogDescription className="sr-only">عرض بيانات المستخدم المحدد</DialogDescription>
                    </DialogHeader>
                    {selectedUser && (
                        <div className="space-y-4">
                            <div className="flex items-center gap-4">
                                <Avatar className="w-16 h-16">
                                    <AvatarFallback className="bg-[var(--gold)] text-[var(--z-on-accent)] text-xl">
                                        {selectedUser.name.charAt(0)}
                                    </AvatarFallback>
                                </Avatar>
                                <div>
                                    <p className="font-bold text-lg">{selectedUser.name}</p>
                                    {getRoleBadge(selectedUser.role)}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex justify-between">
                                    <span className="text-[var(--muted-foreground)]">البريد:</span>
                                    <span>{selectedUser.email}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[var(--muted-foreground)]">الجوال:</span>
                                    <span>{selectedUser.phone}</span>
                                </div>
                                {selectedUser.address && (
                                    <div className="flex justify-between">
                                        <span className="text-[var(--muted-foreground)]">العنوان:</span>
                                        <span>{selectedUser.address}</span>
                                    </div>
                                )}
                                <div className="flex justify-between">
                                    <span className="text-[var(--muted-foreground)]">التسجيل:</span>
                                    <span>{formatDate(selectedUser.createdAt)}</span>
                                </div>
                                <hr />
                                <div className="flex justify-between">
                                    <span className="text-[var(--muted-foreground)]">الطلبات:</span>
                                    <span>{selectedUser._count.orders}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-[var(--muted-foreground)]">المنتجات:</span>
                                    <span>{selectedUser._count.products}</span>
                                </div>
                            </div>

                            {/* --- أضف الكود هنا (تحت العدادات مباشرة) --- */}
                            <div className="pt-4 border-t space-y-3">
                                <p className="text-xs font-black text-[var(--z-text)] flex items-center gap-2">
                                    <ShieldCheck className="h-4 w-4 text-purple-600" /> إدارة صلاحيات ورتبة المستخدم:
                                </p>
                                <div className="flex items-center gap-3">
                                    <div className="flex-1">
                                        <Select
                                            defaultValue={selectedUser.role}
                                            onValueChange={(value) => handleUpdateRole(selectedUser.id, value)}
                                        >
                                            <SelectTrigger className="w-full h-11 border-[var(--z-border)] focus:ring-purple-500">
                                                <SelectValue placeholder="اختر الرتبة..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="CUSTOMER">عميلة (زبون عادي)</SelectItem>
                                                <SelectItem value="AGENT">مساعد (طلبات/منتجات)</SelectItem>
                                                                                                <SelectItem value="ADMIN">مدير (صلاحيات كاملة)</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <Badge variant="outline" className="h-11 px-3 bg-purple-50 text-purple-700 border-purple-200">
                                        الرتبة الحالية
                                    </Badge>
                                </div>
                                <p className="text-[10px] text-[var(--z-text-subtle)] italic">
                                    * ملاحظة: تغيير الرتبة يمنح المستخدم صلاحيات فورية لدخول لوحات التحكم الخاصة بكل دور.
                                </p>
                            </div>
                         

                        </div>
                    )}
                </DialogContent>

            </Dialog>
            {/* 📋 نافذة سجل الحسابات المولدة آلياً */}
            {/* AUD-1A-03: إعادة إثبات هوية المدير قبل إرسال رمز إعادة تعيين لمرة واحدة */}
            <Dialog open={isResetDialogOpen} onOpenChange={(open) => {
                if (!open) {
                    setIsResetDialogOpen(false);
                    setAdminCurrentPassword("");
                    setResetTargetEmail("");
                }
            }}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>تأكيد هوية الإدارة</DialogTitle>
                        <DialogDescription>
                            سيُرسل رمز إعادة تعيين صالح لمرة واحدة إلى بريد المستخدم. لا تُنشأ كلمة مرور جديدة ولا تُعرض في هذه النافذة.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={(e) => { e.preventDefault(); handleResetManualPassword(); }} className="space-y-4">
                        <div className="space-y-2">
                            <Label htmlFor="admin-step-up-password">كلمة مرور الإدارة الحالية</Label>
                            <Input
                                id="admin-step-up-password"
                                type="password"
                                value={adminCurrentPassword}
                                onChange={(e) => setAdminCurrentPassword(e.target.value)}
                                autoComplete="current-password"
                                required
                            />
                        </div>
                        <div className="flex gap-2 justify-end">
                            <Button type="button" variant="outline" onClick={() => setIsResetDialogOpen(false)}>
                                إلغاء
                            </Button>
                            <Button type="submit" disabled={isSubmitting || !adminCurrentPassword}>
                                {isSubmitting ? <RefreshCw className="h-4 w-4 animate-spin ml-2" /> : null}
                                إرسال الرمز
                            </Button>
                        </div>
                    </form>
                </DialogContent>
            </Dialog>

            <AccountCreateDialog
                open={isAccountDialogOpen}
                onOpenChange={setIsAccountDialogOpen}
                onSuccess={() => {
                    onRefresh();
                    refreshUsers();
                }}
            />
        </>
    );
}