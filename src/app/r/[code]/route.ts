import { NextResponse } from "next/server";
import { REF_COOKIE } from "@/lib/miles";

/** Referral link: remember who sent this visitor for 30 days, then show the home page. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const res = NextResponse.redirect(new URL("/?welcome=1", req.url));
  if (/^[A-Z0-9]{6}$/i.test(code)) {
    res.cookies.set(REF_COOKIE, code.toUpperCase(), {
      maxAge: 30 * 86_400,
      sameSite: "lax",
      path: "/",
      httpOnly: true,
    });
  }
  return res;
}
