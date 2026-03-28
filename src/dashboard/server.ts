/**
 * Dashboard HTTP + WebSocket Server
 * Serves the React dashboard and provides a real-time event stream.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

import { WebSocketServer, WebSocket } from 'ws';

import { RegisteredGroup } from '../types.js';
import { logger } from '../logger.js';
import { dashboardBus, DashboardEvent } from './events.js';

export interface DashboardDeps {
  getRegisteredGroups: () => Record<string, RegisteredGroup>;
  getGroupQueueState: () => Array<{
    groupJid: string;
    active: boolean;
    idleWaiting: boolean;
    containerName: string | null;
    pendingMessages: boolean;
    pendingTasks: number;
  }>;
  enqueuePrompt: (chatJid: string, text: string) => void;
  cancelContainer: (chatJid: string) => boolean;
}

// Content-Type map for static file serving
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

function jsonResponse(
  res: http.ServerResponse,
  status: number,
  data: unknown,
): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function checkAuth(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  authToken: string | null,
): boolean {
  if (!authToken) return true;
  const header = req.headers.authorization;
  if (header === `Bearer ${authToken}`) return true;
  jsonResponse(res, 401, { error: 'Unauthorized' });
  return false;
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

/** Merge registered groups with live queue state for the API response. */
function mergeGroupsWithState(deps: DashboardDeps) {
  const groups = deps.getRegisteredGroups();
  const queueState = deps.getGroupQueueState();
  const stateMap = new Map(queueState.map((s) => [s.groupJid, s]));

  return Object.entries(groups).map(([jid, group]) => {
    const state = stateMap.get(jid);
    return {
      jid,
      name: group.name,
      folder: group.folder,
      isMain: group.isMain ?? false,
      active: state?.active ?? false,
      idleWaiting: state?.idleWaiting ?? false,
      containerName: state?.containerName ?? null,
      pendingMessages: state?.pendingMessages ?? false,
      pendingTasks: state?.pendingTasks ?? 0,
    };
  });
}

export function startDashboardServer(
  port: number,
  authToken: string | null,
  deps: DashboardDeps,
): http.Server {
  const distDir = path.resolve(import.meta.dirname, '../../dashboard/dist');

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);

    // CORS for development
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization',
    );
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    // API routes
    if (url.pathname === '/api/groups' && req.method === 'GET') {
      if (!checkAuth(req, res, authToken)) return;
      jsonResponse(res, 200, mergeGroupsWithState(deps));
      return;
    }

    if (url.pathname === '/api/status' && req.method === 'GET') {
      if (!checkAuth(req, res, authToken)) return;
      const queueState = deps.getGroupQueueState();
      jsonResponse(res, 200, {
        activeContainers: queueState.filter((s) => s.active).length,
        totalGroups: Object.keys(deps.getRegisteredGroups()).length,
      });
      return;
    }

    if (url.pathname === '/api/prompt' && req.method === 'POST') {
      if (!checkAuth(req, res, authToken)) return;
      try {
        const raw = await readBody(req);
        const body = JSON.parse(raw);
        if (!body.chatJid || !body.text) {
          jsonResponse(res, 400, { error: 'chatJid and text required' });
          return;
        }
        deps.enqueuePrompt(body.chatJid, body.text);
        jsonResponse(res, 200, { ok: true });
      } catch (err) {
        logger.error({ err }, 'Dashboard prompt parse error');
        jsonResponse(res, 400, { error: 'Invalid JSON' });
      }
      return;
    }

    if (url.pathname === '/api/cancel' && req.method === 'POST') {
      if (!checkAuth(req, res, authToken)) return;
      try {
        const raw = await readBody(req);
        const body = JSON.parse(raw);
        if (!body.chatJid) {
          jsonResponse(res, 400, { error: 'chatJid required' });
          return;
        }
        const killed = deps.cancelContainer(body.chatJid);
        jsonResponse(res, 200, { ok: true, killed });
      } catch (err) {
        logger.error({ err }, 'Dashboard cancel parse error');
        jsonResponse(res, 400, { error: 'Invalid JSON' });
      }
      return;
    }

    // Static file serving (SPA fallback)
    if (!fs.existsSync(distDir)) {
      jsonResponse(res, 503, {
        error: 'Dashboard not built. Run: npm run build:dashboard',
      });
      return;
    }

    let filePath = path.join(
      distDir,
      url.pathname === '/' ? 'index.html' : url.pathname,
    );
    if (!fs.existsSync(filePath)) {
      filePath = path.join(distDir, 'index.html'); // SPA fallback
    }

    const ext = path.extname(filePath);
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });

  // WebSocket server
  const wss = new WebSocketServer({ noServer: true });

  interface ClientState {
    groupFilter: string | null;
  }
  const clients = new Map<WebSocket, ClientState>();

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', `http://${req.headers.host}`);

    // Auth via query param (browser WS API doesn't support custom headers)
    if (authToken) {
      const token = url.searchParams.get('token');
      if (token !== authToken) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    clients.set(ws, { groupFilter: null });

    // Send initial snapshot
    ws.send(
      JSON.stringify({
        kind: 'snapshot',
        groups: mergeGroupsWithState(deps),
      }),
    );

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        const state = clients.get(ws);
        if (!state) return;

        if (msg.type === 'subscribe') {
          state.groupFilter = msg.group || null;
        } else if (msg.type === 'unsubscribe') {
          state.groupFilter = null;
        }
      } catch {
        // Ignore malformed client messages
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
    });
  });

  // Fan out dashboard events to all connected WebSocket clients
  const onEvent = (event: DashboardEvent) => {
    const payload = JSON.stringify({ kind: 'event', ...event });
    for (const [ws, state] of clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (state.groupFilter && state.groupFilter !== event.group) continue;
      ws.send(payload);
    }
  };
  dashboardBus.on('event', onEvent);

  server.on('close', () => {
    dashboardBus.off('event', onEvent);
    wss.close();
  });

  server.listen(port, '0.0.0.0', () => {
    logger.info({ port }, 'Dashboard server listening');
  });

  return server;
}
