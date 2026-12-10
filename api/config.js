// Configuración compartida de la app (índices, activos, valoraciones, deuda...).
// Guarda un único JSON en Upstash Redis (integración de Vercel Storage).
// GET  /api/config            -> devuelve la configuración (lectura pública, como la propia app)
// POST /api/config            -> guarda la configuración; exige cabecera x-admin-pin == ADMIN_PIN
// POST /api/config?check=1    -> solo comprueba el PIN

const KEY = 'rnt_config';

function redisCfg() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

async function redis(cfg, command) {
  const r = await fetch(cfg.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error(`Redis ${r.status}`);
  return (await r.json()).result;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = redisCfg();
  if (!cfg) return res.status(503).json({ error: 'Base de datos no configurada (Vercel Storage → Upstash Redis)' });

  try {
    if (req.method === 'GET') {
      const raw = await redis(cfg, ['GET', KEY]);
      return res.status(200).json(raw ? JSON.parse(raw) : { ts: 0, data: {} });
    }

    if (req.method === 'POST') {
      const pin = process.env.ADMIN_PIN;
      if (!pin) return res.status(503).json({ error: 'Falta la variable ADMIN_PIN en Vercel' });
      if (req.headers['x-admin-pin'] !== pin) return res.status(401).json({ error: 'PIN incorrecto' });
      if (req.query && req.query.check) return res.status(200).json({ ok: true });

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!body || typeof body.data !== 'object' || body.data === null) {
        return res.status(400).json({ error: 'Formato inválido' });
      }
      const payload = { ts: Date.now(), data: body.data };
      const text = JSON.stringify(payload);
      if (text.length > 900000) return res.status(413).json({ error: 'Configuración demasiado grande' });
      await redis(cfg, ['SET', KEY, text]);
      return res.status(200).json({ ok: true, ts: payload.ts });
    }

    return res.status(405).json({ error: 'Método no permitido' });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
