// Proxy de Moralis: la clave vive en la variable de entorno MORALIS_KEY (Vercel), nunca en el navegador.
// GET /api/moralis?type=transfers&address=0x...[&cursor=...]
// GET /api/moralis?type=tokens&address=0x...
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.MORALIS_KEY;
  if (!key) return res.status(503).json({ error: 'Falta la variable MORALIS_KEY en Vercel' });
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método no permitido' });

  const { type, address, cursor } = req.query || {};
  if (!/^0x[0-9a-fA-F]{40}$/.test(address || '')) return res.status(400).json({ error: 'Dirección inválida' });

  let url;
  if (type === 'transfers') {
    url = `https://deep-index.moralis.io/api/v2.2/${address}/erc20/transfers?chain=polygon&limit=100`;
    if (cursor) url += '&cursor=' + encodeURIComponent(String(cursor));
  } else if (type === 'tokens') {
    url = `https://deep-index.moralis.io/api/v2.2/${address}/erc20?chain=polygon`;
  } else {
    return res.status(400).json({ error: 'Tipo inválido' });
  }

  try {
    const r = await fetch(url, { headers: { 'X-API-Key': key, accept: 'application/json' } });
    const text = await r.text();
    res.status(r.status).setHeader('Content-Type', 'application/json');
    return res.send(text);
  } catch (e) {
    return res.status(502).json({ error: String(e.message || e) });
  }
};
