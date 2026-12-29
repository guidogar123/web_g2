import { fetchWithTimeout } from '@/lib/utils';

const RESEND_TIMEOUT_MS = 10_000;

/**
 * Envía a nuestro buzón los datos de un formulario del sitio (Resend).
 * Solo servidor. Lanza un error si falta la clave o Resend rechaza el envío,
 * para que el visitante nunca vea "enviado" si el mensaje se perdió.
 */
export async function sendLeadEmail(lead: {
  subject: string;
  replyTo: string;
  fields: Record<string, string>;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('RESEND_API_KEY no configurada');

  const response = await fetchWithTimeout(
    'https://api.resend.com/emails',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || 'Web G2 Intelligence <web@g2intelligence.co>',
        to: process.env.CONTACT_TO_EMAIL || 'hola@g2intelligence.co',
        reply_to: lead.replyTo,
        subject: lead.subject.replace(/\s+/g, ' ').trim(),
        text: Object.entries(lead.fields)
          .map(([label, value]) => `${label}: ${value || '—'}`)
          .join('\n'),
      }),
    },
    RESEND_TIMEOUT_MS,
  );

  if (!response.ok) throw new Error(`Resend respondió ${response.status}`);
}
