// ============================================================
// main.js — 入口、游戏循环、Canvas渲染
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let game = null;
let lastTime = 0;
let running = false;

// --- 初始化 ---
function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    Input.init(canvas);

    HUD.init();
    HUD.onStart = onStart;
    HUD.onRestart = onRestart;
    HUD.showStartScreen();

    // 初始渲染一帧背景
    renderFrame(0);

    // 全局按键（不受游戏状态影响）
    window.addEventListener('keydown', e => {
        if (e.code === 'Escape' && game && !game.gameOver) {
            game.paused = !game.paused;
            HUD.setPaused(game.paused);
        }
        if (e.code === 'KeyR' && game) {
            onStart();
        }
    });
}

function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    GameCamera.w = canvas.width;
    GameCamera.h = canvas.height;
}

function onStart() {
    game = new Game();
    game.start('ranger');  // 玩家固定为猎手，铁壁为AI
    HUD.showGameHUD();
    if (!running) {
        running = true;
        lastTime = performance.now();
        requestAnimationFrame(gameLoop);
    }
}

function onRestart() {
    game = null;
    HUD.showStartScreen();
}

// --- 游戏循环 ---
function gameLoop(timestamp) {
    if (!running) return;
    if (!game) {
        requestAnimationFrame(gameLoop);
        return;
    }

    let dt = (timestamp - lastTime) / 1000;
    if (dt <= 0) dt = 0.016;
    if (dt > 0.1) dt = 0.1;
    lastTime = timestamp;

    // 暂停时也更新摄像机（保证恢复后不跳变）和HUD，但不更新游戏逻辑
    if (!game.paused) {
        game.update(dt);
    }
    updateCamera(dt);
    HUD.update(game);
    renderFrame(dt);

    Input.endFrame();
    requestAnimationFrame(gameLoop);
}

function updateCamera(dt) {
    if (!game || !game.player) return;
    const target = game.getCameraTarget();

    // 平滑跟随，摄像机中心对准玩家
    const targetX = target.x - GameCamera.w / 2;
    const targetY = target.y - GameCamera.h / 2;

    GameCamera.x = lerp(GameCamera.x, targetX, 0.1);
    GameCamera.y = lerp(GameCamera.y, targetY, 0.1);

    // 限制在地图边界
    GameCamera.x = clamp(GameCamera.x, -100, MAP_W - GameCamera.w + 100);
    GameCamera.y = clamp(GameCamera.y, -100, MAP_H - GameCamera.h + 100);
}

// --- 渲染 ---
function renderFrame(dt) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 背景
    drawBackground();

    if (!game) return;

    ctx.save();
    ctx.translate(-GameCamera.x, -GameCamera.y);

    // 地面网格
    drawGrid();

    // 墙壁
    drawWalls();

    // 弹道
    drawProjectiles();

    // 敌人
    for (const enemy of game.enemies) {
        if (enemy.alive) drawEnemy(enemy);
    }

    // 特效
    drawEffects();

    // 治疗力场
    drawHealingZones();

    // 同伴
    if (game.companion.alive) drawPlayer(game.companion, false);

    // 玩家
    if (game.player.alive) drawPlayer(game.player, true);

    // 近战攻击范围（短暂显示）
    drawMeleeAttacks();

    ctx.restore();

    // 准星（屏幕中心偏鼠标方向）
    drawCrosshair();
}

function drawBackground() {
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawGrid() {
    const camX = GameCamera.x, camY = GameCamera.y;
    const camW = GameCamera.w, camH = GameCamera.h;
    const gridSize = 80;

    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;

    const startX = Math.floor(camX / gridSize) * gridSize;
    const startY = Math.floor(camY / gridSize) * gridSize;

    for (let x = startX; x < camX + camW + gridSize; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, camY);
        ctx.lineTo(x, camY + camH + gridSize);
        ctx.stroke();
    }
    for (let y = startY; y < camY + camH + gridSize; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(camX, y);
        ctx.lineTo(camX + camW + gridSize, y);
        ctx.stroke();
    }

    // 地图边界高亮
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, MAP_W, MAP_H);
}

function drawWalls() {
    ctx.fillStyle = '#3a3a5c';
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2;

    for (const wall of game.walls) {
        ctx.fillRect(wall.left, wall.top, wall.w, wall.h);
        ctx.strokeRect(wall.left, wall.top, wall.w, wall.h);
    }
}

function drawPlayer(player, isPlayer) {
    ctx.save();
    ctx.translate(player.pos.x, player.pos.y);

    // 受伤闪白
    const isFlashing = player.flashTimer > 0;

    // 身体
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fillStyle = isFlashing ? '#fff' : player.def.color;
    ctx.fill();
    ctx.strokeStyle = isPlayer ? '#fff' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = isPlayer ? 2.5 : 1.5;
    ctx.stroke();

    // 面朝方向指示器
    ctx.beginPath();
    ctx.moveTo(0, 0);
    const tipX = Math.cos(player.aimAngle) * (player.radius + 8);
    const tipY = Math.sin(player.aimAngle) * (player.radius + 8);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = player.def.colorLight;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 护盾效果（加大扇形范围）
    if (player.shieldActive) {
        const shieldRadius = player.radius + 16;
        const shieldHalfArc = Math.PI * 0.42; // ~75°
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, shieldRadius, player.shieldAngle - shieldHalfArc, player.shieldAngle + shieldHalfArc);
        ctx.closePath();
        ctx.fillStyle = 'rgba(100,180,255,0.25)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,210,255,0.7)';
        ctx.lineWidth = 3;
        ctx.stroke();
    }

    // 冲锋效果
    if (player.chargeActive) {
        ctx.beginPath();
        ctx.arc(0, 0, player.radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    // HP条（头顶）
    const barW = player.radius * 2.5;
    const barH = 5;
    const barY = -player.radius - 10;
    ctx.fillStyle = '#333';
    ctx.fillRect(-barW / 2, barY, barW, barH);
    const hpRatio = player.hp / player.maxHp;
    ctx.fillStyle = hpRatio < 0.35 ? '#e44' : hpRatio < 0.6 ? '#ea0' : '#4c4';
    ctx.fillRect(-barW / 2, barY, barW * hpRatio, barH);

    // 标签
    ctx.fillStyle = '#fff';
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isPlayer ? '你' : 'AI', 0, barY - 3);

    ctx.restore();
}

function drawEnemy(enemy) {
    ctx.save();
    ctx.translate(enemy.pos.x, enemy.pos.y);

    const isFlashing = enemy.flashTimer > 0;

    // 根据类型不同形状
    if (enemy.enemyType === 'melee') {
        // 近战：菱形
        ctx.beginPath();
        const r = enemy.radius;
        ctx.moveTo(0, -r);
        ctx.lineTo(r, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r, 0);
        ctx.closePath();
        ctx.fillStyle = isFlashing ? '#fff' : enemy.def.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    } else {
        // 远程：三角形（指向方向）
        ctx.beginPath();
        const r = enemy.radius;
        const a = enemy.aimAngle;
        ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        ctx.lineTo(Math.cos(a + 2.4) * r, Math.sin(a + 2.4) * r);
        ctx.lineTo(Math.cos(a - 2.4) * r, Math.sin(a - 2.4) * r);
        ctx.closePath();
        ctx.fillStyle = isFlashing ? '#fff' : enemy.def.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    // HP条（头顶，仅受伤时显示）
    if (enemy.hp < enemy.maxHp) {
        const barW = enemy.radius * 2;
        const barH = 3;
        const barY = -enemy.radius - 7;
        ctx.fillStyle = '#333';
        ctx.fillRect(-barW / 2, barY, barW, barH);
        ctx.fillStyle = '#e44';
        ctx.fillRect(-barW / 2, barY, barW * (enemy.hp / enemy.maxHp), barH);
    }

    ctx.restore();
}

function drawProjectiles() {
    for (const p of game.projectiles) {
        if (!p.alive) continue;

        // 拖尾
        if (p.trail.length > 1) {
            ctx.beginPath();
            ctx.moveTo(p.trail[0].x, p.trail[0].y);
            for (let i = 1; i < p.trail.length; i++) {
                ctx.lineTo(p.trail[i].x, p.trail[i].y);
            }
            ctx.lineTo(p.pos.x, p.pos.y);
            ctx.strokeStyle = p.color.replace(')', ',0.5)').replace('rgb', 'rgba');
            if (p.color.startsWith('#')) {
                ctx.strokeStyle = p.color + '88';
            }
            ctx.lineWidth = p.radius * 1.5;
            ctx.stroke();
        }

        // 弹道本体
        ctx.beginPath();
        ctx.arc(p.pos.x, p.pos.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();

        // AOE弹道额外光晕
        if (p.aoeRadius > 0) {
            ctx.beginPath();
            ctx.arc(p.pos.x, p.pos.y, p.radius + 3, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255,150,50,0.3)';
            ctx.fill();
        }
    }
}

function drawEffects() {
    for (const eff of game.effects) {
        const alpha = eff.timer / eff.maxTimer;
        const radius = eff.radius * (1 + (1 - alpha) * 0.5); // 扩大

        ctx.beginPath();
        ctx.arc(eff.pos.x, eff.pos.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = eff.color.replace(')', `,${alpha * 0.5})`);
        if (eff.color.startsWith('#')) {
            const hex = eff.color;
            const r = parseInt(hex.slice(1,3), 16);
            const g = parseInt(hex.slice(3,5), 16);
            const b = parseInt(hex.slice(5,7), 16);
            ctx.fillStyle = `rgba(${r},${g},${b},${alpha * 0.5})`;
        }
        ctx.fill();
        ctx.strokeStyle = ctx.fillStyle.replace('0.5', '0.8');
        ctx.lineWidth = 1;
        ctx.stroke();
    }
}

function drawMeleeAttacks() {
    for (const atk of game.meleeAttacks) {
        ctx.save();
        ctx.translate(atk.pos.x, atk.pos.y);
        ctx.rotate(atk.angle);

        // 外层大弧 — 挥击轨迹
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, atk.range, -atk.arc / 2, atk.arc / 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // 内层冲击弧
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, atk.range * 0.55, -atk.arc / 2, atk.arc / 2);
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,255,200,0.2)';
        ctx.fill();

        // 锤头 — 在弧线末端画一个大圆点
        const tipX = Math.cos(0) * atk.range;
        const tipY = Math.sin(0) * atk.range;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 10, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,200,210,0.7)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 左侧锤头
        const lx = Math.cos(-atk.arc / 2) * atk.range;
        const ly = Math.sin(-atk.arc / 2) * atk.range;
        ctx.beginPath();
        ctx.arc(lx, ly, 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,200,210,0.5)';
        ctx.fill();

        // 右侧锤头
        const rx = Math.cos(atk.arc / 2) * atk.range;
        const ry = Math.sin(atk.arc / 2) * atk.range;
        ctx.beginPath();
        ctx.arc(rx, ry, 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(200,200,210,0.5)';
        ctx.fill();

        ctx.restore();
    }
}

function drawHealingZones() {
    for (const zone of game.healingZones) {
        const alpha = Math.min(zone.duration / 3, 0.7);
        const pulse = 1 + Math.sin(performance.now() * 0.005) * 0.06;

        // 外光晕
        ctx.beginPath();
        ctx.arc(zone.pos.x, zone.pos.y, zone.radius * pulse, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(80,220,120,${alpha * 0.15})`;
        ctx.fill();

        // 边界圈
        ctx.beginPath();
        ctx.arc(zone.pos.x, zone.pos.y, zone.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(80,220,120,${alpha * 0.6})`;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        // 中心十字
        const cx = zone.pos.x, cy = zone.pos.y;
        const crossLen = 16;
        ctx.strokeStyle = `rgba(180,255,200,${alpha * 0.7})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy - crossLen);
        ctx.lineTo(cx, cy + crossLen);
        ctx.moveTo(cx - crossLen, cy);
        ctx.lineTo(cx + crossLen, cy);
        ctx.stroke();
    }
}

function drawCrosshair() {
    const mx = Input.mouseX, my = Input.mouseY;
    const size = 12;
    const gap = 4;

    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;

    // 上
    ctx.beginPath();
    ctx.moveTo(mx, my - gap);
    ctx.lineTo(mx, my - size);
    ctx.stroke();
    // 下
    ctx.beginPath();
    ctx.moveTo(mx, my + gap);
    ctx.lineTo(mx, my + size);
    ctx.stroke();
    // 左
    ctx.beginPath();
    ctx.moveTo(mx - gap, my);
    ctx.lineTo(mx - size, my);
    ctx.stroke();
    // 右
    ctx.beginPath();
    ctx.moveTo(mx + gap, my);
    ctx.lineTo(mx + size, my);
    ctx.stroke();

    // 中点
    ctx.beginPath();
    ctx.arc(mx, my, 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,100,100,0.8)';
    ctx.fill();
}

// --- 启动 ---
init();
