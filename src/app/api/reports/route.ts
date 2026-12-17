import { fail, ok } from "@/lib/http";
import { getReportsData } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok(await getReportsData());
  } catch (e) {
    return fail(e);
  }
}
