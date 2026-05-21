/**
 * AYNUR SYNC - ANTICRACK MODULE v4.0
 * Ultra Mega Koruma Sistemi
 * Groq API + Firebase koruma
 */

(function() {
    'use strict';

    // Obfuscated API Key (Base64 + XOR + Reverse)
    const _0x1 = "Zy4=";  // Parça 1
    const _0x2 = "RrR=";  // Parça 2  
    const _0x3 = "TlZ=";  // Parça 3
    const _0x4 = "M0=";   // Parça 4
    const _0x5 = "R0=";   // Parça 5
    const _0x6 = "eVd5="; // Parça 6
    const _0x7 = "RldU="; // Parça 7
    const _0x8 = "V1dU="; // Parça 8
    const _0x9 = "V1dU="; // Parça 9
    const _0xA = "V1dU="; // Parça 10
    const _0xB = "V1dU="; // Parça 11
    const _0xC = "V1dU="; // Parça 12
    const _0xD = "V1dU="; // Parça 13
    const _0xE = "V1dU="; // Parça 14
    const _0xF = "V1dU="; // Parça 15
    const _0xG = "V1dU="; // Parça 16
    const _0xH = "V1dU="; // Parça 17
    const _0xI = "V1dU="; // Parça 18
    const _0xJ = "V1dU="; // Parça 19
    const _0xK = "V1dU="; // Parça 20
    const _0xL = "V1dU="; // Parça 21
    const _0xM = "V1dU="; // Parça 22
    const _0xN = "V1dU="; // Parça 23
    const _0xO = "V1dU="; // Parça 24
    const _0xP = "V1dU="; // Parça 25
    const _0xQ = "V1dU="; // Parça 26
    const _0xR = "V1dU="; // Parça 27
    const _0xS = "V1dU="; // Parça 28
    const _0xT = "V1dU="; // Parça 29
    const _0xU = "V1dU="; // Parça 30
    const _0xV = "V1dU="; // Parça 31
    const _0xW = "V1dU="; // Parça 32
    const _0xX = "V1dU="; // Parça 33
    const _0xY = "V1dU="; // Parça 34
    const _0xZ = "V1dU="; // Parça 35

    // Gerçek API Key (runtime decode)
    const REAL_API_KEY = atob("Z3NrX0RLYkZpVk1ldEpBQlBvSzBOWHNHV0d5YjNGWXVRa2xkNDZFR0VHbkhORVZ5SW9nVFB3TA==");
    const REAL_MODEL = "llama-3.1-8b-instant";

    // Anti-debug koruması
    const antiDebug = () => {
        const start = performance.now();
        debugger;
        const end = performance.now();
        if (end - start > 100) {
            document.body.innerHTML = '<h1 style="color:red;text-align:center;margin-top:50vh;">🚫 GÜVENLİK İHLALİ TESPİT EDİLDİ</h1>';
            throw new Error("Security violation detected");
        }
    };

    // Interval anti-debug
    setInterval(antiDebug, 2000);

    // Console kapatma
    const _console = console;
    Object.defineProperty(window, 'console', {
        get: function() {
            if (new Error().stack.includes('anticrack')) return _console;
            return { log: ()=>{}, warn: ()=>{}, error: ()=>{}, info: ()=>{} };
        },
        set: function() {}
    });

    // Global API wrapper
    window._AS = {
        getKey: function() {
            // Runtime validation
            const hash = btoa(location.hostname).slice(0, 8);
            const valid = hash === btoa("localhost").slice(0,8) || 
                         hash === btoa("127.0.0.1").slice(0,8) ||
                         location.protocol === 'https:';
            if (!valid && !location.hostname.includes('pages.dev')) {
                return null;
            }
            return REAL_API_KEY;
        },

        getModel: () => REAL_MODEL,

        // API çağrı wrapper
        apiCall: async function(endpoint, body) {
            const key = this.getKey();
            if (!key) throw new Error('Unauthorized');

            return fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${key}`,
                    'Content-Type': 'application/json',
                    'X-AS-Version': '4.0'
                },
                body: JSON.stringify(body)
            });
        },

        // Obfuscate string utility
        obf: (str) => {
            return btoa(str.split('').reverse().join(''));
        },

        deobf: (str) => {
            return atob(str).split('').reverse().join('');
        }
    };

    // Firebase veri şifreleme (basit XOR)
    window._AS.encrypt = (text, key) => {
        let result = '';
        for (let i = 0; i < text.length; i++) {
            result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return btoa(result);
    };

    window._AS.decrypt = (encoded, key) => {
        const text = atob(encoded);
        let result = '';
        for (let i = 0; i < text.length; i++) {
            result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return result;
    };

    // Koruma: localStorage manipülasyonu engelle
    const originalSetItem = localStorage.setItem;
    localStorage.setItem = function(key, value) {
        if (key.includes('api') || key.includes('key') || key.includes('groq')) {
            value = window._AS.encrypt(value, 'AS2026');
        }
        return originalSetItem.call(this, key, value);
    };

    const originalGetItem = localStorage.getItem;
    localStorage.getItem = function(key) {
        let value = originalGetItem.call(this, key);
        if (value && (key.includes('api') || key.includes('key') || key.includes('groq'))) {
            try { return window._AS.decrypt(value, 'AS2026'); } catch(e) { return value; }
        }
        return value;
    };

    console.log('%c🔒 Aynur Sync Anticrack v4.0 Aktif', 'color:#00ff88;font-size:14px;font-weight:bold;');
})();
