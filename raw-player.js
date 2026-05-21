/**
 * AYNUR SYNC - RAW PLAYER CONTROLLER
 * Video player için gelişmiş kontroller
 */

class RawPlayer {
    constructor(videoElement) {
        this.video = videoElement;
        this.isPlaying = false;
        this.currentTime = 0;
        this.duration = 0;
        this.volume = 1;
        this.isMuted = false;
        this.playbackRate = 1;

        this.init();
    }

    init() {
        if (!this.video) return;

        this.video.addEventListener('loadedmetadata', () => {
            this.duration = this.video.duration;
            this.emit('loaded', { duration: this.duration });
        });

        this.video.addEventListener('timeupdate', () => {
            this.currentTime = this.video.currentTime;
            this.emit('timeupdate', { currentTime: this.currentTime, duration: this.duration });
        });

        this.video.addEventListener('play', () => {
            this.isPlaying = true;
            this.emit('play');
        });

        this.video.addEventListener('pause', () => {
            this.isPlaying = false;
            this.emit('pause');
        });

        this.video.addEventListener('ended', () => {
            this.isPlaying = false;
            this.emit('ended');
        });

        this.video.addEventListener('waiting', () => {
            this.emit('buffering');
        });

        this.video.addEventListener('canplay', () => {
            this.emit('ready');
        });

        this.video.addEventListener('error', (e) => {
            this.emit('error', { error: e });
        });
    }

    play() {
        if (this.video) {
            return this.video.play();
        }
    }

    pause() {
        if (this.video) {
            this.video.pause();
        }
    }

    toggle() {
        if (this.isPlaying) {
            this.pause();
        } else {
            this.play();
        }
    }

    seek(time) {
        if (this.video && this.duration) {
            this.video.currentTime = Math.max(0, Math.min(this.duration, time));
        }
    }

    skip(seconds) {
        this.seek(this.currentTime + seconds);
    }

    setVolume(vol) {
        this.volume = Math.max(0, Math.min(1, vol));
        if (this.video) {
            this.video.volume = this.volume;
        }
    }

    toggleMute() {
        this.isMuted = !this.isMuted;
        if (this.video) {
            this.video.muted = this.isMuted;
        }
        return this.isMuted;
    }

    setPlaybackRate(rate) {
        this.playbackRate = rate;
        if (this.video) {
            this.video.playbackRate = rate;
        }
    }

    loadSource(url) {
        if (this.video) {
            this.video.src = url;
            this.video.load();
            this.currentTime = 0;
            this.isPlaying = false;
        }
    }

    // Event emitter
    listeners = {};

    on(event, callback) {
        if (!this.listeners[event]) this.listeners[event] = [];
        this.listeners[event].push(callback);
    }

    emit(event, data) {
        if (this.listeners[event]) {
            this.listeners[event].forEach(cb => cb(data));
        }
    }
}

// Global erişim
window.RawPlayer = RawPlayer;
