const canvas = document.querySelector('#gameCanvas');
const ctx = canvas.getContext('2d');

const ui = {
  playerHp: document.querySelector('#playerHp'),
  botHp: document.querySelector('#botHp'),
  combo: document.querySelector('#combo'),
  timer: document.querySelector('#timer'),
  start: document.querySelector('#startButton'),
  reset: document.querySelector('#resetButton'),
  select: document.querySelector('#fighterSelect'),
};

const keys = new Set();
const gravity = 0.72;
const floorY = 426;
const stage = { left: 88, right: 872, top: 92, bottom: floorY };

const fighters = {
  ronin: { name: 'Crimson Ronin', color: '#ff3d64', accent: '#ffd166', speed: 5.2, jump: 15.4, special: 'Arc Slash' },
  spark: { name: 'Neon Spark', color: '#54f4ff', accent: '#ff3df2', speed: 6.1, jump: 14.4, special: 'Pulse Cage' },
  tank: { name: 'Iron Vandal', color: '#b8f55f', accent: '#54f4ff', speed: 4.5, jump: 13.5, special: 'Meteor Break' },
};

let particles = [];
let projectiles = [];
let hitstop = 0;
let announcement = 'Select a bandit and press Start';
let lastTime = performance.now();
let running = false;
let matchTime = 90;
let combo = 0;
let comboClock = 0;

const makeFighter = (x, key, bot = false) => ({
  ...fighters[key],
  x,
  y: floorY - 74,
  vx: 0,
  vy: 0,
  w: 48,
  h: 74,
  hp: 100,
  energy: 54,
  facing: bot ? -1 : 1,
  onGround: true,
  cooldown: 0,
  hurt: 0,
  bot,
  action: 'idle',
});

let player = makeFighter(260, 'ronin');
let bot = makeFighter(700, 'spark', true);

function resetMatch() {
  player = makeFighter(260, ui.select.value);
  const botKeys = Object.keys(fighters).filter((key) => key !== ui.select.value);
  bot = makeFighter(700, botKeys[Math.floor(Math.random() * botKeys.length)], true);
  particles = [];
  projectiles = [];
  hitstop = 0;
  combo = 0;
  comboClock = 0;
  matchTime = 90;
  announcement = `${player.name} vs ${bot.name}`;
  running = true;
  updateUi();
}

function updateUi() {
  ui.playerHp.textContent = Math.max(0, Math.ceil(player.hp));
  ui.botHp.textContent = Math.max(0, Math.ceil(bot.hp));
  ui.combo.textContent = combo;
  ui.timer.textContent = Math.ceil(matchTime);
}

function spawnBurst(x, y, color, count = 14) {
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 9,
      vy: (Math.random() - 0.7) * 8,
      life: 32 + Math.random() * 18,
      color,
      size: 3 + Math.random() * 6,
    });
  }
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function strike(attacker, target, range, damage, knockback, label) {
  if (attacker.cooldown > 0 || attacker.hp <= 0) return;
  attacker.cooldown = label === 'special' ? 50 : 24;
  attacker.action = label;
  const hitbox = {
    x: attacker.facing > 0 ? attacker.x + attacker.w - 4 : attacker.x - range + 4,
    y: attacker.y + 14,
    w: range,
    h: 42,
  };
  if (rectsOverlap(hitbox, target)) {
    damageFighter(target, damage, attacker.facing * knockback, -5, attacker);
    if (!attacker.bot) {
      combo += 1;
      comboClock = 1.5;
    }
  } else {
    spawnBurst(hitbox.x + hitbox.w / 2, hitbox.y + 20, 'rgba(255,255,255,0.34)', 5);
  }
}

function fire(attacker, target) {
  if (attacker.cooldown > 0 || attacker.hp <= 0) return;
  attacker.cooldown = 34;
  attacker.action = 'shot';
  projectiles.push({
    x: attacker.x + attacker.w / 2,
    y: attacker.y + 28,
    vx: attacker.facing * 10,
    w: 20,
    h: 9,
    damage: 8,
    owner: attacker,
    target,
    color: attacker.accent,
  });
}

function special(attacker, target) {
  if (attacker.cooldown > 0 || attacker.energy < 35 || attacker.hp <= 0) return;
  attacker.energy -= 35;
  strike(attacker, target, 118, 18, 14, 'special');
  spawnBurst(attacker.x + attacker.w / 2, attacker.y + 36, attacker.accent, 24);
  announcement = attacker.bot ? `${attacker.special}!` : `${attacker.special}! Combo route opened`;
}

function damageFighter(target, damage, vx, vy, attacker) {
  target.hp -= damage;
  target.vx += vx;
  target.vy += vy;
  target.hurt = 18;
  hitstop = 5;
  attacker.energy = Math.min(100, attacker.energy + damage * 0.55);
  spawnBurst(target.x + target.w / 2, target.y + 34, attacker.color, 18);
  if (target.hp <= 0) {
    target.hp = 0;
    running = false;
    announcement = attacker.bot ? 'BOT wins. Hit reset for runback.' : 'YOU win. Perfect rooftop robbery.';
  }
  updateUi();
}

function handlePlayer() {
  if (player.hp <= 0) return;
  const left = keys.has('a') || keys.has('arrowleft');
  const right = keys.has('d') || keys.has('arrowright');
  player.vx = (right - left) * player.speed;
  if ((keys.has('w') || keys.has('arrowup')) && player.onGround) {
    player.vy = -player.jump;
    player.onGround = false;
  }
  if (keys.has(' ') && player.cooldown <= 0) {
    player.vx += player.facing * 13;
    player.cooldown = 18;
    player.action = 'dash';
    spawnBurst(player.x + player.w / 2, player.y + player.h, player.accent, 8);
  }
  if (keys.has('j')) strike(player, bot, 64, 10, 8, 'slash');
  if (keys.has('k')) fire(player, bot);
  if (keys.has('l')) special(player, bot);
}

function handleBot(dt) {
  if (bot.hp <= 0 || player.hp <= 0) return;
  const distance = player.x - bot.x;
  bot.facing = distance >= 0 ? 1 : -1;
  const desiredRange = Math.abs(distance) > 110 ? Math.sign(distance) : -Math.sign(distance || 1);
  bot.vx = desiredRange * bot.speed * 0.72;
  if (Math.random() < 0.008 && bot.onGround) {
    bot.vy = -bot.jump * 0.9;
    bot.onGround = false;
  }
  if (Math.abs(distance) < 78 && bot.cooldown <= 0) strike(bot, player, 58, 8, 7, 'slash');
  if (Math.abs(distance) > 180 && Math.random() < 0.018) fire(bot, player);
  if (bot.energy > 50 && Math.abs(distance) < 132 && Math.random() < 0.028) special(bot, player);
  bot.energy = Math.min(100, bot.energy + dt * 5);
}

function integrate(fighter) {
  fighter.cooldown = Math.max(0, fighter.cooldown - 1);
  fighter.hurt = Math.max(0, fighter.hurt - 1);
  fighter.vy += gravity;
  fighter.x += fighter.vx;
  fighter.y += fighter.vy;
  fighter.vx *= fighter.onGround ? 0.78 : 0.94;
  if (fighter.y + fighter.h >= floorY) {
    fighter.y = floorY - fighter.h;
    fighter.vy = 0;
    fighter.onGround = true;
  }
  if (fighter.x < stage.left - 28 || fighter.x + fighter.w > stage.right + 28) {
    fighter.hp = Math.max(0, fighter.hp - 0.22);
    fighter.vx += fighter.x < canvas.width / 2 ? 0.8 : -0.8;
  }
  fighter.x = Math.max(20, Math.min(canvas.width - fighter.w - 20, fighter.x));
  if (fighter.cooldown === 0 && fighter.hurt === 0) fighter.action = Math.abs(fighter.vx) > 0.8 ? 'run' : 'idle';
}

function updateProjectiles() {
  projectiles.forEach((shot) => {
    shot.x += shot.vx;
    if (rectsOverlap(shot, shot.target)) {
      damageFighter(shot.target, shot.damage, Math.sign(shot.vx) * 7, -3, shot.owner);
      shot.dead = true;
      if (!shot.owner.bot) {
        combo += 1;
        comboClock = 1.5;
      }
    }
    if (shot.x < 0 || shot.x > canvas.width) shot.dead = true;
  });
  projectiles = projectiles.filter((shot) => !shot.dead);
}

function updateParticles() {
  particles.forEach((p) => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.24;
    p.life -= 1;
  });
  particles = particles.filter((p) => p.life > 0);
}

function update(dt) {
  if (hitstop > 0) {
    hitstop -= 1;
    return;
  }
  if (running) {
    matchTime = Math.max(0, matchTime - dt);
    if (matchTime === 0) {
      running = false;
      announcement = player.hp === bot.hp ? 'Draw game.' : player.hp > bot.hp ? 'YOU win by decision.' : 'BOT wins by decision.';
    }
    handlePlayer();
    handleBot(dt);
  }
  player.facing = player.x <= bot.x ? 1 : -1;
  integrate(player);
  integrate(bot);
  updateProjectiles();
  updateParticles();
  if (comboClock > 0) comboClock -= dt;
  if (comboClock <= 0) combo = 0;
  player.energy = Math.min(100, player.energy + dt * 8);
  updateUi();
}

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#15102c');
  gradient.addColorStop(0.55, '#241141');
  gradient.addColorStop(1, '#080711');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = 'rgba(84,244,255,0.18)';
  ctx.lineWidth = 1;
  for (let x = -120; x < canvas.width + 180; x += 70) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 220, canvas.height);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  for (let i = 0; i < 9; i += 1) {
    const w = 46 + i * 13;
    const h = 140 + (i % 4) * 42;
    ctx.fillRect(48 + i * 106, floorY - h, w, h);
  }

  ctx.fillStyle = '#201b2f';
  ctx.fillRect(stage.left, floorY, stage.right - stage.left, 34);
  ctx.fillStyle = '#54f4ff';
  ctx.fillRect(stage.left, floorY, stage.right - stage.left, 4);
  ctx.fillStyle = 'rgba(255,61,242,0.65)';
  ctx.fillRect(stage.left + 72, floorY + 18, 170, 5);
  ctx.fillRect(stage.right - 260, floorY + 18, 180, 5);
}

function drawFighter(f) {
  ctx.save();
  ctx.translate(f.x + f.w / 2, f.y + f.h / 2);
  if (f.hurt > 0) ctx.translate((Math.random() - 0.5) * 8, 0);
  ctx.scale(f.facing, 1);

  ctx.fillStyle = 'rgba(0,0,0,0.36)';
  ctx.beginPath();
  ctx.ellipse(0, f.h / 2 + 4, 34, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = f.color;
  ctx.fillRect(-18, -18, 36, 42);
  ctx.fillStyle = f.accent;
  ctx.fillRect(8, -10, 8, 30);
  ctx.fillStyle = '#11121a';
  ctx.fillRect(-15, -48, 30, 28);
  ctx.fillStyle = f.hurt > 0 ? '#fff' : f.accent;
  ctx.fillRect(2, -38, 9, 5);
  ctx.strokeStyle = f.accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(14, -4);
  ctx.lineTo(34, f.action === 'slash' || f.action === 'special' ? -24 : 4);
  ctx.stroke();
  ctx.strokeStyle = f.color;
  ctx.beginPath();
  ctx.moveTo(-9, 22);
  ctx.lineTo(-16, 42);
  ctx.moveTo(10, 22);
  ctx.lineTo(17, 42);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(f.x - 8, f.y - 24, f.w + 16, 7);
  ctx.fillStyle = f.bot ? '#ff3d64' : '#54f4ff';
  ctx.fillRect(f.x - 8, f.y - 24, (f.w + 16) * (f.hp / 100), 7);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(f.x - 8, f.y - 14, (f.w + 16) * (f.energy / 100), 4);
}

function draw() {
  drawBackground();
  projectiles.forEach((shot) => {
    ctx.fillStyle = shot.color;
    ctx.shadowColor = shot.color;
    ctx.shadowBlur = 16;
    ctx.fillRect(shot.x, shot.y, shot.w, shot.h);
    ctx.shadowBlur = 0;
  });
  drawFighter(player);
  drawFighter(bot);
  particles.forEach((p) => {
    ctx.globalAlpha = Math.max(0, p.life / 45);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
  });
  ctx.globalAlpha = 1;

  ctx.fillStyle = 'rgba(0,0,0,0.46)';
  ctx.fillRect(24, 22, canvas.width - 48, 54);
  ctx.fillStyle = '#f8f7ff';
  ctx.font = '800 24px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(announcement, canvas.width / 2, 57);
  ctx.textAlign = 'left';
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (event) => {
  keys.add(event.key.toLowerCase());
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(event.key.toLowerCase())) event.preventDefault();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
ui.start.addEventListener('click', resetMatch);
ui.reset.addEventListener('click', resetMatch);
ui.select.addEventListener('change', () => {
  if (!running) {
    player = makeFighter(260, ui.select.value);
    announcement = `${fighters[ui.select.value].name} ready`;
  }
});

updateUi();
requestAnimationFrame(loop);
