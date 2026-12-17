import { fail, ok } from "@/lib/http";
import { resetDemo } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    resetDemo();
    return ok({ reset: true });
  } catch (e) {
    return fail(e);
  }
}
