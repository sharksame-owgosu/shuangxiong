// ============================================================
// entities.js — 所有实体类
// ============================================================

// --- 英雄数据定义 ---
const HERO_DEFS = {
    tank: {
        name: '铁壁',
        maxHp: 200,
        speed: 3.0,
        radius: 22,
        color: '#4a90d9',
        colorLight: '#7ab8f5',
        attackCooldown: 0.8,    // 秒
        attackDamage: 30,
        attackRange: 80,
        attackArc: Math.PI * 2 / 3, // 120度扇形
        ability1: { name: '屏障护盾', cooldown: 8, duration: 3 },
        ability2: { name: '冲锋', cooldown: 10 },
    },
    ranger: {
        name: '猎手',
        maxHp: 120,
        speed: 3.8,
        radius: 16,
        color: '#e8734a',
        colorLight: '#f5a07a',
        attackCooldown: 0.3,
        attackDamage: 15,
        attackRange: 500,
        attackArc: 0,   // 弹道攻击，非扇形
        projectileSpeed: 12,
        ability1: { name: '螺旋飞弹', cooldown: 8 },
        ability2: { name: '治疗力场', cooldown: 14, duration: 3, healRadius: 100, healPerSec: 20 },
    }
};

// --- 基类 ---
class Entity {
    constructor(x, y, radius) {
        this.pos = new Vec2(x, y);
        this.vel = new Vec2(0, 0);
        this.radius = radius;
        this.alive = true;
    }

    update(dt) {
        this.pos.add(Vec2.scale(this.vel, dt * 60)); // 标准化到60fps
    }
}

// --- 墙壁 ---
class Wall {
    constructor(x, y, w, h) {
        this.pos = new Vec2(x, y);
        this.halfW = w / 2;
        this.halfH = h / 2;
        this.w = w;
        this.h = h;
    }

    get left() { return this.pos.x - this.halfW; }
    get right() { return this.pos.x + this.halfW; }
    get top() { return this.pos.y - this.halfH; }
    get bottom() { return this.pos.y + this.halfH; }
}

// --- 玩家 ---
class Player extends Entity {
    constructor(x, y, heroType, isPlayer) {
        const def = HERO_DEFS[heroType];
        super(x, y, def.radius);
        this.heroType = heroType;
        this.def = def;
        this.isPlayer = isPlayer;   // true = 玩家控制, false = AI

        this.hp = def.maxHp;
        this.maxHp = def.maxHp;
        this.speed = def.speed;
        this.aimAngle = 0;          // 面朝方向（弧度）

        // 普攻冷却
        this.attackTimer = 0;

        // 技能冷却
        this.ability1CD = 0;        // 右键技能
        this.ability2CD = 0;        // Shift技能

        // 技能状态
        this.shieldActive = false;  // 铁壁护盾
        this.shieldTimer = 0;
        this.shieldAngle = 0;

        this.chargeActive = false;  // 铁壁冲锋
        this.chargeDir = new Vec2();
        this.chargeSpeed = 10;
        this.chargeDist = 0;
        this.chargeMaxDist = 200;

        // 无敌帧（受伤后短暂无敌）
        this.invulnTimer = 0;
        this.stunTimer = 0;

        // 弹道攻击
        this.projectileSpeed = def.projectileSpeed || 0;
        // 视觉
        this.flashTimer = 0;
    }

    update(dt) {
        if (!this.alive) return;

        // 无敌计时器
        if (this.invulnTimer > 0) this.invulnTimer -= dt;
        if (this.stunTimer > 0) {
            this.stunTimer -= dt;
            return; // 眩晕中不能动
        }

        // 技能计时器
        if (this.attackTimer > 0) this.attackTimer -= dt;
        if (this.ability1CD > 0) this.ability1CD -= dt;
        if (this.ability2CD > 0) this.ability2CD -= dt;

        // 护盾计时
        if (this.shieldActive) {
            this.shieldTimer -= dt;
            if (this.shieldTimer <= 0) this.shieldActive = false;
        }

        // 冲锋
        if (this.chargeActive) {
            this.pos.add(Vec2.scale(this.chargeDir, this.chargeSpeed * dt * 60));
            this.chargeDist += this.chargeSpeed * dt * 60;
            if (this.chargeDist >= this.chargeMaxDist) {
                this.chargeActive = false;
            }
        } else {
            // 正常移动
            this.pos.add(Vec2.scale(this.vel, this.speed * dt * 60));
        }

        // 闪白计时
        if (this.flashTimer > 0) this.flashTimer -= dt;
    }

    takeDamage(dmg) {
        if (!this.alive) return;
        if (this.invulnTimer > 0) return;
        if (this.chargeActive) return; // 冲锋中不受伤害

        this.hp -= dmg;
        this.invulnTimer = 0.15;
        this.flashTimer = 0.1;
        if (this.hp <= 0) {
            this.hp = 0;
            this.alive = false;
        }
    }

    heal(amount) {
        this.hp = Math.min(this.maxHp, this.hp + amount);
    }

    // 获取当前移动速度倍率
    getSpeedMult() {
        return 1.0;
    }

    // 能否使用普攻
    canAttack() {
        return this.alive && this.attackTimer <= 0 && !this.chargeActive && this.stunTimer <= 0;
    }

    // 能否使用技能1（右键）
    canAbility1() {
        return this.alive && this.ability1CD <= 0 && !this.chargeActive && this.stunTimer <= 0;
    }

    // 能否使用技能2（Shift）
    canAbility2() {
        return this.alive && this.ability2CD <= 0 && !this.chargeActive && this.stunTimer <= 0;
    }

    // 执行普攻
    useAttack(angle) {
        if (!this.canAttack()) return null;
        this.attackTimer = this.def.attackCooldown;
        this.aimAngle = angle;

        if (this.heroType === 'tank') {
            // 近战：返回攻击信息，game.js处理伤害判定
            return { type: 'melee', pos: this.pos.clone(), angle, range: this.def.attackRange, arc: this.def.attackArc, damage: this.def.attackDamage, owner: this };
        } else {
            // 远程：返回弹道数据
            return { type: 'projectile', pos: this.pos.clone(), angle, speed: this.projectileSpeed, damage: this.def.attackDamage, owner: this, radius: 4, color: '#ffdd57' };
        }
    }

    // 执行技能1
    useAbility1(angle) {
        if (!this.canAbility1()) return null;
        this.ability1CD = this.def.ability1.cooldown;

        if (this.heroType === 'tank') {
            // 护盾
            this.shieldActive = true;
            this.shieldTimer = this.def.ability1.duration;
            this.shieldAngle = angle;
            return { type: 'shield', pos: this.pos.clone(), angle, owner: this };
        } else {
            // 螺旋飞弹
            this.aimAngle = angle;
            return { type: 'rocket', pos: this.pos.clone(), angle, speed: 8, damage: 60, owner: this, radius: 6, aoeRadius: 80, color: '#ff6b35' };
        }
    }

    // 执行技能2
    useAbility2(angle) {
        if (!this.canAbility2()) return null;
        this.ability2CD = this.def.ability2.cooldown;

        if (this.heroType === 'tank') {
            // 冲锋
            this.chargeActive = true;
            this.chargeDir = Vec2.fromAngle(angle);
            this.chargeDist = 0;
            this.aimAngle = angle;
            return { type: 'charge_start', owner: this };
        } else {
            // 治疗力场：原地放置圆形治疗区域
            return {
                type: 'healing_zone',
                pos: this.pos.clone(),
                radius: this.def.ability2.healRadius,
                duration: this.def.ability2.duration,
                healPerSec: this.def.ability2.healPerSec,
                owner: this
            };
        }
    }
}

// --- 敌人 ---
const ENEMY_TYPES = {
    melee: {
        name: '近战兵',
        hp: 40,
        speed: 2.0,
        radius: 14,
        color: '#e0434a',
        damage: 10,
        attackRange: 35,
        attackCooldown: 0.8,
    },
    ranged: {
        name: '远程兵',
        hp: 30,
        speed: 1.5,
        radius: 12,
        color: '#b84de0',
        damage: 8,
        attackRange: 250,
        attackCooldown: 1.5,
        preferredDist: 200,
        projectileSpeed: 5,
    }
};

class Enemy extends Entity {
    constructor(x, y, type) {
        const def = ENEMY_TYPES[type];
        super(x, y, def.radius);
        this.enemyType = type;
        this.def = def;
        this.hp = def.hp;
        this.maxHp = def.hp;
        this.speed = def.speed;
        this.attackTimer = 0;
        this.aimAngle = 0;
        this.stunTimer = 0;
        this.flashTimer = 0;
    }

    update(dt) {
        if (!this.alive) return;
        if (this.stunTimer > 0) {
            this.stunTimer -= dt;
            return;
        }
        if (this.attackTimer > 0) this.attackTimer -= dt;
        if (this.flashTimer > 0) this.flashTimer -= dt;
        this.pos.add(Vec2.scale(this.vel, this.speed * dt * 60));
    }

    takeDamage(dmg) {
        if (!this.alive) return;
        this.hp -= dmg;
        this.flashTimer = 0.08;
        if (this.hp <= 0) {
            this.hp = 0;
            this.alive = false;
        }
    }

    canAttack() { return this.alive && this.attackTimer <= 0 && this.stunTimer <= 0; }

    doAttack(angle) {
        this.attackTimer = this.def.attackCooldown;
        this.aimAngle = angle;
        if (this.enemyType === 'melee') {
            return { type: 'melee', pos: this.pos.clone(), angle, range: this.def.attackRange, arc: Math.PI / 2, damage: this.def.damage, owner: this };
        } else {
            return { type: 'projectile', pos: this.pos.clone(), angle, speed: this.def.projectileSpeed, damage: this.def.damage, owner: this, radius: 3, color: '#d89cf5', isEnemy: true };
        }
    }
}

// --- 弹道 ---
class Projectile {
    constructor(x, y, angle, speed, damage, owner, radius, color, isEnemy = false, aoeRadius = 0) {
        this.pos = new Vec2(x, y);
        this.vel = Vec2.fromAngle(angle).scale(speed);
        this.angle = angle;
        this.speed = speed;
        this.damage = damage;
        this.owner = owner;
        this.radius = radius || 4;
        this.color = color || '#ff0';
        this.alive = true;
        this.isEnemy = isEnemy;
        this.aoeRadius = aoeRadius;
        this.trail = []; // 拖尾效果
    }

    update(dt) {
        if (!this.alive) return;
        this.trail.push(this.pos.clone());
        if (this.trail.length > 6) this.trail.shift();
        this.pos.add(Vec2.scale(this.vel, dt * 60));
    }
}
