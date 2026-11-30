import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, readSession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (readSession(request.cookies.get(AUTH_COOKIE)?.value) !== null) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: ["/((?!login|inscription|_next/static|_next/image|favicon\\.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|icon-.*\\.png).*)"],
};
