import { fail, ok } from "@/lib/http";
import { getDashboard } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok(await getDashboard());
  } catch (e) {
    return fail(e);
  }
}
