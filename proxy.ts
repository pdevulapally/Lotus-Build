import { NextResponse, type NextRequest } from "next/server"

// Temporary maintenance mode: delete this file (and app/maintenance) to turn it off.
export function proxy(request: NextRequest) {
  return NextResponse.redirect(new URL("/maintenance", request.url), 307)
}

export const config = {
  matcher: ["/((?!maintenance|_next|fonts|Images|integrations|favicon|robots\.txt|.*\.[a-zA-Z0-9]+$).*)"],
}
