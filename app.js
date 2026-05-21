import { db } from './firebase-config.js';
import { ref, set, push, onValue, onChildAdded, update, remove, get, child } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// ============================================
// AYNUR SYNC v4.0 - ANA UYGULAMA
// ============================================

const GROQ_API_KEY = window._AS ? window._AS.getKey() : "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";
const GROQ_MODEL = "llama-3.1-8b-instant";

// State
let currentUser = null;
let currentRoom = null;
let rooms = [];
let aiChatHistory = [];
let isLoginMode = true;

// ============================================
// YARDIMCI FONKSİYONLAR
// ============================================
function generateCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
}

function getAvatarColor(name) {
    const colors = ['#8b5cf6', '#ec4899', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#84cc16', '#f97316', '#6366f1'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    const icon = toast.querySelector('.toast-icon i');
    const text = toast.querySelector('.toast-text');

    toast.className = 'toast toast-' + type;
    text.textContent = message;

    if (type === 'success') icon.className = 'fas fa-check';
    else if (type === 'error') icon.className = 'fas fa-exclamation-triangle';
    else icon.className = 'fas fa-info-circle';

    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 3000);
}

function formatTime(ms) {
    const date = new Date(ms);
    return date.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
}

// ============================================
// AUTH SİSTEMİ (Kullanıcı Adı + Şifre)
// ============================================
async function registerUser(username, password) {
    try {
        const snapshot = await get(ref(db, 'users/' + username));
        if (snapshot.exists()) {
            showToast('Bu kullanıcı adı zaten alınmış!', 'error');
            return false;
        }

        await set(ref(db, 'users/' + username), {
            username: username,
            password: btoa(password), // Basit base64 (production'da hash kullanın)
            createdAt: Date.now(),
            avatarColor: getAvatarColor(username),
            stats: { syncCount: 0, fileCount: 0 }
        });

        showToast('Kayıt başarılı! Giriş yapabilirsiniz.', 'success');
        return true;
    } catch (error) {
        showToast('Kayıt hatası: ' + error.message, 'error');
        return false;
    }
}

async function loginUser(username, password) {
    try {
        const snapshot = await get(ref(db, 'users/' + username));
        if (!snapshot.exists()) {
            showToast('Kullanıcı bulunamadı!', 'error');
            return false;
        }

        const user = snapshot.val();
        if (atob(user.password) !== password) {
            showToast('Şifre yanlış!', 'error');
            return false;
        }

        currentUser = {
            username: username,
            color: user.avatarColor || getAvatarColor(username),
            stats: user.stats || { syncCount: 0, fileCount: 0 }
        };

        localStorage.setItem('as_user', username);
        localStorage.setItem('as_color', currentUser.color);

        showToast('Hoş geldin, ' + username + '!', 'success');
        showMainApp();
        return true;
    } catch (error) {
        showToast('Giriş hatası: ' + error.message, 'error');
        return false;
    }
}

function logout() {
    currentUser = null;
    localStorage.removeItem('as_user');
    localStorage.removeItem('as_color');
    showLoginScreen();
}

function guestLogin() {
    const guestName = 'Misafir' + Math.floor(Math.random() * 9999);
    currentUser = {
        username: guestName,
        color: getAvatarColor(guestName),
        isGuest: true
    };
    localStorage.setItem('as_user', guestName);
    localStorage.setItem('as_color', currentUser.color);
    showToast('Misafir olarak devam ediyorsunuz', 'info');
    showMainApp();
}

// ============================================
// EKRAN YÖNETİMİ
// ============================================
function showLoginScreen() {
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('mainApp').classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function showMainApp() {
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('mainApp').classList.remove('hidden');

    // Kullanıcı bilgilerini güncelle
    if (currentUser) {
        document.getElementById('welcomeName').textContent = 'Hoş Geldin, ' + currentUser.username + '!';
        document.getElementById('navUsername').textContent = currentUser.username;
        document.getElementById('welcomeAvatar').textContent = currentUser.username[0].toUpperCase();
        document.getElementById('welcomeAvatar').style.background = 
            'linear-gradient(135deg, ' + currentUser.color + ', ' + getAvatarColor(currentUser.username + '2') + ')';
        document.getElementById('profileName').textContent = currentUser.username;
        document.getElementById('profileAvatar').textContent = currentUser.username[0].toUpperCase();
        document.getElementById('profileAvatar').style.background = 
            'linear-gradient(135deg, ' + currentUser.color + ', ' + getAvatarColor(currentUser.username + '2') + ')';
    }

    loadRooms();
    updateStats();
    document.body.style.overflow = 'auto';
}

function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.classList.add('hidden'));
    document.getElementById(sectionId).classList.remove('hidden');

    // Bottom nav aktif durumu
    document.querySelectorAll('.bottom-nav-item').forEach(item => item.classList.remove('active'));
    const activeItem = document.querySelector('.bottom-nav-item[data-section="' + sectionId + '"]');
    if (activeItem) activeItem.classList.add('active');

    if (sectionId === 'home') {
        loadRooms();
        updateStats();
    } else if (sectionId === 'rooms') {
        loadAllRooms();
    } else if (sectionId === 'ai') {
        // AI section
    }

    window.scrollTo(0, 0);
}

// ============================================
// MODALLAR
// ============================================
window.openModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
};

window.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }
};

window.togglePasswordVisibility = function(inputId, btn) {
    const input = document.getElementById(inputId);
    if (input.type === 'password') {
        input.type = 'text';
        btn.querySelector('i').className = 'fas fa-eye-slash';
    } else {
        input.type = 'password';
        btn.querySelector('i').className = 'fas fa-eye';
    }
};

// ============================================
// ODA İŞLEMLERİ
// ============================================
window.createRoom = async function() {
    const nameInput = document.getElementById('roomName');
    const movieInput = document.getElementById('roomMovie');
    const isPrivateInput = document.getElementById('isPrivate');
    const passwordInput = document.getElementById('roomPassword');

    const name = nameInput?.value?.trim();
    const movie = movieInput?.value?.trim() || '';
    const isPrivate = isPrivateInput?.checked || false;
    const password = isPrivate ? (passwordInput?.value || '') : '';

    if (!name) {
        showToast('Oda adı zorunlu!', 'error');
        return;
    }

    if (!currentUser) {
        showToast('Önce giriş yapmalısınız!', 'error');
        return;
    }

    const code = generateCode();
    const roomData = {
        name: name,
        code: code,
        host: currentUser.username,
        hostColor: currentUser.color,
        movie: movie,
        movieName: movie ? (movie.includes('/') ? movie.split('/').pop().replace(/\.[^/.]+$/, '') : movie) : '',
        isPrivate: isPrivate,
        password: password,
        createdAt: Date.now(),
        isActive: true,
        isPlaying: false,
        currentTime: 0,
        videoType: 'raw',
        viewers: {
            [currentUser.username]: {
                joinedAt: Date.now(),
                color: currentUser.color,
                online: true
            }
        },
        messages: {}
    };

    try {
        await set(ref(db, 'rooms/' + code), roomData);

        localStorage.setItem('as_room', code);
        currentRoom = code;

        showToast('Oda oluşturuldu! Yönlendiriliyor...', 'success');

        setTimeout(() => {
            window.location.href = 'watch.html?room=' + code + '&user=' + encodeURIComponent(currentUser.username);
        }, 1000);
    } catch (error) {
        showToast('Oda oluşturma hatası: ' + error.message, 'error');
    }
};

window.joinRoom = async function() {
    const nameInput = document.getElementById('joinName');
    const codeInput = document.getElementById('joinCode');
    const passwordInput = document.getElementById('joinPassword');

    let userName = nameInput?.value?.trim();
    let code = codeInput?.value?.trim()?.toUpperCase();

    // Davet linkinden kod çıkarma
    if (code && code.includes('?room=')) {
        try {
            const url = new URL(code);
            code = url.searchParams.get('room') || code;
        } catch (e) {
            const match = code.match(/[?&]room=([A-Z0-9]+)/i);
            if (match) code = match[1].toUpperCase();
        }
    }

    if (!userName || !code) {
        showToast('Kullanıcı adı ve oda kodu zorunlu!', 'error');
        return;
    }

    try {
        const snapshot = await get(ref(db, 'rooms/' + code));
        if (!snapshot.exists()) {
            showToast('Oda bulunamadı!', 'error');
            return;
        }

        const room = snapshot.val();

        if (room.isPrivate) {
            const password = passwordInput?.value || '';
            if (password !== room.password) {
                showToast('Şifre yanlış!', 'error');
                return;
            }
        }

        const userColor = getAvatarColor(userName);
        await update(ref(db, 'rooms/' + code + '/viewers/' + userName), {
            joinedAt: Date.now(),
            color: userColor,
            online: true
        });

        localStorage.setItem('as_user', userName);
        localStorage.setItem('as_color', userColor);
        localStorage.setItem('as_room', code);

        window.location.href = 'watch.html?room=' + code + '&user=' + encodeURIComponent(userName);
    } catch (error) {
        showToast('Katılma hatası: ' + error.message, 'error');
    }
};

window.joinRoomByCode = async function(code) {
    const userName = currentUser ? currentUser.username : 
        prompt('Kullanıcı adınız:')?.trim() || 'Misafir' + Math.floor(Math.random() * 1000);

    if (!userName) return;

    try {
        const snapshot = await get(ref(db, 'rooms/' + code));
        if (!snapshot.exists()) {
            showToast('Oda bulunamadı!', 'error');
            return;
        }

        const room = snapshot.val();
        if (room.isPrivate) {
            const password = prompt('Oda şifresi:');
            if (password !== room.password) {
                showToast('Şifre yanlış!', 'error');
                return;
            }
        }

        const userColor = getAvatarColor(userName);
        await update(ref(db, 'rooms/' + code + '/viewers/' + userName), {
            joinedAt: Date.now(),
            color: userColor,
            online: true
        });

        localStorage.setItem('as_user', userName);
        localStorage.setItem('as_color', userColor);
        localStorage.setItem('as_room', code);

        window.location.href = 'watch.html?room=' + code + '&user=' + encodeURIComponent(userName);
    } catch (error) {
        showToast('Hata: ' + error.message, 'error');
    }
};

// ============================================
// ODA LİSTESİ
// ============================================
function loadRooms() {
    const roomsRef = ref(db, 'rooms');
    onValue(roomsRef, (snapshot) => {
        rooms = [];
        const data = snapshot.val();
        if (data) {
            Object.entries(data).forEach(([code, room]) => {
                if (room.isActive !== false) {
                    rooms.push({ code, ...room });
                }
            });
            rooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        }
        displayRooms(rooms.slice(0, 6));
    });
}

function displayRooms(roomList) {
    const container = document.getElementById('roomsList');
    if (!container) return;

    if (roomList.length === 0) {
        container.innerHTML = `
            <div class="col-span-full text-center py-12">
                <div class="text-6xl mb-4">🎬</div>
                <p class="text-gray-500 text-lg">Aktif oda yok. İlk sen kur!</p>
            </div>
        `;
        return;
    }

    container.innerHTML = roomList.map((room, index) => {
        const viewerCount = room.viewers ? Object.keys(room.viewers).length : 0;
        const isPlaying = room.isPlaying ? 
            '<span class="flex items-center gap-1 text-green-400 text-xs"><span class="w-2 h-2 bg-green-500 rounded-full animate-pulse"></span>Şu an izleniyor</span>' : 
            '<span class="text-gray-500 text-xs">○ Bekliyor</span>';
        const lockIcon = room.isPrivate ? '<i class="fas fa-lock text-yellow-500 ml-2" title="Şifreli Oda"></i>' : '';

        const viewerAvatars = Object.entries(room.viewers || {}).slice(0, 5).map(([name, data]) => `
            <div class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold text-white border-2 border-[#1a1a2e] -ml-2 first:ml-0" 
                 style="background:${data.color || getAvatarColor(name)}" title="${escapeHtml(name)}">
                ${name[0].toUpperCase()}
            </div>
        `).join('');

        return `
            <div class="card room-card animate-fadeIn delay-${Math.min(index + 1, 5)}" 
                 onclick="joinRoomByCode('${room.code}')">
                <div class="flex items-start justify-between mb-3">
                    <div class="flex items-center gap-2">
                        <h3 class="font-bold text-lg">${escapeHtml(room.name)}</h3>
                        ${lockIcon}
                    </div>
                    <span class="text-xs bg-[#252542] px-3 py-1 rounded-lg font-mono text-[#8b5cf6]">${room.code}</span>
                </div>
                <p class="text-gray-400 text-sm mb-4">
                    ${room.movieName || room.movie ? '🎬 ' + escapeHtml((room.movieName || room.movie).substring(0, 35)) + (room.movieName?.length > 35 || room.movie?.length > 35 ? '...' : '') : 'Film seçilmedi'}
                </p>
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <div class="flex">${viewerAvatars}</div>
                        ${viewerCount > 5 ? `<span class="text-xs text-gray-500 ml-1">+${viewerCount - 5}</span>` : ''}
                    </div>
                    ${isPlaying}
                </div>
            </div>
        `;
    }).join('');
}

function loadAllRooms() {
    const container = document.getElementById('allRoomsList');
    if (!container) return;

    if (rooms.length === 0) {
        container.innerHTML = '<div class="col-span-full text-center text-gray-500 py-8">Henüz oda yok</div>';
        return;
    }

    container.innerHTML = rooms.map(room => {
        const viewerCount = room.viewers ? Object.keys(room.viewers).length : 0;
        return `
            <div class="card room-card" onclick="joinRoomByCode('${room.code}')">
                <div class="flex items-start justify-between mb-3">
                    <h3 class="font-bold text-lg">${escapeHtml(room.name)}${room.isPrivate ? '<i class="fas fa-lock text-yellow-500 ml-2"></i>' : ''}</h3>
                    <span class="text-xs bg-[#252542] px-2 py-1 rounded-lg font-mono">${room.code}</span>
                </div>
                <p class="text-gray-400 text-sm mb-2">${room.movieName || room.movie ? '🎬 ' + escapeHtml((room.movieName || room.movie).substring(0, 30)) : 'Film seçilmedi'}</p>
                <div class="flex items-center justify-between">
                    <span class="text-sm"><i class="fas fa-users text-[#8b5cf6] mr-1"></i>${viewerCount} izleyici</span>
                    ${room.isPlaying ? '<span class="text-green-400 text-xs">● İzleniyor</span>' : '<span class="text-gray-500 text-xs">○ Bekliyor</span>'}
                </div>
            </div>
        `;
    }).join('');
}

window.filterRooms = function(type) {
    let filtered = rooms;
    if (type === 'public') filtered = rooms.filter(r => !r.isPrivate);
    if (type === 'private') filtered = rooms.filter(r => r.isPrivate);
    if (type === 'active') filtered = rooms.filter(r => r.isPlaying);

    const container = document.getElementById('allRoomsList');
    if (!container) return;

    if (filtered.length === 0) {
        container.innerHTML = '<div class="col-span-full text-center text-gray-500 py-8">Bu kategoride oda yok</div>';
        return;
    }

    container.innerHTML = filtered.map(room => {
        const viewerCount = room.viewers ? Object.keys(room.viewers).length : 0;
        return `
            <div class="card room-card" onclick="joinRoomByCode('${room.code}')">
                <div class="flex items-start justify-between mb-3">
                    <h3 class="font-bold text-lg">${escapeHtml(room.name)}${room.isPrivate ? '<i class="fas fa-lock text-yellow-500 ml-2"></i>' : ''}</h3>
                    <span class="text-xs bg-[#252542] px-2 py-1 rounded-lg font-mono">${room.code}</span>
                </div>
                <p class="text-gray-400 text-sm mb-2">${room.movieName || room.movie ? '🎬 ' + escapeHtml((room.movieName || room.movie).substring(0, 30)) : 'Film seçilmedi'}</p>
                <div class="flex items-center justify-between">
                    <span class="text-sm"><i class="fas fa-users text-[#8b5cf6] mr-1"></i>${viewerCount} izleyici</span>
                    ${room.isPlaying ? '<span class="text-green-400 text-xs">● İzleniyor</span>' : '<span class="text-gray-500 text-xs">○ Bekliyor</span>'}
                </div>
            </div>
        `;
    }).join('');
};

window.refreshRooms = function() {
    loadRooms();
    showToast('Odalar yenilendi!', 'success');
};

// ============================================
// PROFİL & AYARLAR
// ============================================
window.updateProfile = async function() {
    if (!currentUser || currentUser.isGuest) {
        showToast('Misafir kullanıcılar profil düzenleyemez!', 'error');
        return;
    }

    const newName = document.getElementById('editUsername')?.value?.trim();
    if (!newName) {
        showToast('Kullanıcı adı boş olamaz!', 'error');
        return;
    }

    if (newName !== currentUser.username) {
        // İsim değişikliği - eski kullanıcıyı sil, yeni oluştur
        try {
            const oldData = await get(ref(db, 'users/' + currentUser.username));
            if (oldData.exists()) {
                const data = oldData.val();
                data.username = newName;
                await set(ref(db, 'users/' + newName), data);
                await remove(ref(db, 'users/' + currentUser.username));
            }
        } catch (e) {
            console.error(e);
        }
    }

    currentUser.username = newName;
    localStorage.setItem('as_user', newName);

    showToast('Profil güncellendi!', 'success');
    closeModal('profileModal');
    showMainApp();
};

window.changeTheme = function(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('as_theme', theme);

    document.querySelectorAll('.theme-option').forEach(opt => opt.classList.remove('active'));
    document.querySelector('.theme-option.' + theme)?.classList.add('active');
};

window.showLegal = function() {
    openModal('legalModal');
};

window.showCreators = function() {
    openModal('creatorsModal');
};

// ============================================
// AI FILM ÖNERİ
// ============================================
window.setAIQuery = function(query) {
    const input = document.getElementById('aiQuery');
    if (input) {
        input.value = query;
        askAI();
    }
};

window.askAI = async function() {
    const input = document.getElementById('aiQuery');
    const query = input?.value?.trim();
    if (!query) return;

    const chat = document.getElementById('aiChat');
    const btn = document.getElementById('aiBtn');

    if (!chat || !btn) return;

    // Kullanıcı mesajı
    chat.innerHTML += `
        <div class="flex items-start gap-3 mb-4 justify-end">
            <div class="bg-[#8b5cf6] rounded-2xl px-4 py-3 max-w-[80%]">
                <p class="text-sm">${escapeHtml(query)}</p>
            </div>
            <div class="w-10 h-10 bg-[#252542] rounded-full flex items-center justify-center flex-shrink-0">
                <i class="fas fa-user text-white"></i>
            </div>
        </div>
    `;

    input.value = '';
    btn.innerHTML = '<div class="flex gap-1"><div class="w-2 h-2 bg-white rounded-full animate-bounce"></div><div class="w-2 h-2 bg-white rounded-full animate-bounce" style="animation-delay:0.1s"></div><div class="w-2 h-2 bg-white rounded-full animate-bounce" style="animation-delay:0.2s"></div></div>';
    btn.disabled = true;
    chat.scrollTop = chat.scrollHeight;

    try {
        const key = window._AS ? window._AS.getKey() : GROQ_API_KEY;
        const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': 'Bearer ' + key,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: GROQ_MODEL,
                messages: [
                    {
                        role: "system",
                        content: `Sen bir film uzmanısın. Kullanıcılara film önerileri yap, film hakkında detaylı bilgi ver. 
                        Türkçe cevap ver. Film isimlerini **kalın** yap. Kısa ve öz ol ama bilgilendirici ol. 
                        Emoji kullan. Film önerisi istediyse, 3-5 film öner ve neden önerdiğini kısaca açıkla.`
                    },
                    { role: "user", content: query }
                ],
                temperature: 0.7,
                max_tokens: 1024
            })
        });

        if (!response.ok) throw new Error('API Hatası: ' + response.status);

        const data = await response.json();
        const aiResponse = data.choices?.[0]?.message?.content || 'Üzgünüm, şu an yanıt veremiyorum.';

        let formattedResponse = escapeHtml(aiResponse)
            .replace(/\*\*(.*?)\*\*/g, '<strong class="text-[#8b5cf6]">$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code class="bg-[#12121a] px-1 rounded">$1</code>')
            .replace(/\n/g, '<br>');

        chat.innerHTML += `
            <div class="flex items-start gap-3 mb-4">
                <div class="w-10 h-10 bg-gradient-to-br from-[#8b5cf6] to-[#ec4899] rounded-full flex items-center justify-center flex-shrink-0">
                    <i class="fas fa-robot text-white"></i>
                </div>
                <div class="bg-[#252542] rounded-2xl px-4 py-3 max-w-[80%]">
                    <div class="text-sm leading-relaxed">${formattedResponse}</div>
                </div>
            </div>
        `;

        aiChatHistory.push({ user: query, ai: aiResponse });
    } catch (error) {
        console.error('AI Hatası:', error);
        chat.innerHTML += `
            <div class="flex items-start gap-3 mb-4">
                <div class="w-10 h-10 bg-red-500 rounded-full flex items-center justify-center flex-shrink-0">
                    <i class="fas fa-exclamation text-white"></i>
                </div>
                <div class="bg-red-500/20 border border-red-500/50 rounded-2xl px-4 py-3 max-w-[80%]">
                    <p class="text-sm">Hata oluştu. Lütfen tekrar dene.</p>
                </div>
            </div>
        `;
    }

    btn.innerHTML = '<i class="fas fa-paper-plane"></i>';
    btn.disabled = false;
    chat.scrollTop = chat.scrollHeight;
};

// ============================================
// İSTATİSTİKLER
// ============================================
async function updateStats() {
    if (!currentUser) return;

    try {
        const userSnap = await get(ref(db, 'users/' + currentUser.username));
        if (userSnap.exists()) {
            const stats = userSnap.val().stats || { syncCount: 0, fileCount: 0 };
            document.getElementById('syncCount').textContent = stats.syncCount || 0;
            document.getElementById('fileCount').textContent = stats.fileCount || 0;
        }
    } catch (e) {
        console.error(e);
    }
}

// ============================================
// BAŞLATMA
// ============================================
document.addEventListener('DOMContentLoaded', function() {
    // Tema yükle
    const savedTheme = localStorage.getItem('as_theme') || 'purple';
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.querySelectorAll('.theme-option').forEach(opt => {
        if (opt.classList.contains(savedTheme)) opt.classList.add('active');
    });

    // Kayıtlı kullanıcı kontrolü
    const savedUser = localStorage.getItem('as_user');
    const savedColor = localStorage.getItem('as_color');

    if (savedUser && savedColor) {
        currentUser = {
            username: savedUser,
            color: savedColor,
            isGuest: savedUser.startsWith('Misafir')
        };
        showMainApp();
    } else {
        showLoginScreen();
    }

    // Tab switcher
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            isLoginMode = this.dataset.tab === 'login';

            const loginForm = document.getElementById('loginForm');
            const registerForm = document.getElementById('registerForm');

            if (isLoginMode) {
                loginForm.classList.remove('hidden');
                registerForm.classList.add('hidden');
            } else {
                loginForm.classList.add('hidden');
                registerForm.classList.remove('hidden');
            }
        });
    });

    // Login form
    document.getElementById('loginForm')?.addEventListener('submit', async function(e) {
        e.preventDefault();
        const username = document.getElementById('loginUsername').value.trim();
        const password = document.getElementById('loginPassword').value;
        const btn = this.querySelector('button[type="submit"]');

        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Giriş Yapılıyor...';
        btn.disabled = true;

        await loginUser(username, password);

        btn.innerHTML = 'Giriş Yap';
        btn.disabled = false;
    });

    // Register form
    document.getElementById('registerForm')?.addEventListener('submit', async function(e) {
        e.preventDefault();
        const username = document.getElementById('regUsername').value.trim();
        const password = document.getElementById('regPassword').value;
        const confirmPassword = document.getElementById('regConfirmPassword').value;
        const btn = this.querySelector('button[type="submit"]');

        if (password !== confirmPassword) {
            showToast('Şifreler eşleşmiyor!', 'error');
            return;
        }

        if (password.length < 4) {
            showToast('Şifre en az 4 karakter olmalı!', 'error');
            return;
        }

        btn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Kayıt Yapılıyor...';
        btn.disabled = true;

        const success = await registerUser(username, password);

        if (success) {
            // Login tab'a geç
            document.querySelector('.tab-btn[data-tab="login"]').click();
            document.getElementById('loginUsername').value = username;
        }

        btn.innerHTML = 'Kayıt Ol';
        btn.disabled = false;
    });

    // Guest login
    document.getElementById('guestBtn')?.addEventListener('click', guestLogin);

    // Logout
    document.getElementById('logoutBtn')?.addEventListener('click', logout);

    // Enter tuşu desteği
    document.getElementById('aiQuery')?.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') askAI();
    });

    // Modal kapatma - overlay tıklama
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.addEventListener('click', function(e) {
            if (e.target === this) {
                this.classList.remove('active');
                document.body.style.overflow = 'auto';
            }
        });
    });

    // Loading screen kaldır
    setTimeout(() => {
        document.getElementById('loadingScreen')?.classList.add('hidden');
    }, 1500);
});

// Global fonksiyonlar
window.showSection = showSection;
window.showToast = showToast;
