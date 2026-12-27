import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { isDryRun } from "@/lib/meta-api";
import { connectToDatabase, getDbStateLabel } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  const timestamp = new Date().toISOString();
  const dryRun = isDryRun();

  try {
    await connectToDatabase();
    const dbState = getDbStateLabel(mongoose.connection.readyState);

    return NextResponse.json(
      {
        ok: true,
        dbState,
        dryRun,
        timestamp,
      },
      { status: 200 }
    );
  } catch (error) {
    const dbState = getDbStateLabel(mongoose.connection.readyState);
    const message =
      error instanceof Error ? error.message : "Database connection failed";

    return NextResponse.json(
      {
        ok: false,
        dbState,
        dryRun,
        timestamp,
        error: message,
      },
      { status: 503 }
    );
  }
}
