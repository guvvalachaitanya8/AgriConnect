import { WebSocketServer, type WebSocket } from 'ws';
import type { Server } from 'http';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

interface ClientRecord {
  ws: WebSocket;
  userId: string;
}

const clientsByUser = new Map<string, Set<WebSocket>>();

export function attachWebSocketServer(httpServer: Server): void {
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    let record: ClientRecord | null = null;

    const timeout = setTimeout(() => {
      if (!record) {
        ws.close(4001, 'Authentication timeout');
      }
    }, 10_000);

    ws.on('message', async (raw) => {
      try {
        const payload = JSON.parse(String(raw));
        if (payload?.type === 'auth' && typeof payload.token === 'string') {
          const decoded = await adminAuth.verifyIdToken(payload.token);
          const [appUser] = await db
            .select({ id: users.id, isSuspended: users.isSuspended })
            .from(users)
            .where(eq(users.uid, decoded.uid))
            .limit(1);
          if (!appUser || appUser.isSuspended) {
            ws.close(4003, 'Unauthorized');
            return;
          }
          clearTimeout(timeout);
          record = { ws, userId: appUser.id };
          if (!clientsByUser.has(appUser.id)) {
            clientsByUser.set(appUser.id, new Set());
          }
          clientsByUser.get(appUser.id)!.add(ws);
          ws.send(JSON.stringify({ type: 'authenticated' }));
        }
      } catch {
        ws.close(4002, 'Invalid message');
      }
    });

    ws.on('close', () => {
      clearTimeout(timeout);
      if (record) {
        const set = clientsByUser.get(record.userId);
        if (set) {
          set.delete(ws);
          if (set.size === 0) {
            clientsByUser.delete(record.userId);
          }
        }
      }
    });
  });
}

export function pushNotificationToUser(userId: string, payload: Record<string, unknown>): void {
  const sockets = clientsByUser.get(userId);
  if (!sockets || sockets.size === 0) return;
  const serialized = JSON.stringify({ type: 'notification', data: payload });
  for (const ws of sockets) {
    if (ws.readyState === 1) {
      ws.send(serialized);
    }
  }
}
