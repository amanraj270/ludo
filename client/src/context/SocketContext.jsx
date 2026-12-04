import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';

const ACTIVE_ROOM_KEY = 'ludo_royale_active_room';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { activePlayer } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState(null);
  const [publicRooms, setPublicRooms] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [lastGameEvent, setLastGameEvent] = useState(null);
  const [emojiReactions, setEmojiReactions] = useState([]);
  const [announcement, setAnnouncement] = useState(null);

  const activePlayerRef = useRef(activePlayer);
  activePlayerRef.current = activePlayer;

  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      // Attempt automatic reconnection if user was in a room
      const savedRoomCode = localStorage.getItem(ACTIVE_ROOM_KEY);
      if (savedRoomCode && activePlayerRef.current) {
        socket.emit(
          'room:join',
          {
            code: savedRoomCode,
            player: {
              id: activePlayerRef.current.id,
              name: activePlayerRef.current.displayName,
              avatar: activePlayerRef.current.avatar,
            },
          },
          (res) => {
            if (res?.room) {
              setRoom(res.room);
              setChatMessages(res.room.chat || []);
            } else {
              localStorage.removeItem(ACTIVE_ROOM_KEY);
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('rooms:public_list', (list) => {
      setPublicRooms(Array.isArray(list) ? list : []);
    });

    socket.on('room:state', (nextRoom) => {
      setRoom(nextRoom);
      if (nextRoom?.chat) {
        setChatMessages(nextRoom.chat);
      }
      if (nextRoom?.code) {
        localStorage.setItem(ACTIVE_ROOM_KEY, nextRoom.code);
      }
    });

    socket.on('room:kicked', () => {
      localStorage.removeItem(ACTIVE_ROOM_KEY);
      setRoom(null);
      setChatMessages([]);
    });

    socket.on('game:event', (evt) => {
      setLastGameEvent({ ...evt, _ts: Date.now() });
    });

    socket.on('chat:message', (msg) => {
      setChatMessages((prev) => [...prev.slice(-79), msg]);
    });

    socket.on('emoji:reaction', (reaction) => {
      setEmojiReactions((prev) => [...prev, reaction]);
      setTimeout(() => {
        setEmojiReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2600);
    });

    socket.on('admin:announcement', (payload) => {
      setAnnouncement(payload);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const emitWithAck = useCallback((event, ...args) => {
    return new Promise((resolve, reject) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        reject(new Error('Not connected to multiplayer server.'));
        return;
      }
      socket.emit(event, ...args, (res) => {
        if (res?.error) reject(new Error(res.error));
        else resolve(res || {});
      });
    });
  }, []);

  const createRoom = async ({ gameType = 'ludo', roomName, isPrivate, maxPlayers, turnTimerSeconds }) => {
    const res = await emitWithAck('room:create', {
      gameType,
      roomName,
      isPrivate,
      maxPlayers,
      turnTimerSeconds,
      player: {
        id: activePlayer.id,
        name: activePlayer.displayName,
        avatar: activePlayer.avatar,
      },
    });
    if (res.room) {
      setRoom(res.room);
      setChatMessages(res.room.chat || []);
      localStorage.setItem(ACTIVE_ROOM_KEY, res.room.code);
    }
    return res.room;
  };

  const findRandomRoom = async ({ gameType = 'ludo', maxPlayers = 2, turnTimerSeconds = 25 }) => {
    const res = await emitWithAck('room:find_random', {
      gameType,
      maxPlayers,
      turnTimerSeconds,
      player: {
        id: activePlayer.id,
        name: activePlayer.displayName,
        avatar: activePlayer.avatar,
      },
    });
    if (res.room) {
      setRoom(res.room);
      setChatMessages(res.room.chat || []);
      localStorage.setItem(ACTIVE_ROOM_KEY, res.room.code);
    }
    return res;
  };

  const joinRoom = async (code, gameType = null) => {
    const res = await emitWithAck('room:join', {
      code,
      gameType,
      player: {
        id: activePlayer.id,
        name: activePlayer.displayName,
        avatar: activePlayer.avatar,
      },
    });
    if (res.room) {
      setRoom(res.room);
      setChatMessages(res.room.chat || []);
      localStorage.setItem(ACTIVE_ROOM_KEY, res.room.code);
    }
    return res;
  };

  const leaveRoom = async () => {
    localStorage.removeItem(ACTIVE_ROOM_KEY);
    try {
      if (socketRef.current?.connected) {
        await emitWithAck('room:leave');
      }
    } finally {
      setRoom(null);
      setChatMessages([]);
      setLastGameEvent(null);
    }
  };

  const switchColor = (color) => emitWithAck('room:switch_color', color);
  const toggleReady = () => emitWithAck('room:toggle_ready');
  const addBot = (difficulty) => emitWithAck('room:add_bot', difficulty);
  const removePlayer = (playerId) => emitWithAck('room:remove_player', playerId);
  const startMatch = () => emitWithAck('room:start');
  const rematch = () => emitWithAck('room:rematch');
  const restartMatch = () => emitWithAck('room:restart');
  const rollDice = () => emitWithAck('game:roll');
  const moveToken = (tokenIndex) => emitWithAck('game:move', tokenIndex);

  const refreshPublicRooms = async (gameType = null) => {
    try {
      const res = gameType
        ? await emitWithAck('rooms:get_public', { gameType })
        : await emitWithAck('rooms:get_public');
      if (res.rooms) setPublicRooms(res.rooms);
    } catch {
      // ignore if disconnected
    }
  };

  const sendChat = (text) => {
    socketRef.current?.emit('chat:send', text);
  };

  const sendEmoji = (emoji) => {
    socketRef.current?.emit('emoji:send', emoji);
  };

  return (
    <SocketContext.Provider
      value={{
        connected,
        room,
        publicRooms,
        chatMessages,
        lastGameEvent,
        emojiReactions,
        createRoom,
        findRandomRoom,
        joinRoom,
        leaveRoom,
        switchColor,
        toggleReady,
        addBot,
        removePlayer,
        startMatch,
        rematch,
        restartMatch,
        rollDice,
        moveToken,
        refreshPublicRooms,
        sendChat,
        sendEmoji,
        announcement,
        dismissAnnouncement: () => setAnnouncement(null),
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
