import { z } from 'zod';

/**
 * Validamos las variables de entorno al arrancar: si falta algo crítico,
 * el proceso falla de inmediato con un mensaje claro en vez de romperse
 * más tarde en medio de un request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string({ error: 'es obligatoria' }).min(1, 'es obligatoria'),
  // Base de datos a usar dentro del clúster. Si se define, manda sobre la que diga
  // MONGODB_URI. En producción los datos están en `test` (la cadena original no
  // nombraba ninguna y MongoDB usa `test` por defecto).
  MONGODB_DB_NAME: z.preprocess((v) => (v === '' ? undefined : v), z.string().regex(/^[\w-]+$/, 'nombre de base inválido').optional()),
  JWT_SECRET: z.string({ error: 'es obligatoria' }).min(32, 'debe tener al menos 32 caracteres'),
  // Duración de la sesión del editor (JWT y cookie usan el mismo valor).
  SESSION_TTL_HOURS: z.coerce.number().positive().default(8),
  // Intentos de login permitidos por IP cada 15 minutos.
  LOGIN_RATE_LIMIT: z.coerce.number().int().positive().default(10),
  // Postulaciones por IP, por hora.
  APPLICATION_RATE_LIMIT: z.coerce.number().int().positive().default(5),
  // Mensajes del formulario de contacto por IP, por hora.
  CONTACT_RATE_LIMIT: z.coerce.number().int().positive().default(5),
  // Escribamos entonces: segundos entre versos de una misma conexión, y versos por red (IP) cada 10 minutos.
  VERSE_INTERVAL_SECONDS: z.coerce.number().int().positive().default(20),
  VERSE_NETWORK_LIMIT: z.coerce.number().int().positive().default(30),
  // Videos en lengua de señas: segundos entre envíos de una conexión, envíos por red cada 10 minutos,
  // peso máximo de cada video (Vercel admite hasta 4,5 MB por petición), videos esperando revisión
  // y espacio total en la base (el plan gratuito de Atlas tiene 512 MB).
  VIDEO_INTERVAL_SECONDS: z.coerce.number().int().positive().default(60),
  VIDEO_NETWORK_LIMIT: z.coerce.number().int().positive().default(15),
  VIDEO_MAX_BYTES: z.coerce.number().int().positive().max(4_000_000).default(3 * 1024 * 1024),
  VIDEO_MAX_PENDING: z.coerce.number().int().positive().default(60),
  VIDEO_TOTAL_MB: z.coerce.number().int().positive().default(200),
  // Envío por correo de los mensajes de contacto (Resend). Sin estas dos variables,
  // los mensajes igual se guardan y se leen en el panel → Mensajes.
  RESEND_API_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().optional()),
  CONTACT_TO_EMAIL: z.preprocess((v) => (v === '' ? undefined : v), z.email('tiene que ser un correo válido').optional()),
  // Remitente. Con la cuenta gratuita de Resend sin dominio propio, onboarding@resend.dev
  // solo puede enviar al correo con el que se creó la cuenta.
  CONTACT_FROM_EMAIL: z.string().default('Relatos al margen <onboarding@resend.dev>'),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  // Proxies de confianza delante de la API: define de dónde sale req.ip (límite de
  // intentos de login). Con 1 (Vercel), es la IP que registra el borde de Vercel.
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  // Un error (no process.exit): en Vercel la función responde 500 y el detalle
  // queda en los logs; en local, el proceso termina igual con este mensaje.
  throw new Error(`Variables de entorno inválidas: ${parsed.error.issues.map((i) => i.path.join('.')).join(', ')}`);
}

export const env = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
};
