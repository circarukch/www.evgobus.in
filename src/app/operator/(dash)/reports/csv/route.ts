import { currentUser } from "@/lib/auth";
import { HOUSE_OPERATOR_ID } from "@/lib/operators";
import { reportCsv } from "@/lib/report-csv";
import { cookies } from "next/headers";
import { VIEW_AS_COOKIE } from "@/lib/operators";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return new Response("Not found", { status: 404 });
  const operatorId =
    user.role === "OPERATOR"
      ? (user.operatorId ?? HOUSE_OPERATOR_ID)
      : user.role === "ADMIN"
        ? (await cookies()).get(VIEW_AS_COOKIE)?.value || HOUSE_OPERATOR_ID
        : null;
  if (!operatorId) return new Response("Not found", { status: 404 });
  return reportCsv(new URL(req.url), operatorId);
}
