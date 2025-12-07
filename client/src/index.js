'use strict';

// Ensure a minimal `process` shim exists before loading modules that depend on it.
(function ensureProcessShim() {
    var globalObject = typeof globalThis !== "undefined" ? globalThis : window;
    var proc = globalObject.process || {};
    if (typeof proc.env !== "object" || proc.env === null) {
        proc.env = {};
    }
    if (!Array.isArray(proc.argv)) {
        proc.argv = [];
    }
    proc.browser = true;
    proc.title = "browser";
    if (typeof proc.nextTick !== "function") {
        proc.nextTick = function (fn) {
            return setTimeout(fn, 0);
        };
    }
    globalObject.process = proc;
})();

window.loadedScript = true;

require("./libs/modernizr.js");

var io = require('./libs/io-client.js');

var UTILS = require("./libs/utils.js");

var animText = require("./libs/animText.js");

var config = require("./config.js");

var GameObject = require("./data/gameObject.js");

var items = require("./data/items.js");

var ObjectManager = require("./data/objectManager.js");

var Player = require("./data/player.js");

var store = require("./data/store.js");

var Projectile = require("./data/projectile.js");

var ProjectileManager = require("./data/projectileManager.js");

var Filter = require("bad-words");

var textManager = new animText.TextManager();
var LOG_PREFIX = "[client]";

function logInfo() {
    if (typeof console === "undefined" || typeof console.info !== "function") {
        return;
    }
    var args = Array.prototype.slice.call(arguments);
    if (args.length > 0 && typeof args[0] === "string") {
        args[0] = LOG_PREFIX + " " + args[0];
    } else {
        args.unshift(LOG_PREFIX);
    }
    console.info.apply(console, args);
}

if (typeof window !== "undefined" && typeof fetch === "function") {
    setInterval(function () {
        fetch("/ping", { cache: "no-store" }).catch(function () { });
    }, 50000);
}


window.onload = function () {
    showLoadingText("Connecting...");
    connectSocketIfReady();
};
var connected = false;
var startedConnecting = false;

function connectSocketIfReady() {
    startedConnecting = true;
    connectSocket();
}

function connectSocket() {
    let wsAddress = window.location.href.replace(/^http:/, "ws:").replace(/^https:/, "wss:");

    io.connect(wsAddress, function (error) {
        pingSocket();
        setInterval(pingSocket, 2500);

        if (error) {
            disconnect(error);
        } else {
            connected = true;
            startGame();
        }
    }, {
        "A": setInitData,
        "B": disconnect,
        "C": setupGame,
        "D": addPlayer,
        "E": removePlayer,
        "a": updatePlayers,
        "G": updateLeaderboard,
        "H": loadGameObject,
        "I": loadAI,
        "J": animateAI,
        "K": gatherAnimation,
        "L": wiggleGameObject,
        "M": shootTurret,
        "N": updatePlayerValue,
        "O": updateHealth,
        "P": handlePlayerDeath,
        "Q": killObject,
        "SC": handleSpectateChain,
        "SE": handleSpectateEnd,
        "R": killObjects,
        "S": updateItemCounts,
        "T": updateAge,
        "U": updateUpgrades,
        "V": updateItems,
        "X": addProjectile,
        "Y": remProjectile,
        "Z": serverShutdownNotice,
        "g": addAlliance,
        "1": deleteAlliance,
        "2": allianceNotification,
        "3": setPlayerTeam,
        "4": setAlliancePlayers,
        "5": updateStoreItems,
        "6": receiveChat,
        "CR": receiveCommandResponse,
        "7": updateMinimap,
        "8": showText,
        "9": pingMap,
        "0": pingSocketResponse,
        "AC": handleAccountPacket,
        "KK": handleKicked,
        "BN": handleBanned
    });
}

function socketReady() {
    return (io.connected);
}

function joinParty() {
    alert("Party joining is not available in this build.");
}

var mathPI = Math.PI;
var mathPI2 = mathPI * 2;
Math.lerpAngle = function (value1, value2, amount) {
    var difference = Math.abs(value2 - value1);
    if (difference > mathPI) {
        if (value1 > value2) {
            value2 += mathPI2;
        } else {
            value1 += mathPI2;
        }
    }
    var value = (value2 + ((value1 - value2) * amount));
    if (value >= 0 && value <= mathPI2)
        return value;
    return (value % mathPI2);
}

CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    if (w < 2 * r) {
        r = w / 2;
    }
    if (h < 2 * r) {
        r = h / 2;
    }
    if (r < 0) {
        r = 0;
    }
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
}

var canStore;
if (typeof (Storage) !== "undefined") {
    canStore = true;
}

function saveVal(name, val) {
    if (canStore) {
        localStorage.setItem(name, val);
    }
}

function getSavedVal(name) {
    if (canStore) {
        return localStorage.getItem(name);
    }
    return null;
}

var moofoll = getSavedVal("moofoll");

function follmoo() {
    if (!moofoll) {
        moofoll = true;
        saveVal("moofoll", 1);
    }
}

var authToken = getSavedVal("authToken");
var currentAccount = null;

var rankNames = {
    1: "player",
    2: "tester",
    3: "helper",
    4: "staff",
    5: "admin",
    6: "zahre"
};

function apiCall(endpoint, method, body) {
    var headers = {
        "Content-Type": "application/json"
    };
    if (authToken) {
        headers["Authorization"] = "Bearer " + authToken;
    }
    var options = {
        method: method,
        headers: headers,
        cache: "no-store"
    };
    if (body && method !== "GET") {
        options.body = JSON.stringify(body);
    }
    return fetch(endpoint, options).then(function(res) {
        return res.json();
    });
}

function authSignup(username, password) {
    return apiCall("/api/auth/signup", "POST", { username: username, password: password });
}

function authLogin(username, password) {
    return apiCall("/api/auth/login", "POST", { username: username, password: password });
}

function authLogout() {
    return apiCall("/api/auth/logout", "POST", {});
}

function authMe() {
    return apiCall("/api/auth/me", "GET");
}

function authChangePassword(currentPassword, newPassword) {
    return apiCall("/api/auth/change-password", "POST", { currentPassword: currentPassword, newPassword: newPassword });
}

function authDeleteAccount(password) {
    return apiCall("/api/auth/account", "DELETE", { password: password });
}

function fetchPreferences() {
    return apiCall("/api/auth/preferences", "GET");
}

function savePreferencesToServer(settings, keybinds) {
    return apiCall("/api/auth/preferences", "PUT", { settings: settings, keybinds: keybinds });
}

var pendingSettingsSave = null;
var pendingKeybindsSave = null;
var settingsSaveTimeout = null;
var keybindsSaveTimeout = null;

function debouncedSaveSettings(settings) {
    if (!authToken) return;
    pendingSettingsSave = Object.assign(pendingSettingsSave || {}, settings);
    if (settingsSaveTimeout) clearTimeout(settingsSaveTimeout);
    settingsSaveTimeout = setTimeout(function() {
        var toSave = pendingSettingsSave;
        pendingSettingsSave = null;
        savePreferencesToServer(toSave, null).catch(function() {});
    }, 1000);
}

function debouncedSaveKeybinds(keybinds) {
    if (!authToken) return;
    pendingKeybindsSave = keybinds;
    if (keybindsSaveTimeout) clearTimeout(keybindsSaveTimeout);
    keybindsSaveTimeout = setTimeout(function() {
        var toSave = pendingKeybindsSave;
        pendingKeybindsSave = null;
        savePreferencesToServer(null, toSave).catch(function() {});
    }, 1000);
}

function applyPreferences(preferences) {
    if (!preferences) return;
    
    if (preferences.settings) {
        var s = preferences.settings;
        
        if (typeof s.showFps === 'boolean') {
            showFpsEnabled = s.showFps;
            var showFpsEl = document.getElementById('showFpsToggle');
            if (showFpsEl) showFpsEl.checked = s.showFps;
        }
        if (typeof s.showCps === 'boolean') {
            showCpsEnabled = s.showCps;
            window.showCpsEnabled = s.showCps;
            var showCpsEl = document.getElementById('showCpsToggle');
            if (showCpsEl) showCpsEl.checked = s.showCps;
            if (cpsDisplayElement) cpsDisplayElement.style.display = s.showCps ? 'block' : 'none';
        }
        if (typeof s.hideShopDescriptions === 'boolean') {
            hideShopDescriptionsEnabled = s.hideShopDescriptions;
            var hideShopEl = document.getElementById('hideShopDescriptionsToggle');
            if (hideShopEl) hideShopEl.checked = s.hideShopDescriptions;
        }
        if (typeof s.invisibleShop === 'boolean') {
            invisibleShopEnabled = s.invisibleShop;
            window.invisibleShopEnabled = s.invisibleShop;
            var invisibleShopEl = document.getElementById('invisibleShopToggle');
            if (invisibleShopEl) invisibleShopEl.checked = s.invisibleShop;
        }
        if (typeof s.texturePack === 'boolean') {
            texturePackEnabled = s.texturePack;
            var texturePackEl = document.getElementById('texturePackToggle');
            if (texturePackEl) texturePackEl.checked = s.texturePack;
        }
        if (typeof s.goldPack === 'boolean') {
            goldPackEnabled = s.goldPack;
            var goldPackEl = document.getElementById('goldPackToggle');
            if (goldPackEl) goldPackEl.checked = s.goldPack;
        }
        if (typeof s.itemCounter === 'boolean') {
            itemCounterEnabled = s.itemCounter;
            window.itemCounterEnabled = s.itemCounter;
            var itemCounterEl = document.getElementById('itemCounterToggle');
            if (itemCounterEl) itemCounterEl.checked = s.itemCounter;
        }
        if (typeof s.spectateConfirm === 'boolean') {
            spectateConfirmEnabled = s.spectateConfirm;
            window.spectateConfirmEnabled = s.spectateConfirm;
            var spectateConfirmEl = document.getElementById('spectateConfirmToggle');
            if (spectateConfirmEl) spectateConfirmEl.checked = s.spectateConfirm;
        }
        if (typeof s.nativeResolution === 'boolean') {
            setUseNativeResolution(s.nativeResolution);
            var nativeResEl = document.getElementById('nativeResolution');
            if (nativeResEl) nativeResEl.checked = s.nativeResolution;
        }
        if (typeof s.showPing === 'boolean') {
            showPing = s.showPing;
            updatePerformancePanelVisibility();
            var showPingEl = document.getElementById('showPing');
            if (showPingEl) showPingEl.checked = s.showPing;
        }
        if (typeof s.autoRespawn === 'boolean') {
            var autoRespawnEl = document.getElementById('autoRespawnToggle');
            if (autoRespawnEl) autoRespawnEl.checked = s.autoRespawn;
        }
    }
    
    if (preferences.keybinds && typeof preferences.keybinds === 'object') {
        for (var key in preferences.keybinds) {
            if (gameKeybinds.hasOwnProperty(key)) {
                gameKeybinds[key] = preferences.keybinds[key];
            }
        }
        saveKeybindsToStorage();
        if (typeof updateMoveKeysFromKeybinds === 'function') {
            updateMoveKeysFromKeybinds();
        }
        document.querySelectorAll('.keybind-key').forEach(function(keyEl) {
            var action = keyEl.dataset.action;
            if (action && gameKeybinds.hasOwnProperty(action)) {
                var savedCode = gameKeybinds[action];
                if (savedCode > 0) {
                    var keyName = String.fromCharCode(savedCode);
                    if (savedCode === 32) keyName = 'Space';
                    else if (savedCode === 13) keyName = 'Enter';
                    else if (savedCode === 27) keyName = 'Escape';
                    keyEl.textContent = keyName.length === 1 ? keyName.toUpperCase() : keyName;
                    keyEl.dataset.originalKey = keyEl.textContent;
                }
            }
        });
    }
}

function loadPreferencesFromServer() {
    if (!authToken) return;
    fetchPreferences().then(function(res) {
        if (res && res.success && res.preferences) {
            applyPreferences(res.preferences);
        }
    }).catch(function() {});
}

function showAccountMessage(message, isError) {
    var msgEl = document.getElementById("accountMessage");
    if (msgEl) {
        msgEl.textContent = message;
        msgEl.className = "accountMessage " + (isError ? "error" : "success");
        setTimeout(function() {
            msgEl.className = "accountMessage";
        }, 5000);
    }
}

function formatPlaytime(seconds) {
    var hours = Math.floor(seconds / 3600);
    var minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
        return hours + "h " + minutes + "m";
    }
    return minutes + "m";
}

function updateAccountUI() {
    var loggedOutEl = document.getElementById("accountAuthView");
    var loggedInEl = document.getElementById("accountLoggedView");
    
    if (currentAccount) {
        if (loggedOutEl) loggedOutEl.style.display = "none";
        if (loggedInEl) loggedInEl.style.display = "block";
        
        var usernameEl = document.getElementById("accountDisplayName");
        var rankBadgeEl = document.getElementById("accountRankBadge");
        var userIdTextEl = document.getElementById("accountUserIdText");
        var scoreEl = document.getElementById("accountScore");
        var killsEl = document.getElementById("accountKills");
        var deathsEl = document.getElementById("accountDeaths");
        var playtimeEl = document.getElementById("accountPlaytime");
        var animalKillsEl = document.getElementById("accountAnimalKills");
        var leaderboardRankEl = document.getElementById("accountLeaderboardRank");
        
        if (usernameEl) usernameEl.textContent = currentAccount.username;
        if (rankBadgeEl) {
            var rankName = currentAccount.rankName || rankNames[currentAccount.rank] || "player";
            if (currentAccount.rank > 1) {
                rankBadgeEl.textContent = rankName;
                rankBadgeEl.className = "rankBadge rank-" + rankName.toLowerCase();
                rankBadgeEl.style.display = "inline-block";
            } else {
                rankBadgeEl.style.display = "none";
            }
        }
        if (userIdTextEl) userIdTextEl.textContent = currentAccount.userId;
        
        if (leaderboardRankEl) {
            var displayRankName = currentAccount.rankName || rankNames[currentAccount.rank] || "player";
            leaderboardRankEl.textContent = displayRankName.charAt(0).toUpperCase() + displayRankName.slice(1);
        }
        
        if (currentAccount.stats) {
            if (scoreEl) scoreEl.textContent = UTILS.kFormat(currentAccount.stats.scoreTotal || 0);
            if (killsEl) killsEl.textContent = currentAccount.stats.kills || 0;
            if (deathsEl) deathsEl.textContent = currentAccount.stats.deaths || 0;
            if (playtimeEl) playtimeEl.textContent = formatPlaytime(currentAccount.stats.playtimeSeconds || 0);
            if (animalKillsEl) animalKillsEl.textContent = currentAccount.stats.animalKills || 0;
        }
        
        var createdDateEl = document.getElementById("accountCreatedDate");
        if (createdDateEl) {
            if (currentAccount.createdAt) {
                var date = new Date(currentAccount.createdAt);
                createdDateEl.textContent = date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
            } else {
                createdDateEl.textContent = "-";
            }
        }
    } else {
        if (loggedOutEl) loggedOutEl.style.display = "flex";
        if (loggedInEl) loggedInEl.style.display = "none";
    }
}

function handleAccountPacket(data) {
    if (data && data.userId) {
        currentAccount = {
            userId: data.userId,
            username: data.username,
            rank: data.rank,
            rankName: data.rankName,
            createdAt: data.createdAt,
            leaderboardRank: data.leaderboardRank,
            stats: data.stats
        };
        updateAccountUI();
    }
}

function formatBanTimeRemaining(expiresAt) {
    if (!expiresAt) return "Permanent";
    var now = new Date();
    var expires = new Date(expiresAt);
    var diff = expires.getTime() - now.getTime();
    if (diff <= 0) return "Expired";
    
    var days = Math.floor(diff / (1000 * 60 * 60 * 24));
    var hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    var minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    
    if (days > 0) return days + "d " + hours + "h remaining";
    if (hours > 0) return hours + "h " + minutes + "m remaining";
    return minutes + "m remaining";
}

function showModerationModal(title, message, showReload) {
    var existingModal = document.getElementById("moderationModal");
    if (existingModal) existingModal.remove();
    
    var modal = document.createElement("div");
    modal.id = "moderationModal";
    modal.style.cssText = "position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);display:flex;align-items:center;justify-content:center;z-index:99999;font-family:Hammersmith One,sans-serif;";
    
    var content = document.createElement("div");
    content.style.cssText = "background:#2a2a2a;border-radius:12px;padding:40px;text-align:center;max-width:450px;width:90%;box-shadow:0 4px 30px rgba(0,0,0,0.5);";
    
    var titleEl = document.createElement("h2");
    titleEl.style.cssText = "color:#ff4444;margin:0 0 20px 0;font-size:28px;";
    titleEl.textContent = title;
    
    var messageEl = document.createElement("p");
    messageEl.style.cssText = "color:#fff;margin:0 0 25px 0;font-size:16px;line-height:1.6;white-space:pre-wrap;";
    messageEl.textContent = message;
    
    content.appendChild(titleEl);
    content.appendChild(messageEl);
    
    if (showReload) {
        var reloadBtn = document.createElement("button");
        reloadBtn.style.cssText = "background:#4a90d9;color:#fff;border:none;padding:12px 30px;font-size:16px;border-radius:6px;cursor:pointer;font-family:Hammersmith One,sans-serif;";
        reloadBtn.textContent = "Reload Game";
        reloadBtn.onclick = function() {
            location.reload();
        };
        content.appendChild(reloadBtn);
    }
    
    modal.appendChild(content);
    document.body.appendChild(modal);
}

function handleKicked(data) {
    var reason = data && data.reason ? data.reason : "No reason provided";
    var message = "Reason: " + reason;
    showModerationModal("Kicked by an Admin", message, true);
    
    if (canStore) {
        localStorage.removeItem("authToken");
    }
    authToken = null;
}

function handleBanned(data) {
    var reason = data && data.reason ? data.reason : "No reason provided";
    var expiresAt = data && data.expiresAt ? data.expiresAt : null;
    var bannedBy = data && data.bannedBy ? data.bannedBy : "Admin";
    
    var timeRemaining = formatBanTimeRemaining(expiresAt);
    var message = "Reason: " + reason + "\n\nDuration: " + timeRemaining;
    
    showModerationModal("You Have Been Banned", message, true);
    
    if (canStore) {
        localStorage.removeItem("authToken");
    }
    authToken = null;
    currentAccount = null;
}

function initAccountUI() {
    var loginTab = document.querySelector('[data-tab="login"]');
    var signupTab = document.querySelector('[data-tab="signup"]');
    var loginForm = document.getElementById("accountLoginForm");
    var signupForm = document.getElementById("accountSignupForm");
    var loginBtn = document.getElementById("loginBtn");
    var signupBtn = document.getElementById("signupBtn");
    var logoutBtn = document.getElementById("logoutBtn");
    var copyUserIdBtn = document.getElementById("copyUserIdBtn");
    
    if (loginTab && signupTab) {
        loginTab.onclick = function() {
            loginTab.classList.add("active");
            signupTab.classList.remove("active");
            if (loginForm) loginForm.style.display = "flex";
            if (signupForm) signupForm.style.display = "none";
        };
        signupTab.onclick = function() {
            signupTab.classList.add("active");
            loginTab.classList.remove("active");
            if (signupForm) signupForm.style.display = "flex";
            if (loginForm) loginForm.style.display = "none";
        };
    }
    
    if (loginBtn) {
        loginBtn.onclick = function() {
            var username = document.getElementById("loginUsername").value.trim();
            var password = document.getElementById("loginPassword").value;
            if (!username || !password) {
                showAccountMessage("Please enter username and password", true);
                return;
            }
            loginBtn.disabled = true;
            authLogin(username, password).then(function(res) {
                loginBtn.disabled = false;
                if (res.banned && res.banInfo) {
                    var timeRemaining = formatBanTimeRemaining(res.banInfo.expiresAt);
                    showAccountMessage("You are banned: " + res.banInfo.reason + " (" + timeRemaining + ")", true);
                    return;
                }
                if (res.error) {
                    showAccountMessage(res.error, true);
                } else if (res.token) {
                    authToken = res.token;
                    saveVal("authToken", authToken);
                    currentAccount = res.account;
                    showAccountMessage("Logged in successfully!", false);
                    updateAccountUI();
                    loadPreferencesFromServer();
                }
            }).catch(function(err) {
                loginBtn.disabled = false;
                showAccountMessage("Login failed", true);
            });
        };
    }
    
    if (signupBtn) {
        signupBtn.onclick = function() {
            var username = document.getElementById("signupUsername").value.trim();
            var password = document.getElementById("signupPassword").value;
            var confirmPassword = document.getElementById("signupConfirm").value;
            if (!username || !password) {
                showAccountMessage("Please fill in all fields", true);
                return;
            }
            if (password !== confirmPassword) {
                showAccountMessage("Passwords do not match", true);
                return;
            }
            if (password.length < 6) {
                showAccountMessage("Password must be at least 6 characters", true);
                return;
            }
            signupBtn.disabled = true;
            authSignup(username, password).then(function(res) {
                signupBtn.disabled = false;
                if (res.error) {
                    showAccountMessage(res.error, true);
                } else if (res.token) {
                    authToken = res.token;
                    saveVal("authToken", authToken);
                    currentAccount = res.account;
                    showAccountMessage("Account created successfully!", false);
                    updateAccountUI();
                    loadPreferencesFromServer();
                }
            }).catch(function(err) {
                signupBtn.disabled = false;
                showAccountMessage("Signup failed", true);
            });
        };
    }
    
    if (logoutBtn) {
        logoutBtn.onclick = function() {
            authLogout().then(function() {
                authToken = null;
                currentAccount = null;
                if (canStore) {
                    localStorage.removeItem("authToken");
                }
                showAccountMessage("Logged out", false);
                updateAccountUI();
            }).catch(function() {
                authToken = null;
                currentAccount = null;
                if (canStore) {
                    localStorage.removeItem("authToken");
                }
                updateAccountUI();
            });
        };
    }
    
    if (copyUserIdBtn) {
        copyUserIdBtn.onclick = function() {
            if (currentAccount && currentAccount.userId) {
                navigator.clipboard.writeText(currentAccount.userId).then(function() {
                    showAccountMessage("User ID copied!", false);
                }).catch(function() {
                    showAccountMessage("Failed to copy", true);
                });
            }
        };
    }
    
    var changePasswordBtn = document.getElementById("changePasswordBtn");
    var changePasswordModal = document.getElementById("changePasswordModal");
    var closePasswordModal = document.getElementById("closePasswordModal");
    var cancelPasswordChange = document.getElementById("cancelPasswordChange");
    var confirmPasswordChange = document.getElementById("confirmPasswordChange");
    var passwordChangeMessage = document.getElementById("passwordChangeMessage");
    
    function showPasswordModal() {
        if (changePasswordModal) {
            changePasswordModal.classList.add("visible");
            document.getElementById("currentPassword").value = "";
            document.getElementById("newPassword").value = "";
            document.getElementById("confirmNewPassword").value = "";
            if (passwordChangeMessage) {
                passwordChangeMessage.className = "modal-message";
                passwordChangeMessage.textContent = "";
            }
        }
    }
    
    function hidePasswordModal() {
        if (changePasswordModal) {
            changePasswordModal.classList.remove("visible");
        }
    }
    
    function showPasswordMessage(message, isError) {
        if (passwordChangeMessage) {
            passwordChangeMessage.textContent = message;
            passwordChangeMessage.className = "modal-message " + (isError ? "error" : "success");
        }
    }
    
    if (changePasswordBtn) {
        changePasswordBtn.onclick = showPasswordModal;
    }
    
    if (closePasswordModal) {
        closePasswordModal.onclick = hidePasswordModal;
    }
    
    if (cancelPasswordChange) {
        cancelPasswordChange.onclick = hidePasswordModal;
    }
    
    if (confirmPasswordChange) {
        confirmPasswordChange.onclick = function() {
            var currentPassword = document.getElementById("currentPassword").value;
            var newPassword = document.getElementById("newPassword").value;
            var confirmNewPassword = document.getElementById("confirmNewPassword").value;
            
            if (!currentPassword || !newPassword || !confirmNewPassword) {
                showPasswordMessage("Please fill in all fields", true);
                return;
            }
            
            if (newPassword !== confirmNewPassword) {
                showPasswordMessage("New passwords do not match", true);
                return;
            }
            
            if (newPassword.length < 8) {
                showPasswordMessage("Password must be at least 8 characters", true);
                return;
            }
            
            if (!/[A-Z]/.test(newPassword)) {
                showPasswordMessage("Password must contain at least one uppercase letter", true);
                return;
            }
            
            if (!/[a-z]/.test(newPassword)) {
                showPasswordMessage("Password must contain at least one lowercase letter", true);
                return;
            }
            
            if (!/[0-9]/.test(newPassword)) {
                showPasswordMessage("Password must contain at least one number", true);
                return;
            }
            
            confirmPasswordChange.disabled = true;
            authChangePassword(currentPassword, newPassword).then(function(res) {
                confirmPasswordChange.disabled = false;
                if (res.error) {
                    showPasswordMessage(res.error, true);
                } else {
                    showPasswordMessage("Password changed successfully!", false);
                    setTimeout(hidePasswordModal, 1500);
                }
            }).catch(function() {
                confirmPasswordChange.disabled = false;
                showPasswordMessage("Failed to change password", true);
            });
        };
    }
    
    if (changePasswordModal) {
        changePasswordModal.onclick = function(e) {
            if (e.target === changePasswordModal) {
                hidePasswordModal();
            }
        };
    }
    
    var deleteAccountBtn = document.getElementById("deleteAccountBtn");
    var deleteAccountModal = document.getElementById("deleteAccountModal");
    var closeDeleteModal = document.getElementById("closeDeleteModal");
    var cancelDeleteAccount = document.getElementById("cancelDeleteAccount");
    var confirmDeleteAccount = document.getElementById("confirmDeleteAccount");
    var deleteAccountMessage = document.getElementById("deleteAccountMessage");
    
    function showDeleteModal() {
        if (deleteAccountModal) {
            deleteAccountModal.classList.add("visible");
            document.getElementById("deleteConfirmPassword").value = "";
            if (deleteAccountMessage) {
                deleteAccountMessage.className = "modal-message";
                deleteAccountMessage.textContent = "";
            }
        }
    }
    
    function hideDeleteModal() {
        if (deleteAccountModal) {
            deleteAccountModal.classList.remove("visible");
        }
    }
    
    function showDeleteMessage(message, isError) {
        if (deleteAccountMessage) {
            deleteAccountMessage.textContent = message;
            deleteAccountMessage.className = "modal-message " + (isError ? "error" : "success");
        }
    }
    
    if (deleteAccountBtn) {
        deleteAccountBtn.onclick = showDeleteModal;
    }
    
    if (closeDeleteModal) {
        closeDeleteModal.onclick = hideDeleteModal;
    }
    
    if (cancelDeleteAccount) {
        cancelDeleteAccount.onclick = hideDeleteModal;
    }
    
    if (confirmDeleteAccount) {
        confirmDeleteAccount.onclick = function() {
            var password = document.getElementById("deleteConfirmPassword").value;
            
            if (!password) {
                showDeleteMessage("Please enter your password", true);
                return;
            }
            
            confirmDeleteAccount.disabled = true;
            authDeleteAccount(password).then(function(res) {
                confirmDeleteAccount.disabled = false;
                if (res.error) {
                    showDeleteMessage(res.error, true);
                } else {
                    showDeleteMessage("Account deleted successfully", false);
                    authToken = null;
                    currentAccount = null;
                    if (canStore) {
                        localStorage.removeItem("authToken");
                    }
                    setTimeout(function() {
                        hideDeleteModal();
                        updateAccountUI();
                        showAccountMessage("Your account has been deleted", false);
                    }, 1500);
                }
            }).catch(function() {
                confirmDeleteAccount.disabled = false;
                showDeleteMessage("Failed to delete account", true);
            });
        };
    }
    
    if (deleteAccountModal) {
        deleteAccountModal.onclick = function(e) {
            if (e.target === deleteAccountModal) {
                hideDeleteModal();
            }
        };
    }
    
    if (authToken) {
        authMe().then(function(res) {
            if (res && res.account) {
                currentAccount = res.account;
                updateAccountUI();
                loadPreferencesFromServer();
            } else {
                authToken = null;
                if (canStore) {
                    localStorage.removeItem("authToken");
                }
                updateAccountUI();
            }
        }).catch(function() {
            authToken = null;
            if (canStore) {
                localStorage.removeItem("authToken");
            }
            updateAccountUI();
        });
    }
}

var useNativeResolution;
var showPing;
var pixelDensity = 1;
var delta, now, lastSent;
var lastUpdate = Date.now();
var keys, attackState;
var ais = [];
var players = [];
var alliances = [];
var gameObjects = [];
var projectiles = [];
var projectileManager = new ProjectileManager(Projectile, projectiles, players, ais, objectManager, items, config, UTILS);
var AiManager = require("./data/aiManager.js");
var AI = require("./data/ai.js");
var aiManager = new AiManager(ais, AI, players, items, null, config, UTILS);
var player, playerSID, tmpObj;
var objectRenderBuckets = Object.create(null);
var objectRenderLayers = [-1, 0, 1, 2, 3];
objectRenderLayers.forEach(function (layer) {
    objectRenderBuckets[layer] = [];
});
var waterMult = 1;
var waterPlus = 0;
var mouseX = 0;
var mouseY = 0;
var controllingTouch = {
    id: -1,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0
};
var attackingTouch = {
    id: -1,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0
};
var camX, camY;
var tmpDir;
var skinColor = 0;
var maxScreenWidth = config.maxScreenWidth;
var maxScreenHeight = config.maxScreenHeight;
var screenWidth, screenHeight;
var inGame = false;
var isSpectating = false;
var spectateTarget = null;
var spectateTargetName = "";
var spectateConfirmEnabled = true;
var spectateData = {
    food: 0,
    wood: 0,
    stone: 0,
    points: 0,
    kills: 0,
    items: null,
    weapons: null,
    XP: 0,
    maxXP: 100,
    age: 1
};
window.spectateConfirmEnabled = true;
var mainMenu = document.getElementById("mainMenu");
var enterGameButton = document.getElementById("enterGame");
var partyButton = document.getElementById("partyButton");
var joinPartyButton = document.getElementById("joinPartyButton");
var settingsButton = document.getElementById("settingsButton");
var settingsButtonTitle = settingsButton ? settingsButton.getElementsByTagName("span")[0] : null;
var allianceButton = document.getElementById("allianceButton");
if (partyButton) {
    var partySpan = partyButton.getElementsByTagName("span")[0];
    if (partySpan) {
        if (typeof window !== "undefined" && window.location) {
            partySpan.innerText = window.location.host;
        } else {
            partySpan.innerText = "";
        }
    }
}
var storeButton = document.getElementById("storeButton");
var chatButton = document.getElementById("chatButton");
var gameCanvas = document.getElementById("gameCanvas");
var mainContext = gameCanvas.getContext("2d");
var nativeResolutionCheckbox = document.getElementById("nativeResolution");
var showPingCheckbox = document.getElementById("showPing");
var shutdownDisplay = document.getElementById("shutdownDisplay");
var menuCardHolder = document.getElementById("menuCardHolder");
var guideCard = document.getElementById("guideCard");
var loadingText = document.getElementById("loadingText");
var gameUI = document.getElementById("gameUI");
var actionBar = document.getElementById("actionBar");
var scoreDisplay = document.getElementById("scoreDisplay");
var foodDisplay = document.getElementById("foodDisplay");
var woodDisplay = document.getElementById("woodDisplay");
var stoneDisplay = document.getElementById("stoneDisplay");
var killCounter = document.getElementById("killCounter");
var leaderboardData = document.getElementById("leaderboardData");
var nameInput = document.getElementById("nameInput");
var itemInfoHolder = document.getElementById("itemInfoHolder");
var ageText = document.getElementById("ageText");
var ageBarBody = document.getElementById("ageBarBody");
var upgradeHolder = document.getElementById("upgradeHolder");
var upgradeCounter = document.getElementById("upgradeCounter");
var allianceMenu = document.getElementById("allianceMenu");
var allianceHolder = document.getElementById("allianceHolder");
var allianceManager = document.getElementById("allianceManager");
var mapDisplay = document.getElementById("mapDisplay");
var diedText = document.getElementById("diedText");
var skinColorHolder = document.getElementById("skinColorHolder");
var mapContext = mapDisplay.getContext("2d");
mapDisplay.width = 300;
mapDisplay.height = 300;
var storeMenu = document.getElementById("storeMenu");
var storeHolder = document.getElementById("storeHolder");
var notificationDisplay = document.getElementById("notificationDisplay");
var hats = store.hats;
var accessories = store.accessories;
var objectManager = new ObjectManager(GameObject, gameObjects, UTILS, config);
var outlineColor = "#525252";
var darkOutlineColor = "#3d3f42";
var outlineWidth = 5.5;

function setInitData(data) {
    alliances = data.teams;
}

var featuredYoutuber = document.getElementById('featuredYoutube');
var youtuberList = [{
    name: "Corrupt X",
    link: "https://www.youtube.com/channel/UC0UH2LfQvBSeH24bmtbmITw"
}, {
    name: "Tweak Big",
    link: "https://www.youtube.com/channel/UCbwvzJ38AndDTkoX8sD9YOw"
}, {
    name: "Arena Closer",
    link: "https://www.youtube.com/channel/UCazucVSJqW-kiHMIhQhD-QQ"
}, {
    name: "Godenot",
    link: "https://www.youtube.com/user/SirGodenot"
}, {
    name: "RajNoobTV",
    link: "https://www.youtube.com/channel/UCVLo9brXBWrCttMaGzvm0-Q"
}, {
    name: "TomNotTom",
    link: "https://www.youtube.com/channel/UC7z97RgHFJRcv2niXgArBDw"
}, {
    name: "Nation",
    link: "https://www.youtube.com/channel/UCSl-MBn3qzjrIvLNESQRk-g"
}, {
    name: "Pidyohago",
    link: "https://www.youtube.com/channel/UC04p8Mg8nDaDx04A9is2B8Q"
}, {
    name: "Enigma",
    link: "https://www.youtube.com/channel/UC5HhLbs3sReHo8Bb9NDdFrg"
}, {
    name: "Bauer",
    link: "https://www.youtube.com/channel/UCwU2TbJx3xTSlPqg-Ix3R1g"
}, {
    name: "iStealth",
    link: "https://www.youtube.com/channel/UCGrvlEOsQFViZbyFDE6t69A"
}, {
    name: "SICKmania",
    link: "https://www.youtube.com/channel/UCvVI98ezn4TpX5wDMZjMa3g"
}, {
    name: "LightThief",
    link: "https://www.youtube.com/channel/UCj6C_tiDeATiKd3GX127XoQ"
}, {
    name: "Fortish",
    link: "https://www.youtube.com/channel/UCou6CLU-szZA3Tb340TB9_Q"
}, {
    name: "巧克力",
    link: "https://www.youtube.com/channel/UCgL6J6oL8F69vm-GcPScmwg"
}, {
    name: "i Febag",
    link: "https://www.youtube.com/channel/UCiU6WZwiKbsnt5xmwr0OFbg"
}, {
    name: "GoneGaming",
    link: "https://www.youtube.com/channel/UCOcQthRanYcwYY0XVyVeK0g"
}];

var tmpYoutuber = youtuberList[UTILS.randInt(0, youtuberList.length - 1)];
if (featuredYoutuber) {
    featuredYoutuber.textContent = '';
    var ytLink = document.createElement('a');
    ytLink.target = '_blank';
    ytLink.className = 'ytLink';
    ytLink.href = tmpYoutuber.link;
    var ytIcon = document.createElement('i');
    ytIcon.className = 'material-icons';
    ytIcon.style.verticalAlign = 'top';
    ytIcon.textContent = '\uE064';
    ytLink.appendChild(ytIcon);
    ytLink.appendChild(document.createTextNode(' ' + tmpYoutuber.name));
    featuredYoutuber.appendChild(ytLink);
}

var inWindow = true;
window.onblur = function () {
    inWindow = false;
};
window.onfocus = function () {
    inWindow = true;
    if (player && player.alive) {
        resetMoveDir();
    }
};
gameCanvas.oncontextmenu = function () {
    return false;
};

function disconnect(reason) {
    connected = false;
    io.close();
    showLoadingText(reason);
}

function showLoadingText(text) {
    mainMenu.style.display = "block";
    gameUI.style.display = "none";
    menuCardHolder.style.display = "none";
    diedText.style.display = "none";
    loadingText.style.display = "block";
    loadingText.textContent = '';
    loadingText.appendChild(document.createTextNode(text));
    var reloadLink = document.createElement('a');
    reloadLink.href = 'javascript:window.location.href=window.location.href';
    reloadLink.className = 'ytLink';
    reloadLink.textContent = 'reload';
    loadingText.appendChild(reloadLink);
    var bottomLinks = document.querySelector('.bottom-menu-links');
    if (bottomLinks) bottomLinks.style.display = "none";
}

function bindEvents() {
    if (enterGameButton) {
        UTILS.hookTouchEvents(enterGameButton);
        enterGameButton.onclick = UTILS.checkTrusted(function () {
            enterGame();
        });
    }
    if (joinPartyButton) {
        joinPartyButton.onclick = UTILS.checkTrusted(function () {
            setTimeout(function () {
                joinParty();
            }, 10);
        });
        UTILS.hookTouchEvents(joinPartyButton);
    }
    if (settingsButton) {
        settingsButton.onclick = UTILS.checkTrusted(function () {
            toggleSettings();
        });
        UTILS.hookTouchEvents(settingsButton);
    }
    if (allianceButton) {
        allianceButton.onclick = UTILS.checkTrusted(function () {
            toggleAllianceMenu();
        });
        UTILS.hookTouchEvents(allianceButton);
    }
    if (storeButton) {
        storeButton.onclick = UTILS.checkTrusted(function () {
            toggleStoreMenu();
        });
        UTILS.hookTouchEvents(storeButton);
    }
    if (chatButton) {
        chatButton.onclick = UTILS.checkTrusted(function () {
            toggleChat();
        });
        UTILS.hookTouchEvents(chatButton);
    }
    if (mapDisplay) {
        mapDisplay.onclick = UTILS.checkTrusted(function () {
            sendMapPing();
        });
        UTILS.hookTouchEvents(mapDisplay);
    }

    // Tab switching functionality
    var tabButtons = document.querySelectorAll('.tabButton');
    tabButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            // Remove active class from all buttons and tabs
            tabButtons.forEach(function (btn) {
                btn.classList.remove('active');
            });

            var tabContents = document.querySelectorAll('.tabContent');
            tabContents.forEach(function (tab) {
                tab.classList.remove('active');
            });

            // Add active class to clicked button
            this.classList.add('active');

            // Show the selected tab
            var tabName = this.getAttribute('data-tab');
            var selectedTab = document.getElementById(tabName + 'Tab');
            if (selectedTab) {
                selectedTab.classList.add('active');
            }
        });
        UTILS.hookTouchEvents(button);
    });

    var previewCanvas = document.getElementById('previewCanvas');
    var characterPreview = document.getElementById('characterPreview');
    var skinColorPicker = document.getElementById('skinColorPicker');

    if (previewCanvas && characterPreview) {
        var previewCtx = previewCanvas.getContext('2d');

        var canvasSize = 60;
        previewCanvas.width = canvasSize;
        previewCanvas.height = canvasSize;

        function drawCharacterPreview() {
            var size = previewCanvas.width;
            var center = size / 2;
            var bodyRadius = size * 0.35;
            var armRadius = size * 0.12;
            var handAngle = Math.PI / 4;
            var armDistance = bodyRadius * 1.0;

            previewCtx.clearRect(0, 0, size, size);
            previewCtx.save();
            previewCtx.translate(center - size * 0.05, center + size * 0.05);
            previewCtx.rotate(-Math.PI / 4);

            previewCtx.fillStyle = config.skinColors[skinColor];
            previewCtx.strokeStyle = "#525252";
            previewCtx.lineWidth = size * 0.04;

            // Левая рука
            previewCtx.beginPath();
            previewCtx.arc(armDistance * Math.cos(handAngle), armDistance * Math.sin(handAngle), armRadius, 0, Math.PI * 2);
            previewCtx.fill();
            previewCtx.stroke();

            // Правая рука
            previewCtx.beginPath();
            previewCtx.arc(armDistance * Math.cos(-handAngle), armDistance * Math.sin(-handAngle), armRadius, 0, Math.PI * 2);
            previewCtx.fill();
            previewCtx.stroke();

            // Тело
            previewCtx.beginPath();
            previewCtx.arc(0, 0, bodyRadius, 0, Math.PI * 2);
            previewCtx.fill();
            previewCtx.stroke();

            previewCtx.restore();
        }

        drawCharacterPreview();

        if (skinColorPicker) {
            var Animate = false;
            var hideTimeout = null;

            function showPicker() {
                if (Animate) {
                    return;
                }
                Animate = true;
                if (hideTimeout) {
                    clearTimeout(hideTimeout);
                    hideTimeout = null;
                }
                skinColorPicker.classList.remove('hide');
                skinColorPicker.style.display = 'block';
                requestAnimationFrame(function () {
                    skinColorPicker.classList.add('show');
                    setTimeout(function () {
                        Animate = false;
                    }, 250);
                });
            }

            function hidePicker() {
                if (Animate) {
                    return;
                }
                Animate = true;
                skinColorPicker.classList.remove('show');
                skinColorPicker.classList.add('hide');
                hideTimeout = setTimeout(function () {
                    skinColorPicker.style.display = 'none';
                    skinColorPicker.classList.remove('hide');
                    Animate = false;
                    hideTimeout = null;
                }, 200);
            }

            characterPreview.addEventListener('click', function (e) {
                e.stopPropagation();
                if (skinColorPicker.classList.contains('show')) {
                    hidePicker();
                } else {
                    showPicker();
                }
            });

            document.addEventListener('click', function (e) {
                if (skinColorPicker && skinColorPicker.classList.contains('show')) {
                    if (!skinColorPicker.contains(e.target) && !characterPreview.contains(e.target)) {
                        hidePicker();
                    }
                }
            });

            var originalSelectSkinColor = window.selectSkinColor;
            window.selectSkinColor = function (index) {
                originalSelectSkinColor(index);
                drawCharacterPreview();
                hidePicker();
            };
        } else {
            var originalSelectSkinColor = window.selectSkinColor;
            window.selectSkinColor = function (index) {
                originalSelectSkinColor(index);
                drawCharacterPreview();
            };
        }
    }

    // Weapon upgrade slider
    var weaponUpgradeSlider = document.getElementById('weaponUpgradeSlider');
    var weaponUpgradeValue = document.getElementById('weaponUpgradeValue');

    if (weaponUpgradeSlider && weaponUpgradeValue) {
        weaponUpgradeSlider.addEventListener('input', function () {
            weaponUpgradeValue.textContent = this.value;
        });
    }
}

const PanelUI = (() => {
    const fadeRadius = 100;
    const keys = ["info", "youtuber"];
    const state = {
        info: false,
        youtuber: false
    };
    const dom = {};

    function init() {
        dom.infoButton = document.getElementById('infoPanelToggle');
        dom.infoPanel = document.getElementById('linksExpandedPanel');
        dom.youtuberButton = document.getElementById('youtuberPanelToggle');
        dom.youtuberPanel = document.getElementById('youtuberExpandedPanel');
        dom.youtuberLinks = document.getElementById('youtuberLinks');
        dom.versionElement = document.getElementById('versionText');

        if (!dom.infoButton || !dom.infoPanel || !dom.youtuberButton || !dom.youtuberPanel) {
            return;
        }

        dom.infoPanel.classList.add('hidden');
        dom.youtuberPanel.classList.add('hidden');

        bindToggle('info');
        bindToggle('youtuber');

        document.addEventListener('click', handleDocumentClick);
        document.addEventListener('mousemove', handleMouseMove);

        if (dom.versionElement) {
            dom.versionElement.addEventListener('click', (event) => {
                event.preventDefault();
                window.open('./docs/versions.txt', '_blank');
            });
        }

        if (dom.youtuberLinks) {
            renderYoutuberLinks();
        }
    }

    function bindToggle(key) {
        const button = dom[key + 'Button'];
        button.addEventListener('click', (event) => {
            event.stopPropagation();
            setPanelState(key, !state[key]);
        });
    }

    function setPanelState(key, isOpen) {
        state[key] = isOpen;
        const panel = dom[key + 'Panel'];
        panel.classList.toggle('hidden', !isOpen);
        panel.classList.toggle('visible', isOpen);
        if (isOpen) {
            dom[key + 'Button'].style.opacity = '1';
        }
    }

    function handleDocumentClick(event) {
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (state[key]) {
                const panel = dom[key + 'Panel'];
                const button = dom[key + 'Button'];
                if (!panel.contains(event.target) && !button.contains(event.target)) {
                    setPanelState(key, false);
                }
            }
        }
    }

    function handleMouseMove(event) {
        for (let i = 0; i < keys.length; i++) {
            updateButtonOpacity(keys[i], event);
        }
    }

    function updateButtonOpacity(key, event) {
        if (state[key]) {
            dom[key + 'Button'].style.opacity = '1';
            return;
        }
        const rect = dom[key + 'Button'].getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const centerY = rect.top + rect.height / 2;
        const distance = Math.hypot(event.clientX - centerX, event.clientY - centerY);
        dom[key + 'Button'].style.opacity = distance > fadeRadius ? '0.3' : '1';
    }

    function renderYoutuberLinks() {
        dom.youtuberLinks.textContent = '';
        const fragment = document.createDocumentFragment();
        for (let i = 0; i < youtuberList.length; i++) {
            fragment.appendChild(createYoutuberLink(youtuberList[i]));
        }
        dom.youtuberLinks.appendChild(fragment);
    }

    function createYoutuberLink(entry) {
        const linkEl = document.createElement('a');
        linkEl.href = entry.link;
        linkEl.target = '_blank';
        linkEl.rel = 'noopener noreferrer';
        linkEl.className = 'menuLink expandedPanelLink';
        linkEl.setAttribute('role', 'listitem');

        const svgNS = 'http://www.w3.org/2000/svg';
        const svgEl = document.createElementNS(svgNS, 'svg');
        svgEl.setAttribute('class', 'expandedPanelIcon');
        svgEl.setAttribute('viewBox', '0 0 24 24');
        svgEl.setAttribute('fill', 'currentColor');

        const pathEl = document.createElementNS(svgNS, 'path');
        pathEl.setAttribute('d', 'M10,16.5V7.5L16,12M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z');

        svgEl.appendChild(pathEl);
        linkEl.appendChild(svgEl);
        linkEl.appendChild(document.createTextNode(entry.name));

        return linkEl;
    }

    return { init };
})();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', PanelUI.init);
} else {
    PanelUI.init();
}

function showItemInfo(item, isWeapon, isStoreItem) {
    if (player && item) {
        UTILS.removeAllChildren(itemInfoHolder);
        itemInfoHolder.classList.add("visible");
        UTILS.generateElement({
            id: "itemInfoName",
            text: UTILS.capitalizeFirst(item.name),
            parent: itemInfoHolder
        });
        UTILS.generateElement({
            id: "itemInfoDesc",
            text: item.desc,
            parent: itemInfoHolder
        });
        if (isStoreItem) {
            if (item.price) {
                UTILS.generateElement({
                    class: "itemInfoReq",
                    text: "Price: " + item.price + " coins",
                    parent: itemInfoHolder
                });
            }
        } else if (isWeapon) {
            UTILS.generateElement({
                class: "itemInfoReq",
                text: !item.type ? "primary" : "secondary",
                parent: itemInfoHolder
            });
        } else {
            for (var i = 0; i < item.req.length; i += 2) {
                UTILS.generateElement({
                    class: "itemInfoReq",
                    html: item.req[i] + "<span class='itemInfoReqVal'> x" + item.req[i + 1] + "</span>",
                    parent: itemInfoHolder
                });
            }
            if (item.group.limit) {
                UTILS.generateElement({
                    class: "itemInfoLmt",
                    text: (player.itemCounts[item.group.id] || 0) + "/" + item.group.limit,
                    parent: itemInfoHolder
                });
            }
        }
    } else {
        itemInfoHolder.classList.remove("visible");
    }
}

var allianceNotifications = [];
var alliancePlayers = [];

function allianceNotification(sid, name) {
    allianceNotifications.push({
        sid: sid,
        name: name
    });
    updateNotifications();
}

function updateNotifications() {
    if (allianceNotifications[0]) {
        var tmpN = allianceNotifications[0];
        UTILS.removeAllChildren(notificationDisplay);
        notificationDisplay.style.display = "block";
        UTILS.generateElement({
            class: "notificationText",
            text: tmpN.name,
            parent: notificationDisplay
        });
        UTILS.generateElement({
            class: "notifButton",
            html: "<i class='material-icons' style='font-size:28px;color:#cc5151;'>&#xE14C;</i>",
            parent: notificationDisplay,
            onclick: function () {
                aJoinReq(0);
            },
            hookTouch: true
        });
        UTILS.generateElement({
            class: "notifButton",
            html: "<i class='material-icons' style='font-size:28px;color:#8ecc51;'>&#xE876;</i>",
            parent: notificationDisplay,
            onclick: function () {
                aJoinReq(1);
            },
            hookTouch: true
        });
    } else {
        notificationDisplay.style.display = "none";
    }
}

function addAlliance(data) {
    alliances.push(data);
    if (allianceMenu.style.display == "block") {
        showAllianceMenu();
    }
}

function setPlayerTeam(team, isOwner) {
    if (player) {
        player.team = team;
        player.isOwner = isOwner;
        if (allianceMenu.style.display == "block") {
            showAllianceMenu();
        }
    }
}

function setAlliancePlayers(data) {
    alliancePlayers = data;
    if (allianceMenu.style.display == "block") {
        showAllianceMenu();
    }
}

function deleteAlliance(sid) {
    for (var i = alliances.length - 1; i >= 0; i--) {
        if (alliances[i].sid == sid)
            alliances.splice(i, 1);
    }
    if (allianceMenu.style.display == "block") {
        showAllianceMenu();
    }
}

// Ограничение для allianceMenu, чтобы двигаться
function toggleAllianceMenu() {
    if (allianceMenu.style.display != "block") {
        showAllianceMenu();
    } else {
        allianceMenu.style.display = "none";
    }
}

function showAllianceMenu() {
    if (player && player.alive) {
        closeChat();
        storeMenu.style.display = "none";
        allianceMenu.style.display = "block";
        UTILS.removeAllChildren(allianceHolder);
        if (player.team) {
            for (var i = 0; i < alliancePlayers.length; i += 2) {
                (function (i) {
                    var tmp = UTILS.generateElement({
                        class: "allianceItem",
                        style: "color:" + (alliancePlayers[i] == player.sid ? "#fff" : "rgba(255,255,255,0.6)"),
                        text: alliancePlayers[i + 1],
                        parent: allianceHolder
                    });
                    if (player.isOwner && alliancePlayers[i] != player.sid) {
                        UTILS.generateElement({
                            class: "joinAlBtn",
                            text: "Kick",
                            onclick: function () {
                                kickFromClan(alliancePlayers[i]);
                            },
                            hookTouch: true,
                            parent: tmp
                        });
                    }
                })(i);
            }
        } else {
            if (alliances.length) {
                for (var i = 0; i < alliances.length; ++i) {
                    (function (i) {
                        var tmp = UTILS.generateElement({
                            class: "allianceItem",
                            style: "color:" + (alliances[i].sid == player.team ? "#fff" : "rgba(255,255,255,0.6)"),
                            text: alliances[i].sid,
                            parent: allianceHolder
                        });
                        UTILS.generateElement({
                            class: "joinAlBtn",
                            text: "Join",
                            onclick: function () {
                                sendJoin(i);
                            },
                            hookTouch: true,
                            parent: tmp
                        });
                    })(i);
                }
            } else {
                UTILS.generateElement({
                    class: "allianceItem",
                    text: "No Tribes Yet",
                    parent: allianceHolder
                });
            }
        }
        UTILS.removeAllChildren(allianceManager);
        if (player.team) {
            UTILS.generateElement({
                class: "allianceButtonM",
                style: "width: 360px",
                text: player.isOwner ? "Delete Tribe" : "Leave Tribe",
                onclick: function () {
                    leaveAlliance()
                },
                hookTouch: true,
                parent: allianceManager
            });
        } else {
            UTILS.generateElement({
                tag: "input",
                type: "text",
                id: "allianceInput",
                maxLength: 7,
                placeholder: "unique name",
                ontouchstart: function (ev) {
                    ev.preventDefault();
                    var newValue = prompt("unique name", ev.currentTarget.value);
                    ev.currentTarget.value = newValue.slice(0, 7);
                },
                parent: allianceManager
            });
            UTILS.generateElement({
                tag: "div",
                class: "allianceButtonM",
                style: "width: 140px;",
                text: "Create",
                onclick: function () {
                    createAlliance();
                },
                hookTouch: true,
                parent: allianceManager
            });
        }
    }
}

function aJoinReq(join) {
    io.send("P", allianceNotifications[0].sid, join);
    allianceNotifications.splice(0, 1);
    updateNotifications();
}

function kickFromClan(sid) {
    io.send("P", sid);
}

function sendJoin(index) {
    io.send("b", alliances[index].sid);
}

function createAlliance() {
    io.send("L", document.getElementById("allianceInput").value);
}

function leaveAlliance() {
    allianceNotifications = [];
    updateNotifications();
    io.send("N");
}

var lastDeath;
var minimapData;
var mapMarker;
var mapPings = [];
var tmpPing;

class MapPing {
    constructor() {
        this.init = function (x, y) {
            this.scale = 0;
            this.x = x;
            this.y = y;
            this.active = true;
        };
        this.update = function (ctxt, delta) {
            if (this.active) {
                this.scale += 0.05 * delta;
                if (this.scale >= config.mapPingScale) {
                    this.active = false;
                } else {
                    ctxt.globalAlpha = (1 - Math.max(0, this.scale / config.mapPingScale));
                    ctxt.beginPath();
                    ctxt.arc((this.x / config.mapScale) * mapDisplay.width, (this.y / config.mapScale) * mapDisplay.width, this.scale, 0, 2 * Math.PI);
                    ctxt.stroke();
                }
            }
        };
    }
}

var MiniMapPing = new MapPing();

(function () {
    if (MiniMapPing == undefined || MiniMapPing == null) {
        return false;
    }
    return true;
})();

function pingMap(x, y) {
    for (var i = 0; i < mapPings.length; ++i) {
        if (!mapPings[i].active) {
            tmpPing = mapPings[i];
            break;
        }
    }
    if (!tmpPing) {
        tmpPing = new MapPing();
        mapPings.push(tmpPing);
    }
    tmpPing.init(x, y);
}

function updateMapMarker() {
    if (!mapMarker) {
        mapMarker = {};
    }
    mapMarker.x = player.x;
    mapMarker.y = player.y;
}

function updateMinimap(data) {
    minimapData = data;
}

function renderMinimap(delta) {
    if (player && (player.alive || isSpectating)) {
        mapContext.clearRect(0, 0, mapDisplay.width, mapDisplay.height);

        mapContext.strokeStyle = "#fff";
        mapContext.lineWidth = 4;
        for (var i = 0; i < mapPings.length; ++i) {
            tmpPing = mapPings[i];
            tmpPing.update(mapContext, delta);
        }

        mapContext.globalAlpha = 1;
        mapContext.fillStyle = "#fff";
        
        var displayX = player.x;
        var displayY = player.y;
        
        if (isSpectating && spectateTarget !== null) {
            var spectatedPlayer = findPlayerBySID(spectateTarget);
            if (spectatedPlayer) {
                displayX = spectatedPlayer.x;
                displayY = spectatedPlayer.y;
            }
        }
        
        renderCircle((displayX / config.mapScale) * mapDisplay.width, (displayY / config.mapScale) * mapDisplay.height, 7, mapContext, true);
        mapContext.fillStyle = "rgba(255,255,255,0.35)";
        if ((player.team || config.isSandbox) && minimapData) {
            for (var i = 0; i < minimapData.length;) {
                renderCircle((minimapData[i] / config.mapScale) * mapDisplay.width, (minimapData[i + 1] / config.mapScale) * mapDisplay.height, 7, mapContext, true);
                i += 2;
            }
        }

        if (lastDeath) {
            mapContext.fillStyle = "#fc5553";
            mapContext.font = "34px Hammersmith One";
            mapContext.textBaseline = "middle";
            mapContext.textAlign = "center";
            mapContext.fillText("x", (lastDeath.x / config.mapScale) * mapDisplay.width, (lastDeath.y / config.mapScale) * mapDisplay.height);
        }

        if (mapMarker) {
            mapContext.fillStyle = "#fff";
            mapContext.font = "34px Hammersmith One";
            mapContext.textBaseline = "middle";
            mapContext.textAlign = "center";
            mapContext.fillText("x", (mapMarker.x / config.mapScale) * mapDisplay.width, (mapMarker.y / config.mapScale) * mapDisplay.height);
        }
    }
}

var currentStoreIndex = 0;

function changeStoreIndex(index) {
    if (currentStoreIndex != index) {
        currentStoreIndex = index;
        generateStoreList();
    }
    updateStoreTabs();
}

function toggleStoreMenu() {
    if (storeMenu.style.display != "block") {
        storeMenu.style.display = "block";
        allianceMenu.style.display = "none";
        closeChat();
        generateStoreList();
        updateStoreTabs();
    } else {
        storeMenu.style.display = "none";
    }
}

function updateStoreItems(type, id, index) {
    if (index) {
        if (!type) {
            player.tails[id] = 1;
        } else {
            player.tailIndex = id;
        }
    } else {
        if (!type) {
            player.skins[id] = 1;
        } else {
            player.skinIndex = id;
        }
    }
    if (storeMenu.style.display == "block") {
        generateStoreList();
    }
}

function updateStoreTabs() {
    if (!storeMenu) return;
    var tabs = storeMenu.querySelectorAll(".storeTab");
    for (var i = 0; i < tabs.length; i++) {
        if (i === currentStoreIndex) {
            tabs[i].classList.add("active");
        } else {
            tabs[i].classList.remove("active");
        }
    }
}

(function initStoreTabListeners() {
    var tabs = document.querySelectorAll(".storeTab[data-index]");
    tabs.forEach(function(tab) {
        tab.addEventListener("click", function() {
            var index = parseInt(this.getAttribute("data-index"), 10);
            changeStoreIndex(index);
        });
    });
})();

function generateStoreList() {
    if (player) {
        UTILS.removeAllChildren(storeHolder);
        var index = currentStoreIndex;
        var tmpArray = index ? accessories : hats;
        for (var i = 0; i < tmpArray.length; ++i) {
            if (!tmpArray[i].dontSell) {
                (function (i) {
                    var tmp = UTILS.generateElement({
                        id: "storeDisplay" + i,
                        class: "storeItem",
                        onmouseout: function () {
                            if (!hideShopDescriptionsEnabled) {
                                showItemInfo();
                            }
                        },
                        onmouseover: function () {
                            if (!hideShopDescriptionsEnabled) {
                                showItemInfo(tmpArray[i], false, true);
                            }
                        },
                        parent: storeHolder
                    });
                    UTILS.hookTouchEvents(tmp, true);
                    var defaultSrc = "../img/" + (index ? "accessories/access_" : "hats/hat_") + tmpArray[i].id + (tmpArray[i].topSprite ? "_p" : "") + ".png";
                    var texturePackKey = (index ? "access_" : "hat_") + tmpArray[i].id + (tmpArray[i].topSprite ? "_p" : "");
                    var texturePackSrc = getTexturePackUrl(index ? "accessories" : "hats", texturePackKey);
                    UTILS.generateElement({
                        tag: "img",
                        class: "hatPreview",
                        src: texturePackSrc || defaultSrc,
                        parent: tmp
                    });
                    var displayName = tmpArray[i].name;
                    if (invisibleShopEnabled || window.invisibleShopEnabled) {
                        displayName = displayName.split(" ")[0];
                    }
                    UTILS.generateElement({
                        tag: "span",
                        text: displayName,
                        parent: tmp
                    });
                    if (index ? (!player.tails[tmpArray[i].id]) : (!player.skins[tmpArray[i].id])) {
                        UTILS.generateElement({
                            class: "joinAlBtn",
                            style: "margin-top: 5px",
                            text: "Buy",
                            onclick: function () {
                                storeBuy(tmpArray[i].id, index);
                            },
                            hookTouch: true,
                            parent: tmp
                        });
                        UTILS.generateElement({
                            tag: "span",
                            class: "itemPrice",
                            text: tmpArray[i].price,
                            parent: tmp
                        })
                    } else if ((index ? player.tailIndex : player.skinIndex) == tmpArray[i].id) {
                        UTILS.generateElement({
                            class: "joinAlBtn",
                            style: "margin-top: 5px",
                            text: "Unequip",
                            onclick: function () {
                                storeEquip(0, index);
                            },
                            hookTouch: true,
                            parent: tmp
                        });
                    } else {
                        UTILS.generateElement({
                            class: "joinAlBtn",
                            style: "margin-top: 5px",
                            text: "Equip",
                            onclick: function () {
                                storeEquip(tmpArray[i].id, index);
                            },
                            hookTouch: true,
                            parent: tmp
                        });
                    }
                })(i);
            }
        }
    }
}

function storeEquip(id, index) {
    io.send("c", 0, id, index);
}

function storeBuy(id, index) {
    io.send("c", 1, id, index);
}

function hideAllWindows() {
    storeMenu.style.display = "none";
    allianceMenu.style.display = "none";
    closeChat();
    upgradeHolder.style.display = "none";
    upgradeCounter.style.display = "none";
}

function prepareUI() {
    var savedNativeValue = getSavedVal("native_resolution");
    if (!savedNativeValue) {
        setUseNativeResolution(typeof cordova !== "undefined"); // Only default to native if on mobile
    } else {
        setUseNativeResolution(savedNativeValue == "true");
    }

    showPing = getSavedVal("show_ping") == "true";
    updatePerformancePanelVisibility();

    setInterval(function () {
        if (window.cordova) {
            document.getElementById("downloadButtonContainer").classList.add("cordova");
            document.getElementById("mobileDownloadButtonContainer").classList.add("cordova");
        }
    }, 1000);

    updateSkinColorPicker();

    UTILS.removeAllChildren(actionBar);
    for (var i = 0; i < (items.weapons.length + items.list.length); ++i) {
        (function (i) {
            UTILS.generateElement({
                id: "actionBarItem" + i,
                class: "actionBarItem",
                style: "display:none",
                onmouseout: function () {
                    showItemInfo();
                },
                parent: actionBar
            });
        })(i);
    }
    for (var i = 0; i < (items.list.length + items.weapons.length); ++i) {
        (function (i) {
            var tmpCanvas = document.createElement('canvas');
            tmpCanvas.width = tmpCanvas.height = 66;
            var tmpContext = tmpCanvas.getContext('2d');
            tmpContext.translate((tmpCanvas.width / 2), (tmpCanvas.height / 2));
            tmpContext.imageSmoothingEnabled = false;
            tmpContext.webkitImageSmoothingEnabled = false;
            tmpContext.mozImageSmoothingEnabled = false;
            if (items.weapons[i]) {
                tmpContext.rotate((Math.PI / 4) + Math.PI);
                var tmpSprite = new Image();
                toolSprites[items.weapons[i].src] = tmpSprite;
                tmpSprite.onload = function () {
                    this.isLoaded = true;
                    var tmpPad = 1 / (this.height / this.width);
                    var tmpMlt = (items.weapons[i].iPad || 1);
                    tmpContext.drawImage(this, -(tmpCanvas.width * tmpMlt * config.iconPad * tmpPad) / 2, -(tmpCanvas.height * tmpMlt * config.iconPad) / 2, tmpCanvas.width * tmpMlt * tmpPad * config.iconPad, tmpCanvas.height * tmpMlt * config.iconPad);
                    tmpContext.fillStyle = "rgba(0, 0, 70, 0.1)";
                    tmpContext.globalCompositeOperation = "source-atop";
                    tmpContext.fillRect(-tmpCanvas.width / 2, -tmpCanvas.height / 2, tmpCanvas.width, tmpCanvas.height);
                    document.getElementById('actionBarItem' + i).style.backgroundImage = "url(" + tmpCanvas.toDataURL() + ")";
                };
                tmpSprite.src = ".././img/weapons/" + items.weapons[i].src + ".png";
                var tmpUnit = document.getElementById('actionBarItem' + i);
                tmpUnit.onmouseover = UTILS.checkTrusted(function () {
                    showItemInfo(items.weapons[i], true);
                });
                tmpUnit.onclick = UTILS.checkTrusted(function () {
                    selectToBuild(i, true);
                });
                UTILS.hookTouchEvents(tmpUnit);
            } else {
                var tmpSprite = getItemSprite(items.list[i - items.weapons.length], true);
                var tmpScale = Math.min(tmpCanvas.width - config.iconPadding, tmpSprite.width);
                tmpContext.globalAlpha = 1;
                tmpContext.drawImage(tmpSprite, -tmpScale / 2, -tmpScale / 2, tmpScale, tmpScale);
                tmpContext.fillStyle = "rgba(0, 0, 70, 0.1)";
                tmpContext.globalCompositeOperation = "source-atop";
                tmpContext.fillRect(-tmpScale / 2, -tmpScale / 2, tmpScale, tmpScale);
                document.getElementById('actionBarItem' + i).style.backgroundImage = "url(" + tmpCanvas.toDataURL() + ")";
                var tmpUnit = document.getElementById('actionBarItem' + i);
                tmpUnit.onmouseover = UTILS.checkTrusted(function () {
                    showItemInfo(items.list[i - items.weapons.length]);
                });
                tmpUnit.onclick = UTILS.checkTrusted(function () {
                    selectToBuild(i - items.weapons.length);
                });
                UTILS.hookTouchEvents(tmpUnit);
            }
        })(i);
    }

    nameInput.ontouchstart = UTILS.checkTrusted(function (e) {
        e.preventDefault();
        var newValue = prompt("enter name", e.currentTarget.value);
        e.currentTarget.value = newValue.slice(0, 15);
    });

    nativeResolutionCheckbox.checked = useNativeResolution;
    nativeResolutionCheckbox.onchange = UTILS.checkTrusted(function (e) {
        setUseNativeResolution(e.target.checked);
        debouncedSaveSettings({ nativeResolution: e.target.checked });
    });
    showPingCheckbox.checked = showPing;
    showPingCheckbox.onchange = UTILS.checkTrusted(function (e) {
        showPing = showPingCheckbox.checked;
        saveVal("show_ping", showPing ? "true" : "false");
        updatePerformancePanelVisibility();
        debouncedSaveSettings({ showPing: showPingCheckbox.checked });
    });
}

function updateItems(data, wpn) {
    if (isSpectating && spectateTarget !== null) {
        if (data) {
            if (wpn) {
                spectateData.weapons = data;
            } else {
                spectateData.items = data;
            }
        }
        for (var i = 0; i < items.list.length; ++i) {
            var tmpI = (items.weapons.length + i);
            document.getElementById("actionBarItem" + tmpI).style.display = (spectateData.items && spectateData.items.indexOf(items.list[i].id) >= 0) ? "inline-block" : "none";
        }
        for (var i = 0; i < items.weapons.length; ++i) {
            document.getElementById("actionBarItem" + i).style.display = (spectateData.weapons && spectateData.weapons[items.weapons[i].type] == items.weapons[i].id) ? "inline-block" : "none";
        }
        return;
    }
    if (data) {
        if (wpn) {
            player.weapons = data;
        } else player.items = data;
    }
    if (!player) return;
    for (var i = 0; i < items.list.length; ++i) {
        var tmpI = (items.weapons.length + i);
        document.getElementById("actionBarItem" + tmpI).style.display = (player.items && player.items.indexOf(items.list[i].id) >= 0) ? "inline-block" : "none";
    }
    for (var i = 0; i < items.weapons.length; ++i) {
        document.getElementById("actionBarItem" + i).style.display = (player.weapons && player.weapons[items.weapons[i].type] == items.weapons[i].id) ? "inline-block" : "none";
    }
    updateActionBarItemCounts();
}

function setUseNativeResolution(useNative) {
    useNativeResolution = useNative;
    pixelDensity = useNative ? (window.devicePixelRatio || 1) : 1;
    nativeResolutionCheckbox.checked = useNative;
    saveVal("native_resolution", useNative.toString());
    resize();
}

function updateGuide() {
    if (usingTouch) {
        guideCard.classList.add("touch");
    } else {
        guideCard.classList.remove("touch");
    }
}

function toggleSettings() {
    if (guideCard.classList.contains("showing")) {
        guideCard.classList.remove("showing");
        if (settingsButtonTitle) settingsButtonTitle.innerText = "Settings";
    } else {
        guideCard.classList.add("showing");
        if (settingsButtonTitle) settingsButtonTitle.innerText = "Close";
    }
}

function updateSkinColorPicker() {
    if (!skinColorHolder) return;
    skinColorHolder.textContent = '';
    for (var i = 0; i < config.skinColors.length; ++i) {
        var colorDiv = document.createElement('div');
        colorDiv.className = i == skinColor ? 'skinColorItem activeSkin' : 'skinColorItem';
        colorDiv.style.backgroundColor = config.skinColors[i];
        (function(index) {
            colorDiv.onclick = function() {
                selectSkinColor(index);
            };
        })(i);
        colorDiv.textContent = ' ';
        skinColorHolder.appendChild(colorDiv);
    }
}

function selectSkinColor(index) {
    skinColor = index;
    updateSkinColorPicker();
}

var chatBox = document.getElementById("chatBox");
var chatHolder = document.getElementById("chatHolder");
var chatFilter = new Filter();

if (chatBox) {
    chatBox.addEventListener("input", function() {
        if (chatBox.value.startsWith("/")) {
            chatBox.style.borderColor = "#f5a623";
            chatBox.style.backgroundColor = "rgba(245, 166, 35, 0.1)";
            chatBox.placeholder = "Command mode...";
        } else {
            if (chatBox.value.length > 30) {
                chatBox.value = chatBox.value.slice(0, 30);
            }
            chatBox.style.borderColor = "";
            chatBox.style.backgroundColor = "";
            chatBox.placeholder = "";
        }
    });
}

function toggleChat() {
    if (!usingTouch) {
        if (chatHolder.style.display == "block") {
            if (chatBox.value) {
                sendChat(chatBox.value);
            }
            closeChat();
        } else {
            storeMenu.style.display = "none";
            allianceMenu.style.display = "none";
            chatHolder.style.display = "block";
            chatBox.focus();
            resetMoveDir();
            // И нужно ещё убрать это для чата
        }
    } else {
        setTimeout(function () { // Timeout lets the `hookTouchEvents` function exit
            var chatMessage = prompt("chat message");
            if (chatMessage) {
                sendChat(chatMessage);
            }
        }, 1);
    }
    chatBox.value = "";
}

function sendChat(message) {
    var isCommand = message.startsWith("/");
    var trimmedMessage = isCommand ? message : message.slice(0, 30);
    io.send("6", trimmedMessage);
    if (isCommand) {
        return;
    }
}

function closeChat() {
    chatBox.value = "";
    chatHolder.style.display = "none";
    if (chatBox) {
        chatBox.style.borderColor = "";
        chatBox.style.backgroundColor = "";
        chatBox.placeholder = "";
    }
}

function checkProfanityString(text) {
    var result = text;
    for (var i = 0; i < chatFilter.list.length; ++i) {
        var term = chatFilter.list[i];
        if (!term) {
            continue;
        }
        var mask = buildProfanityMask(term.length);
        var escapedTerm = escapeRegExp(term);
        var re = new RegExp(escapedTerm, "gi");
        result = result.replace(re, mask);
    }
    return result;
}

function buildProfanityMask(length) {
    if (!length) {
        return "";
    }
    var mask = "M";
    for (var i = 1; i < length; i++) {
        mask += "o";
    }
    return mask;
}

function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function receiveChat(sid, message) {
    var tmpPlayer = findPlayerBySID(sid);
    if (tmpPlayer) {
        tmpPlayer.chatMessage = checkProfanityString(message);
        tmpPlayer.chatCountdown = config.chatCountdown;
    }
}

function receiveCommandResponse(message) {
    showTempText(message, maxScreenWidth / 2, 120, 3000, "#fff", 28);
}

var tempTextElements = [];

function showTempText(text, x, y, duration, color, fontSize) {
    var element = {
        text: text,
        x: x,
        y: y,
        alpha: 1,
        duration: duration,
        elapsed: 0,
        color: color || "#fff",
        fontSize: fontSize || 24
    };
    tempTextElements.push(element);
}

window.addEventListener('resize', UTILS.checkTrusted(resize));

function resize() {
    screenWidth = window.innerWidth;
    screenHeight = window.innerHeight;
    var scaleFillNative = Math.max(screenWidth / maxScreenWidth, screenHeight / maxScreenHeight) * pixelDensity;
    gameCanvas.width = screenWidth * pixelDensity;
    gameCanvas.height = screenHeight * pixelDensity;
    gameCanvas.style.width = screenWidth + "px";
    gameCanvas.style.height = screenHeight + "px";
    mainContext.setTransform(scaleFillNative, 0, 0, scaleFillNative, (screenWidth * pixelDensity - (maxScreenWidth * scaleFillNative)) / 2, (screenHeight * pixelDensity - (maxScreenHeight * scaleFillNative)) / 2);
}

resize();

var usingTouch;
setUsingTouch(false);

function setUsingTouch(using) {
    usingTouch = using;
    updateGuide();
}

window.setUsingTouch = setUsingTouch;

gameCanvas.addEventListener('touchmove', UTILS.checkTrusted(touchMove), false);

function touchMove(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    setUsingTouch(true);
    for (var i = 0; i < ev.changedTouches.length; i++) {
        var t = ev.changedTouches[i];
        if (t.identifier == controllingTouch.id) {
            controllingTouch.currentX = t.pageX;
            controllingTouch.currentY = t.pageY;
            sendMoveDir();
        } else if (t.identifier == attackingTouch.id) {
            attackingTouch.currentX = t.pageX;
            attackingTouch.currentY = t.pageY;
            attackState = 1;
        }
    }
}

gameCanvas.addEventListener('touchstart', UTILS.checkTrusted(touchStart), false);

function touchStart(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    setUsingTouch(true);
    for (var i = 0; i < ev.changedTouches.length; i++) {
        var t = ev.changedTouches[i];
        if (t.pageX < document.body.scrollWidth / 2 && controllingTouch.id == -1) {
            controllingTouch.id = t.identifier;
            controllingTouch.startX = controllingTouch.currentX = t.pageX;
            controllingTouch.startY = controllingTouch.currentY = t.pageY;
            sendMoveDir();
        } else if (t.pageX > document.body.scrollWidth / 2 && attackingTouch.id == -1) {
            attackingTouch.id = t.identifier;
            attackingTouch.startX = attackingTouch.currentX = t.pageX;
            attackingTouch.startY = attackingTouch.currentY = t.pageY;
            if (player.buildIndex < 0) {
                attackState = 1;
                sendAtckState();
            }
        }
    }
}

gameCanvas.addEventListener('touchend', UTILS.checkTrusted(touchEnd), false);
gameCanvas.addEventListener('touchcancel', UTILS.checkTrusted(touchEnd), false);
gameCanvas.addEventListener('touchleave', UTILS.checkTrusted(touchEnd), false);

function touchEnd(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    setUsingTouch(true);
    for (var i = 0; i < ev.changedTouches.length; i++) {
        var t = ev.changedTouches[i];
        if (t.identifier == controllingTouch.id) {
            controllingTouch.id = -1;
            sendMoveDir();
        } else if (t.identifier == attackingTouch.id) {
            attackingTouch.id = -1;
            if (player.buildIndex >= 0) {
                attackState = 1;
                sendAtckState();
            }
            attackState = 0;
            sendAtckState();
        }
    }
}

gameCanvas.addEventListener('mousemove', gameInput, false);

function gameInput(e) {
    e.preventDefault();
    e.stopPropagation();
    setUsingTouch(false);
    mouseX = e.clientX;
    mouseY = e.clientY;
}

gameCanvas.addEventListener('mousedown', mouseDown, false);
function mouseDown(e) {
    setUsingTouch(false);
    attackState = 1;
    sendAtckState();
}

gameCanvas.addEventListener('mouseup', mouseUp, false);
function mouseUp(e) {
    setUsingTouch(false);
    attackState = 0;
    sendAtckState();
}

function getMoveDir() {
    var dx = 0;
    var dy = 0;
    if (controllingTouch.id != -1) {
        dx += controllingTouch.currentX - controllingTouch.startX;
        dy += controllingTouch.currentY - controllingTouch.startY;
    } else {
        for (var key in moveKeys) {
            var tmpDir = moveKeys[key];
            dx += !!keys[key] * tmpDir[0];
            dy += !!keys[key] * tmpDir[1];
        }
    }
    return (dx == 0 && dy == 0) ? undefined : UTILS.fixTo(Math.atan2(dy, dx), 2);
}

var lastDir;

function getAttackDir() {
    if (!player)
        return 0;
    if (attackingTouch.id != -1) {
        lastDir = Math.atan2(attackingTouch.currentY - attackingTouch.startY, attackingTouch.currentX - attackingTouch.startX);
    } else if (!player.lockDir && !usingTouch) {
        lastDir = Math.atan2(mouseY - (screenHeight / 2), mouseX - (screenWidth / 2));
    }
    return UTILS.fixTo(lastDir || 0, 2);
}

var keys = {};
var moveKeys = {
    87: [0, -1],
    38: [0, -1],
    83: [0, 1],
    40: [0, 1],
    65: [-1, 0],
    37: [-1, 0],
    68: [1, 0],
    39: [1, 0]
};

function resetMoveDir() {
    keys = {};
    io.send("e");
}

// Тут можно убрать чтобы человек двигался при открытом чате
function keysActive() {
    return (chatHolder.style.display != "block");
}

function getItemByGroup(groupId) {
    for (var i = 0; i < items.list.length; i++) {
        if (items.list[i].group && items.list[i].group.id === groupId) {
            if (player.items.indexOf(items.list[i].id) >= 0) {
                return items.list[i].id;
            }
        }
    }
    return null;
}

function keyDown(event) {
    var keyNum = event.which || event.keyCode || 0;
    if (keyNum == 27) {
        hideAllWindows();
    } else if (player && player.alive && keysActive()) {
        if (!keys[keyNum]) {
            keys[keyNum] = 1;
            if (keyNum == gameKeybinds.autoAttack) {
                sendAutoGather();
            } else if (keyNum == gameKeybinds.mapMarker) {
                updateMapMarker();
            } else if (keyNum == gameKeybinds.lockRotation) {
                sendLockDir();
            } else if (player.weapons[keyNum - 49] != undefined) {
                selectToBuild(player.weapons[keyNum - 49], true);
            } else if (player.items[keyNum - 49 - player.weapons.length] != undefined) {
                selectToBuild(player.items[keyNum - 49 - player.weapons.length]);
            } else if (keyNum == gameKeybinds.food) {
                selectToBuild(player.items[0]);
            } else if (keyNum == gameKeybinds.mapPing) {
                sendMapPing();
            } else if (keyNum == gameKeybinds.turrets) {
                var turretItem = getItemByGroup(7);
                if (turretItem !== null) {
                    selectToBuild(turretItem);
                } else {
                    var teleporterItem = getItemByGroup(13);
                    if (teleporterItem !== null) selectToBuild(teleporterItem);
                }
            } else if (keyNum == gameKeybinds.windmills) {
                var millItem = getItemByGroup(3);
                if (millItem !== null) selectToBuild(millItem);
            } else if (keyNum == gameKeybinds.trap) {
                var trapItem = getItemByGroup(5);
                if (trapItem !== null) {
                    selectToBuild(trapItem);
                } else {
                    var boostItem = getItemByGroup(6);
                    if (boostItem !== null) selectToBuild(boostItem);
                }
            } else if (keyNum == gameKeybinds.spikes) {
                var spikeItem = getItemByGroup(2);
                if (spikeItem !== null) selectToBuild(spikeItem);
            } else if (keyNum == gameKeybinds.walls) {
                var wallItem = getItemByGroup(1);
                if (wallItem !== null) selectToBuild(wallItem);
            } else if (keyNum == gameKeybinds.openShop && gameKeybinds.openShop > 0) {
                toggleStoreMenu();
            } else if (keyNum == gameKeybinds.openTribe && gameKeybinds.openTribe > 0) {
                toggleAllianceMenu();
            } else if (moveKeys[keyNum]) {
                sendMoveDir();
            } else if (keyNum == 32) {
                attackState = 1;
                sendAtckState();
                updateClientCps();
            }
        }
    }
}

window.addEventListener('keydown', UTILS.checkTrusted(keyDown));

function keyUp(event) {
    if (player && player.alive) {
        var keyNum = event.which || event.keyCode || 0;
        if (keyNum == gameKeybinds.openChat) {
            toggleChat();
        } else if (keysActive()) {
            if (keys[keyNum]) {
                keys[keyNum] = 0;
                if (moveKeys[keyNum]) {
                    sendMoveDir();
                } else if (keyNum == 32) {
                    attackState = 0;
                    sendAtckState();
                }
            }
        }
    }
}

window.addEventListener('keyup', UTILS.checkTrusted(keyUp));

function sendAtckState() {
    if (player && player.alive) {
        if (attackState === 1) {
            recordClickEvent();
        }
        io.send("F", attackState, getAttackDir());
    }
}

var lastMoveDir = undefined;

function sendMoveDir() {
    var newMoveDir = getMoveDir();
    if (lastMoveDir == undefined || newMoveDir == undefined || Math.abs(newMoveDir - lastMoveDir) > 0.3) {
        io.send("9", newMoveDir);
        lastMoveDir = newMoveDir;
    }
}

function sendLockDir() {
    player.lockDir = player.lockDir ? 0 : 1;
    io.send("K", 0);
}

function sendMapPing() {
    io.send("S", 1);
}

function sendAutoGather() {
    io.send("K", 1);
}

function selectToBuild(index, wpn) {
    io.send("z", index, wpn);
}

function enterGame() {
    saveVal("moo_name", nameInput.value);
    if (!inGame && socketReady()) {
        inGame = true;
        showLoadingText("Loading...");
        io.send("M", {
            name: nameInput.value,
            moofoll: moofoll,
            skin: skinColor,
            authToken: authToken
        });
    }
}

var firstSetup = true;

function setupGame(yourSID) {
    loadingText.style.display = "none";
    menuCardHolder.style.display = "flex";
    mainMenu.style.display = "none";
    keys = {};
    playerSID = yourSID;
    attackState = 0;
    inGame = true;
    if (firstSetup) {
        firstSetup = false;
        gameObjects.length = 0;
    }
}

function showText(x, y, value, type) {
    textManager.showText(x, y, 50, 0.18, 500, Math.abs(value), (value >= 0) ? "#fff" : "#8ecc51");
}

var deathTextScale = 99999;

function killPlayer() {
    inGame = false;
    try {
        factorem.refreshAds([2], true);
    } catch (e) { };
    gameUI.style.display = "none";
    hideAllWindows();
    lastDeath = {
        x: player.x,
        y: player.y
    };
    loadingText.style.display = "none";
    diedText.style.display = "block";
    diedText.style.fontSize = "0px";
    deathTextScale = 0;
    setTimeout(refreshAccountStats, 500);
    setTimeout(function () {
        menuCardHolder.style.display = "flex";
        mainMenu.style.display = "block";
        diedText.style.display = "none";
    }, config.deathFadeout);
    updateServerList();
}

function refreshAccountStats() {
    if (authToken && currentAccount) {
        authMe().then(function(res) {
            if (res && res.account) {
                currentAccount = res.account;
                updateAccountUI();
            }
        }).catch(function(err) {
            console.log("Failed to refresh account stats:", err);
        });
    }
}

function handlePlayerDeath(cause, killerSid, killerName) {
    if (cause === undefined || cause === null) {
        killPlayer();
        return;
    }
    
    var enabled = (window.spectateConfirmEnabled !== undefined) ? window.spectateConfirmEnabled : spectateConfirmEnabled;
    if (cause === "player" && enabled && killerSid !== undefined) {
        showSpectateConfirmation(killerSid, killerName);
    } else {
        killPlayer();
    }
}

function showSpectateConfirmation(killerSid, killerName) {
    inGame = false;
    gameUI.style.display = "none";
    upgradeHolder.style.display = "none";
    upgradeCounter.style.display = "none";
    var confirmDialog = document.getElementById('spectateConfirmDialog');
    var targetNameSpan = document.getElementById('spectateTargetName');
    if (targetNameSpan) {
        targetNameSpan.textContent = killerName || "Unknown";
    }
    if (confirmDialog) {
        confirmDialog.style.display = "flex";
    }
    window.pendingSpectateTarget = { sid: killerSid, name: killerName };
}

function confirmSpectate() {
    var confirmDialog = document.getElementById('spectateConfirmDialog');
    if (confirmDialog) {
        confirmDialog.style.display = "none";
    }
    if (window.pendingSpectateTarget) {
        startSpectating(window.pendingSpectateTarget.sid, window.pendingSpectateTarget.name);
        window.pendingSpectateTarget = null;
    }
}
window.confirmSpectate = confirmSpectate;

function declineSpectate() {
    var confirmDialog = document.getElementById('spectateConfirmDialog');
    if (confirmDialog) {
        confirmDialog.style.display = "none";
    }
    window.pendingSpectateTarget = null;
    killPlayer();
}
window.declineSpectate = declineSpectate;

function startSpectating(targetSid, targetName) {
    isSpectating = true;
    spectateTarget = targetSid;
    spectateTargetName = targetName;
    spectateData.food = 0;
    spectateData.wood = 0;
    spectateData.stone = 0;
    spectateData.points = 0;
    spectateData.kills = 0;
    spectateData.items = null;
    spectateData.weapons = null;
    spectateData.XP = 0;
    spectateData.maxXP = 100;
    spectateData.age = 1;
    inGame = true;
    io.send("SP", targetSid);
    gameUI.style.display = "block";
    upgradeHolder.style.display = "none";
    upgradeCounter.style.display = "none";
    var spectateUI = document.getElementById('spectateUI');
    if (spectateUI) {
        spectateUI.style.display = "block";
        var spectatingName = document.getElementById('spectatingPlayerName');
        if (spectatingName) spectatingName.textContent = targetName;
    }
}

function handleSpectateChain(newKillerSid, newKillerName) {
    spectateTarget = newKillerSid;
    spectateTargetName = newKillerName;
    var spectatingName = document.getElementById('spectatingPlayerName');
    if (spectatingName) spectatingName.textContent = newKillerName;
    
    // Sync resource display to the new target's resources
    var newTarget = findPlayerBySID(newKillerSid);
    if (newTarget) {
        updateStatusDisplay();
    }
}

function handleSpectateEnd() {
    // Before ending spectate mode, save the spectated player's position for the death camera
    var spectatedPlayer = findPlayerBySID(spectateTarget);
    if (spectatedPlayer && player) {
        player.x = spectatedPlayer.x;
        player.y = spectatedPlayer.y;
    }
    
    isSpectating = false;
    spectateTarget = null;
    spectateTargetName = "";
    
    var spectateUI = document.getElementById('spectateUI');
    if (spectateUI) spectateUI.style.display = "none";
    
    killPlayer();
}

function stopSpectating() {
    isSpectating = false;
    spectateTarget = null;
    spectateTargetName = "";
    if (socketReady()) io.send("SX");
    
    var spectateUI = document.getElementById('spectateUI');
    if (spectateUI) spectateUI.style.display = "none";
}

function exitSpectateMode() {
    stopSpectating();
    killPlayer();
}

window.stopSpectating = stopSpectating;
window.exitSpectateMode = exitSpectateMode;
window.killPlayer = killPlayer;

function killObjects(sid) {
    if (player) {
        objectManager.removeAllItems(sid);
    }
}

function killObject(sid) {
    objectManager.disableBySid(sid);
}

function updateStatusDisplay() {
    if (isSpectating && spectateTarget !== null) {
        scoreDisplay.innerText = spectateData.points || 0;
        foodDisplay.innerText = spectateData.food || 0;
        woodDisplay.innerText = spectateData.wood || 0;
        stoneDisplay.innerText = spectateData.stone || 0;
        killCounter.innerText = spectateData.kills || 0;
        return;
    }
    if (!player) return;
    scoreDisplay.innerText = player.points || 0;
    foodDisplay.innerText = player.food || 0;
    woodDisplay.innerText = player.wood || 0;
    stoneDisplay.innerText = player.stone || 0;
    killCounter.innerText = player.kills || 0;
}

var iconSprites = {};
var icons = ["crown", "skull"];

function loadIcons() {
    for (var i = 0; i < icons.length; ++i) {
        var tmpSprite = new Image();
        tmpSprite.onload = function () {
            this.isLoaded = true;
        };
        tmpSprite.src = ".././img/icons/" + icons[i] + ".png";
        iconSprites[icons[i]] = tmpSprite;
    }
}

var tmpList = [];

function updateUpgrades(points, age) {
    player.upgradePoints = points;
    player.upgrAge = age;
    if (points > 0) {
        tmpList.length = 0;
        UTILS.removeAllChildren(upgradeHolder);
        for (var i = 0; i < items.weapons.length; ++i) {
            if (items.weapons[i].age == age && (items.weapons[i].pre == undefined || player.weapons.indexOf(items.weapons[i].pre) >= 0)) {
                var e = UTILS.generateElement({
                    id: "upgradeItem" + i,
                    class: "actionBarItem",
                    onmouseout: function () {
                        showItemInfo();
                    },
                    parent: upgradeHolder
                });
                e.style.backgroundImage = document.getElementById("actionBarItem" + i).style.backgroundImage;
                tmpList.push(i);
            }
        }
        for (var i = 0; i < items.list.length; ++i) {
            if (items.list[i].age == age && (items.list[i].pre == undefined || player.items.indexOf(items.list[i].pre) >= 0)) {
                var tmpI = (items.weapons.length + i);
                var e = UTILS.generateElement({
                    id: "upgradeItem" + tmpI,
                    class: "actionBarItem",
                    onmouseout: function () {
                        showItemInfo();
                    },
                    parent: upgradeHolder
                });
                e.style.backgroundImage = document.getElementById("actionBarItem" + tmpI).style.backgroundImage;
                tmpList.push(tmpI);
            }
        }
        for (var i = 0; i < tmpList.length; i++) {
            (function (i) {
                var tmpItem = document.getElementById('upgradeItem' + i);
                tmpItem.onmouseover = function () {
                    if (items.weapons[i]) {
                        showItemInfo(items.weapons[i], true);
                    } else {
                        showItemInfo(items.list[i - items.weapons.length]);
                    }
                };
                tmpItem.onclick = UTILS.checkTrusted(function () {
                    io.send("H", i);
                });
                UTILS.hookTouchEvents(tmpItem);
            })(tmpList[i]);
        }
        if (tmpList.length) {
            upgradeHolder.style.display = "block";
            upgradeCounter.style.display = "block";
            upgradeCounter.textContent = "Select Items (" + points + ")";
        } else {
            upgradeHolder.style.display = "none";
            upgradeCounter.style.display = "none";
            showItemInfo();
        }
    } else {
        upgradeHolder.style.display = "none";
        upgradeCounter.style.display = "none";
        showItemInfo();
    }
}

function updateAge(xp, mxp, age) {
    if (isSpectating && spectateTarget !== null) {
        if (xp != undefined) spectateData.XP = xp;
        if (mxp != undefined) spectateData.maxXP = mxp;
        if (age != undefined) spectateData.age = age;
        if (spectateData.age == config.maxAge) {
            ageText.textContent = "MAX AGE";
            ageBarBody.style.width = "100%";
        } else {
            ageText.textContent = "AGE " + spectateData.age;
            ageBarBody.style.width = ((spectateData.XP / spectateData.maxXP) * 100) + "%";
        }
        return;
    }
    if (xp != undefined) {
        player.XP = xp;
    }
    if (mxp != undefined) {
        player.maxXP = mxp;
    }
    if (age != undefined) {
        player.age = age;
    }
    if (age == config.maxAge) {
        ageText.textContent = "MAX AGE";
        ageBarBody.style.width = "100%";
    } else {
        ageText.textContent = "AGE " + player.age;
        ageBarBody.style.width = ((player.XP / player.maxXP) * 100) + "%";
    }
}

function updateLeaderboard(data) {
    UTILS.removeAllChildren(leaderboardData);
    var tmpC = 1;
    var stride = 4;
    if (data.length > 0 && data.length % 4 !== 0) {
        stride = 3;
    }
    for (var i = 0; i < data.length; i += stride) {
        (function (i) {
            var sid = data[i];
            var name = data[i + 1] != "" ? data[i + 1] : "unknown";
            var score = data[i + 2];
            var rank = stride === 4 ? data[i + 3] : 1;
            
            var leaderItem = UTILS.generateElement({
                class: "leaderboardItem",
                style: "color:" + ((sid == playerSID) ? "#fff" : "rgba(255,255,255,0.6)")
            });
            leaderItem.textContent = tmpC + ". " + name;
            
            if (rank > 1) {
                var rankName = rankNames[rank] || "player";
                var badge = document.createElement("span");
                badge.className = "leaderboardRankBadge rank-" + rankName.toLowerCase();
                badge.textContent = rankName;
                leaderItem.appendChild(badge);
            }
            
            UTILS.generateElement({
                class: "leaderHolder",
                parent: leaderboardData,
                children: [
                    leaderItem,
                    UTILS.generateElement({
                        class: "leaderScore",
                        text: UTILS.kFormat(score) || "0"
                    })
                ]
            });
        })(i);
        tmpC++;
    }
}

function prepareObjectRenderLists(xOffset, yOffset, delta) {
    for (var layer in objectRenderBuckets) {
        if (Object.prototype.hasOwnProperty.call(objectRenderBuckets, layer)) {
            objectRenderBuckets[layer].length = 0;
        }
    }
    for (var i = 0; i < gameObjects.length; ++i) {
        tmpObj = gameObjects[i];
        if (!tmpObj || !tmpObj.active) {
            continue;
        }
        var layerId = tmpObj.layer;
        if (layerId === undefined) {
            continue;
        }
        if (!objectRenderBuckets[layerId]) {
            objectRenderBuckets[layerId] = [];
        }
        tmpObj.update(delta);
        var tmpX = tmpObj.x + tmpObj.xWiggle - xOffset;
        var tmpY = tmpObj.y + tmpObj.yWiggle - yOffset;
        if (!isOnScreen(tmpX, tmpY, tmpObj.scale + (tmpObj.blocker || 0))) {
            continue;
        }
        objectRenderBuckets[layerId].push({
            obj: tmpObj,
            x: tmpX,
            y: tmpY
        });
    }
}

function updateGame() {
    if (true) {
        if (player && !isSpectating) {
            if (!lastSent || now - lastSent >= (1000 / config.clientSendRate)) {
                lastSent = now;
                io.send("D", getAttackDir());
            }
        }
        if (deathTextScale < 120) {
            deathTextScale += 0.1 * delta;
            diedText.style.fontSize = Math.min(Math.round(deathTextScale), 120) + "px";
        }
        var cameraTargetX, cameraTargetY;
        if (isSpectating && spectateTarget !== null) {
            var spectatedPlayer = findPlayerBySID(spectateTarget);
            if (spectatedPlayer) {
                cameraTargetX = spectatedPlayer.x;
                cameraTargetY = spectatedPlayer.y;
            } else {
                cameraTargetX = camX;
                cameraTargetY = camY;
            }
        } else if (player) {
            cameraTargetX = player.x;
            cameraTargetY = player.y;
        } else {
            cameraTargetX = config.mapScale / 2;
            cameraTargetY = config.mapScale / 2;
        }
        if (cameraTargetX !== undefined && cameraTargetY !== undefined) {
            var tmpDist = UTILS.getDistance(camX, camY, cameraTargetX, cameraTargetY);
            var tmpDir = UTILS.getDirection(cameraTargetX, cameraTargetY, camX, camY);
            var camSpd = Math.min(tmpDist * 0.01 * delta, tmpDist);
            if (tmpDist > 0.05) {
                camX += camSpd * Math.cos(tmpDir);
                camY += camSpd * Math.sin(tmpDir);
            } else {
                camX = cameraTargetX;
                camY = cameraTargetY;
            }
        }
        var lastTime = now - (1000 / config.serverUpdateRate);
        var tmpDiff;
        for (var i = 0; i < players.length + ais.length; ++i) {
            tmpObj = players[i] || ais[i - players.length];
            if (tmpObj && tmpObj.visible) {
                if (tmpObj.forcePos) {
                    tmpObj.x = tmpObj.x2;
                    tmpObj.y = tmpObj.y2;
                    tmpObj.dir = tmpObj.d2;
                } else {
                    var total = tmpObj.t2 - tmpObj.t1;
                    var fraction = lastTime - tmpObj.t1;
                    var ratio = (fraction / total);
                    var rate = 170;
                    tmpObj.dt += delta;
                    var tmpRate = Math.min(1.7, tmpObj.dt / rate);
                    var tmpDiff = (tmpObj.x2 - tmpObj.x1);
                    tmpObj.x = tmpObj.x1 + (tmpDiff * tmpRate);
                    tmpDiff = (tmpObj.y2 - tmpObj.y1);
                    tmpObj.y = tmpObj.y1 + (tmpDiff * tmpRate);
                    tmpObj.dir = Math.lerpAngle(tmpObj.d2, tmpObj.d1, Math.min(1.2, ratio));
                }
            }
        }

        var xOffset = camX - (maxScreenWidth / 2);
        var yOffset = camY - (maxScreenHeight / 2);

        prepareObjectRenderLists(xOffset, yOffset, delta);

        if (config.snowBiomeTop - yOffset <= 0 && config.mapScale - config.snowBiomeTop - yOffset >= maxScreenHeight) {
            mainContext.fillStyle = "#b6db66";
            mainContext.fillRect(0, 0, maxScreenWidth, maxScreenHeight);
        } else if (config.mapScale - config.snowBiomeTop - yOffset <= 0) {
            mainContext.fillStyle = "#dbc666";
            mainContext.fillRect(0, 0, maxScreenWidth, maxScreenHeight);
        } else if (config.snowBiomeTop - yOffset >= maxScreenHeight) {
            mainContext.fillStyle = "#fff";
            mainContext.fillRect(0, 0, maxScreenWidth, maxScreenHeight);
        } else if (config.snowBiomeTop - yOffset >= 0) {
            mainContext.fillStyle = "#fff";
            mainContext.fillRect(0, 0, maxScreenWidth, config.snowBiomeTop - yOffset);
            mainContext.fillStyle = "#b6db66";
            mainContext.fillRect(0, config.snowBiomeTop - yOffset, maxScreenWidth, maxScreenHeight - (config.snowBiomeTop - yOffset));
        } else {
            mainContext.fillStyle = "#b6db66";
            mainContext.fillRect(0, 0, maxScreenWidth, (config.mapScale - config.snowBiomeTop - yOffset));
            mainContext.fillStyle = "#dbc666";
            mainContext.fillRect(0, (config.mapScale - config.snowBiomeTop - yOffset), maxScreenWidth, maxScreenHeight - (config.mapScale - config.snowBiomeTop - yOffset));
        }

        if (!firstSetup) {
            waterMult += waterPlus * config.waveSpeed * delta;
            if (waterMult >= config.waveMax) {
                waterMult = config.waveMax;
                waterPlus = -1;
            } else if (waterMult <= 1) {
                waterMult = waterPlus = 1;
            }
            mainContext.globalAlpha = 1;
            mainContext.fillStyle = "#dbc666";
            renderWaterBodies(xOffset, yOffset, mainContext, config.riverPadding);
            mainContext.fillStyle = "#91b2db";
            renderWaterBodies(xOffset, yOffset, mainContext, (waterMult - 1) * 250);
        }

        mainContext.lineWidth = 4;
        mainContext.strokeStyle = "#000";
        mainContext.globalAlpha = 0.06;
        mainContext.beginPath();

        // Add grind checkbox in main menu
        for (var x = -camX; x < maxScreenWidth; x += maxScreenHeight / 18) {
            if (x > 0) {
                mainContext.moveTo(x, 0);
                mainContext.lineTo(x, maxScreenHeight);
            }
        }

        for (var y = -camY; y < maxScreenHeight; y += maxScreenHeight / 18) {
            if (x > 0) {
                mainContext.moveTo(0, y);
                mainContext.lineTo(maxScreenWidth, y);
            }
        }

        mainContext.stroke();

        mainContext.globalAlpha = 1;
        mainContext.strokeStyle = outlineColor;
        renderGameObjects(-1, xOffset, yOffset);

        mainContext.globalAlpha = 1;
        mainContext.lineWidth = outlineWidth;
        renderProjectiles(0, xOffset, yOffset);

        renderPlayers(xOffset, yOffset, 0);

        mainContext.globalAlpha = 1;
        for (var i = 0; i < ais.length; ++i) {
            tmpObj = ais[i];
            if (tmpObj.active && tmpObj.visible) {
                tmpObj.animate(delta);
                mainContext.save();
                mainContext.translate(tmpObj.x - xOffset, tmpObj.y - yOffset);
                mainContext.rotate(tmpObj.dir + tmpObj.dirPlus - (Math.PI / 2));
                renderAI(tmpObj, mainContext);
                mainContext.restore();
            }
        }

        renderGameObjects(0, xOffset, yOffset);
        renderProjectiles(1, xOffset, yOffset);
        renderGameObjects(1, xOffset, yOffset);
        renderPlayers(xOffset, yOffset, 1);
        renderGameObjects(2, xOffset, yOffset);
        renderGameObjects(3, xOffset, yOffset);

        mainContext.fillStyle = "#000";
        mainContext.globalAlpha = 0.09;
        if (xOffset <= 0) {
            mainContext.fillRect(0, 0, -xOffset, maxScreenHeight);
        }
        if (config.mapScale - xOffset <= maxScreenWidth) {
            var tmpY = Math.max(0, -yOffset);
            mainContext.fillRect(config.mapScale - xOffset, tmpY, maxScreenWidth - (config.mapScale - xOffset), maxScreenHeight - tmpY);
        }
        if (yOffset <= 0) {
            mainContext.fillRect(-xOffset, 0, maxScreenWidth + xOffset, -yOffset);
        }
        if (config.mapScale - yOffset <= maxScreenHeight) {
            var tmpX = Math.max(0, -xOffset);
            var tmpMin = 0;
            if (config.mapScale - xOffset <= maxScreenWidth) {
                tmpMin = maxScreenWidth - (config.mapScale - xOffset);
            }
            mainContext.fillRect(tmpX, config.mapScale - yOffset, (maxScreenWidth - tmpX) - tmpMin, maxScreenHeight - (config.mapScale - yOffset));
        }

        mainContext.globalAlpha = 1;
        mainContext.fillStyle = "rgba(0, 0, 70, 0.35)";
        mainContext.fillRect(0, 0, maxScreenWidth, maxScreenHeight);

        mainContext.strokeStyle = darkOutlineColor;
        for (var i = 0; i < players.length + ais.length; ++i) {
            tmpObj = players[i] || ais[i - players.length];
            if (tmpObj.visible) {

                if (tmpObj.skinIndex != 10 || (tmpObj == player) || (tmpObj.team && tmpObj.team == player.team)) {
                    var tmpText = (tmpObj.team ? "[" + tmpObj.team + "] " : "") + (tmpObj.name || "");
                    if (tmpText != "") {
                        mainContext.font = (tmpObj.nameScale || 30) + "px Hammersmith One";
                        mainContext.fillStyle = "#fff";
                        mainContext.textBaseline = "middle";
                        mainContext.textAlign = "center";
                        mainContext.lineWidth = (tmpObj.nameScale ? 11 : 8);
                        mainContext.lineJoin = "round";
                        mainContext.strokeText(tmpText, tmpObj.x - xOffset, (tmpObj.y - yOffset - tmpObj.scale) - config.nameY);
                        mainContext.fillText(tmpText, tmpObj.x - xOffset, (tmpObj.y - yOffset - tmpObj.scale) - config.nameY);
                        if (currentAccount && currentAccount.rank >= 2 && tmpObj.sid !== undefined && i < players.length) {
                            var idY = (tmpObj.y - yOffset - tmpObj.scale) - config.nameY - 25;
                            var idX = tmpObj.x - xOffset;
                            mainContext.font = "20px Hammersmith One";
                            mainContext.lineWidth = 6;
                            var idLabel = "Id: ";
                            var idNum = String(tmpObj.sid);
                            var labelWidth = mainContext.measureText(idLabel).width;
                            var numWidth = mainContext.measureText(idNum).width;
                            var totalWidth = labelWidth + numWidth;
                            var startX = idX - (totalWidth / 2);
                            mainContext.fillStyle = "#fff";
                            mainContext.strokeText(idLabel, startX + (labelWidth / 2), idY);
                            mainContext.fillText(idLabel, startX + (labelWidth / 2), idY);
                            mainContext.fillStyle = "#ff4444";
                            mainContext.strokeText(idNum, startX + labelWidth + (numWidth / 2), idY);
                            mainContext.fillText(idNum, startX + labelWidth + (numWidth / 2), idY);
                            mainContext.font = (tmpObj.nameScale || 30) + "px Hammersmith One";
                            mainContext.lineWidth = (tmpObj.nameScale ? 11 : 8);
                            mainContext.fillStyle = "#fff";
                        }
                        if (tmpObj.isLeader && iconSprites["crown"].isLoaded) {
                            var tmpS = config.crownIconScale;
                            var tmpX = tmpObj.x - xOffset - (tmpS / 2) - (mainContext.measureText(tmpText).width / 2) - config.crownPad;
                            mainContext.drawImage(iconSprites["crown"], tmpX, (tmpObj.y - yOffset - tmpObj.scale) -
                                config.nameY - (tmpS / 2) - 5, tmpS, tmpS);
                        }
                        if (tmpObj.iconIndex == 1 && iconSprites["skull"].isLoaded) {
                            var tmpS = config.crownIconScale;
                            var tmpX = tmpObj.x - xOffset - (tmpS / 2) + (mainContext.measureText(tmpText).width / 2) + config.crownPad;
                            mainContext.drawImage(iconSprites["skull"], tmpX, (tmpObj.y - yOffset - tmpObj.scale) - config.nameY - (tmpS / 2) - 5, tmpS, tmpS);
                        }
                    }
                    if (tmpObj.health > 0) {

                        mainContext.fillStyle = darkOutlineColor;
                        mainContext.roundRect(tmpObj.x - xOffset - config.healthBarWidth - config.healthBarPad, (tmpObj.y - yOffset + tmpObj.scale) + config.nameY, (config.healthBarWidth * 2) + (config.healthBarPad * 2), 17, 8);
                        mainContext.fill();

                        mainContext.fillStyle = (tmpObj == player || (tmpObj.team && tmpObj.team == player.team)) ? "#8ecc51" : "#cc5151";
                        mainContext.roundRect(tmpObj.x - xOffset - config.healthBarWidth, (tmpObj.y - yOffset + tmpObj.scale) + config.nameY + config.healthBarPad, ((config.healthBarWidth * 2) * (tmpObj.health / tmpObj.maxHealth)), 17 - config.healthBarPad * 2, 7);
                        mainContext.fill();
                    }
                }
            }
        }

        textManager.update(delta, mainContext, xOffset, yOffset);

        for (var i = tempTextElements.length - 1; i >= 0; i--) {
            var elem = tempTextElements[i];
            elem.elapsed += delta;
            if (elem.elapsed >= elem.duration) {
                tempTextElements.splice(i, 1);
                continue;
            }
            var fadeStart = elem.duration * 0.7;
            if (elem.elapsed > fadeStart) {
                elem.alpha = 1 - ((elem.elapsed - fadeStart) / (elem.duration - fadeStart));
            }
            mainContext.save();
            mainContext.globalAlpha = elem.alpha;
            mainContext.font = elem.fontSize + "px Hammersmith One";
            mainContext.textAlign = "center";
            mainContext.textBaseline = "middle";
            mainContext.lineWidth = 8;
            mainContext.lineJoin = "round";
            mainContext.strokeStyle = "rgba(0,0,0,0.6)";
            mainContext.strokeText(elem.text, elem.x, elem.y);
            mainContext.fillStyle = elem.color;
            mainContext.fillText(elem.text, elem.x, elem.y);
            mainContext.restore();
        }

        for (var i = 0; i < players.length; ++i) {
            tmpObj = players[i];
            if (tmpObj.visible && tmpObj.chatCountdown > 0) {
                tmpObj.chatCountdown -= delta;
                if (tmpObj.chatCountdown <= 0) {
                    tmpObj.chatCountdown = 0;
                }
                mainContext.font = "32px Hammersmith One";
                var tmpSize = mainContext.measureText(tmpObj.chatMessage);
                mainContext.textBaseline = "middle";
                mainContext.textAlign = "center";
                var tmpX = tmpObj.x - xOffset;
                var tmpY = tmpObj.y - tmpObj.scale - yOffset - 90;
                var tmpH = 47;
                var tmpW = tmpSize.width + 17;
                mainContext.fillStyle = "rgba(0,0,0,0.2)";
                mainContext.roundRect(tmpX - tmpW / 2, tmpY - tmpH / 2, tmpW, tmpH, 6);
                mainContext.fill();
                mainContext.fillStyle = "#fff";
                mainContext.fillText(tmpObj.chatMessage, tmpX, tmpY);
            }
        }
    }

    renderMinimap(delta);

    if (controllingTouch.id !== -1) {
        renderControl(controllingTouch.startX, controllingTouch.startY, controllingTouch.currentX, controllingTouch.currentY);
    }
    if (attackingTouch.id !== -1) {
        renderControl(attackingTouch.startX, attackingTouch.startY, attackingTouch.currentX, attackingTouch.currentY);
    }
}

function renderControl(startX, startY, currentX, currentY) {
    mainContext.save();
    mainContext.setTransform(1, 0, 0, 1, 0, 0);

    mainContext.scale(pixelDensity, pixelDensity);
    var controlRadius = 50;
    mainContext.beginPath();
    mainContext.arc(startX, startY, controlRadius, 0, Math.PI * 2, false);
    mainContext.closePath();
    mainContext.fillStyle = "rgba(255, 255, 255, 0.3)";
    mainContext.fill();
    var controlRadius = 50;
    var offsetX = currentX - startX;
    var offsetY = currentY - startY;
    var mag = Math.sqrt(Math.pow(offsetX, 2) + Math.pow(offsetY, 2));
    var divisor = mag > controlRadius ? (mag / controlRadius) : 1;
    offsetX /= divisor;
    offsetY /= divisor;
    mainContext.beginPath();
    mainContext.arc(startX + offsetX, startY + offsetY, controlRadius * 0.5, 0, Math.PI * 2, false);
    mainContext.closePath();
    mainContext.fillStyle = "white";
    mainContext.fill();
    mainContext.restore();
}

function renderProjectiles(layer, xOffset, yOffset) {
    for (var i = 0; i < projectiles.length; ++i) {
        tmpObj = projectiles[i];
        if (tmpObj.active && tmpObj.layer == layer) {
            tmpObj.update(delta);
            if (tmpObj.active && isOnScreen(tmpObj.x - xOffset, tmpObj.y - yOffset, tmpObj.scale)) {
                mainContext.save();
                mainContext.translate(tmpObj.x - xOffset, tmpObj.y - yOffset);
                mainContext.rotate(tmpObj.dir);
                renderProjectile(0, 0, tmpObj, mainContext, 1);
                mainContext.restore();
            }
        }
    }
}

var projectileSprites = {};
var projectileSpritesTexturePack = {};

function renderProjectile(x, y, obj, ctxt, debug) {
    if (obj.src) {
        var tmpSrc = items.projectiles[obj.indx].src;
        var textureUrl = getTexturePackUrl("weapons", tmpSrc);
        var spriteCache = textureUrl ? projectileSpritesTexturePack : projectileSprites;
        var cacheKey = textureUrl ? tmpSrc + "_tp" : tmpSrc;
        var tmpSprite = spriteCache[cacheKey];
        if (!tmpSprite) {
            tmpSprite = new Image();
            tmpSprite.crossOrigin = "anonymous";
            tmpSprite.onload = function () {
                this.isLoaded = true;
            }
            tmpSprite.src = textureUrl || (".././img/weapons/" + tmpSrc + ".png");
            spriteCache[cacheKey] = tmpSprite;
        }
        if (tmpSprite.isLoaded)
            ctxt.drawImage(tmpSprite, x - (obj.scale / 2), y - (obj.scale / 2), obj.scale, obj.scale);
    } else if (obj.indx == 1) {
        ctxt.fillStyle = "#939393";
        renderCircle(x, y, obj.scale, ctxt);
    }
}

function renderWaterBodies(xOffset, yOffset, ctxt, padding) {
    var tmpW = config.riverWidth + padding;
    var tmpY = (config.mapScale / 2) - yOffset - (tmpW / 2);
    if (tmpY < maxScreenHeight && tmpY + tmpW > 0) {
        ctxt.fillRect(0, tmpY, maxScreenWidth, tmpW);
    }
}

function renderGameObjects(layer, xOffset, yOffset) {
    var tmpSprite;
    var bucket = objectRenderBuckets[layer];
    if (!bucket || !bucket.length) {
        return;
    }
    for (var i = 0; i < bucket.length; ++i) {
        var entry = bucket[i];
        tmpObj = entry.obj;
        var tmpX = entry.x;
        var tmpY = entry.y;
        mainContext.globalAlpha = tmpObj.hideFromEnemy ? 0.6 : 1;
        if (tmpObj.isItem) {
            tmpSprite = getItemSprite(tmpObj);
            mainContext.save();
            mainContext.translate(tmpX, tmpY);
            mainContext.rotate(tmpObj.dir);
            mainContext.drawImage(tmpSprite, -(tmpSprite.width / 2), -(tmpSprite.height / 2));
            if (tmpObj.blocker) {
                mainContext.strokeStyle = "#db6e6e";
                mainContext.globalAlpha = 0.3;
                mainContext.lineWidth = 6;
                renderCircle(0, 0, tmpObj.blocker, mainContext, false, true);
            }
            mainContext.restore();
        } else {
            tmpSprite = getResSprite(tmpObj);
            mainContext.drawImage(tmpSprite, tmpX - (tmpSprite.width / 2), tmpY - (tmpSprite.height / 2));
        }
    }
}

function gatherAnimation(sid, didHit, index) {
    tmpObj = findPlayerBySID(sid);
    if (tmpObj) {
        tmpObj.startAnim(didHit, index);
    };
}

function renderPlayers(xOffset, yOffset, zIndex) {
    mainContext.globalAlpha = 1;
    for (var i = 0; i < players.length; ++i) {
        tmpObj = players[i];
        if (tmpObj.zIndex == zIndex) {
            tmpObj.animate(delta);
            if (tmpObj.visible) {
                tmpObj.skinRot += (0.002 * delta);
                tmpDir = ((tmpObj == player) ? getAttackDir() : tmpObj.dir) + tmpObj.dirPlus;
                mainContext.save();
                mainContext.translate(tmpObj.x - xOffset, tmpObj.y - yOffset);
                mainContext.rotate(tmpDir);
                renderPlayer(tmpObj, mainContext);
                mainContext.restore();
                
                // Render CPS above player - when spectating, only use the player's own showCpsEnabled setting
                // When not spectating: show for local player if enabled, or for other players if they have it enabled
                var shouldShowCps = isSpectating ? tmpObj.showCpsEnabled : ((tmpObj.sid === playerSID) ? showCpsEnabled : tmpObj.showCpsEnabled);
                if (shouldShowCps) {
                    mainContext.save();
                    mainContext.font = "bold 16px 'Hammersmith One'";
                    mainContext.fillStyle = "#fff";
                    mainContext.strokeStyle = "#000";
                    mainContext.lineWidth = 3;
                    mainContext.textAlign = "center";
                    // Use clientCps for local player, tmpObj.cps for others
                    var displayCps = (tmpObj.sid === playerSID) ? clientCps : (tmpObj.cps || 0);
                    var cpsText = "CPS: " + displayCps;
                    var cpsX = tmpObj.x - xOffset;
                    var cpsY = tmpObj.y - yOffset - tmpObj.scale - 55;
                    mainContext.strokeText(cpsText, cpsX, cpsY);
                    mainContext.fillText(cpsText, cpsX, cpsY);
                    mainContext.restore();
                }
            }
        }
    }
}

function renderPlayer(obj, ctxt) {
    ctxt = ctxt || mainContext;
    ctxt.lineWidth = outlineWidth;
    ctxt.lineJoin = "miter";
    var handAngle = (Math.PI / 4) * (items.weapons[obj.weaponIndex].armS || 1);
    var oHandAngle = (obj.buildIndex < 0) ? (items.weapons[obj.weaponIndex].hndS || 1) : 1;
    var oHandDist = (obj.buildIndex < 0) ? (items.weapons[obj.weaponIndex].hndD || 1) : 1;

    if (obj.tailIndex > 0) {
        renderTail(obj.tailIndex, ctxt, obj);
    }

    if (obj.buildIndex < 0 && !items.weapons[obj.weaponIndex].aboveHand) {
        renderTool(items.weapons[obj.weaponIndex], config.weaponVariants[obj.weaponVariant].src, obj.scale, 0, ctxt);
        if (items.weapons[obj.weaponIndex].projectile != undefined && !items.weapons[obj.weaponIndex].hideProjectile) {
            renderProjectile(obj.scale, 0, items.projectiles[items.weapons[obj.weaponIndex].projectile], mainContext);
        }
    }

    ctxt.fillStyle = config.skinColors[obj.skinColor];
    renderCircle(obj.scale * Math.cos(handAngle), (obj.scale * Math.sin(handAngle)), 14);
    renderCircle((obj.scale * oHandDist) * Math.cos(-handAngle * oHandAngle), (obj.scale * oHandDist) * Math.sin(-handAngle * oHandAngle), 14);

    if (obj.buildIndex < 0 && items.weapons[obj.weaponIndex].aboveHand) {
        renderTool(items.weapons[obj.weaponIndex], config.weaponVariants[obj.weaponVariant].src, obj.scale, 0, ctxt);
        if (items.weapons[obj.weaponIndex].projectile != undefined && !items.weapons[obj.weaponIndex].hideProjectile) {
            renderProjectile(obj.scale, 0, items.projectiles[items.weapons[obj.weaponIndex].projectile], mainContext);
        }
    }

    if (obj.buildIndex >= 0) {
        var tmpSprite = getItemSprite(items.list[obj.buildIndex]);
        ctxt.drawImage(tmpSprite, obj.scale - items.list[obj.buildIndex].holdOffset, -tmpSprite.width / 2);
    }

    renderCircle(0, 0, obj.scale, ctxt);

    if (obj.skinIndex > 0) {
        ctxt.rotate(Math.PI / 2);
        renderSkin(obj.skinIndex, ctxt, null, obj);
    }
}

var skinSprites = {};
var skinSpritesTexturePack = {};
var skinPointers = {};
var tmpSkin;

function renderSkin(index, ctxt, parentSkin, owner) {
    var hatKey = "hat_" + index;
    var textureUrl = getTexturePackUrl("hats", hatKey);
    var spriteCache = textureUrl ? skinSpritesTexturePack : skinSprites;
    var cacheKey = textureUrl ? index + "_tp" : index;
    tmpSkin = spriteCache[cacheKey];
    if (!tmpSkin) {
        var tmpImage = new Image();
        tmpImage.crossOrigin = "anonymous";
        tmpImage.onload = function () {
            this.isLoaded = true;
            this.onload = null;
        };
        tmpImage.src = textureUrl || (".././img/hats/hat_" + index + ".png");
        spriteCache[cacheKey] = tmpImage;
        tmpSkin = tmpImage;
    }
    var tmpObj = parentSkin || skinPointers[index];
    if (!tmpObj) {
        for (var i = 0; i < hats.length; ++i) {
            if (hats[i].id == index) {
                tmpObj = hats[i];
                break;
            }
        }
        skinPointers[index] = tmpObj;
    }
    if (tmpSkin.isLoaded) {
        ctxt.drawImage(tmpSkin, -tmpObj.scale / 2, -tmpObj.scale / 2, tmpObj.scale, tmpObj.scale);
    }
    if (!parentSkin && tmpObj.topSprite) {
        ctxt.save();
        ctxt.rotate(owner.skinRot);
        renderSkin(index + "_top", ctxt, tmpObj, owner);
        ctxt.restore();
    }
}

var accessSprites = {};
var accessSpritesTexturePack = {};
var accessPointers = {};

function renderTail(index, ctxt, owner) {
    var accessKey = "access_" + index;
    var textureUrl = getTexturePackUrl("accessories", accessKey);
    var spriteCache = textureUrl ? accessSpritesTexturePack : accessSprites;
    var cacheKey = textureUrl ? index + "_tp" : index;
    tmpSkin = spriteCache[cacheKey];
    if (!tmpSkin) {
        var tmpImage = new Image();
        tmpImage.crossOrigin = "anonymous";
        tmpImage.onload = function () {
            this.isLoaded = true;
            this.onload = null;
        };
        tmpImage.src = textureUrl || (".././img/accessories/access_" + index + ".png");
        spriteCache[cacheKey] = tmpImage;
        tmpSkin = tmpImage;
    }
    var tmpObj = accessPointers[index];
    if (!tmpObj) {
        for (var i = 0; i < accessories.length; ++i) {
            if (accessories[i].id == index) {
                tmpObj = accessories[i];
                break;
            }
        }
        accessPointers[index] = tmpObj;
    }
    if (tmpSkin.isLoaded) {
        ctxt.save();
        ctxt.translate(-20 - (tmpObj.xOff || 0), 0);
        if (tmpObj.spin) {
            ctxt.rotate(owner.skinRot);
        }
        ctxt.drawImage(tmpSkin, -(tmpObj.scale / 2), -(tmpObj.scale / 2), tmpObj.scale, tmpObj.scale);
        ctxt.restore();
    }
}

var toolSprites = {};
var toolSpritesTexturePack = {};

function renderTool(obj, variant, x, y, ctxt) {
    var tmpSrc = obj.src + (variant || "");
    var textureUrl = getTexturePackUrl("weapons", tmpSrc);
    var spriteCache = textureUrl ? toolSpritesTexturePack : toolSprites;
    var cacheKey = textureUrl ? tmpSrc + "_tp" : tmpSrc;
    var tmpSprite = spriteCache[cacheKey];
    if (!tmpSprite) {
        tmpSprite = new Image();
        tmpSprite.crossOrigin = "anonymous";
        tmpSprite.onload = function () {
            this.isLoaded = true;
        }
        tmpSprite.src = textureUrl || (".././img/weapons/" + tmpSrc + ".png");
        spriteCache[cacheKey] = tmpSprite;
    }
    if (tmpSprite.isLoaded) {
        ctxt.drawImage(tmpSprite, x + obj.xOff - (obj.length / 2), y + obj.yOff - (obj.width / 2), obj.length, obj.width);
    }
}

var gameObjectSprites = {};

function getResSprite(obj) {
    var biomeID = (obj.y >= config.mapScale - config.snowBiomeTop) ? 2 : ((obj.y <= config.snowBiomeTop) ? 1 : 0);
    var tmpIndex = (obj.type + "_" + obj.scale + "_" + biomeID);
    var tmpSprite = gameObjectSprites[tmpIndex];
    if (!tmpSprite) {
        var tmpCanvas = document.createElement('canvas');
        tmpCanvas.width = tmpCanvas.height = (obj.scale * 2.1) + outlineWidth;
        var tmpContext = tmpCanvas.getContext('2d');
        tmpContext.translate((tmpCanvas.width / 2), (tmpCanvas.height / 2));
        tmpContext.rotate(UTILS.randFloat(0, Math.PI));
        tmpContext.strokeStyle = outlineColor;
        tmpContext.lineWidth = outlineWidth;
        tmpContext.lineJoin = "round";
        tmpContext.lineCap = "round";
        if (obj.type == 0) {
            var tmpScale;
            for (var i = 0; i < 2; ++i) {
                tmpScale = tmpObj.scale * (!i ? 1 : 0.5);
                renderStar(tmpContext, 7, tmpScale, tmpScale * 0.7);
                tmpContext.fillStyle = !biomeID ? (!i ? "#9ebf57" : "#b4db62") : (!i ? "#e3f1f4" : "#fff");
                tmpContext.fill();
                if (!i) {
                    tmpContext.stroke();
                }
            }
        } else if (obj.type == 1) {
            if (biomeID == 2) {
                tmpContext.fillStyle = "#606060";
                renderStar(tmpContext, 6, obj.scale * 0.3, obj.scale * 0.71);
                tmpContext.fill();
                tmpContext.stroke();
                tmpContext.fillStyle = "#89a54c";
                renderCircle(0, 0, obj.scale * 0.55, tmpContext);
                tmpContext.fillStyle = "#a5c65b";
                renderCircle(0, 0, obj.scale * 0.3, tmpContext, true);
            } else {
                renderBlob(tmpContext, 6, tmpObj.scale, tmpObj.scale * 0.7);
                tmpContext.fillStyle = biomeID ? "#e3f1f4" : "#89a54c";
                tmpContext.fill();
                tmpContext.stroke();
                tmpContext.fillStyle = biomeID ? "#6a64af" : "#c15555";
                var tmpRange;
                var berries = 4;
                var rotVal = mathPI2 / berries;
                for (var i = 0; i < berries; ++i) {
                    tmpRange = UTILS.randInt(tmpObj.scale / 3.5, tmpObj.scale / 2.3);
                    renderCircle(tmpRange * Math.cos(rotVal * i), tmpRange * Math.sin(rotVal * i), UTILS.randInt(10, 12), tmpContext);
                }
            }
        } else if (obj.type == 2 || obj.type == 3) {
            tmpContext.fillStyle = (obj.type == 2) ? (biomeID == 2 ? "#938d77" : "#939393") : "#e0c655";
            renderStar(tmpContext, 3, obj.scale, obj.scale);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = (obj.type == 2) ? (biomeID == 2 ? "#b2ab90" : "#bcbcbc") : "#ebdca3";
            renderStar(tmpContext, 3, obj.scale * 0.55, obj.scale * 0.65);
            tmpContext.fill();
        }
        tmpSprite = tmpCanvas;
        gameObjectSprites[tmpIndex] = tmpSprite;
    }
    return tmpSprite;
}

var itemSprites = [];

function getItemSprite(obj, asIcon) {
    var tmpSprite = itemSprites[obj.id];
    if (!tmpSprite || asIcon) {
        var tmpCanvas = document.createElement('canvas');
        tmpCanvas.width = tmpCanvas.height = (obj.scale * 2.5) + outlineWidth + (items.list[obj.id].spritePadding || 0);
        var tmpContext = tmpCanvas.getContext('2d');
        tmpContext.translate((tmpCanvas.width / 2), (tmpCanvas.height / 2));
        tmpContext.rotate(asIcon ? 0 : (Math.PI / 2));
        tmpContext.strokeStyle = outlineColor;
        tmpContext.lineWidth = outlineWidth * (asIcon ? (tmpCanvas.width / 81) : 1);
        tmpContext.lineJoin = "round";
        tmpContext.lineCap = "round";
        if (obj.name == "apple") {
            tmpContext.fillStyle = "#c15555";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fillStyle = "#89a54c";
            var leafDir = -(Math.PI / 2);
            renderLeaf(obj.scale * Math.cos(leafDir), obj.scale * Math.sin(leafDir), 25, leafDir + Math.PI / 2, tmpContext);
        } else if (obj.name == "cookie") {
            tmpContext.fillStyle = "#cca861";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fillStyle = "#937c4b";
            var chips = 4;
            var rotVal = mathPI2 / chips;
            var tmpRange;
            for (var i = 0; i < chips; ++i) {
                tmpRange = UTILS.randInt(obj.scale / 2.5, obj.scale / 1.7);
                renderCircle(tmpRange * Math.cos(rotVal * i), tmpRange * Math.sin(rotVal * i), UTILS.randInt(4, 5), tmpContext, true);
            }
        } else if (obj.name == "cheese") {
            tmpContext.fillStyle = "#f4f3ac";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fillStyle = "#c3c28b";
            var chips = 4;
            var rotVal = mathPI2 / chips;
            var tmpRange;
            for (var i = 0; i < chips; ++i) {
                tmpRange = UTILS.randInt(obj.scale / 2.5, obj.scale / 1.7);
                renderCircle(tmpRange * Math.cos(rotVal * i), tmpRange * Math.sin(rotVal * i), UTILS.randInt(4, 5), tmpContext, true);
            }
        } else if (obj.name == "wood wall" || obj.name == "stone wall" || obj.name == "castle wall") {
            tmpContext.fillStyle = (obj.name == "castle wall") ? "#83898e" : (obj.name == "wood wall") ? "#a5974c" : "#939393";
            var sides = (obj.name == "castle wall") ? 4 : 3;
            renderStar(tmpContext, sides, obj.scale * 1.1, obj.scale * 1.1);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = (obj.name == "castle wall") ? "#9da4aa" : (obj.name == "wood wall") ? "#c9b758" : "#bcbcbc";
            renderStar(tmpContext, sides, obj.scale * 0.65, obj.scale * 0.65);
            tmpContext.fill();
        } else if (obj.name == "spikes" || obj.name == "greater spikes" || obj.name == "poison spikes" ||
            obj.name == "spinning spikes") {
            tmpContext.fillStyle = (obj.name == "poison spikes") ? "#7b935d" : "#939393";
            var tmpScale = (obj.scale * 0.6);
            renderStar(tmpContext, (obj.name == "spikes") ? 5 : 6, obj.scale, tmpScale);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#a5974c";
            renderCircle(0, 0, tmpScale, tmpContext);
            tmpContext.fillStyle = "#c9b758";
            renderCircle(0, 0, tmpScale / 2, tmpContext, true);
        } else if (obj.name == "windmill" || obj.name == "faster windmill" || obj.name == "power mill") {
            tmpContext.fillStyle = "#a5974c";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fillStyle = "#c9b758";
            renderRectCircle(0, 0, obj.scale * 1.5, 29, 4, tmpContext);
            tmpContext.fillStyle = "#a5974c";
            renderCircle(0, 0, obj.scale * 0.5, tmpContext);
        } else if (obj.name == "mine") {
            tmpContext.fillStyle = "#939393";
            renderStar(tmpContext, 3, obj.scale, obj.scale);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#bcbcbc";
            renderStar(tmpContext, 3, obj.scale * 0.55, obj.scale * 0.65);
            tmpContext.fill();
        } else if (obj.name == "sapling") {
            for (var i = 0; i < 2; ++i) {
                var tmpScale = obj.scale * (!i ? 1 : 0.5);
                renderStar(tmpContext, 7, tmpScale, tmpScale * 0.7);
                tmpContext.fillStyle = (!i ? "#9ebf57" : "#b4db62");
                tmpContext.fill();
                if (!i) tmpContext.stroke();
            }
        } else if (obj.name == "pit trap") {
            tmpContext.fillStyle = "#a5974c";
            renderStar(tmpContext, 3, obj.scale * 1.1, obj.scale * 1.1);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = outlineColor;
            renderStar(tmpContext, 3, obj.scale * 0.65, obj.scale * 0.65);
            tmpContext.fill();
        } else if (obj.name == "boost pad") {
            tmpContext.fillStyle = "#7e7f82";
            renderRect(0, 0, obj.scale * 2, obj.scale * 2, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#dbd97d";
            renderTriangle(obj.scale * 1, tmpContext);
        } else if (obj.name == "turret") {
            tmpContext.fillStyle = "#a5974c";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#939393";
            var tmpLen = 50;
            renderRect(0, -tmpLen / 2, obj.scale * 0.9, tmpLen, tmpContext);
            renderCircle(0, 0, obj.scale * 0.6, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
        } else if (obj.name == "platform") {
            tmpContext.fillStyle = "#cebd5f";
            var tmpCount = 4;
            var tmpS = obj.scale * 2;
            var tmpW = tmpS / tmpCount;
            var tmpX = -(obj.scale / 2);
            for (var i = 0; i < tmpCount; ++i) {
                renderRect(tmpX - (tmpW / 2), 0, tmpW, obj.scale * 2, tmpContext);
                tmpContext.fill();
                tmpContext.stroke();
                tmpX += tmpS / tmpCount;
            }
        } else if (obj.name == "healing pad") {
            tmpContext.fillStyle = "#7e7f82";
            renderRect(0, 0, obj.scale * 2, obj.scale * 2, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#db6e6e";
            renderRectCircle(0, 0, obj.scale * 0.65, 20, 4, tmpContext, true);
        } else if (obj.name == "spawn pad") {
            tmpContext.fillStyle = "#7e7f82";
            renderRect(0, 0, obj.scale * 2, obj.scale * 2, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.fillStyle = "#71aad6";
            renderCircle(0, 0, obj.scale * 0.6, tmpContext);
        } else if (obj.name == "blocker") {
            tmpContext.fillStyle = "#7e7f82";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.rotate(Math.PI / 4);
            tmpContext.fillStyle = "#db6e6e";
            renderRectCircle(0, 0, obj.scale * 0.65, 20, 4, tmpContext, true);
        } else if (obj.name == "teleporter") {
            tmpContext.fillStyle = "#7e7f82";
            renderCircle(0, 0, obj.scale, tmpContext);
            tmpContext.fill();
            tmpContext.stroke();
            tmpContext.rotate(Math.PI / 4);
            tmpContext.fillStyle = "#d76edb";
            renderCircle(0, 0, obj.scale * 0.5, tmpContext, true);
        }
        tmpSprite = tmpCanvas;
        if (!asIcon) {
            itemSprites[obj.id] = tmpSprite;
        }
    }
    return tmpSprite;
}

function renderLeaf(x, y, l, r, ctxt) {
    var endX = x + (l * Math.cos(r));
    var endY = y + (l * Math.sin(r));
    var width = l * 0.4;
    ctxt.moveTo(x, y);
    ctxt.beginPath();
    ctxt.quadraticCurveTo(((x + endX) / 2) + (width * Math.cos(r + Math.PI / 2)), ((y + endY) / 2) + (width * Math.sin(r + Math.PI / 2)), endX, endY);
    ctxt.quadraticCurveTo(((x + endX) / 2) - (width * Math.cos(r + Math.PI / 2)), ((y + endY) / 2) - (width * Math.sin(r + Math.PI / 2)), x, y);
    ctxt.closePath();
    ctxt.fill();
    ctxt.stroke();
}

function renderCircle(x, y, scale, tmpContext, dontStroke, dontFill) {
    tmpContext = tmpContext || mainContext;
    tmpContext.beginPath();
    tmpContext.arc(x, y, scale, 0, 2 * Math.PI);
    if (!dontFill) {
        tmpContext.fill();
    }
    if (!dontStroke) {
        tmpContext.stroke();
    }
}

function renderStar(ctxt, spikes, outer, inner) {
    var rot = Math.PI / 2 * 3;
    var x, y;
    var step = Math.PI / spikes;
    ctxt.beginPath();
    if (Math.abs(inner - outer) < 0.001) {
        ctxt.moveTo(Math.cos(rot) * outer, Math.sin(rot) * outer);
        for (var i = 0; i < spikes * 2; i++) {
            rot += step;
            x = Math.cos(rot) * outer;
            y = Math.sin(rot) * outer;
            ctxt.lineTo(x, y);
        }
        ctxt.closePath();
        return;
    }
    ctxt.moveTo(0, -outer);
    for (var i = 0; i < spikes; i++) {
        x = Math.cos(rot) * outer;
        y = Math.sin(rot) * outer;
        ctxt.lineTo(x, y);
        rot += step;
        x = Math.cos(rot) * inner;
        y = Math.sin(rot) * inner;
        ctxt.lineTo(x, y);
        rot += step;
    }
    ctxt.lineTo(0, -outer);
    ctxt.closePath();
}

function renderRect(x, y, w, h, ctxt, stroke) {
    ctxt.fillRect(x - (w / 2), y - (h / 2), w, h);
    if (!stroke) {
        ctxt.strokeRect(x - (w / 2), y - (h / 2), w, h);
    }
}


function renderRectCircle(x, y, s, sw, seg, ctxt, stroke) {
    ctxt.save();
    ctxt.translate(x, y);
    seg = Math.ceil(seg / 2);
    for (var i = 0; i < seg; i++) {
        renderRect(0, 0, s * 2, sw, ctxt, stroke);
        ctxt.rotate(Math.PI / seg);
    }
    ctxt.restore();
}

function renderBlob(ctxt, spikes, outer, inner) {
    var rot = Math.PI / 2 * 3;
    var step = Math.PI / spikes;
    var tmpOuter;
    ctxt.beginPath();
    ctxt.moveTo(0, -inner);
    for (var i = 0; i < spikes; i++) {
        tmpOuter = UTILS.randInt(outer + 0.9, outer * 1.2);
        ctxt.quadraticCurveTo(Math.cos(rot + step) * tmpOuter, Math.sin(rot + step) * tmpOuter, Math.cos(rot + (step * 2)) * inner, Math.sin(rot + (step * 2)) * inner);
        rot += step * 2;
    }
    ctxt.lineTo(0, -inner);
    ctxt.closePath();
}

function renderTriangle(s, ctx) {
    ctx = ctx || mainContext;
    var h = s * (Math.sqrt(3) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -h / 2);
    ctx.lineTo(-s / 2, h / 2);
    ctx.lineTo(s / 2, h / 2);
    ctx.lineTo(0, -h / 2);
    ctx.fill();
    ctx.closePath();
}

function prepareMenuBackground() {
    var tmpMid = config.mapScale / 2;
    objectManager.add(0, tmpMid, tmpMid + 200, 0, config.treeScales[3], 0);
    objectManager.add(1, tmpMid, tmpMid - 480, 0, config.treeScales[3], 0);
    objectManager.add(2, tmpMid + 300, tmpMid + 450, 0, config.treeScales[3], 0);
    objectManager.add(3, tmpMid - 950, tmpMid - 130, 0, config.treeScales[2], 0);
    objectManager.add(4, tmpMid - 750, tmpMid - 400, 0, config.treeScales[3], 0);
    objectManager.add(5, tmpMid - 700, tmpMid + 400, 0, config.treeScales[2], 0);
    objectManager.add(6, tmpMid + 800, tmpMid - 200, 0, config.treeScales[3], 0);
    objectManager.add(7, tmpMid - 260, tmpMid + 340, 0, config.bushScales[3], 1);
    objectManager.add(8, tmpMid + 760, tmpMid + 310, 0, config.bushScales[3], 1);
    objectManager.add(9, tmpMid - 800, tmpMid + 100, 0, config.bushScales[3], 1);
    objectManager.add(10, tmpMid - 800, tmpMid + 300, 0, items.list[4].scale, items.list[4].id, items.list[10]);
    objectManager.add(11, tmpMid + 650, tmpMid - 390, 0, items.list[4].scale, items.list[4].id, items.list[10]);
    objectManager.add(12, tmpMid - 400, tmpMid - 450, 0, config.rockScales[2], 2);
}

function loadGameObject(data) {
    for (var i = 0; i < data.length;) {
        objectManager.add(data[i], data[i + 1], data[i + 2], data[i + 3], data[i + 4], data[i + 5], items.list[data[i + 6]], true, (data[i + 7] >= 0 ? {
            sid: data[i + 7]
        } : null));
        i += 8;
    }
}

function wiggleGameObject(dir, sid) {
    tmpObj = findObjectBySid(sid);
    if (tmpObj) {
        tmpObj.xWiggle += config.gatherWiggle * Math.cos(dir);
        tmpObj.yWiggle += config.gatherWiggle * Math.sin(dir);
    }
}

function shootTurret(sid, dir) {
    tmpObj = findObjectBySid(sid);
    if (tmpObj) {
        tmpObj.dir = dir;
        tmpObj.xWiggle += config.gatherWiggle * Math.cos(dir + Math.PI);
        tmpObj.yWiggle += config.gatherWiggle * Math.sin(dir + Math.PI);
    }
}

function addProjectile(x, y, dir, range, speed, indx, layer, sid) {
    if (inWindow) {
        projectileManager.addProjectile(x, y, dir, range, speed, indx, null, null, layer).sid = sid;
    }
}

function remProjectile(sid, range) {
    for (var i = 0; i < projectiles.length; ++i) {
        if (projectiles[i].sid == sid) {
            projectiles[i].range = range;
        }
    }
}

function animateAI(sid) {
    tmpObj = findAIBySID(sid);
    if (tmpObj) {
        tmpObj.startAnim();
    }
}

function loadAI(data) {
    for (var i = 0; i < ais.length; ++i) {
        ais[i].forcePos = !ais[i].visible;
        ais[i].visible = false;
    }
    if (data) {
        var tmpTime = Date.now();
        for (var i = 0; i < data.length;) {
            tmpObj = findAIBySID(data[i]);
            if (tmpObj) {
                tmpObj.index = data[i + 1];
                tmpObj.t1 = (tmpObj.t2 === undefined) ? tmpTime : tmpObj.t2;
                tmpObj.t2 = tmpTime;
                tmpObj.x1 = tmpObj.x;
                tmpObj.y1 = tmpObj.y;
                tmpObj.x2 = data[i + 2];
                tmpObj.y2 = data[i + 3];
                tmpObj.d1 = (tmpObj.d2 === undefined) ? data[i + 4] : tmpObj.d2;
                tmpObj.d2 = data[i + 4];
                tmpObj.health = data[i + 5];
                tmpObj.dt = 0;
                tmpObj.visible = true;
            } else {
                tmpObj = aiManager.spawn(data[i + 2], data[i + 3], data[i + 4], data[i + 1]);
                tmpObj.x2 = tmpObj.x;
                tmpObj.y2 = tmpObj.y;
                tmpObj.d2 = tmpObj.dir;
                tmpObj.health = data[i + 5];
                if (!aiManager.aiTypes[data[i + 1]].name) {
                    var aiIndex = data[i + 1];
                    var nameIndex = data[i + 6];
                    if (aiIndex === 10 && config.sheepNames && config.sheepNames.length > 0) {
                        tmpObj.name = config.sheepNames[nameIndex % config.sheepNames.length];
                    } else {
                        tmpObj.name = config.cowNames[nameIndex % config.cowNames.length];
                    }
                }
                tmpObj.forcePos = true;
                tmpObj.sid = data[i];
                tmpObj.visible = true;
            }
            i += 7;
        }
    }
}

var aiSprites = {};
var aiSpritesTexturePack = {};

function renderAI(obj, ctxt) {
    var tmpIndx = obj.index;
    var textureUrl = getTexturePackUrl("animals", obj.src);
    var spriteCache = textureUrl ? aiSpritesTexturePack : aiSprites;
    var cacheKey = textureUrl ? tmpIndx + "_tp" : tmpIndx;
    var tmpSprite = spriteCache[cacheKey];
    if (!tmpSprite) {
        var tmpImg = new Image();
        tmpImg.crossOrigin = "anonymous";
        tmpImg.onload = function () {
            this.isLoaded = true;
            this.onload = null;
        };
        tmpImg.src = textureUrl || ("../img/animals/" + obj.src + ".png");
        tmpSprite = tmpImg;
        spriteCache[cacheKey] = tmpSprite;
    }
    if (tmpSprite.isLoaded) {
        var tmpScale = obj.scale * 1.2 * (obj.spriteMlt || 1);
        ctxt.drawImage(tmpSprite, -tmpScale, -tmpScale, tmpScale * 2, tmpScale * 2);
    }
}

function isOnScreen(x, y, s) {
    return (x + s >= 0 && x - s <= maxScreenWidth && y + s >= 0 && y - s <= maxScreenHeight)
}

function addPlayer(data, isYou) {
    var tmpPlayer = findPlayerByID(data[0]);
    if (!tmpPlayer) {
        tmpPlayer = new Player(data[0], data[1], config, UTILS, projectileManager, objectManager, players, ais, items, hats, accessories);
        players.push(tmpPlayer);
    }
    tmpPlayer.spawn(isYou ? moofoll : null);
    tmpPlayer.visible = false;
    tmpPlayer.x2 = undefined;
    tmpPlayer.y2 = undefined;
    tmpPlayer.setData(data);
    if (isYou) {
        player = tmpPlayer;
        clickTimestamps.length = 0;
        clientCps = 0;
        statsDirty = true;
        updateClientCps(Date.now());
        camX = player.x;
        camY = player.y;
        updateItems();
        updateStatusDisplay();
        updateAge();
        updateUpgrades(0);
        gameUI.style.display = "block";
    }
}

function removePlayer(id) {
    for (var i = 0; i < players.length; i++) {
        if (players[i].id == id) {
            players.splice(i, 1);
            break;
        }
    }
}

function updateItemCounts(index, value) {
    if (player) {
        player.itemCounts[index] = value;
        updateItemCounterDisplay();
        updateActionBarItemCounts();
    }
}

function updateActionBarItemCounts() {
    if (!player || !player.itemCounts) return;
    
    for (var i = 0; i < items.list.length; i++) {
        var item = items.list[i];
        var actionBarIndex = items.weapons.length + i;
        var actionBarItem = document.getElementById('actionBarItem' + actionBarIndex);
        
        if (actionBarItem && item.group && item.group.limit) {
            var existingOverlay = actionBarItem.querySelector('.item-count-overlay');
            if (existingOverlay) {
                existingOverlay.remove();
            }
            
            if (window.itemCounterEnabled) {
                var count = player.itemCounts[item.group.id] || 0;
                var limit = item.group.limit;
                
                var overlay = document.createElement('div');
                overlay.className = 'item-count-overlay' + (count >= limit ? ' at-limit' : '');
                overlay.textContent = count;
                actionBarItem.appendChild(overlay);
            }
        }
    }
}

function updatePlayerValue(index, value, updateView) {
    if (isSpectating && spectateTarget !== null) {
        spectateData[index] = value;
        var spectatedPlayer = findPlayerBySID(spectateTarget);
        if (spectatedPlayer) {
            spectatedPlayer[index] = value;
        }
    } else if (player) {
        player[index] = value;
    }
    if (updateView) {
        updateStatusDisplay();
    }
}

function updateHealth(sid, value) {
    tmpObj = findPlayerBySID(sid);
    if (tmpObj) {
        tmpObj.health = value;
    }
}

function updatePlayers(data) {
    var tmpTime = Date.now();
    for (var i = 0; i < players.length; ++i) {
        players[i].forcePos = !players[i].visible;
        players[i].visible = false;
    }
    for (var i = 0; i < data.length;) {
        tmpObj = findPlayerBySID(data[i]);
        if (tmpObj) {
            tmpObj.t1 = (tmpObj.t2 === undefined) ? tmpTime : tmpObj.t2;
            tmpObj.t2 = tmpTime;
            tmpObj.x1 = tmpObj.x;
            tmpObj.y1 = tmpObj.y;
            tmpObj.x2 = data[i + 1];
            tmpObj.y2 = data[i + 2];
            tmpObj.d1 = (tmpObj.d2 === undefined) ? data[i + 3] : tmpObj.d2;
            tmpObj.d2 = data[i + 3];
            tmpObj.dt = 0;
            tmpObj.buildIndex = data[i + 4];
            tmpObj.weaponIndex = data[i + 5];
            tmpObj.weaponVariant = data[i + 6];
            tmpObj.team = data[i + 7];
            tmpObj.isLeader = data[i + 8];
            tmpObj.skinIndex = data[i + 9];
            tmpObj.tailIndex = data[i + 10];
            tmpObj.iconIndex = data[i + 11];
            tmpObj.zIndex = data[i + 12];
            tmpObj.cps = typeof data[i + 13] === "number" ? Math.max(0, Math.round(data[i + 13])) : 0;
            tmpObj.ping = typeof data[i + 14] === "number" ? Math.max(-1, Math.round(data[i + 14])) : -1;
            tmpObj.showCpsEnabled = data[i + 15] ? 1 : 0;
            tmpObj.visible = true;
        }
        i += 16;
    }
}

function findPlayerByID(id) {
    for (var i = 0; i < players.length; ++i) {
        if (players[i].id == id) {
            return players[i];
        }
    }
    return null;
}

function findPlayerBySID(sid) {
    for (var i = 0; i < players.length; ++i) {
        if (players[i].sid == sid) {
            return players[i];
        }
    }
    return null;
}

function findAIBySID(sid) {
    for (var i = 0; i < ais.length; ++i) {
        if (ais[i].sid == sid) {
            return ais[i];
        }
    }
    return null;
}

function findObjectBySid(sid) {
    for (var i = 0; i < gameObjects.length; ++i) {
        if (gameObjects[i].sid == sid) {
            return gameObjects[i];
        }
    }
    return null;
}

var lastPing = -1;
var clickTimestamps = [];
var clientCps = 0;
var statsDirty = true;
var lastStatsSent = 0;
var statsSendInterval = 200;
var pingOnlyDisplay = null;
var pingValueElement = null;
var showCpsEnabled = false;

var fpsDisplayValueElement = null;
var cpsDisplayElement = null;
var frameTimestamps = [];
var currentFps = 0;
var showFpsEnabled = false;

var gameKeybinds = {
    up: 87,
    down: 83,
    left: 65,
    right: 68,
    autoAttack: 69,
    lockRotation: 88,
    food: 81,
    turrets: 72,
    windmills: 78,
    trap: 70,
    spikes: 86,
    walls: 84,
    openShop: -1,
    openTribe: -1,
    openChat: 13,
    mapMarker: 67,
    mapPing: 82
};

function loadKeybindsFromStorage() {
    if (canStore) {
        var saved = localStorage.getItem("moomoo_keybinds");
        if (saved) {
            try {
                var parsed = JSON.parse(saved);
                for (var key in parsed) {
                    if (gameKeybinds.hasOwnProperty(key)) {
                        gameKeybinds[key] = parsed[key];
                    }
                }
            } catch (e) {}
        }
    }
}

function saveKeybindsToStorage() {
    if (canStore) {
        localStorage.setItem("moomoo_keybinds", JSON.stringify(gameKeybinds));
    }
    debouncedSaveKeybinds(gameKeybinds);
}

function keyNameToCode(keyName) {
    if (!keyName || keyName === '-') return -1;
    if (keyName.length === 1) {
        return keyName.toUpperCase().charCodeAt(0);
    }
    var specialKeys = {
        'Space': 32,
        'Enter': 13,
        'Escape': 27,
        'ArrowUp': 38,
        'ArrowDown': 40,
        'ArrowLeft': 37,
        'ArrowRight': 39,
        'Tab': 9,
        'Shift': 16,
        'Control': 17,
        'Alt': 18
    };
    return specialKeys[keyName] || -1;
}

function initKeybindUI() {
    loadKeybindsFromStorage();
    var keybindKeys = document.querySelectorAll('.keybind-key');
    keybindKeys.forEach(function(keyEl) {
        var action = keyEl.dataset.action;
        if (action && gameKeybinds.hasOwnProperty(action)) {
            var savedCode = gameKeybinds[action];
            if (savedCode > 0) {
                var keyName = String.fromCharCode(savedCode);
                if (savedCode === 32) keyName = 'Space';
                else if (savedCode === 13) keyName = 'Enter';
                else if (savedCode === 27) keyName = 'Escape';
                keyEl.textContent = keyName.length === 1 ? keyName.toUpperCase() : keyName;
                keyEl.dataset.originalKey = keyEl.textContent;
            }
        }
        keyEl.addEventListener('click', function() {
            var allKeys = document.querySelectorAll('.keybind-key');
            allKeys.forEach(function(k) { k.classList.remove('listening'); });
            this.classList.add('listening');
            this.textContent = '...';
            var self = this;
            var keyHandler = function(e) {
                e.preventDefault();
                e.stopPropagation();
                var keyName = e.key;
                var keyCode = e.which || e.keyCode;
                if (keyName === ' ') keyName = 'Space';
                if (keyName === 'Escape') {
                    self.classList.remove('listening');
                    self.textContent = self.dataset.originalKey || '-';
                } else {
                    self.dataset.originalKey = keyName.length === 1 ? keyName.toUpperCase() : keyName;
                    self.textContent = self.dataset.originalKey;
                    self.classList.remove('listening');
                    var actionName = self.dataset.action;
                    if (actionName && gameKeybinds.hasOwnProperty(actionName)) {
                        gameKeybinds[actionName] = keyCode;
                        saveKeybindsToStorage();
                        updateMoveKeysFromKeybinds();
                    }
                }
                document.removeEventListener('keydown', keyHandler, true);
            };
            document.addEventListener('keydown', keyHandler, true);
        });
    });

    var resetBtn = document.getElementById('resetKeybinds');
    if (resetBtn) {
        resetBtn.onclick = function() {
            gameKeybinds = {
                up: 87, down: 83, left: 65, right: 68,
                autoAttack: 69, lockRotation: 88, food: 81,
                turrets: 72, windmills: 78, trap: 70,
                spikes: 86, walls: 84, openShop: -1,
                openTribe: -1, openChat: 13, mapMarker: 67, mapPing: 82
            };
            saveKeybindsToStorage();
            updateMoveKeysFromKeybinds();
            var defaults = {
                up: 'W', down: 'S', left: 'A', right: 'D',
                autoAttack: 'E', lockRotation: 'X', food: 'Q',
                turrets: 'H', windmills: 'N', trap: 'F',
                spikes: 'V', walls: 'T', openShop: '-',
                openTribe: '-', openChat: 'Enter'
            };
            document.querySelectorAll('.keybind-key').forEach(function(key) {
                var action = key.dataset.action;
                if (defaults[action]) {
                    key.textContent = defaults[action];
                    key.dataset.originalKey = defaults[action];
                }
            });
        };
    }
}

function updateMoveKeysFromKeybinds() {
    moveKeys = {};
    if (gameKeybinds.up > 0) moveKeys[gameKeybinds.up] = [0, -1];
    if (gameKeybinds.down > 0) moveKeys[gameKeybinds.down] = [0, 1];
    if (gameKeybinds.left > 0) moveKeys[gameKeybinds.left] = [-1, 0];
    if (gameKeybinds.right > 0) moveKeys[gameKeybinds.right] = [1, 0];
    moveKeys[38] = [0, -1];
    moveKeys[40] = [0, 1];
    moveKeys[37] = [-1, 0];
    moveKeys[39] = [1, 0];
}

function updateFps(now) {
    frameTimestamps.push(now);
    var cutoff = now - 1000;
    while (frameTimestamps.length && frameTimestamps[0] < cutoff) {
        frameTimestamps.shift();
    }
    currentFps = frameTimestamps.length;
}

function initPerformanceDisplay() {
    pingOnlyDisplay = document.getElementById("pingOnlyDisplay");
    pingValueElement = document.getElementById("pingValue");
    fpsDisplayValueElement = document.getElementById("fpsDisplayValue");
    cpsDisplayElement = document.getElementById("cpsDisplay");
    updatePerformancePanelVisibility();
    initKeybindUI();
    
    var showFpsToggle = document.getElementById('showFpsToggle');
    if (showFpsToggle) {
        showFpsToggle.addEventListener('change', function() {
            showFpsEnabled = this.checked;
            debouncedSaveSettings({ showFps: this.checked });
        });
    }
    
    var showCpsToggle = document.getElementById('showCpsToggle');
    if (showCpsToggle) {
        showCpsToggle.addEventListener('change', function() {
            showCpsEnabled = this.checked;
            window.showCpsEnabled = this.checked;
            if (cpsDisplayElement) {
                cpsDisplayElement.style.display = this.checked ? 'block' : 'none';
            }
            debouncedSaveSettings({ showCps: this.checked });
        });
    }
    
    var customResolutionToggle = document.getElementById('customResolutionToggle');
    if (customResolutionToggle) {
        customResolutionToggle.addEventListener('change', function() {
            customResolutionEnabled = this.checked;
            var resolutionSliderContainer = document.querySelector('.resolution-slider-container');
            if (resolutionSliderContainer) {
                if (this.checked) {
                    resolutionSliderContainer.classList.add('visible');
                } else {
                    resolutionSliderContainer.classList.remove('visible');
                }
            }
        });
    }
    
    var clickThroughStoreToggle = document.getElementById('clickThroughStoreToggle');
    if (clickThroughStoreToggle) {
        clickThroughStoreToggle.addEventListener('change', function() {
            clickThroughStoreEnabled = this.checked;
            updateClickThroughStore();
        });
    }
    
    var customStoreToggle = document.getElementById('customStoreToggle');
    if (customStoreToggle) {
        customStoreToggle.addEventListener('change', function() {
            customStoreEnabled = this.checked;
            updateCustomStore();
        });
    }
    
    var hideShopDescriptionsToggle = document.getElementById('hideShopDescriptionsToggle');
    if (hideShopDescriptionsToggle) {
        hideShopDescriptionsToggle.addEventListener('change', function() {
            hideShopDescriptionsEnabled = this.checked;
            debouncedSaveSettings({ hideShopDescriptions: this.checked });
        });
    }
    
    var invisibleShopToggle = document.getElementById('invisibleShopToggle');
    if (invisibleShopToggle) {
        invisibleShopToggle.addEventListener('change', function() {
            invisibleShopEnabled = this.checked;
            window.invisibleShopEnabled = this.checked;
            debouncedSaveSettings({ invisibleShop: this.checked });
        });
    }
    
    var texturePackToggle = document.getElementById('texturePackToggle');
    if (texturePackToggle) {
        texturePackToggle.addEventListener('change', function() {
            texturePackEnabled = this.checked;
            debouncedSaveSettings({ texturePack: this.checked });
        });
    }
    
    var goldPackToggle = document.getElementById('goldPackToggle');
    if (goldPackToggle) {
        goldPackToggle.addEventListener('change', function() {
            goldPackEnabled = this.checked;
            debouncedSaveSettings({ goldPack: this.checked });
        });
    }
    
    var itemCounterToggle = document.getElementById('itemCounterToggle');
    if (itemCounterToggle) {
        itemCounterToggle.addEventListener('change', function() {
            itemCounterEnabled = this.checked;
            window.itemCounterEnabled = this.checked;
            debouncedSaveSettings({ itemCounter: this.checked });
        });
    }
    
    var spectateConfirmToggle = document.getElementById('spectateConfirmToggle');
    if (spectateConfirmToggle) {
        spectateConfirmToggle.addEventListener('change', function() {
            spectateConfirmEnabled = this.checked;
            window.spectateConfirmEnabled = this.checked;
            debouncedSaveSettings({ spectateConfirm: this.checked });
        });
    }
    
    var autoRespawnToggle = document.getElementById('autoRespawnToggle');
    if (autoRespawnToggle) {
        autoRespawnToggle.addEventListener('change', function() {
            debouncedSaveSettings({ autoRespawn: this.checked });
        });
    }
}

function updatePerformancePanelVisibility() {
    if (pingOnlyDisplay) {
        pingOnlyDisplay.style.display = showPing ? "block" : "none";
    }
}

function incrementPacketCounter() {
}

var customResolutionEnabled = false;
var clickThroughStoreEnabled = false;
var customStoreEnabled = false;
var hideShopDescriptionsEnabled = false;
var invisibleShopEnabled = false;
var texturePackEnabled = false;
var texturePackWeaponsEnabled = true;
var texturePackHatsEnabled = true;
var texturePackAccessoriesEnabled = true;
var texturePackAnimalsEnabled = true;
var goldPackEnabled = false;
var goldPackWeaponsEnabled = true;
var goldPackHatsEnabled = true;
var goldPackAccessoriesEnabled = true;
var goldPackAnimalsEnabled = true;
var itemCounterEnabled = false;
window.itemCounterEnabled = false;
var originalWeaponSprites = {};
var texturePackMappings = {
    weapons: {
        "shield_1_r": "https://i.imgur.com/SNFV2dc.png",
        "crossbow_1_r": "https://i.imgur.com/EVesBtw.png",
        "bow_1_r": "https://i.imgur.com/Oneg3oF.png",
        "dagger_1_r": "https://i.imgur.com/CDAmjux.png",
        "musket_1_r": "https://i.imgur.com/jPE54IT.png",
        "crossbow_2_r": "https://i.imgur.com/z4CyaXk.png",
        "spear_1_r": "https://i.imgur.com/UY7SV7j.png",
        "great_hammer_1_r": "https://i.imgur.com/tmUzurk.png",
        "hammer_1_r": "https://i.imgur.com/oRXUfW8.png",
        "bat_1_r": "https://i.imgur.com/6ayjbIz.png",
        "great_axe_1_r": "https://i.imgur.com/UZ2HcQw.png",
        "axe_1_r": "https://i.imgur.com/kr8H9g7.png",
        "sword_1_r": "https://i.imgur.com/V9dzAbF.png",
        "stick_1_r": "https://i.imgur.com/uTDGDDy.png",
        "grab_1_g": "https://i.imgur.com/DRzBdFX.png",
        "grab_1_d": "https://i.imgur.com/7kbtWfk.png",
        "grab_1_r": "https://i.imgur.com/wV42LEE.png",
        "crossbow_2_d": "https://i.imgur.com/DVjCdwI.png",
        "musket_1_d": "https://i.imgur.com/jwH99zm.png",
        "bow_1_d": "https://i.imgur.com/qu7HHT5.png",
        "spear_1_d": "https://i.imgur.com/HSWcyku.png",
        "crossbow_1_d": "https://i.imgur.com/TRqDlgX.png",
        "axe_1_d": "https://i.imgur.com/OU5os0h.png",
        "great_axe_1_d": "https://i.imgur.com/aAJyHBB.png",
        "hammer_1_d": "https://i.imgur.com/WPWU8zC.png",
        "great_hammer_1_d": "https://i.imgur.com/Fg93gj3.png",
        "shield_1_d": "https://i.imgur.com/hSqLP3t.png",
        "samurai_1_d": "https://i.imgur.com/4ZxIJQM.png",
        "sword_1_d": "https://i.imgur.com/h5jqSRp.png",
        "sword_1_g": "https://i.imgur.com/wOTr8TG.png",
        "samurai_1_g": "https://i.imgur.com/QKBc2ou.png",
        "spear_1_g": "https://i.imgur.com/jKDdyvc.png",
        "stick_1_g": "https://i.imgur.com/NOaBBRd.png",
        "musket_1_g": "https://i.imgur.com/mAW9JAW.png",
        "stick_1_d": "https://i.imgur.com/H5wGqQR.png",
        "dagger_1_d": "https://i.imgur.com/ROTb7Ks.png",
        "bat_1_g": "https://i.imgur.com/ivLPh10.png",
        "bat_1_d": "https://i.imgur.com/phXTNsa.png"
    },
    hats: {
        "hat_40": "https://i.imgur.com/pe3Yx3F.png",
        "hat_12": "https://i.imgur.com/VSUId2s.png",
        "hat_6": "https://i.imgur.com/vM9Ri8g.png",
        "hat_18": "https://i.imgur.com/in5H6vw.png",
        "hat_9": "https://i.imgur.com/gJY7sM6.png",
        "hat_16": "https://i.imgur.com/uYgDtcZ.png",
        "hat_31": "https://i.imgur.com/JPMqgSc.png",
        "hat_7": "https://i.imgur.com/vAOzlyY.png",
        "hat_15": "https://i.imgur.com/YRQ8Ybq.png",
        "hat_13": "https://i.imgur.com/EwkbsHN.png",
        "hat_11": "https://i.imgur.com/yfqME8H.png",
        "hat_20": "https://i.imgur.com/JbUPrtp.png",
        "hat_11_p": "https://i.imgur.com/yfqME8H.png",
        "hat_14_p": "https://i.imgur.com/V8JrIwv.png",
        "hat_14": "https://i.imgur.com/V8JrIwv.png",
        "hat_14_top": "https://i.imgur.com/s7Cxc9y.png",
        "hat_11_top": "https://i.imgur.com/s7Cxc9y.png",
        "hat_26": "https://i.imgur.com/2PsUgEL.png",
        "hat_52": "https://i.imgur.com/hmJrVQz.png"
    },
    accessories: {
        "access_21": "https://i.imgur.com/4ddZert.png",
        "access_18": "https://i.imgur.com/0rmN7L9.png",
        "access_19": "https://i.imgur.com/sULkUZT.png"
    },
    animals: {}
};

var goldPackMappings = {
    weapons: {
        "shield_1_g": "https://i.imgur.com/zYP8eVL.png",
        "sword_1_g": "https://i.imgur.com/urXBRpw.png",
        "samurai_1_g": "https://i.imgur.com/Pmgzflz.png",
        "spear_1_g": "https://i.imgur.com/WWfm7zT.png",
        "crossbow_2_d": "https://i.imgur.com/DVjCdwI.png",
        "bow_1_d": "https://i.imgur.com/qu7HHT5.png",
        "spear_1_d": "https://i.imgur.com/eyB02M3.png",
        "crossbow_1_d": "https://i.imgur.com/TRqDlgX.png",
        "axe_1_d": "https://i.imgur.com/NPRt0s5.png",
        "great_axe_1_d": "https://i.imgur.com/CBSNSfn.png",
        "hammer_1_d": "https://i.imgur.com/rlMQeG0.png",
        "great_hammer_1_d": "https://i.imgur.com/pZABWHo.png",
        "shield_1_d": "https://i.imgur.com/WWStQz4.png",
        "samurai_1_d": "https://i.imgur.com/9Tg8qM6.png",
        "sword_1_d": "https://i.imgur.com/G29POzg.png"
    },
    hats: {
        "hat_40": "https://i.imgur.com/lKGtlDF.png",
        "hat_12": "https://i.imgur.com/VSUId2s.png",
        "hat_6": "https://i.imgur.com/2NXcXU8.png",
        "hat_18": "https://i.imgur.com/in5H6vw.png",
        "hat_9": "https://i.imgur.com/1nY34aL.png",
        "hat_23": "https://i.imgur.com/B9AcmcN.png",
        "hat_16": "https://i.imgur.com/WHJch5H.png",
        "hat_31": "https://i.imgur.com/JPMqgSc.png",
        "hat_7": "https://i.imgur.com/8xB1Q3u.png",
        "hat_15": "https://i.imgur.com/YRQ8Ybq.png",
        "hat_13": "https://i.imgur.com/EwkbsHN.png",
        "hat_11": "https://i.imgur.com/yfqME8H.png",
        "hat_20": "https://i.imgur.com/VLmNJ0v.png",
        "hat_11_p": "https://i.imgur.com/yfqME8H.png",
        "hat_14_p": "https://i.imgur.com/V8JrIwv.png",
        "hat_14": "https://i.imgur.com/V8JrIwv.png",
        "hat_14_top": "https://i.imgur.com/s7Cxc9y.png",
        "hat_11_top": "https://i.imgur.com/s7Cxc9y.png"
    },
    accessories: {
        "access_21": "https://i.imgur.com/tuw16mP.png",
        "access_18": "https://i.imgur.com/0rmN7L9.png",
        "access_19": "https://i.imgur.com/Qyxy7IB.png"
    },
    animals: {}
};

function getTexturePackUrl(category, key) {
    var goldPackActive = goldPackEnabled || window.goldPackEnabled;
    var texturePackActive = texturePackEnabled || window.texturePackEnabled;
    
    if (goldPackActive && goldPackMappings[category]) {
        var goldCategoryEnabled = true;
        if (category === "weapons") {
            goldCategoryEnabled = goldPackWeaponsEnabled;
        } else if (category === "hats") {
            goldCategoryEnabled = goldPackHatsEnabled;
        } else if (category === "accessories") {
            goldCategoryEnabled = goldPackAccessoriesEnabled;
        } else if (category === "animals") {
            goldCategoryEnabled = goldPackAnimalsEnabled;
        }
        
        if (goldCategoryEnabled && goldPackMappings[category][key]) {
            return goldPackMappings[category][key];
        }
    }
    
    if (!texturePackActive || !texturePackMappings[category]) return null;
    
    var categoryEnabled = true;
    if (category === "weapons") {
        categoryEnabled = texturePackWeaponsEnabled;
    } else if (category === "hats") {
        categoryEnabled = texturePackHatsEnabled;
    } else if (category === "accessories") {
        categoryEnabled = texturePackAccessoriesEnabled;
    } else if (category === "animals") {
        categoryEnabled = texturePackAnimalsEnabled;
    }
    
    if (!categoryEnabled) return null;
    return texturePackMappings[category][key] || null;
}

function updateClickThroughStore() {
    if (storeMenu) {
        if (clickThroughStoreEnabled) {
            storeMenu.style.pointerEvents = "none";
            var storeItems = storeMenu.querySelectorAll(".storeItem, .storeTab, .joinAlBtn");
            for (var i = 0; i < storeItems.length; i++) {
                storeItems[i].style.pointerEvents = "auto";
            }
        } else {
            storeMenu.style.pointerEvents = "auto";
        }
    }
}

function updateCustomStore() {
    if (storeMenu) {
        if (customStoreEnabled) {
            storeMenu.classList.add("customStoreMode");
        } else {
            storeMenu.classList.remove("customStoreMode");
        }
    }
}

function updateInvisibleShop() {
    if (storeMenu) {
        if (invisibleShopEnabled || window.invisibleShopEnabled) {
            storeMenu.classList.add("invisibleShopMode");
        } else {
            storeMenu.classList.remove("invisibleShopMode");
        }
        generateStoreList();
    }
}

function applyTexturePack() {
    texturePackEnabled = window.texturePackEnabled || false;
    clearAllSpriteCaches();
    if (storeMenu && storeMenu.style.display == "block") {
        generateStoreList();
    }
    logInfo("Texture pack " + (texturePackEnabled ? "enabled" : "disabled"));
}

function applyGoldPack() {
    goldPackEnabled = window.goldPackEnabled || false;
    clearAllSpriteCaches();
    if (storeMenu && storeMenu.style.display == "block") {
        generateStoreList();
    }
    logInfo("Gold pack " + (goldPackEnabled ? "enabled" : "disabled"));
}

function clearAllSpriteCaches() {
    for (var key in toolSprites) delete toolSprites[key];
    for (var key in toolSpritesTexturePack) delete toolSpritesTexturePack[key];
    for (var key in skinSprites) delete skinSprites[key];
    for (var key in skinSpritesTexturePack) delete skinSpritesTexturePack[key];
    for (var key in accessSprites) delete accessSprites[key];
    for (var key in accessSpritesTexturePack) delete accessSpritesTexturePack[key];
    for (var key in aiSprites) delete aiSprites[key];
    for (var key in aiSpritesTexturePack) delete aiSpritesTexturePack[key];
    for (var key in projectileSprites) delete projectileSprites[key];
    for (var key in projectileSpritesTexturePack) delete projectileSpritesTexturePack[key];
}

var itemGroups = [
    { id: 1, name: "walls", limit: 30 },
    { id: 2, name: "spikes", limit: 15 },
    { id: 3, name: "mill", limit: 7 },
    { id: 4, name: "mine", limit: 1 },
    { id: 5, name: "trap", limit: 6 },
    { id: 6, name: "booster", limit: 12 },
    { id: 7, name: "turret", limit: 2 },
    { id: 8, name: "platform", limit: 12 },
    { id: 9, name: "buff", limit: 4 },
    { id: 10, name: "spawn", limit: 1 },
    { id: 11, name: "sapling", limit: 2 },
    { id: 12, name: "blocker", limit: 3 },
    { id: 13, name: "teleporter", limit: 2 }
];

function updateItemCounterDisplay() {
    var counterDisplay = document.getElementById('itemCounterDisplay');
    if (!counterDisplay) return;
    
    counterDisplay.classList.remove('visible');
}
window.updateItemCounterDisplay = updateItemCounterDisplay;
window.updateActionBarItemCounts = updateActionBarItemCounts;

function pruneClickTimestamps(now) {
    var cutoff = now - 1000;
    while (clickTimestamps.length && clickTimestamps[0] < cutoff) {
        clickTimestamps.shift();
    }
}

function updateClientCps(now) {
    if (!now) {
        now = Date.now();
    }
    pruneClickTimestamps(now);
    clientCps = clickTimestamps.length;
}

function recordClickEvent() {
    var now = Date.now();
    clickTimestamps.push(now);
    updateClientCps(now);
    statsDirty = true;
    trySendPlayerStats();
}

function trySendPlayerStats() {
    if (!player || !socketReady()) {
        return;
    }
    if (!showCpsEnabled) {
        return;
    }
    var now = Date.now();
    if (!statsDirty) {
        return;
    }
    if ((now - lastStatsSent) < statsSendInterval) {
        return;
    }
    updateClientCps(now);
    var pingReport = (typeof window.pingTime === "number" && window.pingTime >= 0) ? Math.round(window.pingTime) : -1;
    io.send("p", Math.max(0, Math.round(clientCps)), pingReport, showCpsEnabled ? 1 : 0);
    statsDirty = false;
    lastStatsSent = now;
}

function updatePerformanceDisplay() {
    var currentTime = Date.now();
    updateFps(currentTime);
    updateClientCps(currentTime);
    trySendPlayerStats();
    
    if (fpsDisplayValueElement && showFpsEnabled && inGame) {
        var fpsDisplay = document.getElementById("fpsDisplay");
        if (fpsDisplay) {
            fpsDisplay.classList.add("visible");
            fpsDisplayValueElement.textContent = currentFps;
        }
    } else {
        var fpsDisplay = document.getElementById("fpsDisplay");
        if (fpsDisplay) {
            fpsDisplay.classList.remove("visible");
        }
    }
}

function pingSocketResponse() {
    var pingTime = Date.now() - lastPing;
    window.pingTime = pingTime;
    if (pingValueElement) {
        pingValueElement.textContent = pingTime + "ms";
    }
    statsDirty = true;
}

function pingSocket() {
    lastPing = Date.now();
    io.send("0");
}

function serverShutdownNotice(countdown) {
    if (countdown < 0) return;
    var minutes = Math.floor(countdown / 60);
    var seconds = countdown % 60;
    seconds = ("0" + seconds).slice(-2);
    shutdownDisplay.innerText = "Server restarting in " + minutes + ":" + seconds;
    shutdownDisplay.hidden = false;
}

window.requestAnimationFrame = (function () {
    return window.requestAnimationFrame || function (callback) {
        window.setTimeout(callback, 1000 / 60);
    };
})();

function doUpdate() {
    now = Date.now();
    delta = now - lastUpdate;
    lastUpdate = now;
    updateGame();
    updatePerformanceDisplay();
    window.requestAnimationFrame(doUpdate);
}

function startGame() {
    bindEvents();
    loadIcons();
    loadingText.style.display = "none";
    menuCardHolder.style.display = "flex";
    var bottomLinks = document.querySelector('.bottom-menu-links');
    if (bottomLinks) bottomLinks.style.display = "flex";
    nameInput.value = getSavedVal("moo_name") || "";
    prepareUI();
    initPerformanceDisplay();
    initAccountUI();
}

prepareMenuBackground();
doUpdate();

function openLink(link) {
    window.open(link, "_blank")
}

function switchServerMode(mode) {
    if (mode === "sandbox") {
        window.location.href = "//sandbox.moomoo.io/";
    } else {
        window.location.href = "//moomoo.io/";
    }
}

window.openLink = openLink;
window.aJoinReq = aJoinReq;
window.follmoo = follmoo;
window.kickFromClan = kickFromClan;
window.sendJoin = sendJoin;
window.leaveAlliance = leaveAlliance;
window.createAlliance = createAlliance;
window.storeBuy = storeBuy;
window.storeEquip = storeEquip;
window.showItemInfo = showItemInfo;
window.selectSkinColor = selectSkinColor;
window.changeStoreIndex = changeStoreIndex;
window.switchServerMode = switchServerMode;
window.incrementPacketCounter = incrementPacketCounter;
window.config = config;
window.showCpsEnabled = showCpsEnabled;
window.clickThroughStoreEnabled = clickThroughStoreEnabled;
window.customStoreEnabled = customStoreEnabled;
window.hideShopDescriptionsEnabled = hideShopDescriptionsEnabled;
window.invisibleShopEnabled = invisibleShopEnabled;
window.texturePackEnabled = texturePackEnabled;
window.texturePackWeaponsEnabled = texturePackWeaponsEnabled;
window.texturePackHatsEnabled = texturePackHatsEnabled;
window.texturePackAccessoriesEnabled = texturePackAccessoriesEnabled;
window.texturePackAnimalsEnabled = texturePackAnimalsEnabled;
window.goldPackEnabled = goldPackEnabled;
window.goldPackWeaponsEnabled = goldPackWeaponsEnabled;
window.goldPackHatsEnabled = goldPackHatsEnabled;
window.goldPackAccessoriesEnabled = goldPackAccessoriesEnabled;
window.goldPackAnimalsEnabled = goldPackAnimalsEnabled;
window.updateClickThroughStore = updateClickThroughStore;
window.updateCustomStore = updateCustomStore;
window.updateInvisibleShop = updateInvisibleShop;
window.applyTexturePack = applyTexturePack;
window.applyGoldPack = applyGoldPack;
window.applyTexturePackCategory = function(category, enabled) {
    if (category === "weapons") {
        texturePackWeaponsEnabled = enabled;
        window.texturePackWeaponsEnabled = enabled;
    } else if (category === "hats") {
        texturePackHatsEnabled = enabled;
        window.texturePackHatsEnabled = enabled;
    } else if (category === "accessories") {
        texturePackAccessoriesEnabled = enabled;
        window.texturePackAccessoriesEnabled = enabled;
    } else if (category === "animals") {
        texturePackAnimalsEnabled = enabled;
        window.texturePackAnimalsEnabled = enabled;
    }
    clearAllSpriteCaches();
    if (storeMenu && storeMenu.style.display == "block") {
        generateStoreList();
    }
};
window.applyGoldPackCategory = function(category, enabled) {
    if (category === "weapons") {
        goldPackWeaponsEnabled = enabled;
        window.goldPackWeaponsEnabled = enabled;
    } else if (category === "hats") {
        goldPackHatsEnabled = enabled;
        window.goldPackHatsEnabled = enabled;
    } else if (category === "accessories") {
        goldPackAccessoriesEnabled = enabled;
        window.goldPackAccessoriesEnabled = enabled;
    } else if (category === "animals") {
        goldPackAnimalsEnabled = enabled;
        window.goldPackAnimalsEnabled = enabled;
    }
    clearAllSpriteCaches();
    if (storeMenu && storeMenu.style.display == "block") {
        generateStoreList();
    }
};
window.generateStoreList = generateStoreList;
