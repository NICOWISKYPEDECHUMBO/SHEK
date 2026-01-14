/*
 * Sniper mini‑game module for the panel.
 *
 * This file implements the "Sniper de Tarefas – Estilo BF Heroes" game inside
 * the main interface. All element IDs are prefixed with "sniper" to avoid
 * collisions with the rest of the panel. The game code is encapsulated in
 * an immediately invoked function expression (IIFE) to prevent global scope
 * pollution. A single function, window.sniperSpawnTarget(name, x, y), is
 * exposed for the main panel to add targets to the game when a guide is
 * processed. The canvas resizes to fill its container on window resize.
 */

(function() {
  // Acquire references to DOM elements using the "sniper" prefix
  const canvas = document.getElementById('sniperCanvas');
  const ctx = canvas.getContext('2d');
  const scoreDisplay = document.getElementById('sniperScoreDisplay');
  const angelCounterBox = document.getElementById('sniperAngelCounterBox');
  const clockCanvas = document.getElementById('sniperClockCanvas');
  const clockCtx = clockCanvas.getContext('2d');

  // --- Configuração do Mundo ---
  const WORLD_WIDTH = 4000;
  const WORLD_HEIGHT = 2000;
  const SKY_HEIGHT = 600;
  const STREET_Y_START = 800;
  const STREET_Y_END = 1800;

  // --- Configuração do Estado ---
  let gameState = {
    targets: [],
    particles: [],
    angels: [],
    buildings: [],
    trees: [],
    score: 0,
    isSniperMode: false,
    zoomLevel: 0.6,
    cameraX: WORLD_WIDTH / 2,
    cameraY: WORLD_HEIGHT / 2,
    isPlaying: true,
    isClockRunning: true,
    lastTime: 0,
    // Controle de mouse
    isDragging: false,
    dragStartX: 0,
    dragStartY: 0,
    camStartX: 0,
    camStartY: 0,
    // Relógio
    clockTime: 0,
    lastKillClockTime: 0,
    lastInterval: null,
    prodState: 'neutral'
  };

  let mousePos = { x: 0, y: 0 };

  // --- Paletas e tons para os personagens ---
  const CLOTHES_PALETTE = ['#3B82F6','#EF4444','#10B981','#F59E0B','#8B5CF6','#EC4899','#6366F1','#374151','#9CA3AF','#D946EF','#8B5CF6'];
  const SKIN_TONES = ['#FFD1AA','#E0AC69','#8D5524','#C68642','#FADCB3','#5D4037'];
  const HAIR_COLORS = ['#000000','#3E2723','#5D4037','#8D6E63','#FFECB3','#D7CCC8','#B71C1C'];

  // --- Geração de Cenário (Prédios e Natureza) ---
  function generateCity() {
    const buildings = [];
    const trees = [];
    // Gerar Prédios
    let currentX = -400;
    while (currentX < WORLD_WIDTH + 400) {
      const width = 150 + Math.random() * 200;
      const height = 400 + Math.random() * 600;
      const colorBase = Math.random() * 360;
      const type = Math.floor(Math.random() * 3);
      buildings.push({
        x: currentX,
        y: STREET_Y_START,
        w: width,
        h: height,
        hue: colorBase,
        type: type,
        windows: []
      });
      const cols = Math.floor(width / 40);
      const rows = Math.floor(height / 60);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (Math.random() > 0.3) {
            buildings[buildings.length - 1].windows.push({
              x: 10 + c * 35,
              y: -20 - r * 50,
              lit: Math.random() > 0.7
            });
          }
        }
      }
      currentX += width - 20;
    }
    // Árvores de fundo
    for (let i = -500; i < WORLD_WIDTH + 500; i += 150 + Math.random() * 200) {
      trees.push({
        x: i,
        y: STREET_Y_START + 10,
        type: 'tree',
        size: 0.8 + Math.random() * 0.5,
        layer: 0
      });
    }
    // Arbustos de frente (paralaxe)
    for (let i = -500; i < WORLD_WIDTH + 500; i += 400 + Math.random() * 300) {
      trees.push({
        x: i,
        y: STREET_Y_END + 20,
        type: 'bush',
        size: 1.0 + Math.random() * 0.5,
        layer: 1
      });
    }
    gameState.trees = trees;
    return buildings;
  }

  // --- Classes ---
  class Target {
    constructor(name, x, y) {
      this.name = name;
      this.x = x || Math.random() * WORLD_WIDTH;
      this.y = y || STREET_Y_START + Math.random() * (STREET_Y_END - STREET_Y_START);
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 2.0;
      this.vx = Math.cos(angle) * speed;
      this.vy = Math.sin(angle) * speed * 0.6;
      this.gender = Math.random() > 0.5 ? 'male' : 'female';
      const styleRoll = Math.random();
      if (this.gender === 'male') {
        this.clothingStyle = styleRoll > 0.4 ? 'pants' : 'shorts';
      } else {
        if (styleRoll < 0.3) this.clothingStyle = 'pants';
        else if (styleRoll < 0.6) this.clothingStyle = 'skirt';
        else this.clothingStyle = 'dress';
      }
      this.footwear = Math.random() > 0.3 ? 'shoe' : 'flipflop';
      if (this.clothingStyle === 'pants' && Math.random() > 0.1) this.footwear = 'shoe';
      this.color = CLOTHES_PALETTE[Math.floor(Math.random() * CLOTHES_PALETTE.length)];
      this.bottomColor = CLOTHES_PALETTE[Math.floor(Math.random() * CLOTHES_PALETTE.length)];
      if (this.clothingStyle === 'dress') this.bottomColor = this.color;
      this.skin = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
      this.hairColor = HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)];
      this.walkOffset = Math.random() * 100;
      this.scale = 0.8 + Math.random() * 0.4;
      this.hasHat = Math.random() > 0.7;
      this.hasGlasses = Math.random() > 0.7;
      this.hasBag = Math.random() > 0.3;
      this.changeDirTimer = Math.random() * 200;
    }
    update(dt) {
      if (!gameState.isPlaying) return;
      this.changeDirTimer--;
      if (this.changeDirTimer <= 0) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 2.0;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed * 0.6;
        this.changeDirTimer = 100 + Math.random() * 300;
      }
      this.x += this.vx;
      this.y += this.vy;
      const MARGIN = 50;
      if (this.x < MARGIN) { this.x = MARGIN; this.vx *= -1; }
      if (this.x > WORLD_WIDTH - MARGIN) { this.x = WORLD_WIDTH - MARGIN; this.vx *= -1; }
      if (this.y < STREET_Y_START) { this.y = STREET_Y_START; this.vy *= -1; }
      if (this.y > STREET_Y_END) { this.y = STREET_Y_END; this.vy *= -1; }
    }
    draw(ctx, time) {
      // Animated draw method: render a walking figure with a PDF icon as the head and dynamite on the foot
      ctx.save();
      // Position and scale
      ctx.translate(this.x, this.y);
      ctx.scale(this.scale, this.scale);
      // Flip horizontally if moving left
      if (this.vx < 0) {
        ctx.scale(-1, 1);
      }
      // Calculate bobbing based on current speed
      const spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
      const moving = spd > 0.1;
      const cyc = moving ? (time * 0.008) + this.walkOffset : this.walkOffset;
      const bobbing = Math.abs(Math.sin(cyc * 2)) * 5;
      // Draw shadow ellipse
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 25, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      // Apply bobbing
      ctx.translate(0, -bobbing - 10);
      // Calculate limb angles
      const legL = Math.sin(cyc) * 20;
      const legR = Math.sin(cyc + Math.PI) * 20;
      const armL = Math.sin(cyc + Math.PI) * 25;
      const armR = Math.sin(cyc) * 25;
      // Determine leg style
      const legStyle = (this.clothingStyle === 'pants') ? 'pants' : (this.clothingStyle === 'shorts') ? 'shorts' : 'skin';
      // Draw back leg and arm
      this.drawLeg(ctx, 5, -35, legR, 12, 25, legStyle);
      ctx.fillStyle = this.color;
      this.drawLimb(ctx, 10, -60, armR, 10, 20);
      // Draw torso
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.roundRect(-15, -70, 30, 40, 5);
      ctx.fill();
      // Draw PDF head
      ctx.save();
      ctx.translate(0, -75);
      {
        const w = 40;
        const h = 60;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#d32f2f';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-w / 2, -h);
        ctx.lineTo(w / 2 - 10, -h);
        ctx.lineTo(w / 2, -h + 10);
        ctx.lineTo(w / 2, 0);
        ctx.lineTo(-w / 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Folded corner
        ctx.fillStyle = '#ffcdd2';
        ctx.beginPath();
        ctx.moveTo(w / 2 - 10, -h);
        ctx.lineTo(w / 2, -h + 10);
        ctx.lineTo(w / 2 - 10, -h + 10);
        ctx.closePath();
        ctx.fill();
        // Label
        ctx.fillStyle = '#d32f2f';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PDF', 0, -h / 2 + 5);
      }
      ctx.restore();
      // Draw front leg and arm
      this.drawLeg(ctx, -5, -35, legL, 12, 25, legStyle);
      ctx.fillStyle = this.color;
      this.drawLimb(ctx, -10, -60, armL, 10, 20);
      // Draw dynamite
      ctx.save();
      ctx.translate(0, 10);
      ctx.fillStyle = '#e53935';
      ctx.fillRect(-12, 0, 24, 10);
      // Fuse
      ctx.strokeStyle = '#ffeb3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(12, -8);
      ctx.stroke();
      // Spark
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.arc(12, -10, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Restore local transform
      ctx.restore();
      // Name label
      ctx.save();
      ctx.translate(this.x, this.y - 100 * this.scale);
      ctx.font = 'bold 12px Roboto, sans-serif';
      const tw = ctx.measureText(this.name).width;
      const padding = 12;
      const bw = tw + padding * 2;
      const bh = 24;
      const rad = 5;
      ctx.shadowBlur = 8;
      ctx.shadowColor = '#00ffff';
      ctx.strokeStyle = '#00ffff';
      ctx.lineWidth = 2;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      const bx = -bw / 2;
      const by = -bh / 2;
      ctx.moveTo(bx + rad, by);
      ctx.lineTo(bx + bw - rad, by);
      ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + rad);
      ctx.lineTo(bx + bw, by + bh - rad);
      ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - rad, by + bh);
      ctx.lineTo(6, by + bh);
      ctx.lineTo(0, by + bh + 8);
      ctx.lineTo(-6, by + bh);
      ctx.lineTo(bx + rad, by + bh);
      ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - rad);
      ctx.lineTo(bx, by + rad);
      ctx.quadraticCurveTo(bx, by, bx + rad, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#000000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.name, 0, 0);
      ctx.restore();
    }
    drawLimb(ctx, x, y, angleDeg, w, h) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleDeg * Math.PI / 180);
      ctx.beginPath();
      ctx.roundRect(-w/2, 0, w, h, w/2);
      ctx.fill();
      ctx.restore();
    }
    drawLeg(ctx, x, y, angleDeg, w, h, style) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angleDeg * Math.PI / 180);
      if (style === 'pants') {
        ctx.fillStyle = this.bottomColor;
        ctx.beginPath();
        ctx.roundRect(-w/2, 0, w, h, 2);
        ctx.fill();
      } else if (style === 'shorts') {
        ctx.fillStyle = this.bottomColor;
        ctx.fillRect(-w/2, 0, w, h * 0.4);
        ctx.fillStyle = this.skin;
        ctx.fillRect(-w/2, h * 0.4, w, h * 0.6);
      } else {
        ctx.fillStyle = this.skin;
        ctx.beginPath();
        ctx.roundRect(-w/2, 0, w, h, 2);
        ctx.fill();
      }
      if (this.footwear === 'shoe') {
        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.ellipse(0, h, w/2 + 2, 4, 0, 0, Math.PI*2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, h-2, w/2, 0, Math.PI, true);
        ctx.fill();
      } else {
        ctx.fillStyle = this.skin;
        ctx.beginPath();
        ctx.ellipse(0, h, w/2, 3, 0, 0, Math.PI*2);
        ctx.fill();
        ctx.fillStyle = this.bottomColor;
        ctx.fillRect(-w/2, h, w, 2);
        ctx.lineWidth = 1;
        ctx.strokeStyle = this.bottomColor;
        ctx.beginPath();
        ctx.moveTo(-w/4, h-2); ctx.lineTo(0, h-5); ctx.lineTo(w/4, h-2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class Particle {
    constructor(x, y, type) {
      this.x = x;
      this.y = y;
      this.vx = (Math.random() - 0.5) * 15;
      this.vy = (Math.random() - 1.5) * 10;
      this.life = 1.0;
      this.type = type;
      this.rotation = Math.random() * Math.PI;
      this.rSpeed = (Math.random() - 0.5) * 0.5;
      this.groundY = y + 50 + Math.random() * 20;
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.vy += 0.8;
      this.life -= 0.015;
      this.rotation += this.rSpeed;
      if (this.y > this.groundY && this.vy > 0) {
        this.vy *= -0.4;
        this.vx *= 0.6;
        this.y = this.groundY;
      }
    }
    draw(ctx) {
      ctx.save();
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rotation);
      ctx.globalAlpha = this.life;
      if (this.type === 'blood') {
        ctx.fillStyle = '#aa0000';
        const size = Math.random() * 8 + 3;
        ctx.beginPath();
        ctx.arc(0,0,size/2, 0, Math.PI*2);
        ctx.fill();
      } else if (this.type === 'bone') {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = '#ccc';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-4, -8); ctx.lineTo(4, -8);
        ctx.lineTo(2, 0); ctx.lineTo(4, 8);
        ctx.lineTo(-4, 8); ctx.lineTo(-2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class Angel {
    constructor(screenX, screenY) {
      this.screenX = screenX;
      this.screenY = screenY;
      this.vx = 0;
      this.vy = -2;
      this.phase = 'rising';
      this.timer = 0;
    }
    update(targetScreenX, targetScreenY) {
      this.timer++;
      if (this.phase === 'rising') {
        this.screenY += this.vy;
        this.vy *= 0.95;
        this.screenX += Math.sin(this.timer * 0.2) * 1;
        if (this.timer > 40) {
          this.phase = 'flying';
        }
        return false;
      }
      if (this.phase === 'flying') {
        const dx = targetScreenX - this.screenX;
        const dy = targetScreenY - this.screenY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        this.screenX += dx * 0.08;
        this.screenY += dy * 0.08;
        if (dist < 20) {
          gameState.score++;
          updateScore();
          triggerCounterPulse();
          return true;
        }
      }
      return false;
    }
    draw(ctx) {
      ctx.save();
      ctx.translate(this.screenX, this.screenY);
      ctx.shadowBlur = 20;
      ctx.shadowColor = '#FFD700';
      const wingFlap = Math.sin(Date.now() * 0.02) * 15;
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.quadraticCurveTo(-25, -25 + wingFlap, -40, -5);
      ctx.lineTo(0,15);
      ctx.moveTo(0,0);
      ctx.quadraticCurveTo(25, -25 + wingFlap, 40, -5);
      ctx.lineTo(0,15);
      ctx.fill();
      ctx.fillStyle = '#FFF8DC';
      ctx.beginPath();
      ctx.arc(0, -5, 10, 0, Math.PI*2);
      ctx.fill();
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -20, 12, 4, 0, 0, Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- Funções de Jogo ---
  function init() {
    gameState.buildings = generateCity();
    resize();
    window.addEventListener('resize', resize);
    // Binding de inputs e botões com os IDs prefixados
    const fileInput = document.getElementById('sniperFileInput');
    const jsonInput = document.getElementById('sniperJsonInput');
    fileInput.addEventListener('change', handleFileUpload);
    jsonInput.addEventListener('change', handleJsonLoad);
    document.getElementById('sniperBtnLoad').addEventListener('click', () => fileInput.click());
    document.getElementById('sniperBtnSave').addEventListener('click', saveGame);
    document.getElementById('sniperBtnLoadJson').addEventListener('click', () => jsonInput.click());
    document.getElementById('sniperBtnReset').addEventListener('click', resetGame);
    document.getElementById('sniperClockBtn').addEventListener('click', togglePause);
    document.getElementById('sniperBtnResetClock').addEventListener('click', (e) => {
      e.stopPropagation();
      resetClock();
    });
    canvas.addEventListener('mousemove', e => {
      // Previna que o movimento da mira interaja com a página
      e.preventDefault();
      e.stopPropagation();
      mousePos.x = e.clientX;
      mousePos.y = e.clientY;
      if (gameState.isDragging && !gameState.isSniperMode) {
        const dx = e.clientX - gameState.dragStartX;
        const dy = e.clientY - gameState.dragStartY;
        gameState.cameraX = gameState.camStartX - dx / gameState.zoomLevel;
        gameState.cameraY = gameState.camStartY - dy / gameState.zoomLevel;
        gameState.cameraX = Math.max(0, Math.min(WORLD_WIDTH, gameState.cameraX));
        gameState.cameraY = Math.max(0, Math.min(WORLD_HEIGHT, gameState.cameraY));
      }
    });
    canvas.addEventListener('mousedown', e => {
      // Bloqueie eventos padrão e propagação ao clicar dentro do jogo
      e.preventDefault();
      e.stopPropagation();
      if (e.button === 0) {
        if (gameState.isSniperMode) {
          tryShoot();
        } else {
          gameState.isDragging = true;
          gameState.dragStartX = e.clientX;
          gameState.dragStartY = e.clientY;
          gameState.camStartX = gameState.cameraX;
          gameState.camStartY = gameState.cameraY;
          canvas.style.cursor = 'grabbing';
        }
      }
    });
    canvas.addEventListener('mouseup', e => {
      e.preventDefault();
      e.stopPropagation();
      gameState.isDragging = false;
      if (!gameState.isSniperMode) {
        canvas.style.cursor = 'grab';
      }
    });
    canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      toggleSniperMode();
    });
    canvas.addEventListener('wheel', e => {
      // Impede a rolagem da página quando a roda do mouse é usada na mira
      e.preventDefault();
      e.stopPropagation();
      const delta = e.deltaY * -0.001;
      gameState.zoomLevel += delta;
      gameState.zoomLevel = Math.max(0.2, Math.min(3.0, gameState.zoomLevel));
    }, { passive: false });
    requestAnimationFrame(gameLoop);
  }

  function resize() {
    // Ajusta o tamanho do canvas ao tamanho do seu contêiner
    const container = document.getElementById('sniperGameContainer');
    if (container) {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    } else {
      canvas.width = window.innerWidth;
      canvas.height = Math.floor(window.innerHeight * 0.6);
    }
  }

  function handleFileUpload(e) {
    const files = e.target.files;
    for (let i = 0; i < files.length; i++) {
      gameState.targets.push(new Target(files[i].name));
    }
    e.target.value = '';
  }

  function saveGame() {
    const data = JSON.stringify({
      score: gameState.score,
      clockTime: gameState.clockTime,
      lastKillClockTime: gameState.lastKillClockTime,
      lastInterval: gameState.lastInterval,
      targets: gameState.targets.map(t => ({ name: t.name, x: t.x, y: t.y }))
    });
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sniper_tarefas_save.json';
    a.click();
  }

  function handleJsonLoad(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(evt) {
      try {
        const data = JSON.parse(evt.target.result);
        gameState.score = data.score || 0;
        gameState.clockTime = data.clockTime || 0;
        gameState.lastKillClockTime = data.lastKillClockTime || 0;
        gameState.lastInterval = data.lastInterval || null;
        updateScore();
        gameState.targets = data.targets.map(t => new Target(t.name, t.x, t.y));
      } catch (err) {
        alert('Erro ao carregar JSON');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function resetGame() {
    gameState.targets = [];
    gameState.particles = [];
    gameState.angels = [];
    gameState.score = 0;
    resetClock();
    updateScore();
  }

  function resetClock() {
    gameState.clockTime = 0;
    gameState.lastKillClockTime = 0;
    gameState.lastInterval = null;
    gameState.prodState = 'neutral';
    if (!gameState.isPlaying) {
      gameState.isPlaying = true;
    }
  }

  function toggleSniperMode() {
    gameState.isSniperMode = !gameState.isSniperMode;
    gameState.isDragging = false;
    if (!gameState.isSniperMode) {
      canvas.style.cursor = 'grab';
      gameState.zoomLevel = 0.6;
    } else {
      canvas.style.cursor = 'none';
      gameState.zoomLevel = 1.5;
    }
  }

  function togglePause() {
    gameState.isClockRunning = !gameState.isClockRunning;
  }

  function updateScore() {
    if (scoreDisplay) {
      scoreDisplay.innerText = gameState.score.toString().padStart(4, '0');
    }
  }

  function triggerCounterPulse() {
    angelCounterBox.classList.add('pulse');
    setTimeout(() => {
      angelCounterBox.classList.remove('pulse');
    }, 200);
  }

  function tryShoot() {
    const worldX = gameState.cameraX + (mousePos.x - canvas.width/2) / gameState.zoomLevel;
    const worldY = gameState.cameraY + (mousePos.y - canvas.height/2) / gameState.zoomLevel;
    let hit = -1;
    for (let i = gameState.targets.length - 1; i >= 0; i--) {
      const t = gameState.targets[i];
      const hitWidth = 45 * t.scale;
      const hitHeight = 130 * t.scale;
      if (worldX > t.x - hitWidth && worldX < t.x + hitWidth &&
          worldY > t.y - hitHeight && worldY < t.y + 20) {
        hit = i;
        break;
      }
    }
    if (hit !== -1) {
      const target = gameState.targets[hit];
      createExplosion(target.x, target.y - 50);
      const currentInterval = gameState.clockTime - gameState.lastKillClockTime;
      if (gameState.lastInterval !== null) {
        if (currentInterval < gameState.lastInterval - 1000) {
          gameState.prodState = 'good';
        } else if (currentInterval > gameState.lastInterval + 1000) {
          gameState.prodState = 'bad';
        } else {
          gameState.prodState = 'stable';
        }
      } else {
        gameState.prodState = 'stable';
      }
      gameState.lastInterval = currentInterval;
      gameState.lastKillClockTime = gameState.clockTime;
      const screenX = (target.x - gameState.cameraX) * gameState.zoomLevel + canvas.width/2;
      const screenY = (target.y - 80 - gameState.cameraY) * gameState.zoomLevel + canvas.height/2;
      gameState.angels.push(new Angel(screenX, screenY));
      gameState.targets.splice(hit, 1);
      // Aumenta o efeito de "câmera tremida" para dar mais impacto na eliminação
      gameState.cameraX += (Math.random() - 0.5) * 40;
      gameState.cameraY += (Math.random() - 0.5) * 40;
    }
  }

  function createExplosion(x, y) {
    // Only generate bone particles when a target is destroyed. No blood.
    // Cria mais partículas de ossos para um efeito visual mais marcante
    for (let i = 0; i < 40; i++) {
      gameState.particles.push(new Particle(x, y, 'bone'));
    }
  }

  function drawTree(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tronco
    ctx.fillStyle = '#5D4037';
    ctx.fillRect(-10, -80, 20, 80);
    // Folhas
    ctx.fillStyle = '#2E7D32';
    ctx.beginPath();
    ctx.arc(0, -100, 50, 0, Math.PI * 2);
    ctx.arc(-30, -80, 30, 0, Math.PI * 2);
    ctx.arc(30, -80, 30, 0, Math.PI * 2);
    ctx.fill();
    // Brilho
    ctx.fillStyle = '#4CAF50';
    ctx.beginPath();
    ctx.arc(-10, -110, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBush(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = '#388E3C';
    ctx.beginPath();
    ctx.arc(0, 0, 40, Math.PI, 0);
    ctx.arc(-30, 0, 25, Math.PI, 0);
    ctx.arc(30, 0, 25, Math.PI, 0);
    ctx.fill();
    ctx.restore();
  }

  function drawClock() {
    const w = clockCanvas.width;
    const h = clockCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const r = w / 2 - 5;
    clockCtx.clearRect(0, 0, w, h);
    let bgColor = '#e8dfc5';
    let borderColor = '#4a3b2a';
    if (gameState.prodState === 'good') {
      bgColor = '#ccffcc';
      borderColor = '#006600';
    } else if (gameState.prodState === 'stable') {
      bgColor = '#cceeff';
      borderColor = '#003366';
    } else if (gameState.prodState === 'bad') {
      const pulse = Math.sin(Date.now() * 0.01) > 0;
      bgColor = pulse ? '#ffcccc' : '#e8dfc5';
      borderColor = '#990000';
    }
    clockCtx.fillStyle = bgColor;
    clockCtx.beginPath();
    clockCtx.arc(cx, cy, r, 0, Math.PI * 2);
    clockCtx.fill();
    clockCtx.strokeStyle = borderColor;
    clockCtx.lineWidth = 4;
    clockCtx.stroke();
    clockCtx.fillStyle = 'black';
    clockCtx.font = 'bold 10px serif';
    clockCtx.textAlign = 'center';
    clockCtx.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) {
      const ang = (i * 30 - 90) * Math.PI / 180;
      clockCtx.fillText(romanize(i), cx + Math.cos(ang)*(r-12), cy + Math.sin(ang)*(r-12));
    }
    const totalSeconds = Math.floor(gameState.clockTime / 1000);
    const secs = totalSeconds % 60;
    const mins = Math.floor(totalSeconds / 60) % 60;
    const hours = Math.floor(totalSeconds / 3600) % 12;
    drawHand(clockCtx, cx, cy, (hours % 12 + mins/60) * 30, r * 0.5, 3, 'black');
    drawHand(clockCtx, cx, cy, (mins + secs/60) * 6, r * 0.7, 2, 'black');
    if (gameState.isClockRunning) {
      const smoothSec = (gameState.clockTime % 60000) / 1000;
      drawHand(clockCtx, cx, cy, smoothSec * 6, r * 0.8, 1, 'red');
    }
    clockCtx.font = '6px sans-serif';
    clockCtx.fillStyle = '#444';
    clockCtx.fillText('CENTRAL', cx, cy - 8);
  }

  function romanize(num) {
    const roman = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
    return roman[num-1];
  }

  function drawHand(ctx, cx, cy, deg, length, width, color) {
    const rad = (deg - 90) * Math.PI / 180;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(rad) * length, cy + Math.sin(rad) * length);
    ctx.stroke();
  }

  function gameLoop(timestamp) {
    const dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    if (gameState.isPlaying && gameState.isClockRunning) {
      gameState.clockTime += dt;
    }
    gameState.targets.forEach(t => t.update(dt));
    gameState.particles.forEach((p, index) => {
      p.update();
      if (p.life <= 0) gameState.particles.splice(index, 1);
    });
    const counterRect = angelCounterBox.getBoundingClientRect();
    const targetX = counterRect.left + counterRect.width / 2;
    const targetY = counterRect.top + counterRect.height / 2;
    gameState.angels.forEach((a, index) => {
      if (a.update(targetX, targetY)) gameState.angels.splice(index, 1);
    });
    if (gameState.isSniperMode) {
      const targetCamX = Math.max(0, Math.min(WORLD_WIDTH, (mousePos.x / canvas.width) * WORLD_WIDTH));
      const targetCamY = Math.max(0, Math.min(WORLD_HEIGHT, (mousePos.y / canvas.height) * WORLD_HEIGHT));
      gameState.cameraX += (targetCamX - gameState.cameraX) * 0.1;
      gameState.cameraY += (targetCamY - gameState.cameraY) * 0.1;
    }
    // Céu/gradiente
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#87CEEB');
    grad.addColorStop(1, '#E0F7FA');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width/2, canvas.height/2);
    ctx.scale(gameState.zoomLevel, gameState.zoomLevel);
    ctx.translate(-gameState.cameraX, -gameState.cameraY);
    // Chão
    ctx.fillStyle = '#555';
    ctx.fillRect(-500, STREET_Y_START, WORLD_WIDTH + 1000, WORLD_HEIGHT);
    // Calçada/fundo de grama
    ctx.fillStyle = '#388E3C';
    ctx.fillRect(-500, STREET_Y_START - 50, WORLD_WIDTH + 1000, 50);
    // Prédios
    gameState.buildings.forEach(b => {
      ctx.fillStyle = `hsl(${b.hue}, 20%, 30%)`;
      if (b.type === 1) ctx.fillStyle = `hsl(${b.hue}, 40%, 40%)`;
      ctx.fillRect(b.x, b.y - b.h, b.w, b.h);
      b.windows.forEach(w => {
        ctx.fillStyle = w.lit ? '#FFD700' : '#222';
        ctx.fillRect(b.x + w.x, b.y + w.y, 20, 30);
      });
      ctx.fillStyle = '#222';
      ctx.fillRect(b.x - 5, b.y - b.h - 10, b.w + 10, 10);
    });
    // Árvores de fundo
    gameState.trees.filter(t => t.layer === 0).forEach(t => drawTree(ctx, t.x, t.y, t.size));
    // Faixas de rua
    ctx.fillStyle = '#FFF';
    ctx.globalAlpha = 0.6;
    for (let i = -200; i < WORLD_WIDTH + 200; i += 150) {
      ctx.fillRect(i, (STREET_Y_START + STREET_Y_END)/2, 80, 15);
    }
    ctx.globalAlpha = 1.0;
    // Personagens
    gameState.targets.sort((a,b) => a.y - b.y);
    gameState.targets.forEach(t => t.draw(ctx, timestamp));
    // Partículas
    gameState.particles.forEach(p => p.draw(ctx));
    // Arbustos de frente
    gameState.trees.filter(t => t.layer === 1).forEach(t => drawBush(ctx, t.x, t.y, t.size));
    ctx.restore();
    // Anjos/objetivos
    gameState.angels.forEach(a => a.draw(ctx));
    // Mira do sniper
    if (gameState.isSniperMode) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, canvas.width, canvas.height);
      ctx.arc(mousePos.x, mousePos.y, 250, 0, Math.PI * 2, true);
      ctx.closePath();
      ctx.fillStyle = 'black';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(mousePos.x, mousePos.y, 250, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'black';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, mousePos.y);
      ctx.lineTo(canvas.width, mousePos.y);
      ctx.moveTo(mousePos.x, 0);
      ctx.lineTo(mousePos.x, canvas.height);
      ctx.stroke();
      ctx.fillStyle = 'red';
      ctx.beginPath();
      ctx.arc(mousePos.x, mousePos.y, 3, 0, Math.PI*2);
      ctx.fill();
      ctx.font = '12px "Black Ops One"';
      ctx.fillStyle = '#00ff00';
      ctx.fillText(`ZOOM: ${gameState.zoomLevel.toFixed(1)}x`, mousePos.x + 20, mousePos.y + 20);
    }
    drawClock();
    requestAnimationFrame(gameLoop);
  }

  // Exponha uma função global para adicionar novos alvos (usada pelo painel principal)
  window.sniperSpawnTarget = function(name, x, y) {
    gameState.targets.push(new Target(name, x, y));
  };

  // Inicializa o jogo imediatamente
  init();
})();