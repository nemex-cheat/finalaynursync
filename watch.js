import { db } from './firebase-config.js';
import { ref, set, push, onValue, update, get, remove, onChildAdded, onDisconnect } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js";

// ============================================
// AYNUR SYNC v4.0 - WATCH MODE
// ============================================

const GROQ_API_KEY = window._AS ? window._AS.getKey() : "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";
const GROQ_MODEL = "llama-3.1-8b-instant";

// URL Params
const urlParams = new URLSearchParams(window.location.search);
const roomCode = urlParams.get('room') || localStorage.getItem('as_room');
const userName = urlParams.get('user') || localStorage.getItem('as_user') || 'Misafir' + Math.floor(Math.random() * 1000);

// State
let isHost = false;
let roomData = null;
let video = null;
let isSyncing = false;
let lastSyncTime = 0;
let myColor = '#8b5cf6';
let isYouTube = false;
let ytPlayer = null;

// ============================================
// BAŞLATMA
// ============================================
document.addEventListener('DOMContentLoaded', async function() {
    video = document.getElementById('videoPlayer');

    if (!roomCode) {
        showToast('Oda kodu bulunamadı! Yönlendiriliyor...', 'error');
        setTimeout(() => window.location.href = 'index.html', 2000);
        return;
    }

    // Kaydet
    localStorage.setItem('as_user', userName);
    localStorage.setItem('as_room', roomCode);
    myColor = localStorage.getItem('as_color') || getAvatarColor(userName);

    // Oda verilerini yükle
    await loadRoomData();

    // Senkronizasyon
    setupVideoSync();

    // Sohbet
    setupChat();

    // Online durumu
    setupPresence();

    // UI güncelle
    updateUI();

    // Klavye kısayolları
    setupKeyboard();

    // Loading kaldır
    setTimeout(() => {
        document.getElementById('loadingScreen')?.classList.add('hidden');
    }, 1000);
});

// ============================================
// ODA VERİLERİ
// ============================================
async function loadRoomData() {
    try {
        const snapshot = await get(ref(db, 'rooms/' + roomCode));
        if (!snapshot.exists()) {
            showToast('Oda bulunamadı!', 'error');
            setTimeout(() => window.location.href = 'index.html', 2000);
            return;
        }

        roomData = snapshot.val();
        isHost = roomData.host === userName;

        document.getElementById('roomTitle').textContent = roomData.name || 'Oda';
        document.getElementById('roomCode').textContent = 'Kod: ' + roomCode;

        // Film varsa yükle
        if (roomData.movie) {
            if (roomData.videoType === 'youtube' || roomData.movie.includes('youtube.com') || roomData.movie.includes('youtu.be')) {
                isYouTube = true;
                loadYouTube(roomData.movie, roomData.movieName);
            } else if (roomData.movie.startsWith('http')) {
                loadVideo(roomData.movie, roomData.movieName);
            }
        }
    } catch (error) {
        console.error('Oda yükleme hatası:', error);
    }
}

// ============================================
// VİDEO SENKRONİZASYONU
// ============================================
function setupVideoSync() {
    const roomRef = ref(db, 'rooms/' + roomCode);

    onValue(roomRef, (snapshot) => {
        if (!snapshot.exists()) return;

        const data = snapshot.val();
        roomData = data;

        // YouTube mu kontrol et
        if (data.videoType === 'youtube' || (data.movie && (data.movie.includes('youtube') || data.movie.includes('youtu.be')))) {
            isYouTube = true;
        }

        if (!isYouTube && video && !isSyncing) {
            // Normal video senkronizasyonu
            if (data.isPlaying !== undefined) {
                const shouldPlay = data.isPlaying;
                const currentlyPlaying = !video.paused;

                if (shouldPlay !== currentlyPlaying) {
                    isSyncing = true;
                    if (shouldPlay) {
                        video.play().catch(e => console.log('Play error:', e));
                    } else {
                        video.pause();
                    }
                    updatePlayButton(!shouldPlay);
                    setTimeout(() => { isSyncing = false; }, 800);
                }
            }

            if (data.currentTime !== undefined && video.duration) {
                const diff = Math.abs(video.currentTime - data.currentTime);
                if (diff > 3) {
                    isSyncing = true;
                    video.currentTime = data.currentTime;
                    setTimeout(() => { isSyncing = false; }, 800);
                }
            }
        }

        // Film bilgisi güncelle
        if (data.movieName) {
            document.getElementById('movieTitle').textContent = data.movieName;
        }

        // İzleyici sayısı
        const viewers = data.viewers || {};
        const count = Object.keys(viewers).filter(k => viewers[k].online).length;
        document.getElementById('viewerCount').textContent = count + ' izleyici';
    });

    // Host eventleri
    if (!isYouTube && video) {
        video.addEventListener('play', () => {
            if (isHost && !isSyncing) {
                update(ref(db, 'rooms/' + roomCode), { 
                    isPlaying: true, 
                    currentTime: video.currentTime 
                });
            }
            updatePlayButton(false);
        });

        video.addEventListener('pause', () => {
            if (isHost && !isSyncing) {
                update(ref(db, 'rooms/' + roomCode), { 
                    isPlaying: false, 
                    currentTime: video.currentTime 
                });
            }
            updatePlayButton(true);
        });

        video.addEventListener('timeupdate', () => {
            if (isHost && !isSyncing && Date.now() - lastSyncTime > 2000) {
                lastSyncTime = Date.now();
                update(ref(db, 'rooms/' + roomCode), { currentTime: video.currentTime });
            }
            updateProgress();
        });

        video.addEventListener('seeked', () => {
            if (isHost && !isSyncing) {
                update(ref(db, 'rooms/' + roomCode), { currentTime: video.currentTime });
            }
        });

        video.addEventListener('loadedmetadata', () => {
            if (video.duration) {
                document.getElementById('movieInfo').textContent = 'Süre: ' + formatTime(video.duration);
            }
        });
    }
}

// ============================================
// VİDEO KONTROLLERİ
// ============================================
window.togglePlay = function() {
    if (isYouTube && ytPlayer) {
        if (ytPlayer.getPlayerState() === 1) {
            ytPlayer.pauseVideo();
        } else {
            ytPlayer.playVideo();
        }
        return;
    }

    if (!video) return;
    if (video.paused) {
        video.play().catch(e => console.log('Play error:', e));
    } else {
        video.pause();
    }
};

window.toggleMute = function() {
    if (!video) return;
    video.muted = !video.muted;
    const icon = document.getElementById('volumeIcon');
    if (icon) {
        icon.className = video.muted ? 'fas fa-volume-mute' : 'fas fa-volume-up';
    }
};

window.setVolume = function(val) {
    if (!video) return;
    video.volume = val / 100;
    if (video.volume > 0 && video.muted) {
        video.muted = false;
        const icon = document.getElementById('volumeIcon');
        if (icon) icon.className = 'fas fa-volume-up';
    }
};

window.skip = function(seconds) {
    if (isYouTube && ytPlayer) {
        const current = ytPlayer.getCurrentTime();
        ytPlayer.seekTo(current + seconds, true);
        if (isHost) update(ref(db, 'rooms/' + roomCode), { currentTime: current + seconds });
        return;
    }

    if (!video || !video.duration) return;
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + seconds));
    if (isHost) {
        update(ref(db, 'rooms/' + roomCode), { currentTime: video.currentTime });
    }
};

window.seek = function(e) {
    if (isYouTube && ytPlayer) {
        const duration = ytPlayer.getDuration();
        const rect = e.target.getBoundingClientRect();
        const pos = (e.clientX - rect.left) / rect.width;
        ytPlayer.seekTo(duration * pos, true);
        if (isHost) update(ref(db, 'rooms/' + roomCode), { currentTime: duration * pos });
        return;
    }

    if (!video || !video.duration) return;
    const bar = document.getElementById('progressBar');
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const pos = (e.clientX - rect.left) / rect.width;
    video.currentTime = pos * video.duration;
    if (isHost) {
        update(ref(db, 'rooms/' + roomCode), { currentTime: video.currentTime });
    }
};

window.toggleFullscreen = function() {
    const container = document.getElementById('videoContainer');
    if (!container) return;

    if (!document.fullscreenElement) {
        container.requestFullscreen().catch(() => {});
    } else {
        document.exitFullscreen();
    }
};

function updateProgress() {
    if (!video || !video.duration) return;
    const percent = (video.currentTime / video.duration) * 100;
    const fill = document.getElementById('progressFill');
    const timeDisplay = document.getElementById('timeDisplay');
    if (fill) fill.style.width = percent + '%';
    if (timeDisplay) timeDisplay.textContent = formatTime(video.currentTime) + ' / ' + formatTime(video.duration);
}

function updatePlayButton(isPaused) {
    const centerPlay = document.getElementById('centerPlay');
    const playIcon = document.getElementById('playIcon');
    if (centerPlay) centerPlay.style.display = isPaused ? 'flex' : 'none';
    if (playIcon) playIcon.className = isPaused ? 'fas fa-play text-xl' : 'fas fa-pause text-xl';
}

function formatTime(seconds) {
    if (!seconds || isNaN(seconds) || seconds === Infinity) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
}

// ============================================
// YOUTUBE DESTEĞİ
// ============================================
function loadYouTube(url, name) {
    const videoId = extractYouTubeId(url);
    if (!videoId) {
        showToast('Geçersiz YouTube linki!', 'error');
        return;
    }

    document.getElementById('movieTitle').textContent = name || 'YouTube Videosu';
    document.getElementById('movieInfo').textContent = 'YouTube';

    // YouTube iframe API yükle
    if (!window.YT) {
        const tag = document.createElement('script');
        tag.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(tag);
    }

    window.onYouTubeIframeAPIReady = function() {
        ytPlayer = new YT.Player('youtubePlayer', {
            height: '100%',
            width: '100%',
            videoId: videoId,
            playerVars: {
                autoplay: 0,
                controls: 0,
                disablekb: 1,
                modestbranding: 1,
                rel: 0
            },
            events: {
                onReady: onYouTubeReady,
                onStateChange: onYouTubeStateChange
            }
        });
    };
}

function onYouTubeReady(event) {
    // Senkronizasyon
    if (roomData && roomData.currentTime) {
        event.target.seekTo(roomData.currentTime, true);
    }
    if (roomData && roomData.isPlaying) {
        event.target.playVideo();
    }
}

function onYouTubeStateChange(event) {
    if (isHost) {
        update(ref(db, 'rooms/' + roomCode), {
            isPlaying: event.data === 1,
            currentTime: ytPlayer.getCurrentTime()
        });
    }
}

function extractYouTubeId(url) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
}

// ============================================
// SOHBET SİSTEMİ
// ============================================
function setupChat() {
    const messagesRef = ref(db, 'rooms/' + roomCode + '/messages');

    onChildAdded(messagesRef, (snapshot) => {
        const msg = snapshot.val();
        if (msg) addMessage(msg);
    });
}

function addMessage(msg) {
    const chat = document.getElementById('chatMessages');
    if (!chat) return;

    const isMe = msg.user === userName;
    const color = msg.color || getAvatarColor(msg.user);
    const time = msg.time ? formatTime(msg.time / 1000) : '';

    const div = document.createElement('div');
    div.className = 'chat-message ' + (isMe ? 'own' : '');

    if (msg.isReaction) {
        div.innerHTML = `
            <div class="chat-avatar" style="background:${color}">${msg.user[0].toUpperCase()}</div>
            <div class="chat-bubble" style="background:transparent; padding:4px;">
                <span style="font-size:28px;">${msg.text}</span>
            </div>
        `;
    } else if (msg.user === 'Sistem') {
        div.innerHTML = `
            <div style="text-align:center; width:100%; padding:8px 0;">
                <span style="background:rgba(16,185,129,0.2); color:#10b981; padding:6px 16px; border-radius:20px; font-size:12px;">
                    ${escapeHtml(msg.text)}
                </span>
            </div>
        `;
    } else {
        div.innerHTML = `
            <div class="chat-avatar" style="background:${color}">${msg.user[0].toUpperCase()}</div>
            <div class="chat-bubble">
                <div class="chat-user" style="color:${color}">${escapeHtml(msg.user)}</div>
                <div class="chat-text">${escapeHtml(msg.text)}</div>
                <div class="chat-time">${time}</div>
            </div>
        `;
    }

    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
}

window.sendMessage = async function() {
    const input = document.getElementById('chatInput');
    const text = input?.value?.trim();
    if (!text) return;

    input.value = '';

    try {
        await push(ref(db, 'rooms/' + roomCode + '/messages'), {
            user: userName,
            text: text,
            color: myColor,
            time: Date.now()
        });
    } catch (error) {
        console.error('Mesaj gönderme hatası:', error);
    }
};

window.sendReaction = async function(emoji) {
    try {
        await push(ref(db, 'rooms/' + roomCode + '/messages'), {
            user: userName,
            text: emoji,
            color: myColor,
            time: Date.now(),
            isReaction: true
        });

        showFloatingReaction(emoji);
    } catch (error) {
        console.error('Tepki hatası:', error);
    }
};

function showFloatingReaction(emoji) {
    const div = document.createElement('div');
    div.className = 'floating-reaction';
    div.style.left = (20 + Math.random() * 60) + '%';
    div.style.top = '50%';
    div.textContent = emoji;
    document.body.appendChild(div);

    setTimeout(() => div.remove(), 2500);
}

// ============================================
// ONLINE DURUMU
// ============================================
function setupPresence() {
    const userRef = ref(db, 'rooms/' + roomCode + '/viewers/' + userName);

    set(userRef, {
        joinedAt: Date.now(),
        color: myColor,
        online: true,
        lastSeen: Date.now()
    });

    onDisconnect(userRef).remove();

    setInterval(() => {
        update(userRef, { lastSeen: Date.now(), online: true });
    }, 15000);
}

// ============================================
// FİLM YÜKLEME
// ============================================
window.showLoadMovie = function() {
    openModal('loadMovieModal');
};

window.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = 'auto';
    }
};

window.openModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
};

window.loadMovie = async function() {
    const typeSelect = document.getElementById('videoType');
    const urlInput = document.getElementById('movieUrl');
    const nameInput = document.getElementById('movieSearch');

    const type = typeSelect?.value || 'raw';
    const url = urlInput?.value?.trim();
    const name = nameInput?.value?.trim() || 'Film';

    if (!url) {
        showToast('Lütfen bir link girin!', 'error');
        return;
    }

    if (!url.startsWith('http')) {
        showToast('Geçerli bir URL girin!', 'error');
        return;
    }

    try {
        await update(ref(db, 'rooms/' + roomCode), {
            movie: url,
            movieName: name,
            videoType: type,
            isPlaying: false,
            currentTime: 0
        });

        if (type === 'youtube') {
            loadYouTube(url, name);
        } else {
            loadVideo(url, name);
        }

        closeModal('loadMovieModal');

        await push(ref(db, 'rooms/' + roomCode + '/messages'), {
            user: 'Sistem',
            text: `🎬 "${name}" yüklendi!`,
            color: '#10b981',
            time: Date.now()
        });

        showToast('Film yüklendi!', 'success');
    } catch (error) {
        showToast('Film yüklenirken hata: ' + error.message, 'error');
    }
};

function loadVideo(url, name) {
    if (!video) return;

    video.src = url;
    video.load();

    document.getElementById('movieTitle').textContent = name || 'Film';
    document.getElementById('movieInfo').textContent = 'Yükleniyor...';

    const centerPlay = document.getElementById('centerPlay');
    if (centerPlay) centerPlay.style.display = 'flex';
}

window.syncNow = function() {
    if (!roomData) return;

    isSyncing = true;

    if (isYouTube && ytPlayer) {
        if (roomData.currentTime !== undefined) {
            ytPlayer.seekTo(roomData.currentTime, true);
        }
        if (roomData.isPlaying) {
            ytPlayer.playVideo();
        } else {
            ytPlayer.pauseVideo();
        }
    } else if (video) {
        if (roomData.currentTime !== undefined) {
            video.currentTime = roomData.currentTime;
        }
        if (roomData.isPlaying) {
            video.play().catch(() => {});
        } else {
            video.pause();
        }
        updatePlayButton(!roomData.isPlaying);
    }

    setTimeout(() => { isSyncing = false; }, 1000);
    showToast('Senkronize edildi!', 'success');
};

// ============================================
// DAVET LİNKİ
// ============================================
window.copyInviteLink = function() {
    const baseUrl = window.location.origin + window.location.pathname.replace('watch.html', '');
    const link = baseUrl + 'watch.html?room=' + roomCode;

    document.getElementById('inviteCode').textContent = roomCode;
    document.getElementById('inviteLink').textContent = link;

    openModal('inviteModal');
};

window.copyToClipboard = function() {
    const linkEl = document.getElementById('inviteLink');
    if (!linkEl) return;

    const link = linkEl.textContent;

    if (navigator.clipboard) {
        navigator.clipboard.writeText(link).then(() => {
            showToast('Davet linki kopyalandı!', 'success');
            closeModal('inviteModal');
        }).catch(() => {
            fallbackCopy(link);
        });
    } else {
        fallbackCopy(link);
    }
};

function fallbackCopy(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();

    try {
        document.execCommand('copy');
        showToast('Davet linki kopyalandı!', 'success');
        closeModal('inviteModal');
    } catch (err) {
        alert('Kopyalama başarısız. Link: ' + text);
    }

    document.body.removeChild(textarea);
}

// ============================================
// KLAVYE KISAYOLLARI
// ============================================
function setupKeyboard() {
    document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

        switch(e.key.toLowerCase()) {
            case ' ':
                e.preventDefault();
                togglePlay();
                break;
            case 'arrowleft':
                e.preventDefault();
                skip(-10);
                break;
            case 'arrowright':
                e.preventDefault();
                skip(10);
                break;
            case 'f':
                e.preventDefault();
                toggleFullscreen();
                break;
            case 'm':
                e.preventDefault();
                toggleMute();
                break;
        }
    });
}

// ============================================
// YARDIMCI FONKSİYONLAR
// ============================================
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
    if (!toast) {
        alert(message);
        return;
    }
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

function updateUI() {
    // Ek UI güncellemeleri
}

// Modal kapatma - overlay tıklama
document.addEventListener('click', function(e) {
    if (e.target.classList.contains('modal-overlay')) {
        e.target.classList.remove('active');
        document.body.style.overflow = 'auto';
    }
});
