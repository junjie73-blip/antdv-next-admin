/**
 * WebSocket 实时通道（/_ws）
 *
 * 用 ws 库接管 HTTP upgrade，协议与旧版一致；连接表复用 utils/realtime/hub 单例。
 * 前端契约见 contracts/realtime.ts。
 */

import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

import { WebSocketServer } from 'ws';

import {
  DEFAULT_REALTIME_CHANNEL,
  REALTIME_CHANNELS,
  realtimeCommandSchema,
} from './contracts/realtime';
import {
  getWsHub,
  makeRealtimeEvent,
  type PeerLike,
} from './utils/realtime/hub';

const INITIAL_CHANNELS = [
  DEFAULT_REALTIME_CHANNEL,
  REALTIME_CHANNELS.SYSTEM,
] as const;

/** 把 ws.WebSocket 适配成 hub 需要的 PeerLike（保留原始引用，send 在原型上） */
function asPeer(ws: import('ws').WebSocket, traceId?: string): PeerLike & {
  context?: { traceId?: string };
} {
  const peer = {
    id: randomUUID(),
    send(data: unknown) {
      if (ws.readyState === ws.OPEN) ws.send(String(data));
    },
    context: { traceId },
  };
  return peer as PeerLike & { context?: { traceId?: string } };
}

/** 只需要 on('upgrade') 的最小接口，兼容 @hono/node-server 的 ServerType */
export function attachWebSocket(server: {
  on(event: 'upgrade', listener: (req: IncomingMessage, socket: Duplex, head: Buffer) => void): unknown;
}): void {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    if (url.pathname !== '/_ws') {
      socket.destroy();
      return;
    }
    const traceId = url.searchParams.get('traceId') ?? undefined;
    wss.handleUpgrade(req, socket, head, (ws) => {
      // traceId 挂到 ws 实例上，避免给 connection 事件塞非标准第三参
      (ws as import('ws').WebSocket & { __traceId?: string }).__traceId = traceId;
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws: import('ws').WebSocket) => {
    const traceId = (ws as import('ws').WebSocket & { __traceId?: string }).__traceId;
    const hub = getWsHub();
    const peer = asPeer(ws, traceId);
    const info = hub.add(peer, INITIAL_CHANNELS);

    peer.send(
      makeRealtimeEvent(
        'connected',
        { client: info },
        REALTIME_CHANNELS.SYSTEM,
        traceId,
      ),
    );
    hub.broadcast(
      makeRealtimeEvent(
        'client-joined',
        { id: peer.id, total: hub.size },
        REALTIME_CHANNELS.SYSTEM,
      ),
      REALTIME_CHANNELS.SYSTEM,
    );

    ws.on('message', (raw: import('ws').RawData) => {
      let parsedData: unknown;
      try {
        parsedData = JSON.parse(raw.toString());
      } catch {
        parsedData = raw.toString();
      }
      const parsed = realtimeCommandSchema.safeParse(parsedData);
      if (!parsed.success) {
        peer.send(
          makeRealtimeEvent(
            'error',
            { message: '无法识别的 WebSocket 命令' },
            REALTIME_CHANNELS.SYSTEM,
            traceId,
          ),
        );
        return;
      }
      const command = parsed.data;
      switch (command.type) {
        case 'subscribe': {
          const changed = hub.join(peer.id, command.channel);
          peer.send(
            makeRealtimeEvent(
              'subscribed',
              { channel: command.channel, changed },
              REALTIME_CHANNELS.SYSTEM,
              traceId,
            ),
          );
          break;
        }
        case 'unsubscribe': {
          const changed = hub.leave(peer.id, command.channel);
          peer.send(
            makeRealtimeEvent(
              'unsubscribed',
              { channel: command.channel, changed },
              REALTIME_CHANNELS.SYSTEM,
              traceId,
            ),
          );
          break;
        }
        case 'ping':
          peer.send(
            makeRealtimeEvent(
              'pong',
              { at: Date.now() },
              REALTIME_CHANNELS.SYSTEM,
              traceId,
            ),
          );
          break;
        case 'broadcast': {
          const channel = command.channel ?? DEFAULT_REALTIME_CHANNEL;
          const result = hub.broadcast(
            makeRealtimeEvent(
              command.event.type,
              command.event.payload ?? {},
              channel,
              traceId,
            ),
            channel,
          );
          peer.send(
            makeRealtimeEvent(
              'broadcast-result',
              { delivered: result.delivered, channel },
              REALTIME_CHANNELS.SYSTEM,
              traceId,
            ),
          );
          break;
        }
      }
    });

    ws.on('close', () => {
      hub.remove(peer.id);
      hub.broadcast(
        makeRealtimeEvent(
          'client-left',
          { id: peer.id, total: hub.size },
          REALTIME_CHANNELS.SYSTEM,
        ),
        REALTIME_CHANNELS.SYSTEM,
      );
    });
  });
}
