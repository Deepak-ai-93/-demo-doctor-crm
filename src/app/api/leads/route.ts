import { fail, ok, readJson } from "@/lib/http";
import { createLead, listLeads } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const data = await listLeads({
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      source: url.searchParams.get("source") ?? undefined,
    });
    return ok(data);
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    return ok(await createLead(body), 201);
  } catch (e) {
    return fail(e);
  }
}
