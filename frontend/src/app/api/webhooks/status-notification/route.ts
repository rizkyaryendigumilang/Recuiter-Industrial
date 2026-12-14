import { NextRequest, NextResponse } from 'next/server';
import {
  type WebhookEventData,
  buildWebhookPayload,
  verifyWebhookSignature,
} from '@/lib/webhook-dispatcher';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';
import { getServerPbUrl } from '@/lib/pocketbase';

export { buildWebhookPayload, verifyWebhookSignature, type WebhookEventData };

async function isAuthorizedUserSession(authHeader: string | null): Promise<boolean> {
  if (!authHeader) return false;
  try {
    const res = await fetch(`${getServerPbUrl()}/api/collections/users/auth-refresh`, {
      method: 'POST',
      headers: { Authorization: authHeader },
    });
    if (!res.ok) return false;
    const data = await res.json();
    const role = data?.record?.role;
    return role === 'admin' || role === 'employer';
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    // 0. Rate limiting untuk webhook endpoint (max 60 req/min per IP)
    const clientIp = getClientIp(req);
    const rateCheck = checkRateLimit(`webhook_status:${clientIp}`, 60, 60 * 1000);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { error: 'Terlalu banyak permintaan webhook. Harap tunggu sebentar.' },
        { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) } }
      );
    }

    const secret =
      process.env.WEBHOOK_SIGNING_SECRET ||
      (process.env.NODE_ENV !== 'production' ? 'dev_webhook_secret_local' : '');

    if (!secret) {
      return NextResponse.json(
        { error: 'Server misconfiguration: WEBHOOK_SIGNING_SECRET belum dikonfigurasi di server.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { event, data, signature } = body;

    if (!data) {
      return NextResponse.json(
        { error: 'Payload tidak lengkap: data diperlukan.' },
        { status: 400 }
      );
    }

    const isSessionAuth = await isAuthorizedUserSession(req.headers.get('authorization'));
    const isHmacValid = Boolean(signature && verifyWebhookSignature(data, signature, secret));
    if (!isSessionAuth && !isHmacValid) {
      return NextResponse.json(
        { error: 'Verifikasi tanda tangan webhook atau sesi employer/admin gagal.' },
        { status: 401 }
      );
    }

    // Process notification dispatch based on status change
    console.log(`[Webhook] Event diproses: ${event} untuk Kandidat ${data.candidate_name || data.candidate_email} -> ${data.new_status}`);

    // Optional outbound dispatch to configured server-side webhook/WhatsApp gateway URL (SSRF-safe: env-only)
    const outboundUrl = process.env.STATUS_WEBHOOK_URL;
    let dispatchedVia = 'server_log';
    if (outboundUrl) {
      try {
        const signed = buildWebhookPayload(
          { event: event || 'candidate.status.notification', ...data, timestamp: Math.floor(Date.now() / 1000) },
          secret
        );
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 4000);
        const outRes = await fetch(outboundUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(signed),
          signal: controller.signal,
        });
        clearTimeout(tid);
        if (outRes.ok) dispatchedVia = 'webhook_gateway';
      } catch (outErr) {
        console.warn('[Webhook] Outbound gateway forwarding failed:', outErr);
      }
    }

    return NextResponse.json({
      success: true,
      event,
      dispatched_via: dispatchedVia,
      processed_at: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Error handling notification webhook:', err);
    return NextResponse.json(
      { error: err?.message || 'Internal server error processing webhook' },
      { status: 500 }
    );
  }
}
