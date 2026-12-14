import type {
  BathActionKind,
  ChatBubble,
  ClientMessage,
  DjRadioState,
  EmoteKind,
  FloatingPropState,
  PlayerAppearance,
  PlayerState,
  RoomSnapshot,
  ServerMessage,
  WaterLantern,
} from '../shared/protocol.ts';

export interface ActionFxEvent {
  playerId: string;
  kind: BathActionKind;
  x: number;
  z: number;
  propId?: string;
  targetId?: string;
  emoteKind?: EmoteKind;
  splashedIds?: string[];
}

export interface OnsenSocketCallbacks {
  onInit: (snapshot: RoomSnapshot) => void;
  onRoomFull: (maxPlayers: number) => void;
  onPlayerJoined: (player: PlayerState) => void;
  onPlayerLeft: (playerId: string) => void;
  onPlayerMoved: (player: Omit<PlayerState, 'name' | 'joinedAt'>) => void;
  onShojiUpdated: (open: boolean, byPlayerId: string) => void;
  onTempleShojiUpdated?: (open: boolean, byPlayerId: string) => void;
  onBellRung: (at: number, byName: string) => void;
  onChimeRung?: (index: number, byPlayerId: string) => void;
  onChatBroadcast: (bubble: ChatBubble) => void;
  onActionFx?: (fx: ActionFxEvent) => void;
  onPropUpdated?: (prop: FloatingPropState, byPlayerId: string) => void;
  onLanternAdded?: (lantern: WaterLantern) => void;
  onDjStateUpdated?: (djState: DjRadioState) => void;
  onConnectionChange: (connected: boolean) => void;
}

export class OnsenSocketClient {
  private ws: WebSocket | null = null;
  private callbacks: OnsenSocketCallbacks;
  private joinPayload: { name: string; appearance: PlayerAppearance } | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;

  constructor(callbacks: OnsenSocketCallbacks) {
    this.callbacks = callbacks;
  }

  public connect(name: string, appearance: PlayerAppearance): void {
    this.closedByUser = false;
    this.joinPayload = { name, appearance };
    this.openSocket();
  }

  private openSocket(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.callbacks.onConnectionChange(true);
      if (this.joinPayload) {
        this.send({
          type: 'join',
          name: this.joinPayload.name,
          appearance: this.joinPayload.appearance,
        });
      }
    };

    ws.onmessage = (evt) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(evt.data)) as ServerMessage;
      } catch {
        return;
      }

      switch (msg.type) {
        case 'init':
          this.callbacks.onInit(msg.snapshot);
          break;
        case 'room_full':
          this.callbacks.onRoomFull(msg.maxPlayers);
          break;
        case 'player_joined':
          this.callbacks.onPlayerJoined(msg.player);
          break;
        case 'player_left':
          this.callbacks.onPlayerLeft(msg.playerId);
          break;
        case 'player_moved':
          this.callbacks.onPlayerMoved(msg.player);
          break;
        case 'shoji_updated':
          this.callbacks.onShojiUpdated(msg.open, msg.byPlayerId);
          break;
        case 'temple_shoji_updated':
          this.callbacks.onTempleShojiUpdated?.(msg.open, msg.byPlayerId);
          break;
        case 'bell_rung':
          this.callbacks.onBellRung(msg.at, msg.byName);
          break;
        case 'chime_rung':
          this.callbacks.onChimeRung?.(msg.index, msg.byPlayerId);
          break;
        case 'chat_broadcast':
          this.callbacks.onChatBroadcast(msg.bubble);
          break;
        case 'action_fx':
          this.callbacks.onActionFx?.({
            playerId: msg.playerId,
            kind: msg.kind,
            x: msg.x,
            z: msg.z,
            propId: msg.propId,
            targetId: msg.targetId,
            emoteKind: msg.emoteKind,
            splashedIds: msg.splashedIds,
          });
          break;
        case 'prop_updated':
          this.callbacks.onPropUpdated?.(msg.prop, msg.byPlayerId);
          break;
        case 'lantern_added':
          this.callbacks.onLanternAdded?.(msg.lantern);
          break;
        case 'dj_state_updated':
          this.callbacks.onDjStateUpdated?.(msg.djState);
          break;
      }
    };

    ws.onclose = () => {
      this.callbacks.onConnectionChange(false);
      if (!this.closedByUser && this.joinPayload) {
        this.reconnectTimer = window.setTimeout(() => {
          this.openSocket();
        }, 1800);
      }
    };

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    };
  }

  public send(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
