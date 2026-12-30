import { readJsonBody } from '@/lib/request-body'
import type { SidebarCookie } from '@robosystems/core'
import { cookies } from 'next/headers'
import type { NextRequest } from 'next/server'

export async function POST(req: NextRequest) {
  const read = await readJsonBody(req)
  if (!read.ok) {
    return read.reason === 'too_large'
      ? Response.json({ error: 'Request body is too large' }, { status: 413 })
      : Response.json({ error: 'Invalid request body' }, { status: 400 })
  }
  const body = read.body as SidebarCookie | null

  // Set the cookie with proper options
  const cookieStore = await cookies()
  cookieStore.set('sidebar-collapsed', String(Boolean(body?.isCollapsed)), {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  })

  return Response.json({ success: true })
}
