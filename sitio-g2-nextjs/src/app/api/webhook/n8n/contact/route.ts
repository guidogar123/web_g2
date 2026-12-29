import { headers } from 'next/headers';
import { ContactSchema } from '@/lib/schemas';
import { checkRateLimit } from '@/lib/rate-limit';
import { sendLeadEmail } from '@/lib/contact-email';
import { getClientIp } from '@/lib/client-ip';

export async function POST(request: Request) {
  try {
    // Extract client IP for rate limiting (per FORM-06)
    // headers() is async in Next.js 16 — must await
    const headersList = await headers();
    const ip = getClientIp(headersList);

    // Rate limit: 3 requests per IP per 5 minutes (per FORM-06)
    const rateLimit = checkRateLimit(ip);
    if (!rateLimit.allowed) {
      return Response.json(
        { error: 'Demasiados intentos. Intenta de nuevo en unos minutos.' },
        {
          status: 429,
          headers: { 'Retry-After': rateLimit.retryAfter?.toString() ?? '300' },
        },
      );
    }

    // Parse and validate request body (per FORM-03 server-side validation)
    const body = await request.json();
    const validation = ContactSchema.safeParse(body);
    if (!validation.success) {
      return Response.json(
        { error: validation.error.issues[0]?.message ?? 'Datos inválidos' },
        { status: 400 },
      );
    }

    const { nombre, email, empresa, mensaje } = validation.data;
    await sendLeadEmail({
      subject: `Contacto web G2: ${nombre}`,
      replyTo: email,
      fields: { Nombre: nombre, Correo: email, Empresa: empresa, Mensaje: `\n${mensaje}` },
    });

    // Audit log — no PII stored (per FORM-06)
    const emailDomain = validation.data.email.split('@')[1] ?? 'unknown';
    console.log('[form]', {
      type: 'contact',
      timestamp: new Date().toISOString(),
      ip_domain: ip,
      email_domain: emailDomain,
      success: true,
    });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    // Error de timeout (AbortError) o de red
    const message =
      error instanceof DOMException && error.name === 'AbortError'
        ? 'El servidor tardó demasiado en responder. Intenta de nuevo.'
        : 'Error de servidor.';
    console.error('[form] error:', error);
    return Response.json({ error: message }, { status: 500 });
  }
}
