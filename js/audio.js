/* ===== 音效：WebAudio 实时合成，无外部素材 ===== */
function getAudioCtx() {
    if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
}

function playTone(startFreq, endFreq, duration, volume, waveType = 'sine', filterFreq = 1500) {
    if (isMuted) return;
    const ctx = getAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    osc.type = waveType;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 20), now + duration);
    }

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = 1.2; 

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain).connect(filter).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);

    osc.onended = () => { osc.disconnect(); gain.disconnect(); filter.disconnect(); };
}

function playSound(type, volumeScale = 1) {
    if (isMuted) return;
    const r = () => 0.9 + Math.random() * 0.2;

    switch (type) {
        case 'pop': {
            const popVariants = [
                () => playTone(400 * r(), 250 * r(), 0.1, 0.4 * volumeScale, 'sine', 2000), 
                () => playTone(300 * r(), 500 * r(), 0.08, 0.35 * volumeScale, 'triangle', 1200), 
                () => playTone(600 * r(), 300 * r(), 0.12, 0.4 * volumeScale, 'sine', 2500) 
            ];
            popVariants[Math.floor(Math.random() * popVariants.length)]();
            break;
        }
        case 'thud': {
            const thudVariants = [
                () => playTone(200 * r(), 80 * r(), 0.12, 0.5 * volumeScale, 'sine', 800), 
                () => playTone(350 * r(), 150 * r(), 0.15, 0.45 * volumeScale, 'triangle', 1000), 
                () => playTone(150 * r(), 150 * r(), 0.08, 0.4 * volumeScale, 'square', 400) 
            ];
            thudVariants[Math.floor(Math.random() * thudVariants.length)]();
            break;
        }
        case 'click': {
            const clickVariants = [
                () => playTone(1200 * r(), 1000 * r(), 0.03, 0.15 * volumeScale, 'sine', 3000),
                () => playTone(1500 * r(), 1500 * r(), 0.02, 0.1 * volumeScale, 'triangle', 4000),
                () => playTone(800 * r(), 1200 * r(), 0.04, 0.2 * volumeScale, 'sine', 2500)
            ];
            clickVariants[Math.floor(Math.random() * clickVariants.length)]();
            break;
        }
        case 'swish': {
            const swishVariants = [
                () => playTone(600 * r(), 400 * r(), 0.06, 0.15 * volumeScale, 'sine', 1500),
                () => playTone(300 * r(), 500 * r(), 0.08, 0.12 * volumeScale, 'triangle', 1000)
            ];
            swishVariants[Math.floor(Math.random() * swishVariants.length)]();
            break;
        }
        // v1.7.5：柔和泡泡音，用于手账选中 / 新建
        case 'bubble': {
            const bubbleVariants = [
                () => playTone(760 * r(), 320 * r(), 0.085, 0.20 * volumeScale, 'sine', 1800),
                () => playTone(620 * r(), 260 * r(), 0.10, 0.18 * volumeScale, 'sine', 1500),
                () => playTone(900 * r(), 420 * r(), 0.065, 0.17 * volumeScale, 'sine', 2200)
            ];
            bubbleVariants[Math.floor(Math.random() * bubbleVariants.length)]();
            break;
        }
        // v1.7.5：轻飘飘的“噗”，用于取消选中 / 删除
        case 'puff': {
            const puffVariants = [
                () => playTone(300 * r(), 140 * r(), 0.12, 0.15 * volumeScale, 'sine', 900),
                () => playTone(220 * r(), 120 * r(), 0.14, 0.13 * volumeScale, 'sine', 700)
            ];
            puffVariants[Math.floor(Math.random() * puffVariants.length)]();
            break;
        }
        case 'success': {
            const successChords = [
                () => { playTone(600, 800, 0.08, 0.3 * volumeScale); setTimeout(() => playTone(900, 1200, 0.1, 0.3 * volumeScale), 80); },
                () => { playTone(800, 800, 0.08, 0.25 * volumeScale); setTimeout(() => playTone(1000, 1000, 0.1, 0.25 * volumeScale), 60); },
                () => { playTone(500, 700, 0.06, 0.3 * volumeScale); setTimeout(() => playTone(700, 900, 0.06, 0.3 * volumeScale), 70); setTimeout(() => playTone(900, 1200, 0.12, 0.3 * volumeScale), 140); }
            ];
            successChords[Math.floor(Math.random() * successChords.length)]();
            break;
        }
    }
}
