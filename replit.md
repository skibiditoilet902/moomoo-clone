# MooMoo.io Clone

## Overview
A full-stack MooMoo.io game clone featuring real-time multiplayer gameplay using WebSockets.

## Recent Changes (Dec 7, 2025)
- **Moderation Commands:**
  - `/kick [player_sid] [reason]` - Rank 5+ can kick players, shows modal with reason and reload button
  - `/ban [player_sid] [duration] [reason]` - Rank 5+ can ban accounts (1h, 1d, 7d, 30d, perm)
  - Ban system with PostgreSQL `bans` table, prevents login until expiration
  - Players cannot kick/ban users of equal or higher rank
- **Command System:**
  - `/speed [value]` command for Zahre rank (rank 6) - no upper limit, minimum 0.1
  - `/speed all [value]` - set speed for all players
  - `/speed others [value]` - set speed for all except yourself
  - `/speed [player_sid] [value]` - set speed for specific player
  - `/speed normal` or `/speed 1` resets to default
  - Command mode in chat: "/" prefix shows orange visual indicator
  - Commands are not broadcast as regular chat messages
- **UI Improvements:**
  - Player IDs now displayed above names for rank 2+ accounts (white "Id:" label, red number)
  - Zahre rank badge uses solid color instead of gradient
  - Kicked/banned players see modal with reason, reload button, and countdown
  - Account stats horizontal single-row layout with scrolling
- **Animal Spawning Fix:**
  - Non-river animals now spawn above or below the river, not in it
  - River-only animals (fish, etc.) still spawn within river boundaries
- **Rank System:**
  - Zahre (rank 6) is the highest rank
  - Rank permissions: 2+=view player IDs, 5+=kick/ban, 6=speed commands
- **Security Enhancements:**
  - Secure session tokens using crypto.randomBytes(32) - 256-bit entropy
  - Password requirements: 8+ chars with uppercase, lowercase, number
  - Account lockout after 5 failed login attempts (15 min lockout)
  - Password change and account deletion features with modals
  - Input validation and 10kb payload size limits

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
