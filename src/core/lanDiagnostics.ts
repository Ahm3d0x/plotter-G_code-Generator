export type LnaPermissionState = 'granted' | 'prompt' | 'denied' | 'unsupported';

export interface LanEnvironmentInfo {
  inIframe: boolean;
  protocol: string;
  isLocalhost: boolean;
  isSecureContext: boolean;
  isChrome: boolean;
  isIOS: boolean;
  pageUrl: string;
}

export function detectLanEnvironment(): LanEnvironmentInfo {
  if (typeof window === 'undefined') {
    return {
      inIframe: false,
      protocol: 'https:',
      isLocalhost: false,
      isSecureContext: true,
      isChrome: true,
      isIOS: false,
      pageUrl: '',
    };
  }
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isChrome =
    (/Chrome|CriOS/i.test(ua) && !/OPR|SamsungBrowser|EdgA/i.test(ua)) ||
    /Edg\//i.test(ua);
  const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

  return {
    inIframe,
    protocol: window.location.protocol,
    isLocalhost,
    isSecureContext: Boolean(window.isSecureContext),
    isChrome,
    isIOS,
    pageUrl: window.location.href,
  };
}

export async function queryLocalNetworkPermission(): Promise<LnaPermissionState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'unsupported';
  }
  try {
    const res = await navigator.permissions.query({
      name: 'local-network-access' as PermissionName,
    });
    if (res.state === 'granted' || res.state === 'prompt' || res.state === 'denied') {
      return res.state;
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function explainConnectionFailure(
  env: LanEnvironmentInfo,
  lnaPerm: LnaPermissionState,
  closeCode: number | null,
  host: string
): string {
  if (env.inIframe) {
    return 'السبب الأرجح: البرنامج مفتوح داخل نافذة معاينة (iframe)، فالمتصفح بيحجب الاتصال بالواي فاي المحلي. افتح التطبيق في تاب مستقل مباشر، وبعدين جرّب تتصل تاني.';
  }
  if (lnaPerm === 'denied') {
    return 'المتصفح رافض إذن الوصول للشبكة المحلية (Local Network Access). اضغط على أيقونة القفل/الإعدادات جنب الرابط ← فعّل «الشبكة المحلية» أو «Local network» ← أعد تحميل الصفحة.';
  }
  if (env.protocol === 'http:' && !env.isLocalhost) {
    return 'الصفحة مفتوحة على HTTP غير مشفر، فمتصفح Chrome بيمنع إذن الشبكة المحلية تلقائياً. افتحها على HTTPS أو استخدم الجسر المحلي.';
  }
  if (env.isIOS) {
    return 'متصفح iOS/Safari غالباً بيمنع الاتصال المباشر من HTTPS إلى عنوان ws:// محلي. استخدم وضع «جسر محلي (Bridge)» على جهاز في نفس الشبكة.';
  }
  if (!env.isChrome) {
    return 'المتصفح الحالي مش Chrome، وأغلب المتصفحات التانية بتمنع الاتصال المباشر من HTTPS لـ ws:// محلي كـ Mixed Content. افتح البرنامج في Google Chrome أو استخدم وضع «جسر محلي (Bridge)».';
  }
  if (closeCode === 1006 || closeCode === null) {
    return `تعذر فتح قناة WebSocket مع ${host}:3030. الأسباب المحتملة: إذن الشبكة المحلية غير مفعّل في Chrome، أو البورت 3030 مغلق/مختلف على الطابعة، أو الطابعة مش نسخة Centauri Carbon الأصلية (النسخة 2 بتستخدم MQTT). جرّب زر «اختبار الوصول» تحت أو وضع «جسر محلي».`;
  }
  return `تم رفض أو إغلاق الاتصال مع ${host}:3030 (كود الإغلاق: ${closeCode}).`;
}

/**
 * Generates a zero-dependency Node.js LAN bridge script that proxies
 * /ws -> ws://<printerIp>:3030/websocket and /upload -> http://<printerIp>:3030/uploadFile/upload
 * with full CORS headers so ANY browser (including mobile Safari/Firefox) can connect reliably.
 */
export function generateLocalBridgeScript(printerIp: string): string {
  const safeIp = printerIp.trim() || '192.168.1.3';
  return `// Elegoo Centauri Carbon LAN Bridge (zero dependencies, built-in Node.js modules)
// Usage: node centauri-bridge.mjs [printer_ip] [listen_port]
import http from 'node:http';
import net from 'node:net';

const PRINTER_IP = process.argv[2] || '${safeIp}';
const PRINTER_PORT = 3030;
const LISTEN_PORT = Number(process.argv[3] || 8080);

const setCors = (res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
};

const server = http.createServer((req, res) => {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, printer: \`\${PRINTER_IP}:\${PRINTER_PORT}\` }));
    return;
  }

  if (req.url?.startsWith('/upload') && req.method === 'POST') {
    const proxyReq = http.request(
      {
        hostname: PRINTER_IP,
        port: PRINTER_PORT,
        path: '/uploadFile/upload',
        method: 'POST',
        headers: { ...req.headers, host: \`\${PRINTER_IP}:\${PRINTER_PORT}\` },
      },
      (proxyRes) => {
        setCors(res);
        res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on('error', (err) => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    req.pipe(proxyReq);
    return;
  }

  if (req.url?.startsWith('/video') && req.method === 'GET') {
    const camReq = http.request(
      {
        hostname: PRINTER_IP,
        port: 3031,
        path: '/video',
        method: 'GET',
        headers: { host: \`\${PRINTER_IP}:3031\` },
      },
      (camRes) => {
        setCors(res);
        res.writeHead(camRes.statusCode || 502, {
          ...camRes.headers,
          'Access-Control-Allow-Origin': '*',
        });
        camRes.pipe(res);
      }
    );
    camReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err.message }));
      }
    });
    req.on('close', () => camReq.destroy());
    camReq.end();
    return;
  }

  res.writeHead(404);
  res.end('Centauri Carbon Bridge running. Use /ws, /upload, /video, or /health');
});

server.on('upgrade', (req, clientSocket, head) => {
  if (!req.url?.startsWith('/ws')) {
    clientSocket.destroy();
    return;
  }
  const upstream = net.connect(PRINTER_PORT, PRINTER_IP, () => {
    const headers = [
      'GET /websocket HTTP/1.1',
      \`Host: \${PRINTER_IP}:\${PRINTER_PORT}\`,
      'Upgrade: websocket',
      'Connection: Upgrade',
      \`Sec-WebSocket-Key: \${req.headers['sec-websocket-key']}\`,
      \`Sec-WebSocket-Version: \${req.headers['sec-websocket-version'] || '13'}\`,
      '',
      '',
    ].join('\\r\\n');
    upstream.write(headers);
    if (head && head.length) upstream.write(head);
    upstream.pipe(clientSocket);
    clientSocket.pipe(upstream);
  });
  upstream.on('error', () => clientSocket.destroy());
  clientSocket.on('error', () => upstream.destroy());
});

server.listen(LISTEN_PORT, '0.0.0.0', () => {
  console.log(\`Bridge ready: http://0.0.0.0:\${LISTEN_PORT} -> \${PRINTER_IP}:\${PRINTER_PORT}\`);
});
`;
}
