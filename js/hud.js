// ============================================================
// hud.js — UI更新
// ============================================================

const HUD = {
    init() {
        this.startScreen = document.getElementById('start-screen');
        this.startBtn = document.getElementById('start-btn');
        this.hudOverlay = document.getElementById('hud');
        this.playerHpFill = document.querySelector('#player-hp-bar .hp-fill');
        this.playerHpLabel = document.querySelector('#player-hp-bar .hp-label');
        this.companionHpFill = document.querySelector('#companion-hp-bar .hp-fill');
        this.companionHpLabel = document.querySelector('#companion-hp-bar .hp-label');
        this.waveInfo = document.getElementById('wave-info');
        this.enemyCount = document.getElementById('enemy-count');
        this.waveAnnounce = document.getElementById('wave-announce');
        this.gameOverDiv = document.getElementById('game-over');
        this.finalWave = document.getElementById('final-wave');
        this.pauseOverlay = document.getElementById('pause-overlay');
        this.abilityQ = document.getElementById('ability-q');
        this.abilityE = document.getElementById('ability-e');
        this.abilityR = document.getElementById('ability-r');

        // 开始按钮
        this.startBtn.addEventListener('click', () => {
            if (this.onStart) this.onStart();
        });

        // 游戏结束重新开始
        document.getElementById('restart-btn').addEventListener('click', () => {
            if (this.onRestart) this.onRestart();
        });

        // 暂停界面重新开始
        document.getElementById('pause-restart-btn').addEventListener('click', () => {
            if (this.onRestart) this.onRestart();
        });

        this.onStart = null;
        this.onRestart = null;
    },

    showStartScreen() {
        this.startScreen.classList.remove('hidden');
        this.hudOverlay.classList.add('hidden');
    },

    showGameHUD() {
        this.startScreen.classList.add('hidden');
        this.hudOverlay.classList.remove('hidden');
        this.gameOverDiv.classList.add('hidden');
        this.pauseOverlay.classList.add('hidden');
    },

    setPaused(paused) {
        if (paused) {
            this.pauseOverlay.classList.remove('hidden');
        } else {
            this.pauseOverlay.classList.add('hidden');
        }
    },

    update(game) {
        if (!game.player) return;
        const p = game.player;
        const c = game.companion;

        // 玩家血条
        const pHpRatio = p.hp / p.maxHp;
        this.playerHpFill.style.width = (pHpRatio * 100) + '%';
        this.playerHpFill.className = 'hp-fill' +
            (pHpRatio < 0.35 ? ' low' : pHpRatio < 0.6 ? ' medium' : '');
        this.playerHpLabel.textContent = `你 (${p.def.name})  HP: ${Math.ceil(p.hp)}`;

        // 同伴血条
        const cHpRatio = c.hp / c.maxHp;
        this.companionHpFill.style.width = (cHpRatio * 100) + '%';
        this.companionHpFill.className = 'hp-fill' +
            (cHpRatio < 0.35 ? ' low' : cHpRatio < 0.6 ? ' medium' : '');
        this.companionHpLabel.textContent = `队友 (${c.def.name})  HP: ${Math.ceil(c.hp)}`;

        // 波次信息
        this.waveInfo.textContent = `波次 ${game.wave}`;
        const remaining = game.enemies.filter(e => e.alive).length;
        this.enemyCount.textContent = `敌人: ${remaining}`;

        // 技能冷却
        this.updateAbilityIcon(this.abilityQ, p.attackTimer, p.def.attackCooldown, '左键');
        this.updateAbilityIcon(this.abilityE, p.ability2CD, p.def.ability2.cooldown, 'Shift');
        this.updateAbilityIcon(this.abilityR, p.ability1CD, p.def.ability1.cooldown, '右键');

        // 波次公告
        if (game.waveAnnounceTimer > 0) {
            this.waveAnnounce.classList.remove('hidden');
            this.waveAnnounce.textContent = game.waveAnnounceText;
        } else {
            this.waveAnnounce.classList.add('hidden');
        }

        // 游戏结束
        if (game.gameOver) {
            this.gameOverDiv.classList.remove('hidden');
            this.finalWave.textContent = `到达波次 ${game.wave}`;
        }
    },

    updateAbilityIcon(el, currentCd, maxCd, label) {
        if (currentCd > 0) {
            el.classList.add('on-cooldown');
            el.textContent = currentCd.toFixed(1) + 's';
        } else {
            el.classList.remove('on-cooldown');
            el.textContent = label;
        }
    }
};
