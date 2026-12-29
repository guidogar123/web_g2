/**
 * IP del visitante. Cloudflare fija cf-connecting-ip y el cliente no puede
 * falsearla; el primer valor de x-forwarded-for sí es falsificable.
 */
export function getClientIp(headers: Headers): string {
  return (
    headers.get('cf-connecting-ip') ??
    headers.get('x-forwarded-for')?.split(',')[0].trim() ??
    '127.0.0.1'
  );
}
