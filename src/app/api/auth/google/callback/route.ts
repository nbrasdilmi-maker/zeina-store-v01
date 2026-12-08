import { getTrustedClientIp } from "@/lib/client-ip";
﻿import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
    logSecurityEvent,
    ACCOUNT_DISABLED_MESSAGE,
} from "@/lib/security";
import { generateAuthTokens } from "@/lib/auth";
import { getAccessTtlSeconds, getAbsoluteTtlSeconds } from "@/lib/session";

/**
 * GET /api/auth/google/callback
 * Handles Google OAuth callback
 * Creates or logs in user
 */
export async function GET(request: NextRequest) {
    const ip = getTrustedClientIp(request);
    const userAgent = request.headers.get("user-agent") || "unknown";

    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get("code");
    const error = searchParams.get("error");

    // Handle OAuth errors
    if (error) {
        console.error("Google OAuth error:", error);
        return NextResponse.redirect(
            new URL("/?auth=error&message=" + encodeURIComponent("تم رفض الوصول"), request.url)
        );
    }

    if (!code) {
        return NextResponse.redirect(
            new URL("/?auth=error&message=" + encodeURIComponent("كود التفويض مفقود"), request.url)
        );
    }

    // ZS-05: مطابقة state مع الكوكي قبل أي شيء — بدونها توجد ثغرة Login CSRF
    const cookieState = request.cookies.get("g_oauth_state")?.value;
    const urlState = searchParams.get("state");
    if (!cookieState || !urlState || cookieState !== urlState) {
        return NextResponse.redirect(
            new URL("/?auth=error&message=" + encodeURIComponent("فشل التحقق الأمني، حاول مجددًا"), request.url)
        );
    }

    try {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
        const redirectUri = `${process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"}/api/auth/google/callback`;

        if (!clientId || !clientSecret) {
            throw new Error("Google OAuth credentials not configured");
        }

        // Exchange code for tokens
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: "authorization_code",
            }),
        });

        if (!tokenResponse.ok) {
            const errorData = await tokenResponse.text();
            console.error("Token exchange failed:", errorData);
            throw new Error("Failed to exchange token");
        }

        const tokenData = await tokenResponse.json();
        const { access_token } = tokenData;

        // Get user info from Google
        const userResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
            headers: { Authorization: `Bearer ${access_token}` },
        });

        if (!userResponse.ok) {
            throw new Error("Failed to fetch user info");
        }

        const googleUser = await userResponse.json();
        const { email, name, id: googleId, verified_email: verifiedEmail } = googleUser;

        // ZS-05: لا دمج/تفعيل حساب ببريد غير موثّق من Google
        if (verifiedEmail !== true) {
            return NextResponse.redirect(
                new URL("/?auth=error&message=" + encodeURIComponent("بريد Google غير موثّق"), request.url)
            );
        }

        if (!email) {
            return NextResponse.redirect(
                new URL("/?auth=error&message=" + encodeURIComponent("لم يتم العثور على بريد إلكتروني"), request.url)
            );
        }

        // Check if user exists
        let user = await db.user.findUnique({
            where: { email: email.toLowerCase() },
        });

        if (user) {
            // User exists - check if active
            if (!user.isActive) {
                logSecurityEvent({
                    action: "GOOGLE_LOGIN_FAILED_INACTIVE",
                    userId: user.id,
                    email: user.email,
                    ip,
                    userAgent,
                    status: "FAILURE",
                    details: "Account is deactivated",
                });

                return NextResponse.redirect(
                    new URL("/?auth=error&message=" + encodeURIComponent(ACCOUNT_DISABLED_MESSAGE), request.url)
                );
            }

            // Update user info if needed
            if (!user.isVerified) {
                await db.user.update({
                    where: { id: user.id },
                    data: { isVerified: true },
                });
            }

            logSecurityEvent({
                action: "GOOGLE_LOGIN_SUCCESS",
                userId: user.id,
                email: user.email,
                ip,
                userAgent,
                status: "SUCCESS",
                details: "Logged in via Google OAuth",
            });
        } else {
            // Create new user
            user = await db.user.create({
                data: {
                    email: email.toLowerCase(),
                    name: name || email.split("@")[0],
                    password: "", // No password for Google OAuth users
                    phone: "", // Will be required later
                    role: "CUSTOMER",
                    isVerified: true, // Google verified the email
                    isActive: true,
                },
            });

            logSecurityEvent({
                action: "GOOGLE_REGISTER_SUCCESS",
                userId: user.id,
                email: user.email,
                ip,
                userAgent,
                status: "SUCCESS",
                details: "New user registered via Google OAuth",
            });
        }

        // Generate tokens
        const tokens = await generateAuthTokens(user);

        // الجلسة الفعلية في كوكي HttpOnly — الرابط يحمل علامة نجاح فقط،
        // بلا توكن أو بيانات شخصية تسجل في سجلات الخادم والمتصفح
        const redirectUrl = new URL(
            "/?auth=success&token=1",
            process.env.NEXT_PUBLIC_SITE_URL || request.url,
        );

        const redirectResponse = NextResponse.redirect(redirectUrl.toString());
        redirectResponse.cookies.set("access_token", tokens.accessToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: getAccessTtlSeconds(user.role),
        });
        redirectResponse.cookies.set("refresh_token", tokens.refreshToken, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: getAbsoluteTtlSeconds(user.role),
        });
        redirectResponse.cookies.delete("g_oauth_state");
        return redirectResponse;
    } catch (error) {
        console.error("Google OAuth callback error:", error);

        logSecurityEvent({
            action: "GOOGLE_OAUTH_ERROR",
            ip,
            userAgent,
            status: "FAILURE",
            details: error instanceof Error ? error.message : "Unknown error",
        });

        return NextResponse.redirect(
            new URL("/?auth=error&message=" + encodeURIComponent("حدث خطأ أثناء تسجيل الدخول"), request.url)
        );
    }
}