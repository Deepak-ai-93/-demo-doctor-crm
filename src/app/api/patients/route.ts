import { fail, ok, readJson } from "@/lib/http";
import { createPatient, listPatients } from "@/lib/repo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    return ok(await listPatients(url.searchParams.get("search") ?? undefined));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const body = await readJson(req);
    return ok(await createPatient(body), 201);
  } catch (e) {
    return fail(e);
  }
}
