// 설정된 타이머 시간 (기본 10분, 설정 버튼으로 변경 가능)
let totalSeconds = 10 * 60;
let remainingSeconds = totalSeconds;
let timerId = null; // 실행 중인 setInterval의 ID (멈춰 있으면 null)

const timeEl = document.getElementById("time");
const settingsEl = document.getElementById("settings");
const minutesInput = document.getElementById("minutes-input");
const secondsInput = document.getElementById("seconds-input");
const errorEl = document.getElementById("settings-error");
const mascotEl = document.querySelector(".mascot");
const timerEl = document.querySelector(".timer");

// 남은 초를 "MM:SS" 형식으로 화면에 표시
function render() {
  const minutes = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const seconds = String(remainingSeconds % 60).padStart(2, "0");
  const text = `${minutes}:${seconds}`;
  timeEl.textContent = text;
  document.title = `${text} - POMODORO`;
}

// 시작: 1초마다 남은 시간을 1씩 줄임
function startTimer() {
  if (timerId !== null) return;          // 이미 실행 중이면 무시
  if (remainingSeconds === 0) return;    // 끝난 상태면 초기화 후 시작

  getAudio(); // 브라우저는 클릭한 순간에만 소리를 켤 수 있어서 여기서 준비

  timerId = setInterval(() => {
    remainingSeconds--;
    render();

    if (remainingSeconds === 0) {
      stopTimer();
      document.title = "완료! - POMODORO";
      explodeMascot();
    } else {
      playTick();
    }
  }, 1000);
}

// 정지: 현재 남은 시간을 유지한 채 멈춤
function stopTimer() {
  clearInterval(timerId);
  timerId = null;
}

// 초기화: 멈추고 설정된 시간으로 되돌림 (터진 랜디도 복구)
function resetTimer() {
  stopTimer();
  restoreMascot();
  remainingSeconds = totalSeconds;
  render();
}

// 설정(톱니바퀴): 설정 패널 열기/닫기
function toggleSettings() {
  if (settingsEl.hidden) {
    openSettings();
  } else {
    closeSettings();
  }
}

function openSettings() {
  // 현재 설정값을 분/초 입력칸에 채움
  minutesInput.value = Math.floor(totalSeconds / 60);
  secondsInput.value = totalSeconds % 60;
  errorEl.hidden = true;
  settingsEl.hidden = false;
  minutesInput.focus();
}

function closeSettings() {
  settingsEl.hidden = true;
}

// 저장: 입력한 분/초로 타이머 시간을 바꾸고 리셋
function saveSettings() {
  const minutes = Number(minutesInput.value);
  const seconds = Number(secondsInput.value);

  const valid =
    Number.isInteger(minutes) && minutes >= 0 && minutes <= 180 &&
    Number.isInteger(seconds) && seconds >= 0 && seconds <= 59 &&
    minutes * 60 + seconds >= 1;

  if (!valid) {
    errorEl.hidden = false;
    minutesInput.focus();
    return;
  }

  totalSeconds = minutes * 60 + seconds;
  resetTimer();
  closeSettings();
}

/* ───────── 소리 (Web Audio API로 직접 합성, 별도 파일 없음) ───────── */

let audioCtx = null;
let outputGain = null; // 모든 소리가 거쳐 가는 최종 볼륨 (음소거 스위치)
let muted = false;
let tickHigh = true; // "짹"(높은 음)과 "깍"(낮은 음)을 번갈아 냄

const muteBtn = document.getElementById("mute-btn");

function getAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    outputGain = audioCtx.createGain();
    outputGain.gain.value = muted ? 0 : 1;
    outputGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

// 음소거: 누를 때마다 켜짐/꺼짐 전환 (이미 나고 있는 폭발음도 바로 꺼짐)
function toggleMute() {
  muted = !muted;
  if (outputGain) outputGain.gain.value = muted ? 0 : 1;

  muteBtn.setAttribute("aria-pressed", String(muted));
  muteBtn.textContent = muted ? "🔇 음소거" : "🔊 켜짐";
}

// 짹깍: 아주 짧은 딸깍 소리
function playTick() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "square";
  osc.frequency.value = tickHigh ? 1800 : 1200;
  tickHigh = !tickHigh;

  gain.gain.setValueAtTime(0.25, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

  osc.connect(gain).connect(outputGain);
  osc.start(t);
  osc.stop(t + 0.06);
}

// 커지는 동안: 점점 높아지는 "위이이잉" 소리
function playWindup(duration) {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(1400, t + duration);
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.linearRampToValueAtTime(0.3, t + duration);

  osc.connect(gain).connect(outputGain);
  osc.start(t);
  osc.stop(t + duration);
}

// 폭발: 큰 "콰과광" (잡음 + 낮은 쿵 소리)
function playExplosion() {
  if (!audioCtx) return;
  const t = audioCtx.currentTime;
  const length = 2.5;

  // 소리를 최대한 크게 하되 찢어지지 않도록 압축기를 거침
  const master = audioCtx.createDynamicsCompressor();
  master.threshold.value = -10;
  master.ratio.value = 4;
  master.connect(outputGain);

  // 1) 잡음: 처음엔 날카롭다가 점점 웅웅거리며 사라짐
  const buffer = audioCtx.createBuffer(1, audioCtx.sampleRate * length, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const noise = audioCtx.createBufferSource();
  noise.buffer = buffer;
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(5000, t);
  filter.frequency.exponentialRampToValueAtTime(80, t + length);
  const noiseGain = audioCtx.createGain();
  noiseGain.gain.setValueAtTime(1.0, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + length);
  noise.connect(filter).connect(noiseGain).connect(master);
  noise.start(t);

  // 2) 낮은 쿵: 몸으로 느껴지는 저음
  const boom = audioCtx.createOscillator();
  const boomGain = audioCtx.createGain();
  boom.type = "sine";
  boom.frequency.setValueAtTime(140, t);
  boom.frequency.exponentialRampToValueAtTime(30, t + 1.2);
  boomGain.gain.setValueAtTime(1.0, t);
  boomGain.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
  boom.connect(boomGain).connect(master);
  boom.start(t);
  boom.stop(t + 1.5);
}

/* ───────── 랜디 폭발 장면 ───────── */

const GROW_MS = 1200; // 랜디가 커지는 시간
let explodeTimeout = null;

function explodeMascot() {
  // 1) 랜디가 덜덜 떨면서 커짐
  mascotEl.classList.add("is-growing");
  playWindup(GROW_MS / 1000);

  // 2) 다 커지면 펑!
  explodeTimeout = setTimeout(() => {
    const rect = mascotEl.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;

    mascotEl.classList.add("is-gone");
    playExplosion();
    spawnBoom(x, y);

    timerEl.classList.add("is-shaking");
    setTimeout(() => timerEl.classList.remove("is-shaking"), 600);
  }, GROW_MS);
}

// 폭발 효과: 화면 번쩍임 + 불꽃 원 + 사방으로 튀는 파편 + "펑!" 글자
function spawnBoom(x, y) {
  const flash = document.createElement("div");
  flash.className = "screen-flash";
  document.body.appendChild(flash);

  const boom = document.createElement("div");
  boom.className = "boom";
  boom.style.left = `${x}px`;
  boom.style.top = `${y}px`;

  const fire = document.createElement("div");
  fire.className = "boom__fire";
  boom.appendChild(fire);

  const colors = ["#ffd23f", "#ff8c1a", "#e5533d", "#2a2f3d", "#fff3b0"];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement("span");
    p.className = "boom__particle";
    const angle = (360 / 28) * i + Math.random() * 10;
    const dist = 120 + Math.random() * 180;
    p.style.setProperty("--angle", `${angle}deg`);
    p.style.setProperty("--dist", `${dist}px`);
    p.style.setProperty("--size", `${8 + Math.random() * 14}px`);
    p.style.background = colors[i % colors.length];
    boom.appendChild(p);
  }

  const text = document.createElement("span");
  text.className = "boom__text";
  text.textContent = "펑!";
  boom.appendChild(text);

  document.body.appendChild(boom);

  setTimeout(() => {
    flash.remove();
    boom.remove();
  }, 1600);
}

// 초기화하면 랜디가 다시 나타남
function restoreMascot() {
  clearTimeout(explodeTimeout);
  mascotEl.classList.remove("is-growing", "is-gone");
  document.querySelectorAll(".boom, .screen-flash").forEach((el) => el.remove());
  timerEl.classList.remove("is-shaking");
}

render();
