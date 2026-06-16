// ============================================================
// utils.js — 数学工具与碰撞检测
// ============================================================

class Vec2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }

    set(x, y) { this.x = x; this.y = y; return this; }
    copy(v) { this.x = v.x; this.y = v.y; return this; }
    clone() { return new Vec2(this.x, this.y); }
    add(v) { this.x += v.x; this.y += v.y; return this; }
    sub(v) { this.x -= v.x; this.y -= v.y; return this; }
    scale(s) { this.x *= s; this.y *= s; return this; }
    length() { return Math.sqrt(this.x * this.x + this.y * this.y); }
    lengthSq() { return this.x * this.x + this.y * this.y; }

    normalize() {
        const len = this.length();
        if (len > 0) { this.x /= len; this.y /= len; }
        return this;
    }

    distanceTo(v) {
        const dx = this.x - v.x, dy = this.y - v.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    angle() {
        return Math.atan2(this.y, this.x);
    }

    static fromAngle(angle) {
        return new Vec2(Math.cos(angle), Math.sin(angle));
    }

    static add(a, b) { return new Vec2(a.x + b.x, a.y + b.y); }
    static sub(a, b) { return new Vec2(a.x - b.x, a.y - b.y); }
    static scale(a, s) { return new Vec2(a.x * s, a.y * s); }
}

// 圆形 vs 圆形碰撞
function circleCircle(aPos, aR, bPos, bR) {
    const dx = aPos.x - bPos.x;
    const dy = aPos.y - bPos.y;
    const r = aR + bR;
    return (dx * dx + dy * dy) < (r * r);
}

// 圆形与矩形碰撞（矩形由中心点 + 半宽半高定义）
function circleRect(cPos, cR, rCenter, rHalfW, rHalfH) {
    const cx = cPos.x, cy = cPos.y;
    const rx = rCenter.x, ry = rCenter.y;
    const closestX = Math.max(rx - rHalfW, Math.min(cx, rx + rHalfW));
    const closestY = Math.max(ry - rHalfH, Math.min(cy, ry + rHalfH));
    const dx = cx - closestX, dy = cy - closestY;
    return (dx * dx + dy * dy) < (cR * cR);
}

// 线段 vs 圆碰撞（用于弹道命中检测）
function segmentCircle(a, b, cPos, cR) {
    const ax = a.x, ay = a.y, bx = b.x, by = b.y, cx = cPos.x, cy = cPos.y;
    const dx = bx - ax, dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return circleCircle(a, 0, cPos, cR);
    let t = ((cx - ax) * dx + (cy - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const nearX = ax + t * dx, nearY = ay + t * dy;
    const distSq = (cx - nearX) * (cx - nearX) + (cy - nearY) * (cy - nearY);
    return distSq < (cR * cR);
}

// 夹值
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

// 随机范围
function randRange(min, max) { return min + Math.random() * (max - min); }

// 随机整数
function randInt(min, max) { return Math.floor(randRange(min, max + 1)); }

// 线性插值
function lerp(a, b, t) { return a + (b - a) * t; }

// 角度归一化到 [-PI, PI]
function normalizeAngle(a) {
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
}
