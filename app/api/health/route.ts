import { NextResponse } from "next/server";

/**
 * Liveness/readiness probe target. Must not expose expense or ledger data.
 */
export async function GET() {
  return NextResponse.json({ status: "ok" }, { status: 200 });
}
