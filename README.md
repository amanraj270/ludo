# Ludo Royale — Full-Stack Ludo Web Application

A modern, responsive Ludo gaming web application featuring **Single Player vs Smart AI**, **Local Pass & Play**, and **Real-Time Online Multiplayer** powered by React, Tailwind CSS, Node.js, Express, Socket.IO, and SQLite (`node:sqlite`).

## Features

- **Single Player vs AI**: Play against 1, 2, or 3 bots with **Easy**, **Medium**, and **Hard** tactical difficulty.
- **Local Pass & Play**: 2–4 players on one device with custom player names and colors.
- **Online Multiplayer**:
  - Private & Public rooms with unique 6-character codes and shareable invite links (`/?room=CODE`).
  - Real-time Socket.IO synchronization with server-authoritative dice rolls (`crypto.randomInt`) and move validation.
  - Live connection status indicators, turn countdown timer with auto-play timeout protection, and mid-game reconnection without losing progress.
  - Lobby & in-game live chat plus floating quick emoji reactions.
- **Complete Ludo Rules**: 52-cell track, 8 safe zones (4 start squares + 4 stars), 6 to deploy, bonus roll on 6 / capture / reaching home, 3-consecutive-6s turn forfeit, exact roll to enter home.
- **Audio & Themes**: Web Audio API synthesized dice, hop, capture, home, and win sound effects + optional background music, plus Dark & Light themes.
- **11 Complete Screens**: Home, Login/Register, Mode Selection, Create Room, Join Room, Waiting Lobby, 3D Ludo Board, Winner Result, Player Profile, Match History & Stats, and Settings.

## Running Locally

```bash
# Install root and client dependencies (already installed)
npm install
npm --prefix client install

# Development mode (runs Express/Socket.IO on :3001 and Vite dev server on :5173)
npm run dev

# Production build & start (serves built client + API + Socket.IO on :3001)
npm run build
npm start
```

### Testing Across Multiple Devices on Your Network (LAN)
Start the server (`npm run dev` or `npm start`) and open `http://<YOUR_LOCAL_IP>:5173` (dev) or `http://<YOUR_LOCAL_IP>:3001` (prod) on your phones, tablets, or other computers on the same Wi-Fi network.

## Running Tests

```bash
npm test
node tests/e2e.mjs
```
