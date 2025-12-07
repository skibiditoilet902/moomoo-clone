import e from "express";
import helmet from "helmet";
import path from "node:path";
import fs from "node:fs";
import { WebSocketServer } from "ws";
import { createServer } from "node:http";
import { decode, encode } from "msgpack-lite";
import { Game } from "./moomoo/server.js";
import { Player } from "./moomoo/modules/player.js";
import { items } from "./moomoo/modules/items.js";
import { UTILS } from "./moomoo/libs/utils.js";
import { hats, accessories } from "./moomoo/modules/store.js";
import { filter_chat } from "./moomoo/libs/filterchat.js";
import { config } from "./moomoo/config.js";
import { ConnectionLimit } from "./moomoo/libs/limit.js";
import { fileURLToPath } from "node:url";
import { initDatabase } from "./database/db.js";
import authRoutes, { getSessionAccount } from "./database/routes.js";
import { getAccountById, getAccountByUserId, updateStats, promoteAccount, createBan, checkBan, RANK_NAMES } from "./database/auth.js";

const app = e();

app.set('trust proxy', 1);

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
            fontSrc: ["'self'", "https://fonts.gstatic.com"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'", "wss:", "ws:"],
            frameSrc: ["'self'"],
            objectSrc: ["'none'"],
            upgradeInsecureRequests: []
        }
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(e.json({ limit: '10kb' })); // Add JSON body parser with size limit to prevent large payload attacks 

const colimit = new ConnectionLimit(4);

const server = createServer(app);
const wss = new WebSocketServer({
    server
});


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CLIENT_DIST_DIR = path.resolve(__dirname, "../../dist/client");
const INDEX = path.join(CLIENT_DIST_DIR, "html/play.html");
const PORT = Number(process.env.PORT ?? 5000);
const HOST = process.env.HOST ?? "0.0.0.0";
const SERVER_START_TIME = Date.now();
const SERVER_METADATA = {
    name: process.env.SERVER_NAME ?? "MooMoo Server",
    type: process.env.SERVER_TYPE ?? (config.isSandbox ? "sandbox" : "standard"),
    region: process.env.SERVER_REGION ?? "global"
};

const POINTS_RESOURCE_INDEX = config.resourceTypes ? config.resourceTypes.indexOf("points") : -1;

if (!fs.existsSync(INDEX)) {
    console.warn("[server] Client build not found. Run `npm run build --workspace client` first.");
}

const game = new Game;

app.get("/", (req, res) => {
    res.sendFile(INDEX)
});

app.get("/ping", (_req, res) => {
    const activePlayers = game.players.filter(player => player.alive);
    res.json({
        status: "ok",
        timestamp: new Date().toISOString(),
        uptimeSeconds: Math.floor((Date.now() - SERVER_START_TIME) / 1000),
        server: {
            ...SERVER_METADATA,
            host: HOST,
            port: PORT,
            isSandbox: Boolean(config.isSandbox),
            maxPlayers: config.maxPlayers,
            maxPlayersHard: config.maxPlayersHard
        },
        players: {
            totalConnected: game.players.length,
            activeCount: activePlayers.length,
            list: activePlayers.map(player => ({
                sid: player.sid,
                name: player.name,
                score: player.points,
                kills: player.kills
            }))
        }
    });
});

app.get("/play", (req, res) => {
    res.sendFile(INDEX);
});

app.use(e.static(CLIENT_DIST_DIR));

app.use('/api/auth', authRoutes);

wss.on("connection", async (socket, req) => {

    if (
        game.players.length > config.maxPlayersHard
    ) {
        return void socket.close();
    }

    const addr = req.headers["x-forwarded-for"]?.split(",")[0] ?? req.socket.remoteAddress;

    if (
        colimit.check(addr)
    ) {
        return void socket.close(4001);
    }

    colimit.up(addr);

    const player = game.addPlayer(socket);

    const emit = async (type, ...data) => {

        if (!player.socket) return;
        socket.send(encode([type, data]));
    };

    const handleInvalidPacket = reason => {

        const identifier = typeof player.sid !== "undefined" ? player.sid : "unknown";
        console.warn(`[server] Closing connection for player ${identifier} at ${addr}: ${reason}`);

        if (player.socket) {
            try {
                player.socket.close(4002);
            } catch (closeError) {
                console.error("Failed to close socket after invalid packet:", closeError);
            } finally {
                player.socket = null;
            }
        }

    };

    socket.on("message", async msg => {

        try {

            const now = Date.now();
            if (!player.packetWindowStart || (now - player.packetWindowStart) >= 1000) {
                player.packetWindowStart = now;
                player.packetCounter = 0;
            }
            player.packetCounter++;
            if (player.packetCounter > 1000) {
                handleInvalidPacket(`packet rate limit exceeded (${player.packetCounter} > 1000)`);
                return;
            }

            const decoded = decode(new Uint8Array(msg));

            if (!Array.isArray(decoded) || decoded.length < 2) {
                handleInvalidPacket("malformed packet structure");
                return;
            }

            const rawType = decoded[0];
            const payload = decoded[1];

            const t = typeof rawType === "string"
                ? rawType
                : (typeof rawType === "number" || typeof rawType === "bigint")
                    ? rawType.toString()
                    : null;

            if (!t || t.length === 0 || t.length > 3) {
                handleInvalidPacket("invalid packet identifier");
                return;
            }

            if (!Array.isArray(payload)) {
                handleInvalidPacket("packet payload is not an array");
                return;
            }

            const data = payload;

            switch(t) {
                case "M": {

                    if (player.alive) {
                        break;
                    }

                    player.setUserData(data[0]);
                    player.spawn(data[0]?.moofoll);
                    player.send("C", player.sid);

                    player.sessionStartTime = Date.now();
                    player.sessionScore = 0;
                    player.updateStatsCallback = updateStats;

                    const authToken = data[0]?.authToken;
                    if (authToken) {
                        const session = getSessionAccount(authToken);
                        if (session) {
                            const account = await getAccountById(session.accountId);
                            if (account) {
                                player.accountId = account.id;
                                player.accountUserId = account.userId;
                                player.accountUsername = account.username;
                                player.accountRank = account.rank;
                                
                                emit("AC", {
                                    userId: account.userId,
                                    username: account.username,
                                    rank: account.rank,
                                    rankName: account.rankName,
                                    createdAt: account.createdAt ? new Date(account.createdAt).toISOString() : null,
                                    leaderboardRank: account.leaderboardRank,
                                    stats: account.stats
                                });
                            }
                        }
                    }

                    break;
                }
                case "9": {

                    if (!player.alive) {
                        break;
                    }

                    if (!(data[0] === undefined || data[0] === null) && !UTILS.isNumber(data[0])) break;

                    player.moveDir = data[0];
                    break;

                }
                case "F": {

                    if (!player.alive) {
                        break;
                    }

                    player.mouseState = data[0];
                    if (data[0] && player.buildIndex === -1) {
                        player.hits++;
                    }
    
                    if (UTILS.isNumber(data[1])) {
                        player.dir = data[1];
                    }
    
                    if (player.buildIndex >= 0) {
                        const item = items.list[player.buildIndex];
                        if (data[0]) {

                            player.packet_spam++;

                            if (player.packet_spam >= 10000) {
                                if (player.socket) {
                                    player.socket.close();
                                    player.socket = null;
                                }
                            }

                            player.buildItem(item);
                            
                        }
                        player.mouseState = 0;
                        player.hits = 0;
                    }
                    break;

                }
                case "K": {
                    if (!player.alive) {
                        break;
                    }

                    if (data[0]) {
                        player.autoGather = !player.autoGather;
                    }
                    break;

                }
                case "D": {

                    if (!player.alive) {
                        break;
                    }

                    if (!UTILS.isNumber(data[0])) break;

                    player.dir = data[0];
                    break;

                }
                case "z": {

                    if (!player.alive) {
                        break;
                    }

                    if (!UTILS.isNumber(data[0])) {
                        break;
                    }

                    if (data[1]) {

                        const wpn = items.weapons[data[0]];

                        if (!wpn) {
                            break;
                        }

                        if (player.weapons[wpn.type] !== data[0]) {
                            break;
                        }

                        player.buildIndex = -1;
                        player.weaponIndex = data[0];
                        break;
                    }

                    const item = items.list[data[0]];

                    if (!item) {
                        break;
                    }

                    if (player.buildIndex === data[0]) {
                        player.buildIndex = -1;
                        player.mouseState = 0;
                        break;
                    }

                    player.buildIndex = data[0];
                    player.mouseState = 0;
                    break;

                }
                case "c": {

                    if (!player.alive) {
                        break;
                    }

                    const [type, id, index] = data;

                    if (index) {
                        let tail = accessories.find(acc => acc.id == id);
            
                        if (tail) {
                            if (type) {
                                if (!player.tails[id] && player.points >= tail.price) {
                                    player.tails[id] = 1;
                                    emit("5", 0, id, 1);
                                }
                            } else {
                                if (player.tails[id]) {
                                    player.tail = tail;
                                    player.tailIndex = player.tail.id;
                                    emit("5", 1, id, 1);
                                }
                            }
                        } else {
                            if (id == 0) {
                                player.tail = {};
                                player.tailIndex = 0;
                                emit("5", 1, 0, 1);
                            }
                        }
                    } else {
                        let hat = hats.find(hat => hat.id == id);
            
                        if (hat) {
                            if (type) {
                                if (!player.skins[id] && player.points >= hat.price) {
                                    if (hat.price > 0) {
                                        if (POINTS_RESOURCE_INDEX !== -1) {
                                            player.addResource(POINTS_RESOURCE_INDEX, -hat.price, true);
                                        } else {
                                            player.points -= hat.price;
                                            player.send("N", "points", player.points, 1);
                                        }
                                    }
                                    player.skins[id] = 1;
                                    emit("5", 0, id, 0);
                                }
                            } else {
                                if (player.skins[id]) {
                                    player.skin = hat;
                                    player.skinIndex = player.skin.id;
                                    emit("5", 1, id, 0);
                                }
                            }
                        } else {
                            if (id == 0) {
                                player.skin = {};
                                player.skinIndex = 0;
                                emit("5", 1, 0, 0);
                            }
                        }
                    }

                    break;

                }
                case "H": {

                    if (!player.alive) {
                        break;
                    }

                    if (player.upgradePoints <= 0) break;

                    const item = Number.parseInt(data[0]);

                    const upgr_items = items.list.filter(x => x.age === player.upgrAge);
                    const upgr_weapons = items.weapons.filter(x => x.age === player.upgrAge);

                    const update = (() => {

                        if (item < items.weapons.length) {

                            const wpn = upgr_weapons.find(x => x.id === item);

                            if (!wpn) return false;

                            player.weapons[wpn.type] = wpn.id;
                            player.weaponXP[wpn.type] = 0;

                            const type = player.weaponIndex < 9 ? 0 : 1;

                            if (wpn.type === type) {
                                player.weaponIndex = wpn.id;
                            }

                            return true;

                        }

                        const i2 = item - items.weapons.length;

                        if (!upgr_items.some(x => x.id === i2)) return false;

                        player.addItem(i2);

                        return true;
                        
                    })();

                    if (!update) break;

                    player.upgrAge++;
                    player.upgradePoints--;

                    player.send("V", player.items, 0);
                    player.send("V", player.weapons, 1);

                    if (player.age >= 0) {
                        player.send("U", player.upgradePoints, player.upgrAge);
                    } else {
                        player.send("U", 0, 0);
                    }

                    break;
                }
                case "6": {

                    if (!player.alive) {
                        break;
                    }

                    if (player.chat_cooldown > 0) {
                        break;
                    }

                    if (typeof data[0] !== "string") {
                        break;
                    }

                    const rawMessage = data[0];
                    
                    if (rawMessage.startsWith("/speed ")) {
                        if (!player.accountRank || player.accountRank !== 6) {
                            player.send("6", player.sid, "You don't have permission to use this command.");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const args = rawMessage.slice(7).trim().split(/\s+/);
                        const speedArg = args[0];
                        const targetArg = args[1];
                        
                        let multiplier;
                        if (speedArg === "normal" || speedArg === "1") {
                            multiplier = 1;
                        } else {
                            multiplier = parseFloat(speedArg);
                            if (isNaN(multiplier)) {
                                player.send("6", player.sid, "Usage: /speed [number] [target] - target: empty (self), 'all', 'others', or player sid");
                                player.chat_cooldown = 300;
                                break;
                            }
                        }
                        
                        if (!targetArg) {
                            player.setSpeedMultiplier(multiplier);
                            player.send("6", player.sid, `Speed multiplier set to ${player.speedMultiplier}x`);
                        } else if (targetArg === "all") {
                            let count = 0;
                            for (const p of game.players) {
                                if (p.alive) {
                                    p.setSpeedMultiplier(multiplier);
                                    count++;
                                }
                            }
                            player.send("6", player.sid, `Speed multiplier set to ${multiplier}x for ${count} player(s)`);
                        } else if (targetArg === "others") {
                            let count = 0;
                            for (const p of game.players) {
                                if (p.alive && p.sid !== player.sid) {
                                    p.setSpeedMultiplier(multiplier);
                                    count++;
                                }
                            }
                            player.send("6", player.sid, `Speed multiplier set to ${multiplier}x for ${count} other player(s)`);
                        } else {
                            const targetSid = parseInt(targetArg, 10);
                            if (isNaN(targetSid)) {
                                player.send("6", player.sid, "Invalid target. Use 'all', 'others', or a player sid.");
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            const targetPlayer = game.players.find(p => p.sid === targetSid && p.alive);
                            if (!targetPlayer) {
                                player.send("6", player.sid, `Player with sid ${targetSid} not found or not alive.`);
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            targetPlayer.setSpeedMultiplier(multiplier);
                            player.send("6", player.sid, `Speed multiplier set to ${multiplier}x for player ${targetPlayer.name || targetSid}`);
                        }
                        
                        player.chat_cooldown = 300;
                        break;
                    }
                    
                    if (rawMessage.startsWith("/promote ")) {
                        if (!player.accountRank || player.accountRank < 5) {
                            player.send("6", player.sid, "You don't have permission to use this command.");
                            break;
                        }
                        
                        const parts = rawMessage.slice(9).trim().split(/\s+/);
                        if (parts.length < 2) {
                            player.send("6", player.sid, "Usage: /promote [user_id] [rank_level]");
                            break;
                        }
                        
                        const targetUserId = parts[0];
                        const newRank = parseInt(parts[1], 10);
                        
                        if (isNaN(newRank) || newRank < 1 || newRank > 6) {
                            player.send("6", player.sid, "Rank must be 1-6: " + Object.entries(RANK_NAMES).map(([k, v]) => `${k}=${v}`).join(", "));
                            break;
                        }
                        
                        const result = await promoteAccount(player.accountRank, targetUserId, newRank);
                        
                        if (result.success) {
                            player.send("6", player.sid, `Promoted ${result.account.username} to ${result.account.rankName} (rank ${result.account.rank})`);
                            
                            for (const p of game.players) {
                                if (p.accountUserId === targetUserId) {
                                    p.accountRank = result.account.rank;
                                    p.send("6", p.sid, `You have been promoted to ${result.account.rankName}!`);
                                    const fullAccount = await getAccountByUserId(targetUserId);
                                    if (fullAccount) {
                                        p.send("AC", {
                                            userId: fullAccount.userId,
                                            username: fullAccount.username,
                                            rank: fullAccount.rank,
                                            rankName: fullAccount.rankName,
                                            createdAt: fullAccount.createdAt ? new Date(fullAccount.createdAt).toISOString() : null,
                                            leaderboardRank: fullAccount.leaderboardRank,
                                            stats: fullAccount.stats
                                        });
                                    }
                                    break;
                                }
                            }
                        } else {
                            player.send("6", player.sid, `Promote failed: ${result.error}`);
                        }
                        
                        player.chat_cooldown = 300;
                        break;
                    }
                    
                    if (rawMessage.startsWith("/kick ")) {
                        if (!player.accountRank || player.accountRank < 5) {
                            player.send("6", player.sid, "You don't have permission to use this command.");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const args = rawMessage.slice(6).trim().split(/\s+/);
                        const targetSid = parseInt(args[0], 10);
                        const reason = args.slice(1).join(" ") || "No reason provided";
                        
                        if (isNaN(targetSid)) {
                            player.send("6", player.sid, "Usage: /kick [player_sid] [reason]");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const targetPlayer = game.players.find(p => p.sid === targetSid);
                        
                        if (!targetPlayer) {
                            player.send("6", player.sid, `Player with sid ${targetSid} not found.`);
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        if (targetPlayer.accountRank && targetPlayer.accountRank >= player.accountRank) {
                            player.send("6", player.sid, "You cannot kick a player with equal or higher rank.");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const kickedName = targetPlayer.name || targetPlayer.accountUsername || `sid ${targetSid}`;
                        
                        targetPlayer.send("KK", { reason: reason });
                        
                        const targetId = targetPlayer.id;
                        setTimeout(() => {
                            if (targetPlayer.socket) {
                                targetPlayer.socket.close(4003);
                                targetPlayer.socket = null;
                            }
                            game.removePlayer(targetId);
                        }, 100);
                        
                        player.send("6", player.sid, `Kicked ${kickedName}: ${reason}`);
                        console.log(`[moderation] ${player.accountUsername || player.name} kicked ${kickedName}: ${reason}`);
                        
                        player.chat_cooldown = 300;
                        break;
                    }
                    
                    if (rawMessage.startsWith("/ban ")) {
                        if (!player.accountRank || player.accountRank < 5) {
                            player.send("6", player.sid, "You don't have permission to use this command.");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const args = rawMessage.slice(5).trim().split(/\s+/);
                        
                        if (args.length < 2) {
                            player.send("6", player.sid, "Usage: /ban [player_sid] [duration] [reason] - Duration: 1h, 1d, 7d, 30d, perm");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const targetSidOrUserId = args[0];
                        const durationStr = args[1].toLowerCase();
                        const reason = args.slice(2).join(" ") || "No reason provided";
                        
                        let expiresAt = null;
                        const now = new Date();
                        
                        if (durationStr === "perm" || durationStr === "permanent") {
                            expiresAt = null;
                        } else if (durationStr.endsWith("h")) {
                            const hours = parseInt(durationStr.slice(0, -1), 10);
                            if (isNaN(hours) || hours < 1) {
                                player.send("6", player.sid, "Invalid duration. Use format: 1h, 1d, 7d, 30d, or perm");
                                player.chat_cooldown = 300;
                                break;
                            }
                            expiresAt = new Date(now.getTime() + hours * 60 * 60 * 1000);
                        } else if (durationStr.endsWith("d")) {
                            const days = parseInt(durationStr.slice(0, -1), 10);
                            if (isNaN(days) || days < 1) {
                                player.send("6", player.sid, "Invalid duration. Use format: 1h, 1d, 7d, 30d, or perm");
                                player.chat_cooldown = 300;
                                break;
                            }
                            expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
                        } else {
                            player.send("6", player.sid, "Invalid duration. Use format: 1h, 1d, 7d, 30d, or perm");
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        const targetSid = parseInt(targetSidOrUserId, 10);
                        let targetPlayer = null;
                        let targetAccountId = null;
                        let targetName = null;
                        
                        if (!isNaN(targetSid)) {
                            targetPlayer = game.players.find(p => p.sid === targetSid);
                        }
                        
                        if (targetPlayer) {
                            if (!targetPlayer.accountId) {
                                player.send("6", player.sid, "Target player is not logged in to an account. Cannot ban.");
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            if (targetPlayer.accountRank && targetPlayer.accountRank >= player.accountRank) {
                                player.send("6", player.sid, "You cannot ban a player with equal or higher rank.");
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            targetAccountId = targetPlayer.accountId;
                            targetName = targetPlayer.accountUsername || targetPlayer.name || `sid ${targetSid}`;
                        } else {
                            const account = await getAccountByUserId(targetSidOrUserId);
                            if (!account) {
                                player.send("6", player.sid, `Player with sid or userId '${targetSidOrUserId}' not found.`);
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            if (account.rank >= player.accountRank) {
                                player.send("6", player.sid, "You cannot ban a player with equal or higher rank.");
                                player.chat_cooldown = 300;
                                break;
                            }
                            
                            targetAccountId = account.id;
                            targetName = account.username;
                            
                            for (const p of game.players) {
                                if (p.accountId === targetAccountId) {
                                    targetPlayer = p;
                                    break;
                                }
                            }
                        }
                        
                        const bannedBy = player.accountUsername || player.name || "Admin";
                        const banResult = await createBan(targetAccountId, bannedBy, reason, expiresAt);
                        
                        if (!banResult.success) {
                            player.send("6", player.sid, `Failed to ban: ${banResult.error}`);
                            player.chat_cooldown = 300;
                            break;
                        }
                        
                        if (targetPlayer && targetPlayer.socket) {
                            targetPlayer.send("BN", {
                                reason: reason,
                                expiresAt: expiresAt ? expiresAt.toISOString() : null,
                                bannedBy: bannedBy
                            });
                            
                            const targetPlayerId = targetPlayer.id;
                            setTimeout(() => {
                                if (targetPlayer.socket) {
                                    targetPlayer.socket.close(4004);
                                    targetPlayer.socket = null;
                                }
                                game.removePlayer(targetPlayerId);
                            }, 100);
                        }
                        
                        const durationDisplay = expiresAt ? durationStr : "permanent";
                        player.send("6", player.sid, `Banned ${targetName} for ${durationDisplay}: ${reason}`);
                        console.log(`[moderation] ${bannedBy} banned ${targetName} for ${durationDisplay}: ${reason}`);
                        
                        player.chat_cooldown = 300;
                        break;
                    }

                    const chat = filter_chat(rawMessage);

                    if (chat.length === 0) {
                        break;
                    }

                    game.server.broadcast("6", player.sid, chat);
                    player.chat_cooldown = 300;

                    break;
                }
                case "0": {
                    emit("0");
                    break;
                }
                case "p": {

                    if (!player.alive) {
                        break;
                    }

                    const rawCps = data[0];
                    const rawPing = data[1];
                    const showCps = data[2];

                    if (Number.isFinite(rawCps)) {
                        player.clientCps = Math.max(0, Math.min(50, Math.round(Number(rawCps))));
                    }
                    if (Number.isFinite(rawPing)) {
                        player.clientPing = Math.max(-1, Math.min(9999, Math.round(Number(rawPing))));
                    }
                    if (typeof showCps === "boolean" || showCps === 0 || showCps === 1) {
                        player.showCpsEnabled = showCps ? 1 : 0;
                    }

                    break;
                }
                case "L": {

                    if (!player.alive) break;

                    if (player.team) break;

                    if (player.clan_cooldown > 0) break;

                    if (typeof data[0] !== "string") break;

                    if (data[0].length < 1 || data[0].length > 7) break;

                    const _created = game.clan_manager.create(data[0], player);

                    break;
                }
                case "N": {

                    if (!player.alive) break;

                    if (!player.team) break;

                    if (player.clan_cooldown > 0) break;

                    player.clan_cooldown = 200;

                    if (player.is_owner) {
                        game.clan_manager.remove(player.team);
                        break;
                    }
                    
                    game.clan_manager.kick(player.team, player.sid);
                    break;

                }
                case "b": {

                    if (!player.alive) break;

                    if (player.team) break;

                    if (player.clan_cooldown > 0) break;

                    player.clan_cooldown = 200;

                    game.clan_manager.add_notify(data[0], player.sid);
                    break;

                }
                case "P": {

                    if (!player.alive) break;

                    if (!player.team) break;

                    if (player.clan_cooldown > 0) break;

                    const [targetSid, joinDecision] = data ?? [];

                    if (typeof targetSid === "undefined") break;

                    if (typeof joinDecision !== "undefined") {

                        player.clan_cooldown = 200;

                        game.clan_manager.confirm_join(player.team, targetSid, joinDecision);
                        player.notify.delete(targetSid);
                        break;
                    }

                    if (!player.is_owner) break;

                    player.clan_cooldown = 200;

                    game.clan_manager.kick(player.team, targetSid);
                    break;

                }
                case "S": {

                    if (!player.alive) break;

                    if (player.ping_cooldown > 0) break;

                    player.ping_cooldown = config.mapPingTime;

                    game.server.broadcast("9", player.x, player.y);

                    break;
                }
                case "e": {

                    if (!player.alive) break;

                    player.resetMoveDir();

                    break;
                }
                case "SP": {
                    var targetSid = data[0];
                    if (typeof targetSid !== "number") break;
                    
                    if (player.alive) {
                        break;
                    }
                    
                    var targetPlayer = null;
                    for (var i = 0; i < game.players.length; i++) {
                        if (game.players[i].sid === targetSid && game.players[i].alive) {
                            targetPlayer = game.players[i];
                            break;
                        }
                    }
                    
                    if (!targetPlayer) {
                        player.send("SE");
                        break;
                    }
                    
                    // Remove from previous target's spectator list if switching targets
                    if (player.spectatingTarget !== null && player.spectatingTarget !== targetSid) {
                        for (var i = 0; i < game.players.length; i++) {
                            if (game.players[i].sid === player.spectatingTarget && game.players[i].spectators) {
                                var idx = game.players[i].spectators.indexOf(player.sid);
                                if (idx !== -1) {
                                    game.players[i].spectators.splice(idx, 1);
                                }
                                break;
                            }
                        }
                    }
                    
                    // Reset sentTo entries so fresh data is transmitted from new viewpoint
                    for (var i = 0; i < game.game_objects.length; i++) {
                        if (game.game_objects[i].sentTo) {
                            delete game.game_objects[i].sentTo[player.id];
                        }
                    }
                    for (var i = 0; i < game.players.length; i++) {
                        if (game.players[i].sentTo) {
                            delete game.players[i].sentTo[player.id];
                        }
                    }
                    
                    if (!targetPlayer.spectators) targetPlayer.spectators = [];
                    if (targetPlayer.spectators.indexOf(player.sid) === -1) {
                        targetPlayer.spectators.push(player.sid);
                    }
                    player.spectatingTarget = targetSid;
                    player.isSpectating = true;
                    // Sync resources to spectator
                    for (var r = 0; r < config.resourceTypes.length; r++) {
                        player.send("N", config.resourceTypes[r], targetPlayer[config.resourceTypes[r]] || 0, 1);
                    }
                    // Sync kills and points
                    player.send("N", "kills", targetPlayer.kills || 0, 1);
                    player.send("N", "points", targetPlayer.points || 0, 1);
                    // Sync XP and age
                    player.send("T", targetPlayer.XP, UTILS.fixTo(targetPlayer.maxXP, 1), targetPlayer.age);
                    // Sync inventory and weapons
                    player.send("V", targetPlayer.items, 0);
                    player.send("V", targetPlayer.weapons, 1);
                    break;
                }
                case "SX": {
                    if (player.spectatingTarget !== null) {
                        var targetPlayer = null;
                        for (var i = 0; i < game.players.length; i++) {
                            if (game.players[i].sid === player.spectatingTarget) {
                                targetPlayer = game.players[i];
                                break;
                            }
                        }
                        if (targetPlayer && targetPlayer.spectators) {
                            var idx = targetPlayer.spectators.indexOf(player.sid);
                            if (idx !== -1) {
                                targetPlayer.spectators.splice(idx, 1);
                            }
                        }
                    }
                    player.spectatingTarget = null;
                    player.isSpectating = false;
                    break;
                }
                default:
                    handleInvalidPacket(`unknown packet type "${t}"`);
                    return;
            }

        } catch(e) {
            console.error("Error processing message from player:", e);
            handleInvalidPacket("exception during packet processing");

            
        }

    });

    socket.on("close", async reason => {

        colimit.down(addr);

        if (player.accountId && player.sessionStartTime) {
            const sessionDuration = Math.floor((Date.now() - player.sessionStartTime) / 1000);
            updateStats(player.accountId, {
                score: player.sessionScore || 0,
                playtime: sessionDuration,
                animalKills: player.animalKills || 0
            }).catch(err => console.error('[stats] Failed to save session stats:', err));
        }

        if (player.spectators && player.spectators.length > 0) {
            for (var s = 0; s < player.spectators.length; s++) {
                var spectatorSid = player.spectators[s];
                for (var i = 0; i < game.players.length; i++) {
                    if (game.players[i].sid === spectatorSid) {
                        game.players[i].send("SE");
                        game.players[i].isSpectating = false;
                        game.players[i].spectatingTarget = null;
                        break;
                    }
                }
            }
            player.spectators = [];
        }

        if (player.spectatingTarget !== null) {
            for (var i = 0; i < game.players.length; i++) {
                if (game.players[i].sid === player.spectatingTarget && game.players[i].spectators) {
                    var idx = game.players[i].spectators.indexOf(player.sid);
                    if (idx !== -1) {
                        game.players[i].spectators.splice(idx, 1);
                    }
                    break;
                }
            }
        }

        if (player.team) {

            if (player.is_owner) {
                game.clan_manager.remove(player.team);
            } else {
                game.clan_manager.kick(player.team, player.sid);
            }

        }

        game.removePlayer(player.id);

    });

});

async function startServer() {
    console.log('[server] Initializing database...');
    await initDatabase();
    
    server.listen(PORT, HOST, (error) => {
        if (error) {
            throw error;
        }

        const address = server.address();
        const listenHost = typeof address === "string" ? address : address?.address ?? HOST;
        const listenPort = typeof address === "string" ? PORT : address?.port ?? PORT;
        console.log(`Server listening at http://${listenHost}:${listenPort}`);
    });
    
    setupConsoleCommands();
}

async function setupConsoleCommands() {
    const readline = await import('node:readline');
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });
    
    console.log('[console] Console commands enabled. Type /help for available commands.');
    
    rl.on('line', async (input) => {
        const line = input.trim();
        if (!line.startsWith('/')) return;
        
        const parts = line.slice(1).split(/\s+/);
        const command = parts[0].toLowerCase();
        const args = parts.slice(1);
        
        switch (command) {
            case 'help':
                console.log('[console] Available commands:');
                console.log('  /promote [account_id] [rank] - Promote a user (rank 1-6 or name: player, tester, helper, staff, admin, zahre)');
                console.log('  /players - List connected players');
                console.log('  /broadcast [message] - Send message to all players');
                console.log('  /kick [sid] [reason] - Kick a player by SID');
                break;
                
            case 'promote':
                if (args.length < 2) {
                    console.log('[console] Usage: /promote [account_id] [rank]');
                    console.log('[console] Ranks: 1=player, 2=tester, 3=helper, 4=staff, 5=admin, 6=zahre');
                    break;
                }
                
                const targetUserId = args[0];
                let newRank = parseInt(args[1], 10);
                
                if (isNaN(newRank)) {
                    const rankNames = { player: 1, tester: 2, helper: 3, staff: 4, admin: 5, zahre: 6 };
                    newRank = rankNames[args[1].toLowerCase()];
                    if (!newRank) {
                        console.log('[console] Invalid rank. Use 1-6 or: player, tester, helper, staff, admin, zahre');
                        break;
                    }
                }
                
                if (newRank < 1 || newRank > 6) {
                    console.log('[console] Rank must be between 1 and 6');
                    break;
                }
                
                try {
                    const result = await promoteAccount(6, targetUserId, newRank);
                    if (result.success) {
                        console.log(`[console] Promoted ${result.account.username} to ${result.account.rankName} (rank ${result.account.rank})`);
                        
                        for (const p of game.players) {
                            if (p.accountUserId === targetUserId) {
                                p.accountRank = result.account.rank;
                                p.send("6", p.sid, `You have been promoted to ${result.account.rankName}!`);
                                const fullAccount = await getAccountByUserId(targetUserId);
                                if (fullAccount) {
                                    p.send("AC", {
                                        userId: fullAccount.userId,
                                        username: fullAccount.username,
                                        rank: fullAccount.rank,
                                        rankName: fullAccount.rankName,
                                        createdAt: fullAccount.createdAt ? new Date(fullAccount.createdAt).toISOString() : null,
                                        leaderboardRank: fullAccount.leaderboardRank,
                                        stats: fullAccount.stats
                                    });
                                }
                                break;
                            }
                        }
                    } else {
                        console.log(`[console] Promote failed: ${result.error}`);
                    }
                } catch (err) {
                    console.log(`[console] Error: ${err.message}`);
                }
                break;
                
            case 'players':
                console.log(`[console] Connected players (${game.players.length}):`);
                for (const p of game.players) {
                    const accountInfo = p.accountUsername ? ` [${p.accountUsername}, ID: ${p.accountUserId}, Rank: ${p.accountRank}]` : '';
                    console.log(`  SID ${p.sid}: ${p.name || 'unnamed'}${accountInfo} - ${p.alive ? 'alive' : 'dead'}`);
                }
                break;
                
            case 'broadcast':
                const message = args.join(' ');
                if (!message) {
                    console.log('[console] Usage: /broadcast [message]');
                    break;
                }
                for (const p of game.players) {
                    p.send("6", 0, `[SERVER] ${message}`);
                }
                console.log(`[console] Broadcast sent: ${message}`);
                break;
                
            case 'kick':
                if (args.length < 1) {
                    console.log('[console] Usage: /kick [sid] [reason]');
                    break;
                }
                const kickSid = parseInt(args[0], 10);
                const kickReason = args.slice(1).join(' ') || 'Kicked by server admin';
                
                const targetPlayer = game.players.find(p => p.sid === kickSid);
                if (!targetPlayer) {
                    console.log(`[console] Player with SID ${kickSid} not found`);
                    break;
                }
                
                targetPlayer.send("KK", { reason: kickReason });
                setTimeout(() => {
                    if (targetPlayer.socket) {
                        targetPlayer.socket.close(4003);
                        targetPlayer.socket = null;
                    }
                    game.removePlayer(targetPlayer.id);
                }, 100);
                console.log(`[console] Kicked player SID ${kickSid}: ${kickReason}`);
                break;
                
            default:
                console.log(`[console] Unknown command: /${command}. Type /help for available commands.`);
        }
    });
}

startServer().catch(err => {
    console.error('[server] Failed to start:', err);
    process.exit(1);
});
