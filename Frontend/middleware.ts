import { NextResponse, type NextRequest } from "next/server";

/** The old Route Handlers never forwarded Origin; Spring answers 403 to any origin not in WebConfig CORS. */
export function middleware(request: NextRequest): NextResponse {
  const headers = new Headers(request.headers);
  headers.delete("origin");
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: "/api/:path*" };
