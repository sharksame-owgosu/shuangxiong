// ============================================================
// game.js — 游戏核心状态管理、波次、AI
// ============================================================

const MAP_W = 2000, MAP_H = 2000;

// 障碍物布局
function buildWalls() {
    const walls = [];
    // 边界
    walls.push(new Wall(MAP_W / 2, 10, MAP_W, 20));
    walls.push(new Wall(MAP_W / 2, MAP_H - 10, MAP_W, 20));
    walls.push(new Wall(10, MAP_H / 2, 20, MAP_H));
    walls.push(new Wall(MAP_W - 10, MAP_H / 2, 20, MAP_H));
    // 内部障碍
    walls.push(new Wall(500, 500, 120, 40));
    walls.push(new Wall(1500, 500, 120, 40));
    walls.push(new Wall(500, 1500, 120, 40));
    walls.push(new Wall(1500, 1500, 120, 40));
    walls.push(new Wall(1000, 1000, 200, 40));
    walls.push(new Wall(700, 800, 40, 160));
    walls.push(new Wall(1300, 1200, 40, 160));
    return walls;
}

class Game {
    constructor() {
        this.walls = buildWalls();
        this.player = null;
        this.companion = null;
        this.enemies = [];
        this.projectiles = [];
        this.effects = [];       // 视觉特效
        this.healingZones = [];  // 治疗力场
        this.wave = 0;
        this.enemiesRemaining = 0;
        this.waveDelay = 0;     // 波次间倒计时
        this.gameOver = false;
        this.paused = false;
        this.playerHeroType = null;
        this.meleeAttacks = []; // 待处理的近战攻击（带timer用于渲染）

        // 波次公告
        this.waveAnnounceTimer = 0;
        this.waveAnnounceText = '';
    }

    start(heroType) {
        this.playerHeroType = heroType;
        const companionType = heroType === 'tank' ? 'ranger' : 'tank';

        // 两个英雄出生在相邻位置
        this.player = new Player(900, 1000, heroType, true);
        this.companion = new Player(1060, 1000, companionType, false);

        this.enemies = [];
        this.projectiles = [];
        this.effects = [];
        this.healingZones = [];
        this.wave = 0;
        this.gameOver = false;
        this.paused = false;

        this.startNextWave();
    }

    startNextWave() {
        this.wave++;
        const count = 2 + Math.floor(this.wave * 1.5);
        this.enemiesRemaining = count;
        this.waveDelay = 0;

        // 公告
        this.waveAnnounceText = `波次 ${this.wave}`;
        this.waveAnnounceTimer = 2.0;

        // 生成敌人
        for (let i = 0; i < count; i++) {
            this.spawnEnemy();
        }
    }

    spawnEnemy() {
        // 从地图边缘生成
        const edge = randInt(0, 3);
        let x, y;
        const margin = 50;
        switch (edge) {
            case 0: x = randRange(margin, MAP_W - margin); y = margin; break;       // 上
            case 1: x = randRange(margin, MAP_W - margin); y = MAP_H - margin; break; // 下
            case 2: x = margin; y = randRange(margin, MAP_H - margin); break;         // 左
            case 3: x = MAP_W - margin; y = randRange(margin, MAP_H - margin); break; // 右
        }

        // 越往后的波次远程兵比例越高
        const rangedChance = 0.3 + Math.min(0.4, this.wave * 0.05);
        const type = Math.random() < rangedChance ? 'ranged' : 'melee';

        const enemy = new Enemy(x, y, type);
        this.enemies.push(enemy);
    }

    update(dt) {
        if (this.gameOver || this.paused) return;

        // 限制delta避免跳帧导致的问题
        const clampedDt = Math.min(dt, 0.05);

        // 波次公告
        if (this.waveAnnounceTimer > 0) {
            this.waveAnnounceTimer -= clampedDt;
        }

        // --- 玩家输入处理 ---
        if (this.player.alive) {
            this.handlePlayerInput(clampedDt);
        }

        // --- AI同伴 ---
        if (this.companion.alive) {
            this.updateCompanionAI(clampedDt);
        }

        // --- 更新所有实体 ---
        this.player.update(clampedDt);
        this.companion.update(clampedDt);

        for (const enemy of this.enemies) {
            if (enemy.alive) {
                this.updateEnemyAI(enemy, clampedDt);
                enemy.update(clampedDt);
            }
        }

        // --- 更新弹道 ---
        for (const p of this.projectiles) {
            if (p.alive) p.update(clampedDt);
        }

        // --- 碰撞：实体 vs 墙壁 ---
        this.resolveWallCollisions(this.player);
        this.resolveWallCollisions(this.companion);
        for (const e of this.enemies) {
            if (e.alive) this.resolveWallCollisions(e);
        }

        // --- 碰撞：实体间互相推开 ---
        const allEntities = [this.player, this.companion, ...this.enemies.filter(e => e.alive)];
        this.resolveEntityCollisions(allEntities);

        // --- 弹道碰撞 ---
        this.resolveProjectileCollisions();

        // --- 近战攻击判定 ---
        this.resolveMeleeAttacks();
        // 更新近战攻击视觉计时器
        for (const atk of this.meleeAttacks) {
            if (atk.visualTimer > 0) atk.visualTimer -= clampedDt;
        }
        this.meleeAttacks = this.meleeAttacks.filter(a => a.visualTimer > 0 || !a.resolved);

        // --- 治疗力场更新 ---
        for (const zone of this.healingZones) {
            zone.duration -= clampedDt;
            // 治疗范围内友方
            for (const target of [this.player, this.companion]) {
                if (target.alive && target.pos.distanceTo(zone.pos) < zone.radius) {
                    target.heal(zone.healPerSec * clampedDt);
                }
            }
        }
        this.healingZones = this.healingZones.filter(z => z.duration > 0);

        // --- 清理 ---
        this.enemies = this.enemies.filter(e => e.alive || e.flashTimer > 0);
        // 保持死亡敌人一小段时间用于死亡动画，然后清理
        this.enemies = this.enemies.filter(e => e.alive);
        this.projectiles = this.projectiles.filter(p => p.alive);
        this.effects = this.effects.filter(e => e.timer > 0);
        for (const eff of this.effects) eff.timer -= clampedDt;

        // --- 波次检查 ---
        if (this.enemies.length === 0 && this.enemiesRemaining <= 0) {
            this.waveDelay += clampedDt;
            if (this.waveDelay >= 3.0) {
                this.startNextWave();
            }
        }

        // --- 游戏结束检查 ---
        if (!this.player.alive) {
            this.gameOver = true;
            this.waveAnnounceTimer = 0;
        }
    }

    handlePlayerInput(dt) {
        const p = this.player;

        // 移动
        const moveDir = Input.getMoveDir();
        p.vel.copy(moveDir);

        // 瞄准
        const worldMouse = Input.getWorldPos(GameCamera);
        const aimDir = Vec2.sub(worldMouse, p.pos);
        if (aimDir.lengthSq() > 0) {
            p.aimAngle = aimDir.angle();
        }

        // 护盾持续跟随鼠标
        if (p.shieldActive) {
            p.shieldAngle = p.aimAngle;
        }

        // 左键普攻
        if (Input.mouseDown) {
            const result = p.useAttack(p.aimAngle);
            if (result) {
                if (result.type === 'melee') {
                    result.visualTimer = 0.1;
                    this.meleeAttacks.push(result);
                    this.addEffect(p.pos.clone(), 0.2, '#fff', p.def.attackRange);
                } else if (result.type === 'projectile') {
                    this.projectiles.push(
                        new Projectile(result.pos.x, result.pos.y, result.angle, result.speed, result.damage, result.owner, result.radius, result.color, false)
                    );
                }
            }
        }

        // 右键技能1
        if (Input.rightDown) {
            const result = p.useAbility1(p.aimAngle);
            if (result) {
                if (result.type === 'shield') {
                    // 护盾在Player状态里
                    this.addEffect(p.pos.clone(), 0.3, '#88ccff', 60);
                } else if (result.type === 'rocket') {
                    this.projectiles.push(
                        new Projectile(result.pos.x, result.pos.y, result.angle, result.speed, result.damage, result.owner, result.radius, result.color, false, result.aoeRadius)
                    );
                }
            }
        }

        // Shift技能2
        if (Input.justPressed('ShiftLeft') || Input.justPressed('ShiftRight')) {
            const result = p.useAbility2(p.aimAngle);
            if (result) {
                if (result.type === 'charge_start') {
                    this.addEffect(p.pos.clone(), 0.15, '#ffcc00', 40);
                } else if (result.type === 'healing_zone') {
                    this.healingZones.push(result);
                }
            }
        }
    }

    updateCompanionAI(dt) {
        const c = this.companion;
        const p = this.player;

        // 找到最近的敌人
        const nearest = this.findNearestEnemy(c.pos);
        const nearestToPlayer = this.findNearestEnemy(p.pos);

        if (c.heroType === 'tank') {
            // 铁壁AI: 在玩家和敌人之间移动，主动近战
            if (nearest) {
                const dist = c.pos.distanceTo(nearest.pos);
                if (dist > c.def.attackRange) {
                    // 向敌人移动，但保持在玩家前方
                    const dirToEnemy = Vec2.sub(nearest.pos, c.pos).normalize();
                    c.vel.copy(dirToEnemy);
                } else {
                    c.vel.set(0, 0);
                    // 近战攻击
                    if (c.canAttack()) {
                        const angle = Vec2.sub(nearest.pos, c.pos).angle();
                        c.aimAngle = angle;
                        const result = c.useAttack(angle);
                        if (result && result.type === 'melee') {
                            result.visualTimer = 0.1;
                            this.meleeAttacks.push(result);
                        }
                    }
                }
                // 护盾：敌人接近玩家时开盾
                if (c.canAbility1() && nearestToPlayer && nearestToPlayer.pos.distanceTo(p.pos) < 250) {
                    const shieldAngle = Vec2.sub(nearestToPlayer.pos, c.pos).angle();
                    c.useAbility1(shieldAngle);
                }
                // 护盾持续期间跟踪最近的敌人
                if (c.shieldActive && nearest) {
                    c.shieldAngle = Vec2.sub(nearest.pos, c.pos).angle();
                }
                // 冲锋：敌人聚集时
                if (c.canAbility2() && dist > 100 && dist < 300) {
                    const chargeAngle = Vec2.sub(nearest.pos, c.pos).angle();
                    c.useAbility2(chargeAngle);
                }
            } else {
                // 跟随玩家
                this.followPlayer(c, p, 100);
            }
        } else {
            // 猎手AI: 保持在玩家后方，远程输出
            if (nearest) {
                const dist = c.pos.distanceTo(nearest.pos);
                const idealDist = 200;

                if (dist > idealDist + 50) {
                    const dir = Vec2.sub(nearest.pos, c.pos).normalize();
                    c.vel.copy(dir);
                } else if (dist < idealDist - 50) {
                    // 后退
                    const dir = Vec2.sub(c.pos, nearest.pos).normalize();
                    c.vel.copy(dir);
                } else {
                    // 在理想距离，横向移动
                    const perp = new Vec2(-Vec2.sub(nearest.pos, c.pos).y, Vec2.sub(nearest.pos, c.pos).x).normalize();
                    c.vel.copy(perp);
                }

                // 攻击
                const aimAngle = Vec2.sub(nearest.pos, c.pos).angle();
                c.aimAngle = aimAngle;
                if (c.canAttack()) {
                    const result = c.useAttack(aimAngle);
                    if (result && result.type === 'projectile') {
                        this.projectiles.push(
                            new Projectile(result.pos.x, result.pos.y, result.angle, result.speed, result.damage, result.owner, result.radius, result.color, false)
                        );
                    }
                }

                // 飞弹：3个以上敌人聚集时使用
                if (c.canAbility1()) {
                    const nearbyEnemies = this.enemies.filter(e =>
                        e.alive && e.pos.distanceTo(nearest.pos) < 100
                    );
                    if (nearbyEnemies.length >= 2 || (nearest.def && nearest.enemyType === 'melee' && dist < 150)) {
                        const result = c.useAbility1(aimAngle);
                        if (result && result.type === 'rocket') {
                            this.projectiles.push(
                                new Projectile(result.pos.x, result.pos.y, result.angle, result.speed, result.damage, result.owner, result.radius, result.color, false, result.aoeRadius)
                            );
                        }
                    }
                }

                // 治疗力场：自身或玩家血量低于60%时放置
                if (c.canAbility2()) {
                    const hpNeed = (c.hp / c.maxHp < 0.6) || (p.alive && p.hp / p.maxHp < 0.6);
                    const nearbyDanger = this.enemies.filter(e =>
                        e.alive && e.pos.distanceTo(c.pos) < 200
                    ).length >= 2;
                    if (hpNeed || nearbyDanger) {
                        const result = c.useAbility2(0);
                        if (result && result.type === 'healing_zone') {
                            this.healingZones.push(result);
                        }
                    }
                }
            } else {
                this.followPlayer(c, p, 120);
            }
        }

        // AI瞄准始终朝向最近的敌人或移动方向
        if (!nearest && c.vel.lengthSq() > 0.01) {
            c.aimAngle = c.vel.angle();
        }
    }

    followPlayer(entity, player, offset) {
        const dir = Vec2.sub(player.pos, entity.pos);
        const dist = dir.length();
        if (dist > offset + 30) {
            entity.vel.copy(dir.normalize());
        } else if (dist < offset - 30) {
            entity.vel.copy(dir.normalize().scale(-1));
        } else {
            entity.vel.set(0, 0);
        }
    }

    updateEnemyAI(enemy, dt) {
        // 选择目标：优先玩家 > AI同伴
        const target = this.player.alive ? this.player : this.companion;
        const altTarget = this.player.alive ? this.companion : this.player;

        const dist = enemy.pos.distanceTo(target.pos);

        if (enemy.enemyType === 'melee') {
            // 近战兵：直冲目标
            const dir = Vec2.sub(target.pos, enemy.pos).normalize();
            enemy.vel.copy(dir);

            if (dist < enemy.def.attackRange && enemy.canAttack()) {
                const angle = Vec2.sub(target.pos, enemy.pos).angle();
                const result = enemy.doAttack(angle);
                if (result && result.type === 'melee') {
                    result.visualTimer = 0.1;
                    this.meleeAttacks.push(result);
                }
            }
        } else {
            // 远程兵：保持距离
            const idealDist = enemy.def.preferredDist || 200;
            if (dist > idealDist + 30) {
                const dir = Vec2.sub(target.pos, enemy.pos).normalize();
                enemy.vel.copy(dir);
            } else if (dist < idealDist - 30) {
                const dir = Vec2.sub(enemy.pos, target.pos).normalize();
                enemy.vel.copy(dir);
            } else {
                enemy.vel.set(0, 0);
            }

            if (dist < enemy.def.attackRange && enemy.canAttack()) {
                const angle = Vec2.sub(target.pos, enemy.pos).angle();
                const result = enemy.doAttack(angle);
                if (result && result.type === 'projectile') {
                    this.projectiles.push(
                        new Projectile(result.pos.x, result.pos.y, result.angle, result.speed, result.damage, result.owner, result.radius, result.color, true)
                    );
                }
            }
        }

        enemy.aimAngle = Vec2.sub(target.pos, enemy.pos).angle();
    }

    findNearestEnemy(pos) {
        let nearest = null, nearestDist = Infinity;
        for (const e of this.enemies) {
            if (!e.alive) continue;
            const d = pos.distanceTo(e.pos);
            if (d < nearestDist) { nearestDist = d; nearest = e; }
        }
        return nearest;
    }

    resolveWallCollisions(entity) {
        if (!entity.alive) return;
        for (const wall of this.walls) {
            if (circleRect(entity.pos, entity.radius, wall.pos, wall.halfW, wall.halfH)) {
                // 推出墙壁
                const cx = entity.pos.x, cy = entity.pos.y;
                const rx = wall.pos.x, ry = wall.pos.y;
                const hw = wall.halfW, hh = wall.halfH;

                const closestX = clamp(cx, rx - hw, rx + hw);
                const closestY = clamp(cy, ry - hh, ry + hh);

                const dx = cx - closestX, dy = cy - closestY;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < entity.radius && dist > 0.001) {
                    const overlap = entity.radius - dist;
                    entity.pos.x += (dx / dist) * overlap;
                    entity.pos.y += (dy / dist) * overlap;
                } else if (dist < 0.001) {
                    entity.pos.x += entity.radius;
                }
            }
        }

        // 地图边界二次保护
        entity.pos.x = clamp(entity.pos.x, entity.radius, MAP_W - entity.radius);
        entity.pos.y = clamp(entity.pos.y, entity.radius, MAP_H - entity.radius);
    }

    resolveEntityCollisions(entities) {
        for (let i = 0; i < entities.length; i++) {
            for (let j = i + 1; j < entities.length; j++) {
                const a = entities[i], b = entities[j];
                if (!a.alive && !b.alive) continue;
                if (a === b) continue;
                // 跳过两个实体都死亡的情况
                if ((!a.alive || a.stunTimer > 0) && (!b.alive || b.stunTimer > 0)) continue;

                const dx = b.pos.x - a.pos.x, dy = b.pos.y - a.pos.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                const minDist = a.radius + b.radius;
                if (dist < minDist && dist > 0.001) {
                    const overlap = (minDist - dist) / 2;
                    const nx = dx / dist, ny = dy / dist;
                    if (a.alive && a.stunTimer <= 0) { a.pos.x -= nx * overlap; a.pos.y -= ny * overlap; }
                    if (b.alive && b.stunTimer <= 0) { b.pos.x += nx * overlap; b.pos.y += ny * overlap; }
                }
            }
        }
    }

    resolveProjectileCollisions() {
        for (const p of this.projectiles) {
            if (!p.alive) continue;

            // 出界销毁
            if (p.pos.x < -50 || p.pos.x > MAP_W + 50 || p.pos.y < -50 || p.pos.y > MAP_H + 50) {
                p.alive = false;
                continue;
            }

            // 碰墙销毁
            let hitWall = false;
            for (const wall of this.walls) {
                if (circleRect(p.pos, p.radius, wall.pos, wall.halfW, wall.halfH)) {
                    hitWall = true;
                    break;
                }
            }
            if (hitWall) {
                this.tryExplode(p);
                p.alive = false;
                continue;
            }

            // 确定要检测的目标
            let targets;
            if (p.isEnemy) {
                targets = [this.player, this.companion];
            } else {
                targets = this.enemies.filter(e => e.alive);
            }

            for (const target of targets) {
                if (!target || !target.alive) continue;
                if (p.owner === target) continue;

                if (circleCircle(p.pos, p.radius, target.pos, target.radius)) {
                    // 检查护盾格挡
                    if (!p.isEnemy) {
                        // 玩家弹道不需要检查护盾
                    } else {
                        // 敌人弹道检查玩家/同伴护盾
                        if (target.shieldActive) {
                            const shieldAngle = target.shieldAngle;
                            const hitAngle = normalizeAngle(Vec2.sub(p.pos, target.pos).angle());
                            const diff = Math.abs(normalizeAngle(hitAngle - shieldAngle));
                            if (diff < Math.PI * 0.42) {
                                // 护盾挡住
                                p.alive = false;
                                this.addEffect(p.pos.clone(), 0.2, '#88ccff', 20);
                                continue;
                            }
                        }
                    }

                    // 命中
                    if (p.aoeRadius > 0) {
                        this.dealAOEDamage(p);
                    } else {
                        target.takeDamage(p.damage);
                        this.addEffect(p.pos.clone(), 0.15, p.isEnemy ? '#f88' : '#ff0', 12);
                    }
                    p.alive = false;

                    if (!target.alive && target instanceof Enemy) {
                        this.enemiesRemaining--;
                        this.addEffect(target.pos.clone(), 0.3, target.def.color, target.radius + 8);
                    }
                    break;
                }
            }
        }
    }

    tryExplode(p) {
        if (p.aoeRadius > 0) {
            this.dealAOEDamage(p);
            this.addEffect(p.pos.clone(), 0.25, '#ff8844', p.aoeRadius);
        }
    }

    dealAOEDamage(p) {
        const targets = p.isEnemy ? [this.player, this.companion] : this.enemies.filter(e => e.alive);
        for (const target of targets) {
            if (!target || !target.alive || target === p.owner) continue;
            const dist = p.pos.distanceTo(target.pos);
            if (dist < p.aoeRadius) {
                // 伤害衰减
                const falloff = 1 - (dist / p.aoeRadius) * 0.5;
                target.takeDamage(Math.floor(p.damage * falloff));
                if (!target.alive && target instanceof Enemy) {
                    this.enemiesRemaining--;
                }
            }
        }
        this.addEffect(p.pos.clone(), 0.3, '#ff6622', p.aoeRadius);
    }

    resolveMeleeAttacks() {
        for (const atk of this.meleeAttacks) {
            if (atk.resolved) continue;
            atk.resolved = true;

            // 确定目标
            let targets;
            if (atk.owner instanceof Enemy) {
                targets = [this.player, this.companion];
            } else {
                targets = this.enemies.filter(e => e.alive);
            }

            for (const target of targets) {
                if (!target || !target.alive || target === atk.owner) continue;

                const toTarget = Vec2.sub(target.pos, atk.pos);
                const dist = toTarget.length();

                if (dist < atk.range + target.radius) {
                    const targetAngle = toTarget.angle();
                    let diff = Math.abs(normalizeAngle(targetAngle - atk.angle));
                    if (diff > Math.PI) diff = 2 * Math.PI - diff;

                    if (diff < atk.arc / 2) {
                        // 在扇形范围内
                        target.takeDamage(atk.damage);
                        this.addEffect(target.pos.clone(), 0.1, '#fff', target.radius);

                        if (!target.alive && target instanceof Enemy) {
                            this.enemiesRemaining--;
                            this.addEffect(target.pos.clone(), 0.3, target.def.color, target.radius + 8);
                        }
                    }
                }
            }
        }
        // 保留一帧用于渲染，下一帧清理
        this.meleeAttacks = this.meleeAttacks.filter(a => !a.resolved || (a.visualTimer > 0));
    }

    addEffect(pos, duration, color, radius) {
        this.effects.push({ pos: pos.clone(), timer: duration, maxTimer: duration, color, radius });
    }

    // 获取摄像机目标位置（玩家位置）
    getCameraTarget() {
        return this.player ? this.player.pos : new Vec2(MAP_W / 2, MAP_H / 2);
    }
}

// 全局摄像机
const GameCamera = { x: 0, y: 0, w: 0, h: 0 };
