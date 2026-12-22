import { NextResponse } from 'next/server';
import {
  resolveStudioProvider,
  toPublicStatusPayload,
} from '@/lib/server/studio-config';

export async function GET() {
  const resolved = resolveStudioProvider(process.env);
  const payload = toPublicStatusPayload(resolved);
  return NextResponse.json(payload, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
