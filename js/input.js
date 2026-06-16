// ============================================================
// input.js — 键盘与鼠标输入管理
// ============================================================

const Input = {
    keys: {},
    keysJustPressed: {},
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    rightDown: false,
    mouseWorldX: 0,
    mouseWorldY: 0,

    init(canvas) {
        window.addEventListener('keydown', e => {
            if (!this.keys[e.code]) {
                this.keysJustPressed[e.code] = true;
            }
            this.keys[e.code] = true;
            if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
                e.preventDefault();
            }
        });

        window.addEventListener('keyup', e => {
            this.keys[e.code] = false;
        });

        canvas.addEventListener('mousemove', e => {
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        canvas.addEventListener('mousedown', e => {
            if (e.button === 0) this.mouseDown = true;
            if (e.button === 2) this.rightDown = true;
        });

        canvas.addEventListener('mouseup', e => {
            if (e.button === 0) this.mouseDown = false;
            if (e.button === 2) this.rightDown = false;
        });

        canvas.addEventListener('contextmenu', e => e.preventDefault());
    },

    // 每帧结束时调用，清除单帧状态
    endFrame() {
        this.keysJustPressed = {};
    },

    isDown(code) { return !!this.keys[code]; },
    justPressed(code) { return !!this.keysJustPressed[code]; },

    // 获取鼠标在世界空间中的坐标
    getWorldPos(camera) {
        return new Vec2(
            this.mouseX + camera.x,
            this.mouseY + camera.y
        );
    },

    // 获取移动方向向量
    getMoveDir() {
        let dx = 0, dy = 0;
        if (this.isDown('KeyW')) dy -= 1;
        if (this.isDown('KeyS')) dy += 1;
        if (this.isDown('KeyA')) dx -= 1;
        if (this.isDown('KeyD')) dx += 1;
        const v = new Vec2(dx, dy);
        if (v.lengthSq() > 0) v.normalize();
        return v;
    }
};
