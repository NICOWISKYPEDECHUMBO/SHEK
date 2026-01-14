// Mini-game "PDF FIGHTER" (versão embutida no painel)
// - Não usa upload de PDFs.
// - O painel chama window.fighterSpawn(nomeDaGuia) quando uma guia entra na tabela.
// - Persistência: guarda lista de guias ativas e KO em localStorage.
// - Controles e eventos ficam restritos ao container para não "brigar" com a rolagem do site.

/* eslint-disable no-inner-declarations */

const STORAGE_KEY = 'painel_fighter_game_v1';

const container = document.getElementById('fighterGameContainer');
const canvas = document.getElementById('fighterCanvas');
const ctx = canvas.getContext('2d');
const koEl = document.getElementById('fighterKoEl');
const emptyState = document.getElementById('fighterEmptyState');

if (!container || !canvas) {
  // Em caso de uso em outra página.
  // eslint-disable-next-line no-console
  console.warn('[fighterGame] Container não encontrado.');
}

// ---- Estado ----
let width = 0;
let height = 0;
let koCount = 0;

let camZoom = 0.9;
const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.2;
let pan = { x: 0, y: 0 };

let isDragging = false;
let dragStart = { x: 0, y: 0 };

let enemies = [];
let particles = [];
let effects = [];

let mouse = { x: 0, y: 0, worldX: 0, worldY: 0, punchAnim: 0 };
let shake = 0;
let hitStop = 0;
let flashAlpha = 0;

// Lista canônica (para persistir sem salvar física do boneco)
let activeNames = [];

// ---- Áudio leve (só quando houver interação) ----
const AudioSys = {
  ctx: null,
  init() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    }
  },
  tone(freq, type, duration, vol = 0.08) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  },
  punch() {
    this.tone(90, 'square', 0.18, 0.15);
    this.tone(150, 'sawtooth', 0.1, 0.12);
  },
  woosh() {
    this.tone(600, 'triangle', 0.08, 0.05);
  },
  pop() {
    this.tone(520, 'sine', 0.08, 0.06);
  },
};

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

function saveGame() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ koCount, activeNames, camZoom, pan })
    );
  } catch {
    // ignore
  }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    koCount = Number(d.koCount || 0);
    activeNames = Array.isArray(d.activeNames) ? d.activeNames : [];
    camZoom = clamp(Number(d.camZoom || 0.9), MIN_ZOOM, MAX_ZOOM);
    pan = d.pan && typeof d.pan === 'object' ? d.pan : { x: 0, y: 0 };
  } catch {
    // ignore
  }
}

function resize() {
  if (!container) return;
  const rect = container.getBoundingClientRect();
  width = Math.max(320, Math.floor(rect.width));
  height = Math.max(260, Math.floor(rect.height));
  canvas.width = width;
  canvas.height = height;
}

// ---- Efeitos ----
class FlashEffect {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.life = 1.0;
  }
  update() {
    this.life -= 0.1;
  }
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.globalAlpha = this.life;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, 0, 140 * (1 - this.life), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

class PowEffect {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.life = 1.0;
    this.scale = 0.5;
    this.text = ['POW!', 'BAM!', 'K.O!', 'CRASH!'][Math.floor(Math.random() * 4)];
    this.color = ['#f1c40f', '#e74c3c', '#ffffff'][Math.floor(Math.random() * 3)];
    this.rotation = (Math.random() - 0.5) * 0.5;
  }
  update() {
    this.life -= 0.04;
    this.scale += 0.12;
  }
  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rotation);
    ctx.scale(this.scale, this.scale);
    ctx.globalAlpha = this.life;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.lineTo(70, 0);
      ctx.lineTo(30, 20);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = this.color;
    ctx.font = "900 42px 'Arial Black'";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeText(this.text, 0, 0);
    ctx.fillText(this.text, 0, 0);
    ctx.restore();
  }
}

class Particle {
  constructor(x, y, color, type) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.type = type;
    const s = type === 1 ? 48 : 14;
    this.vx = (Math.random() - 0.5) * s;
    this.vy = (Math.random() - 0.5) * s;
    if (type === 1) this.vy = -Math.random() * 22;
    this.life = 1.0;
    this.size = Math.random() * 10 + 4;
    this.rot = Math.random() * 10;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.vy += 0.8;
    this.life -= 0.018;
    if (this.type === 2) {
      this.rot += 0.2;
      this.vx *= 0.95;
    }
  }
  draw() {
    ctx.globalAlpha = this.life;
    ctx.fillStyle = this.color;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);
    if (this.type === 2) {
      ctx.fillRect(-this.size / 2, -this.size / 2, this.size, this.size * 1.3);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, this.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function spawnParticles(x, y, color, isBlood) {
  const count = isBlood ? 46 : 10;
  const type = isBlood ? 1 : 2;
  for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color, type));
}

// ---- Lutador ----
class Fighter {
  constructor(name, startX) {
    this.name = String(name || '').trim() || 'GUIA';
    this.scale = 1.0 + Math.random() * 0.18;
    this.height = 140 * this.scale;

    this.isFemale = Math.random() > 0.5;
    this.style = ['KARATE', 'SOLDIER', 'STREET', 'SUIT'][Math.floor(Math.random() * 4)];
    const tones = ['#ffdbac', '#f1c27d', '#e0ac69', '#8d5524', '#5d4037'];
    this.skinColor = tones[Math.floor(Math.random() * tones.length)];
    const colors = ['#c0392b', '#2980b9', '#8e44ad', '#27ae60', '#f39c12', '#ffffff', '#34495e'];
    this.mainColor = colors[Math.floor(Math.random() * colors.length)];
    const hairs = ['#2c3e50', '#3d2b1f', '#1b1b1b', '#7f8c8d'];
    this.hairColor = hairs[Math.floor(Math.random() * hairs.length)];

    this.direction = Math.random() > 0.5 ? 1 : -1;
    this.x = startX !== undefined ? startX : (this.direction === 1 ? -220 : width + 220);
    this.y = height - 95 - Math.random() * (height * 0.35);
    if (this.y < 210) this.y = 210;

    this.vx = (2.8 + Math.random() * 2.0) * this.direction;
    this.vy = 0;
    this.groundY = this.y;
    this.state = 'WALKING';
    this.animFrame = Math.random() * 10;
    this.gloveColor = ['#c0392b', '#2980b9', '#f1c40f'][Math.floor(Math.random() * 3)];
  }

  update() {
    this.animFrame += 0.25;
    const wallL = -width * 4;
    const wallR = width * 5;

    switch (this.state) {
      case 'WALKING':
        this.x += this.vx;
        if (this.x < wallL || this.x > wallR) {
          this.vx *= -1;
          this.direction = Math.sign(this.vx) || 1;
        } else {
          this.direction = Math.sign(this.vx) || 1;
        }
        break;

      case 'HIT_FLY':
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.8;
        if (this.x < wallL || this.x > wallR) this.vx *= -0.7;
        if (this.y >= this.groundY + 30) {
          this.y = this.groundY + 30;
          this.state = 'SCARED_RUN';
          const center = (width / 2) - pan.x;
          const dirAway = this.x < center ? -1 : 1;
          this.direction = dirAway;
          this.vx = this.direction * 28;
        }
        break;

      case 'SCARED_RUN':
        this.x += this.vx;
        this.y += Math.sin(this.animFrame * 5) * 10;
        if (Math.abs(this.x) > width * 9) return 'gone';
        break;
      default:
        break;
    }
    return 'alive';
  }

  hit(powerDir) {
    if (this.state === 'HIT_FLY') return;
    this.state = 'HIT_FLY';
    this.vx = powerDir * (38 + Math.random() * 22);
    this.vy = -22 - Math.random() * 10;
    spawnParticles(this.x, this.y - 60, '#e74c3c', true);
    effects.push(new PowEffect(this.x, this.y - 80));
    effects.push(new FlashEffect(this.x, this.y - 80));
    flashAlpha = 0.45;
    shake = 26;
    hitStop = 5;
    AudioSys.punch();
    koCount += 1;
    updateUI();
    saveGame();
  }

  draw() {
    ctx.save();
    ctx.translate(this.x, this.y);

    // Nome na cabeça
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px Arial';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'black';
    ctx.shadowBlur = 4;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'black';
    const nm = this.name.length > 18 ? `${this.name.substring(0, 18)}…` : this.name;
    ctx.strokeText(nm, 0, -this.height - 56);
    ctx.fillText(nm, 0, -this.height - 56);
    ctx.restore();

    if (this.state === 'HIT_FLY') ctx.rotate(this.animFrame * 0.5);
    if (this.state === 'SCARED_RUN') ctx.rotate(0.35 * this.direction);
    ctx.scale(this.direction, 1);

    const wc = Math.sin(this.animFrame);
    const la = this.state === 'SCARED_RUN' ? Math.sin(this.animFrame * 20) * 1.2 : wc * 0.65;
    const aa = this.state === 'SCARED_RUN' ? -2.2 + Math.sin(this.animFrame * 15) * 0.65 : -0.45 + wc * 0.45;

    const drawLimb = (mx, my, w, h, ang, col, isLeg) => {
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.fillStyle = col;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-w / 2, 0);
      ctx.quadraticCurveTo(-w, h / 2, -w / 2, h);
      ctx.lineTo(w / 2, h);
      ctx.quadraticCurveTo(w, h / 2, w / 2, 0);
      ctx.fill();
      ctx.stroke();
      ctx.translate(0, h);
      ctx.fillStyle = this.skinColor;
      ctx.beginPath();
      ctx.rect(-w / 3, 0, w * 0.8, h * 0.8);
      ctx.fill();
      ctx.stroke();
      ctx.translate(0, h * 0.8);
      if (isLeg) {
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.rect(-w / 2, 0, w + 5, 14);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = this.gloveColor;
        ctx.beginPath();
        ctx.arc(0, 5, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    };

    const legCol = this.isFemale && this.style === 'STREET' ? this.skinColor : this.mainColor;
    drawLimb(-10, 20, 22, 45, -la, legCol, true);
    drawLimb(10, 20, 22, 45, la, legCol, true);

    // Tronco
    ctx.fillStyle = this.mainColor;
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-30, -70);
    ctx.lineTo(30, -70);
    ctx.lineTo(20, 20);
    ctx.lineTo(-20, 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Roupa/Detalhe
    if (this.style === 'SUIT') {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(0, -70);
      ctx.lineTo(10, -20);
      ctx.lineTo(0, -10);
      ctx.lineTo(-10, -20);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#c0392b';
      ctx.fillRect(-4, -60, 8, 38);
    } else {
      ctx.fillStyle = '#000';
      ctx.fillRect(-22, 10, 44, 8);
    }

    // Braços
    drawLimb(-25, -55, 20, 35, aa, this.skinColor, false);
    drawLimb(25, -55, 20, 35, this.state === 'WALKING' ? (-0.45 + wc * 0.45) : aa, this.skinColor, false);

    // Cabeça
    ctx.fillStyle = this.skinColor;
    ctx.beginPath();
    ctx.arc(0, -85, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cabelo
    ctx.fillStyle = this.hairColor;
    if (this.isFemale) {
      ctx.beginPath();
      ctx.arc(0, -90, 24, 0, Math.PI, true);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-20, -95, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-20, -90);
      ctx.lineTo(-25, -110);
      ctx.lineTo(-10, -100);
      ctx.lineTo(0, -115);
      ctx.lineTo(10, -100);
      ctx.lineTo(25, -110);
      ctx.lineTo(20, -90);
      ctx.closePath();
      ctx.fill();
    }

    // Rosto
    ctx.fillStyle = '#000';
    if (this.state === 'HIT_FLY') {
      ctx.font = '18px Arial';
      ctx.fillText('X X', -4, -80);
      ctx.beginPath();
      ctx.arc(0, -75, 12, 0, Math.PI);
      ctx.stroke();
    } else {
      ctx.fillRect(-10, -85, 6, 6);
      ctx.fillRect(4, -85, 6, 6);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -92);
      ctx.lineTo(-4, -88);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, -92);
      ctx.lineTo(4, -88);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function updateUI() {
  if (koEl) koEl.textContent = String(koCount);
  if (emptyState) emptyState.style.display = enemies.length ? 'none' : 'block';
}

function rebuildEnemiesFromNames() {
  enemies = [];
  const spread = Math.max(width * 2, (activeNames.length || 1) * 220);
  for (let i = 0; i < activeNames.length; i++) {
    const name = activeNames[i];
    const spawnX = (Math.random() - 0.5) * spread;
    enemies.push(new Fighter(name, spawnX));
  }
  updateUI();
}

function clearArena() {
  koCount = 0;
  activeNames = [];
  enemies = [];
  particles = [];
  effects = [];
  camZoom = 0.9;
  pan = { x: 0, y: 0 };
  updateUI();
  saveGame();
}

function addFighter(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  // Evita duplicar exatamente o mesmo nome em sequência.
  if (activeNames.includes(clean)) return;
  AudioSys.init();
  AudioSys.pop();
  activeNames.push(clean);
  // Spawn imediato
  const spread = Math.max(width * 2, activeNames.length * 220);
  const spawnX = (Math.random() - 0.5) * spread;
  enemies.push(new Fighter(clean, spawnX));
  updateUI();
  saveGame();
}

function removeFighterByName(name) {
  const clean = String(name || '').trim();
  if (!clean) return;
  activeNames = activeNames.filter((n) => n !== clean);
  enemies = enemies.filter((f) => f.name !== clean);
  updateUI();
  saveGame();
}

// ---- Input (restrito ao container para não interferir no painel) ----
function getLocalPos(ev) {
  const rect = canvas.getBoundingClientRect();
  const x = ev.clientX - rect.left;
  const y = ev.clientY - rect.top;
  return { x, y };
}

function toWorld(localX, localY) {
  const worldX = (localX - width / 2) / camZoom - pan.x + width / 2;
  const worldY = (localY - height / 2) / camZoom - pan.y + height / 2;
  return { worldX, worldY };
}

container?.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    camZoom = clamp(camZoom + delta, MIN_ZOOM, MAX_ZOOM);
    saveGame();
  },
  { passive: false }
);

container?.addEventListener('mousemove', (e) => {
  const p = getLocalPos(e);
  mouse.x = p.x;
  mouse.y = p.y;
  if (isDragging) {
    pan.x += (e.clientX - dragStart.x) / camZoom;
    pan.y += (e.clientY - dragStart.y) / camZoom;
    dragStart = { x: e.clientX, y: e.clientY };
    saveGame();
  }
  const w = toWorld(p.x, p.y);
  mouse.worldX = w.worldX;
  mouse.worldY = w.worldY;
});

container?.addEventListener('mousedown', (e) => {
  // Clique no HUD não inicia drag/ataque
  const tgt = e.target;
  if (tgt && (tgt.closest?.('.fighter-hud') || tgt.closest?.('.fighter-controls'))) return;
  e.preventDefault();
  AudioSys.init();
  AudioSys.woosh();
  isDragging = true;
  dragStart = { x: e.clientX, y: e.clientY };
  mouse.punchAnim = 1.0;

  // Hit-test: pega o "mais da frente" (y maior)
  let hit = false;
  enemies
    .slice()
    .sort((a, b) => b.y - a.y)
    .some((en) => {
      if (Math.abs(mouse.worldX - en.x) < 80 && Math.abs(mouse.worldY - (en.y - 60)) < 130) {
        en.hit(mouse.worldX < en.x ? 1 : -1);
        hit = true;
        return true;
      }
      return false;
    });

  // Se acertou, não entra em drag
  if (hit) isDragging = false;
});

window.addEventListener('mouseup', () => {
  isDragging = false;
});

// HUD
document.getElementById('fighterZoomIn')?.addEventListener('click', () => {
  camZoom = clamp(camZoom + 0.08, MIN_ZOOM, MAX_ZOOM);
  saveGame();
});
document.getElementById('fighterZoomOut')?.addEventListener('click', () => {
  camZoom = clamp(camZoom - 0.08, MIN_ZOOM, MAX_ZOOM);
  saveGame();
});
document.getElementById('fighterReset')?.addEventListener('click', () => {
  clearArena();
});

// ---- Render loop ----
function drawGlove() {
  const x = mouse.x;
  const y = mouse.y;
  const s = 1.0 + mouse.punchAnim * 0.35;
  mouse.punchAnim *= 0.82;
  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(15, 15, 50, 46, Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(-15, -15, 10, 0, 0, 65);
  g.addColorStop(0, '#e74c3c');
  g.addColorStop(1, '#922b21');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#2c3e50';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-35, 45);
  ctx.bezierCurveTo(-55, 0, -55, -55, 0, -55);
  ctx.bezierCurveTo(55, -55, 55, 0, 35, 45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.rect(-28, 40, 56, 18);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBackground() {
  ctx.fillStyle = '#87CEEB';
  ctx.fillRect(0, 0, width, height);
  // chão
  const floorY = height - 80;
  ctx.fillStyle = '#555';
  ctx.fillRect(-width * 10, floorY, width * 20, 500);
  ctx.fillStyle = '#777';
  ctx.fillRect(-width * 10, floorY - 18, width * 20, 18);
}

function loop() {
  requestAnimationFrame(loop);
  if (!container) return;
  if (hitStop > 0) {
    hitStop -= 1;
    drawBackground();
    drawGlove();
    return;
  }

  // clear
  let sx = (Math.random() - 0.5) * shake;
  let sy = (Math.random() - 0.5) * shake;
  shake *= 0.9;
  if (shake < 0.5) shake = 0;

  drawBackground();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.translate(width / 2, height / 2);
  ctx.scale(camZoom, camZoom);
  ctx.translate(-width / 2, -height / 2);
  ctx.translate(pan.x, pan.y);

  enemies.sort((a, b) => a.y - b.y);
  for (let i = enemies.length - 1; i >= 0; i--) {
    const s = enemies[i].update();
    if (s === 'gone') {
      // some do mundo; mantém activeNames até você decidir remover na tabela.
      enemies.splice(i, 1);
    } else {
      enemies[i].draw();
    }
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    particles[i].update();
    particles[i].draw();
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
  for (let i = effects.length - 1; i >= 0; i--) {
    effects[i].update();
    effects[i].draw();
    if (effects[i].life <= 0) effects.splice(i, 1);
  }
  ctx.restore();

  if (flashAlpha > 0) {
    ctx.fillStyle = `rgba(255,255,255,${flashAlpha})`;
    ctx.fillRect(0, 0, width, height);
    flashAlpha -= 0.1;
  }
  drawGlove();
}

// ---- Integração pública (chamada pelo painel) ----
window.fighterSpawn = addFighter;
window.fighterRemove = removeFighterByName;
window.fighterReset = clearArena;
window.fighterRebuild = rebuildEnemiesFromNames;

// ---- Boot ----
loadGame();
resize();
window.addEventListener('resize', () => {
  resize();
  rebuildEnemiesFromNames();
});
rebuildEnemiesFromNames();
updateUI();
loop();
