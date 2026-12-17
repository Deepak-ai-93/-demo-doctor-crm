import { fail, ok } from "@/lib/http";
import { listStaff } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok(listStaff());
  } catch (e) {
    return fail(e);
  }
}
