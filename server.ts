import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { OnsenRoomState } from './server/roomState.ts';
import { EMOTE_PRESETS, type ClientMessage, type ServerMessage } from './src/shared/protocol.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const server = http.createServer(app);
const room = new OnsenRoomState();

interface ClientSocket extends WebSocket {
  playerId?: string;
  isAlive?: boolean;
}

const wss = new WebSocketServer({ server, path: '/ws' });

function sendJson(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcast(msg: ServerMessage, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  for (const client of wss.clients) {
    const c = client as ClientSocket;
    if (c.readyState === WebSocket.OPEN && (!excludeId || c.playerId !== excludeId)) {
      c.send(payload);
    }
  }
}

wss.on('connection', (ws: ClientSocket) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(String(raw)) as ClientMessage;
    } catch {
      return;
    }

    if (msg.type === 'join') {
      if (ws.playerId && room.getPlayer(ws.playerId)) {
        sendJson(ws, { type: 'init', snapshot: room.getSnapshot(ws.playerId) });
        return;
      }

      const id = `traveler-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const res = room.addPlayer(id, msg.name, msg.appearance);
      if (!res.ok) {
        sendJson(ws, { type: 'room_full', maxPlayers: room.maxPlayers });
        return;
      }

      ws.playerId = id;
      sendJson(ws, { type: 'init', snapshot: room.getSnapshot(id) });
      broadcast({ type: 'player_joined', player: res.player }, id);
      return;
    }

    if (!ws.playerId) return;
    const player = room.getPlayer(ws.playerId);
    if (!player) return;

    if (msg.type === 'move') {
      const updated = room.updatePlayerMove(ws.playerId, {
        x: msg.x,
        y: msg.y,
        z: msg.z,
        yaw: msg.yaw,
        isWading: msg.isWading,
        isSitting: msg.isSitting,
        sitKind: msg.sitKind,
        soakRest: msg.soakRest,
        isTipsy: msg.isTipsy,
        towelOnHead: msg.towelOnHead,
        isDj: msg.isDj,
        isHandsUp: msg.isHandsUp,
        scrubbingTargetId: msg.scrubbingTargetId,
        blushLevel: msg.blushLevel,
        moving: msg.moving,
      });
      if (updated) {
        broadcast(
          {
            type: 'player_moved',
            player: {
              id: updated.id,
              appearance: updated.appearance,
              x: updated.x,
              y: updated.y,
              z: updated.z,
              yaw: updated.yaw,
              isWading: updated.isWading,
              isSitting: updated.isSitting,
              sitKind: updated.sitKind,
              soakRest: updated.soakRest,
              isTipsy: updated.isTipsy,
              towelOnHead: updated.towelOnHead,
              isDj: updated.isDj,
              isHandsUp: updated.isHandsUp,
              scrubbingTargetId: updated.scrubbingTargetId,
              blushLevel: updated.blushLevel,
              moving: updated.moving,
            },
          },
          ws.playerId,
        );
      }
      return;
    }

    if (msg.type === 'toggle_shoji') {
      const open = room.toggleShoji(msg.open);
      broadcast({ type: 'shoji_updated', open, byPlayerId: ws.playerId });
      return;
    }

    if (msg.type === 'toggle_temple_shoji') {
      const open = room.toggleTempleShoji(msg.open);
      broadcast({ type: 'temple_shoji_updated', open, byPlayerId: ws.playerId });
      return;
    }

    if (msg.type === 'ring_bell') {
      const at = room.ringBell();
      broadcast({
        type: 'bell_rung',
        at,
        byPlayerId: ws.playerId,
        byName: player.name,
      });
      return;
    }

    if (msg.type === 'ring_chime') {
      const index = msg.index === 1 ? 1 : 0;
      broadcast({
        type: 'chime_rung',
        index,
        byPlayerId: ws.playerId,
      });
      return;
    }

    if (msg.type === 'chat') {
      const bubble = room.createChatBubble(ws.playerId, msg.text, Boolean(msg.isZenQuote));
      if (bubble) {
        broadcast({ type: 'chat_broadcast', bubble });
      }
      return;
    }

    if (msg.type === 'bath_action') {
      let splashedIds: string[] | undefined;
      if (msg.kind === 'sake') {
        room.markPlayerTipsy(ws.playerId, true);
        const tipsyBubble = room.createEmojiBubble(ws.playerId, '🍶 好暖~');
        if (tipsyBubble) {
          broadcast({ type: 'chat_broadcast', bubble: tipsyBubble });
        }
      } else if (msg.kind === 'splash') {
        splashedIds = room.findSplashedPlayers(ws.playerId, msg.x, msg.z);
        for (const targetId of splashedIds) {
          const splashBubble = room.createEmojiBubble(targetId, '💦');
          if (splashBubble) {
            broadcast({ type: 'chat_broadcast', bubble: splashBubble });
          }
        }
      } else if (msg.kind === 'tea') {
        const teaBubble = room.createEmojiBubble(ws.playerId, '🍵 暖心');
        if (teaBubble) {
          broadcast({ type: 'chat_broadcast', bubble: teaBubble });
        }
      } else if (msg.kind === 'warm_soak') {
        const warmBubble = room.createEmojiBubble(ws.playerId, '♨️ 泡得暖洋洋的~');
        if (warmBubble) {
          broadcast({ type: 'chat_broadcast', bubble: warmBubble });
        }
      } else if (msg.kind === 'scrub_complete') {
        const scrubberBubble = room.createEmojiBubble(ws.playerId, '🧼 搓得干干净净~');
        if (scrubberBubble) {
          broadcast({ type: 'chat_broadcast', bubble: scrubberBubble });
        }
        if (msg.targetId) {
          room.soothePlayerAfterScrub(msg.targetId);
          const targetBubble = room.createEmojiBubble(msg.targetId, '✨ 浑身舒畅，多谢！');
          if (targetBubble) {
            broadcast({ type: 'chat_broadcast', bubble: targetBubble });
          }
        }
      } else if (msg.kind === 'egg') {
        const eggBubble = room.createEmojiBubble(ws.playerId, '🥚 滑嫩暖胃，真香~');
        if (eggBubble) {
          broadcast({ type: 'chat_broadcast', bubble: eggBubble });
        }
      } else if (msg.kind === 'duck') {
        const duckBubble = room.createEmojiBubble(ws.playerId, '🐥 嘎~');
        if (duckBubble) {
          broadcast({ type: 'chat_broadcast', bubble: duckBubble });
        }
      } else if (msg.kind === 'emote' && msg.emoteKind) {
        const preset = EMOTE_PRESETS.find((e) => e.kind === msg.emoteKind);
        if (preset) {
          const emoteBubble = room.createEmojiBubble(ws.playerId, preset.bubble);
          if (emoteBubble) {
            broadcast({ type: 'chat_broadcast', bubble: emoteBubble });
          }
        }
      }

      broadcast({
        type: 'action_fx',
        playerId: ws.playerId,
        kind: msg.kind,
        x: msg.x,
        z: msg.z,
        propId: msg.propId,
        targetId: msg.targetId,
        emoteKind: msg.emoteKind,
        splashedIds,
      });
      return;
    }

    if (msg.type === 'push_prop') {
      const updatedProp = room.updateFloatingProp(msg.id, msg.x, msg.z, msg.vx, msg.vz, msg.rotation);
      if (updatedProp) {
        broadcast(
          {
            type: 'prop_updated',
            prop: updatedProp,
            byPlayerId: ws.playerId,
          },
          ws.playerId,
        );
      }
      return;
    }

    if (msg.type === 'release_lantern') {
      const lantern = room.addLantern(ws.playerId, msg.wish, msg.x, msg.z);
      if (lantern) {
        broadcast({ type: 'lantern_added', lantern });
      }
      return;
    }

    if (msg.type === 'enter_dj') {
      const res = room.enterDj(ws.playerId);
      if (res.ok) {
        broadcast({ type: 'dj_state_updated', djState: res.djState });
      } else {
        sendJson(ws, { type: 'dj_state_updated', djState: res.djState });
      }
      return;
    }

    if (msg.type === 'leave_dj') {
      if (room.leaveDj(ws.playerId)) {
        broadcast({ type: 'dj_state_updated', djState: room.getDjState() });
      }
      return;
    }

    if (msg.type === 'dj_set_track') {
      const updatedDj = room.setDjTrack(ws.playerId, msg.trackIndex);
      if (updatedDj) {
        broadcast({ type: 'dj_state_updated', djState: updatedDj });
      }
      return;
    }

    if (msg.type === 'dj_set_youtube') {
      const updatedDj = room.setDjYouTube(ws.playerId, msg.urlOrId);
      if (updatedDj) {
        broadcast({ type: 'dj_state_updated', djState: updatedDj });
      }
      return;
    }

    if (msg.type === 'dj_toggle_filter') {
      const updatedDj = room.toggleDjFilter(ws.playerId);
      if (updatedDj) {
        broadcast({ type: 'dj_state_updated', djState: updatedDj });
      }
      return;
    }
  });

  ws.on('close', () => {
    if (ws.playerId) {
      const wasDj = room.getDjState().occupiedById === ws.playerId;
      const removed = room.removePlayer(ws.playerId);
      if (removed) {
        broadcast({ type: 'player_left', playerId: ws.playerId });
        if (wasDj) {
          broadcast({ type: 'dj_state_updated', djState: room.getDjState() });
        }
      }
      ws.playerId = undefined;
    }
  });
});

// Heartbeat interval to reap ghost sockets
const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const c = client as ClientSocket;
    if (c.isAlive === false) {
      if (c.playerId) {
        const wasDj = room.getDjState().occupiedById === c.playerId;
        if (room.removePlayer(c.playerId)) {
          broadcast({ type: 'player_left', playerId: c.playerId });
          if (wasDj) {
            broadcast({ type: 'dj_state_updated', djState: room.getDjState() });
          }
        }
      }
      c.terminate();
      continue;
    }
    c.isAlive = false;
    c.ping();
  }
}, 25_000);

// Authoritative water lantern drift loop so late joiners see current positions
const lanternTick = setInterval(() => {
  if (room.getLanternCount() > 0) {
    room.stepLanterns(0.25);
  }
}, 250);

// Authoritative EDM temple-party reaction bubbles floating above wading guests
const partyCooldowns = new Map<string, number>();
const partyBubbleTick = setInterval(() => {
  const target = room.pickEdmPartyBubbleCandidate(partyCooldowns);
  if (target) {
    const bubble = room.createEmojiBubble(target.playerId, target.text);
    if (bubble) {
      broadcast({ type: 'chat_broadcast', bubble });
    }
  }
}, 2200);

wss.on('close', () => {
  clearInterval(heartbeat);
  clearInterval(lanternTick);
  clearInterval(partyBubbleTick);
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    players: room.getPlayerCount(),
    maxPlayers: room.maxPlayers,
    shojiOpen: room.shojiOpen,
    templeShojiOpen: room.templeShojiOpen,
    lanterns: room.getLanternCount(),
    djState: room.getDjState(),
    worldEpochMs: room.worldEpochMs,
  });
});

async function startServer(): Promise<void> {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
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

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Mountain Temple Onsen server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
