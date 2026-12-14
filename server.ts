import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.set('trust proxy', true);
app.use(express.json({ limit: '256kb' }));

function getMpesaConfig() {
  const env = process.env.MPESA_ENV === 'production' ? 'production' : 'sandbox';
  const consumerKey = (process.env.MPESA_CONSUMER_KEY || '').trim();
  const consumerSecret = (process.env.MPESA_CONSUMER_SECRET || '').trim();
  const shortcode = (process.env.MPESA_SHORTCODE || '').trim();
  const passkey = (process.env.MPESA_PASSKEY || '').trim();
  const callbackUrl =
    (process.env.MPESA_CALLBACK_URL || '').trim() ||
    (process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, '')}/api/mpesa/callback` : '');

  const configured = Boolean(
    consumerKey && consumerSecret && shortcode && passkey && callbackUrl
  );

  const baseUrl =
    env === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';

  return {
    env,
    baseUrl,
    consumerKey,
    consumerSecret,
    shortcode,
    passkey,
    callbackUrl,
    configured,
  };
}

function formatKenyanMsisdn(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^254(7|1)\d{8}$/.test(digits)) return digits;
  if (/^0(7|1)\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^(7|1)\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

function getTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    now.getFullYear().toString() +
    pad(now.getMonth() + 1) +
    pad(now.getDate()) +
    pad(now.getHours()) +
    pad(now.getMinutes()) +
    pad(now.getSeconds())
  );
}

async function fetchDarajaToken(
  baseUrl: string,
  consumerKey: string,
  consumerSecret: string
): Promise<string> {
  const auth = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
  const res = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${auth}` },
  });
  if (!res.ok) {
    throw new Error('Failed to authenticate with Safaricom Daraja API.');
  }
  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Daraja access token missing.');
  }
  return data.access_token;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'CAF HUB CENTRE' });
});

app.get('/api/mpesa/config-status', (_req, res) => {
  const cfg = getMpesaConfig();
  res.json({
    configured: cfg.configured,
    env: cfg.env,
  });
});

app.post('/api/mpesa/stkpush', async (req, res) => {
  const cfg = getMpesaConfig();
  if (!cfg.configured) {
    res.status(503).json({
      error:
        'Safaricom Daraja credentials are not configured yet. Set MPESA_CONSUMER_KEY, MPESA_CONSUMER_SECRET, MPESA_SHORTCODE, MPESA_PASSKEY, and MPESA_CALLBACK_URL on the server.',
    });
    return;
  }

  const { phone, amount, orderCode } = req.body as {
    phone?: string;
    amount?: number;
    orderCode?: string;
  };

  if (typeof phone !== 'string' || typeof amount !== 'number' || typeof orderCode !== 'string') {
    res.status(400).json({ error: 'Invalid M-Pesa STK Push request payload.' });
    return;
  }

  const msisdn = formatKenyanMsisdn(phone);
  if (!msisdn) {
    res.status(400).json({
      error: 'Please enter a valid Kenyan Safaricom number (e.g., 07XX XXX XXX or 2547XX XXX XXX).',
    });
    return;
  }

  const cleanAmount = Math.round(amount);
  if (cleanAmount < 1 || cleanAmount > 500000) {
    res.status(400).json({ error: 'Amount must be between KES 1 and KES 500,000 per transaction.' });
    return;
  }

  try {
    const token = await fetchDarajaToken(cfg.baseUrl, cfg.consumerKey, cfg.consumerSecret);
    const timestamp = getTimestamp();
    const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

    const stkPayload = {
      BusinessShortCode: cfg.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: 'CustomerPayBillOnline',
      Amount: cleanAmount,
      PartyA: msisdn,
      PartyB: cfg.shortcode,
      PhoneNumber: msisdn,
      CallBackURL: cfg.callbackUrl,
      AccountReference: orderCode.slice(0, 12),
      TransactionDesc: `CAF HUB CENTRE ${orderCode.slice(0, 12)}`,
    };

    const stkRes = await fetch(`${cfg.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(stkPayload),
    });

    const stkData = (await stkRes.json()) as {
      ResponseCode?: string;
      CheckoutRequestID?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!stkRes.ok || stkData.ResponseCode !== '0') {
      res.status(400).json({
        error: stkData.errorMessage || 'Safaricom Daraja rejected the STK Push request.',
      });
      return;
    }

    res.json({
      CheckoutRequestID: stkData.CheckoutRequestID,
      CustomerMessage: stkData.CustomerMessage,
    });
  } catch (error) {
    console.error('M-Pesa STK Push error:', error);
    res.status(500).json({ error: 'Unable to reach Safaricom Daraja API right now.' });
  }
});

app.post('/api/mpesa/query', async (req, res) => {
  const cfg = getMpesaConfig();
  if (!cfg.configured) {
    res.status(503).json({ error: 'Safaricom Daraja is not configured.' });
    return;
  }

  const { checkoutRequestId } = req.body as { checkoutRequestId?: string };
  if (typeof checkoutRequestId !== 'string' || checkoutRequestId.trim().length < 5) {
    res.status(400).json({ error: 'Missing CheckoutRequestID.' });
    return;
  }

  try {
    const token = await fetchDarajaToken(cfg.baseUrl, cfg.consumerKey, cfg.consumerSecret);
    const timestamp = getTimestamp();
    const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

    const queryRes = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: cfg.shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId.trim(),
      }),
    });

    const queryData = await queryRes.json();
    res.json(queryData);
  } catch (error) {
    console.error('M-Pesa query error:', error);
    res.status(500).json({ error: 'Failed to query M-Pesa transaction status.' });
  }
});

app.post('/api/mpesa/callback', (req, res) => {
  console.log('Received M-Pesa Daraja callback:', JSON.stringify(req.body?.Body?.stkCallback?.ResultCode ?? 'ok'));
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CAF HUB CENTRE server listening on http://localhost:${PORT}`);
  });
}

void startServer();
