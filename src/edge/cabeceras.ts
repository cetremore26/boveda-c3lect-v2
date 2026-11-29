// Cabeceras de seguridad de las páginas HTML.
//
// public/_headers las aplica a los archivos estáticos, pero Cloudflare no
// garantiza aplicarlas a las respuestas que pasan por una Pages Function
// (el middleware reescribe todo el HTML). Por eso el middleware las vuelve a
// poner desde aquí. cabeceras.test.ts comprueba que este objeto y el bloque
// "/*" de public/_headers digan exactamente lo mismo: si cambias uno, cambia
// el otro.
export const CABECERAS_SEGURIDAD: Readonly<Record<string, string>> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' https://connect.facebook.net; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://www.facebook.com; connect-src 'self' https://api.c3lect.com https://c3lect-api.onrender.com https://afefampklagfcvtxtqxv.supabase.co https://www.facebook.com https://connect.facebook.net; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none';",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};
