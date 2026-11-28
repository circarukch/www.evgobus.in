import { currentUser } from "@/lib/auth";
import { isHouseStaff } from "@/lib/operators";
import { reportCsv } from "@/lib/report-csv";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user || !(user.role === "ADMIN" || isHouseStaff(user))) return new Response("Not found", { status: 404 });
  return reportCsv(new URL(req.url));
}
