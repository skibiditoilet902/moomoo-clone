# MooMoo.io Clone

## Overview
A full-stack MooMoo.io game clone featuring real-time multiplayer gameplay using WebSockets.

## Recent Changes (Dec 7, 2025)
- **Command System:**
  - Added `/speed [number]` command for Zahre rank players (rank 6)
  - `/speed normal` or `/speed 1` resets to default speed
  - Speed multiplier clamped between 0.1x and 10x for safety
  - Speed resets on player death/respawn (intentional design)
  - Command mode in chat: "/" prefix shows orange visual indicator
  - Commands are not broadcast as regular chat messages
- **UI Improvements:**
  - Account stats now display in a horizontal single-row layout (Score, Kills, Deaths, Playtime, Animals)
  - Horizontal scrolling enabled for narrow viewports
- **Security Enhancements:**
  - Secure session tokens using crypto.randomBytes(32) - 256-bit entropy
  - Password requirements: 8+ chars with uppercase, lowercase, number
  - Account lockout after 5 failed login attempts (15 min lockout)
  - Password change feature with UI modal
  - Account deletion feature with confirmation modal
  - Input validation and 10kb payload size limits
- Fixed shop accessories tab not switching properly (added CSS active state)
- Fixed stats not auto-updating on death (added delay before refresh)
- Fixed sheep not spawning (added sheep to animal spawn plan with 12 count)
- Increased animal spawn counts to proper gameplay values
- Added animal kills tracking to account stats
- Added account creation date display in profile
- Added random names for sheep (no longer just "Sheep")
- Fixed rank display to show number instead of name
- Added settings (Extra Features) sync to user accounts
- Added keybinds sync to user accounts with debounced saving

## Project Structure
```
├── client/          # Frontend (Webpack + Babel)
│   ├── src/         # Client source code
│   └── webpack.config.js
├── server/          # Backend (Express + WebSocket)
│   └── src/
│       ├── index.js        # Main server entry
│       └── moomoo/         # Game logic modules
├── shared/          # Shared code between client/server
├── dist/            # Built client files (generated)
└── package.json     # Root workspace configuration
```

## Development

### Prerequisites
- Node.js 20+

### Commands
- `npm install` - Install all dependencies
- `npm run build` - Build client for production
- `npm run build:dev` - Build client with watch mode
- `npm start` - Start the game server
- `npm run dev` - Start server in development mode

### Running Locally
1. Install dependencies: `npm install`
2. Build the client: `npm run build`
3. Start the server: `npm start`
4. Open http://localhost:5000 in your browser

## Architecture

### Client
- Webpack 4 bundled JavaScript
- Canvas-based game rendering
- WebSocket client for real-time communication
- msgpack-lite for efficient binary messaging

### Server
- Express.js HTTP server
- WebSocket server (ws library)
- Game state management
- Player connection handling with rate limiting

## Configuration

### Environment Variables
- `PORT` - Server port (default: 5000)
- `HOST` - Server host (default: 0.0.0.0)
- `SERVER_NAME` - Server display name
- `SERVER_TYPE` - Server type identifier
- `SERVER_REGION` - Server region

## Game Features
- Real-time multiplayer gameplay
- Clan/team system
- Chat with profanity filter
- Hat and accessory shop
- Resource gathering and building
- Age/upgrade progression system
