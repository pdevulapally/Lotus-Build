import { NextResponse, type NextRequest } from "next/server"

// Temporary maintenance mode: delete this file (and app/maintenance) to turn it off.
export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/maintenance") return NextResponse.next()
  return NextResponse.redirect(new URL("/maintenance", request.url), 307)
}

// Everything except Next internals and files with an extension (assets, robots.txt, sitemap.xml).
export const config = {
  matcher: ["/((?!_next/|.*[.][a-zA-Z0-9]+$).*)"],
}
