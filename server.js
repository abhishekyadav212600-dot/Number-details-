import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Load API configuration from environment variables
const API_URL = process.env.OSINT_API_URL;
const API_KEY = process.env.OSINT_API_KEY;

app.disable('x-powered-by');

// Basic security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/api/search', async (req, res) => {
  const query = typeof req.query.query === 'string' ? req.query.query.trim() : '';

  if (!/^[0-9]{10}$/.test(query)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid phone number. Please enter 10 digits.',
    });
  }

  if (!API_URL || !API_KEY) {
    return res.status(503).json({
      status: 'error',
      message: 'Lookup API is not configured. Set OSINT_API_URL and OSINT_API_KEY environment variables on the server.',
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const targetUrl = new URL(API_URL);
    if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') {
      throw new Error('Invalid API URL protocol');
    }
    targetUrl.searchParams.set('key', API_KEY);
    targetUrl.searchParams.set('type', 'number');
    targetUrl.searchParams.set('num', query);

    const response = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return res.status(502).json({
        status: 'error',
        message: `API Error: HTTP ${response.status}`,
      });
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      const text = await response.text();
      try {
        return res.json(JSON.parse(text));
      } catch {
        return res.status(502).json({
          status: 'error',
          message: 'Upstream API returned an unexpected non-JSON response.',
        });
      }
    }

    const data = await response.json();
    return res.json(data);
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === 'AbortError';
    const message = isTimeout
      ? 'Request timed out after 15 seconds. Please try again.'
      : error instanceof Error
        ? error.message
        : String(error);
    return res.status(502).json({
      status: 'error',
      message: `Connection Failed: ${message}`,
    });
  } finally {
    clearTimeout(timeout);
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Abhishek Yadav Number Lookup server running at http://${HOST}:${PORT}`);
});
