import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import PocketBase from 'pocketbase';
import { getServerPbUrl } from '@/lib/pocketbase';
import { checkRateLimit, getClientIp } from '@/lib/rate-limiter';

function safeCompare(a: string | null, b: string): boolean {
  if (!a) return false;
  try {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function formatICSDate(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function escapeICS(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

// Security: Hanya gunakan token server-side murni untuk mencegah kebocoran secret ke bundle publik
const VALID_CALENDAR_TOKEN =
  process.env.CALENDAR_FEED_SECRET ||
  (process.env.NODE_ENV !== 'production' ? 'dev_calendar_secret_local' : '');

export async function GET(request: NextRequest) {
  // 0. Rate limiting: Cegah brute force token kalender (max 30 req/min per IP)
  const clientIp = getClientIp(request);
  const rateCheck = checkRateLimit(`calendar_feed:${clientIp}`, 30, 60 * 1000);
  if (!rateCheck.allowed) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan feed kalender. Harap coba lagi nanti.' },
      { status: 429, headers: { 'Retry-After': String(rateCheck.retryAfterSeconds) } }
    );
  }

  if (!VALID_CALENDAR_TOKEN) {
    return NextResponse.json(
      { error: 'Server misconfiguration: CALENDAR_FEED_SECRET is not configured.' },
      { status: 500 }
    );
  }

  // Verifikasi Autentikasi: Cegah kebocoran PII publik tanpa feed token yang sah
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  const authHeader = request.headers.get('authorization');

  const isTokenValid = safeCompare(token, VALID_CALENDAR_TOKEN);
  const isAuthValid = Boolean(
    authHeader &&
      (safeCompare(authHeader, `Bearer ${VALID_CALENDAR_TOKEN}`) ||
        (authHeader.startsWith('Bearer ') && safeCompare(authHeader.slice(7).trim(), VALID_CALENDAR_TOKEN)))
  );

  if (!isTokenValid && !isAuthValid) {
    return NextResponse.json(
      { error: 'Akses ditolak: Feed token atau autentikasi kalender diperlukan.' },
      { status: 401 }
    );
  }

  const events: Array<{
    uid: string;
    summary: string;
    description: string;
    start: Date;
    end: Date;
    location?: string;
  }> = [];

  try {
    // Autentikasi client server-side menggunakan kredensial admin env (PB_ADMIN_EMAIL & PB_ADMIN_PASSWORD)
    // agar listRule pada consultation_bookings & job_applications mengizinkan pembacaan data riil.
    const serverPb = new PocketBase(getServerPbUrl());
    const pbAdminEmail = process.env.PB_ADMIN_EMAIL;
    const pbAdminPassword = process.env.PB_ADMIN_PASSWORD;
    if (pbAdminEmail && pbAdminPassword) {
      await serverPb
        .collection('_superusers')
        .authWithPassword(pbAdminEmail, pbAdminPassword)
        .catch(() => serverPb.collection('users').authWithPassword(pbAdminEmail, pbAdminPassword))
        .catch(() => null);
    }

    // 1. Ambil data sesi konsultasi / booking dari PocketBase
    const bookings = await serverPb.collection('consultation_bookings').getFullList({
      filter: 'payment_status = "paid"',
      expand: 'user_id,service_id',
    });

    bookings.forEach((b) => {
      const startTime = b.scheduled_time ? new Date(b.scheduled_time) : new Date(b.created);
      const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 jam sesi
      const clientEmail = b.expand?.user_id?.email || 'Klien Terdaftar';
      const serviceTitle = b.expand?.service_id?.title || 'Konseling Privat';

      events.push({
        uid: `consultation-${b.id}@hrtech.id`,
        summary: `[Konseling] ${serviceTitle} - ${clientEmail}`,
        description: `Sesi Konseling HRTech\\nKlien: ${clientEmail}\\nLayanan: ${serviceTitle}\\nTopik: ${b.topic || '-'}\\nID Booking: ${b.id}`,
        start: startTime,
        end: endTime,
        location: 'Online via WhatsApp / Google Meet',
      });
    });

    // 2. Ambil data lamaran kandidat yang statusnya interview
    const interviews = await serverPb.collection('job_applications').getFullList({
      filter: 'status = "interview"',
      expand: 'job_id,candidate_id.user_id',
    });

    interviews.forEach((app) => {
      const startTime = new Date(app.updated || app.created);
      const endTime = new Date(startTime.getTime() + 45 * 60 * 1000); // 45 menit
      const jobTitle = app.expand?.job_id?.title || 'Lowongan';
      const candidateEmail = app.expand?.candidate_id?.expand?.user_id?.email || `Kandidat #${app.candidate_id}`;

      events.push({
        uid: `interview-${app.id}@hrtech.id`,
        summary: `[Interview Kerja] ${jobTitle} - ${candidateEmail}`,
        description: `Wawancara Rekrutmen HRTech\\nPosisi: ${jobTitle}\\nKandidat: ${candidateEmail}\\nSkor Match: ${app.match_score ?? '-'}%\\nSkor Tes: ${app.test_score ?? '-'}`,
        start: startTime,
        end: endTime,
        location: 'Virtual Interview Room',
      });
    });
  } catch (err) {
    console.error('Error fetching data for ICS calendar:', err);
  }

  // Jika database kosong, sediakan dummy events agar admin bisa langsung preview karakteristik sinkronisasi
  if (events.length === 0) {
    const now = new Date();
    const tomorrow10AM = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 10, 0, 0);
    const dayAfter2PM = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2, 14, 0, 0);
    const dayAfter4PM = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 3, 16, 0, 0);

    events.push(
      {
        uid: 'demo-interview-1@hrtech.id',
        summary: '[Interview] Senior Frontend Engineer - rizky.kandidat@gmail.com',
        description: 'Sesi Interview Tahap 2\\nPosisi: Senior Frontend Engineer\\nMatch Score: 94%\\nSkor Tes: 88/100',
        start: tomorrow10AM,
        end: new Date(tomorrow10AM.getTime() + 45 * 60 * 1000),
        location: 'Google Meet (meet.google.com/hrtech-demo)',
      },
      {
        uid: 'demo-consultation-2@hrtech.id',
        summary: '[Konseling] Decision-Making & Life-Path Coaching - anisa.b2c@gmail.com',
        description: 'Sesi Konseling Privat\\nTopik: Transisi Karier & Negosiasi Kontrak Kerja\\nPembayaran: LUNAS',
        start: dayAfter2PM,
        end: new Date(dayAfter2PM.getTime() + 60 * 60 * 1000),
        location: 'WhatsApp Call / Video Room',
      },
      {
        uid: 'demo-interview-3@hrtech.id',
        summary: '[Interview] HR Generalist UMKM - bayu.recruiter@gmail.com',
        description: 'Interview Kandidat HR Generalist untuk Mitra Retail UMKM\\nSkor Psikometri: 92/100',
        start: dayAfter4PM,
        end: new Date(dayAfter4PM.getTime() + 45 * 60 * 1000),
        location: 'Virtual Interview',
      }
    );
  }

  // Buat string kalender format standar iCalendar (RFC 5545)
  const icsContent = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HRTech Industrial//Interview & Consultation Calendar//ID',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:HRTech Interview & Konseling',
    'X-WR-TIMEZONE:Asia/Jakarta',
  ];

  events.forEach((ev) => {
    icsContent.push(
      'BEGIN:VEVENT',
      `UID:${ev.uid}`,
      `DTSTAMP:${formatICSDate(new Date())}`,
      `DTSTART:${formatICSDate(ev.start)}`,
      `DTEND:${formatICSDate(ev.end)}`,
      `SUMMARY:${escapeICS(ev.summary)}`,
      `DESCRIPTION:${escapeICS(ev.description)}`,
      ev.location ? `LOCATION:${escapeICS(ev.location)}` : '',
      'STATUS:CONFIRMED',
      'END:VEVENT'
    );
  });

  icsContent.push('END:VCALENDAR');

  const fileBody = icsContent.filter(Boolean).join('\r\n');

  return new NextResponse(fileBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="hrtech-interviews.ics"',
      'Cache-Control': 'no-cache, no-store, must-revalidate',
    },
  });
}
