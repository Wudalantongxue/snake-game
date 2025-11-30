// ==========================================
// 游戏配置和全局变量
// ==========================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// 游戏网格设置
const GRID_SIZE = 20;  // 每个格子的大小（像素）
const GRID_COUNT = 20; // 网格数量（20x20）

// 游戏状态
let snake = [];        // 蛇的身体坐标数组
let direction = 'RIGHT'; // 当前移动方向
let nextDirection = 'RIGHT'; // 下一步移动方向（用于防止反向）
let foods = [];        // 食物位置数组（包含位置、类型、分值）
let score = 0;         // 当前分数
let highScore = 0;     // 最高分
let level = 1;         // 当前关卡
let highLevel = 1;     // 最高关卡
let timeLeft = 30;     // 剩余时间
let gameLoop = null;   // 游戏循环定时器
let timerLoop = null;  // 倒计时定时器
let isPlaying = false; // 游戏是否进行中
let isPaused = false;  // 游戏是否暂停
let gameSpeed = 200;   // 游戏速度（毫秒）

// 特效系统
let particles = [];    // 粒子数组
let floatingTexts = []; // 飘浮文字数组
let combo = 0;         // 连击数
let comboTimer = null; // 连击计时器
let foodPulseTime = 0; // 食物呼吸动画时间

// 关卡配置 - 无限关卡模式
const TIME_LIMIT = 45; // 每关时间限制（秒）

// 动态计算关卡目标分数
// 公式: 250 + (level - 1) * 180
// 第1关: 250分, 第2关: 430分, 第3关: 610分...
function getLevelTarget(level) {
    return 250 + (level - 1) * 180;
}

// 动态计算游戏速度
// 前10关逐渐加快，之后保持最快速度
// 第1关: 200ms, 第2关: 180ms ... 第10关及以后: 80ms
function getLevelSpeed(level) {
    if (level <= 1) return 200;
    if (level >= 10) return 80;
    return Math.max(80, 200 - (level - 1) * 15);
}

// UI 元素
const gameOverlay = document.getElementById('gameOverlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayMessage = document.getElementById('overlayMessage');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');
const restartButton = document.getElementById('restartButton');
const currentScoreEl = document.getElementById('current-score');
const highScoreEl = document.getElementById('high-score');
const currentLevelEl = document.getElementById('current-level');
const levelTargetEl = document.getElementById('level-target');
const timerEl = document.getElementById('timer');
const highLevelEl = document.getElementById('high-level');
const canvasWrapper = document.querySelector('.canvas-wrapper');

// 音效对象（使用Web Audio API）
const audioContext = new (window.AudioContext || window.webkitAudioContext)();

// ==========================================
// 粒子效果系统
// ==========================================

// 粒子类
class Particle {
    constructor(x, y, color, size = 3) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 6;
        this.vy = (Math.random() - 0.5) * 6 - 2; // 向上偏移
        this.color = color;
        this.size = size;
        this.life = 1.0;
        this.decay = Math.random() * 0.02 + 0.02;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.2; // 重力
        this.life -= this.decay;
        return this.life > 0;
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// 飘浮文字类
class FloatingText {
    constructor(text, x, y, color = '#34C759') {
        this.text = text;
        this.x = x;
        this.y = y;
        this.startY = y;
        this.color = color;
        this.life = 1.0;
        this.decay = 0.02;
    }

    update() {
        this.y -= 1; // 向上飘
        this.life -= this.decay;
        return this.life > 0;
    }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.font = 'bold 18px -apple-system';
        ctx.textAlign = 'center';
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }
}

// 创建粒子爆炸效果
function createParticleExplosion(x, y, color, count = 15) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

// 创建飘浮文字
function createFloatingText(text, x, y, color) {
    floatingTexts.push(new FloatingText(text, x, y, color));
}

// 更新所有粒子
function updateParticles() {
    particles = particles.filter(p => p.update());
    floatingTexts = floatingTexts.filter(t => t.update());
}

// 绘制所有粒子
function drawParticles() {
    particles.forEach(p => p.draw(ctx));
    floatingTexts.forEach(t => t.draw(ctx));
}

// 连击系统
function increaseCombo() {
    combo++;

    // 清除旧的计时器
    if (comboTimer) {
        clearTimeout(comboTimer);
    }

    // 3秒后重置连击
    comboTimer = setTimeout(() => {
        combo = 0;
    }, 3000);
}

function resetCombo() {
    combo = 0;
    if (comboTimer) {
        clearTimeout(comboTimer);
        comboTimer = null;
    }
}

// 音效函数
function playSound(frequency, duration, type = 'sine') {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = type;

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration);
}

function playEatSound() {
    playSound(800, 0.1, 'sine'); // 高音，短促
}

function playGoldenEatSound() {
    playSound(1200, 0.15, 'triangle'); // 更高音，稍长
    setTimeout(() => playSound(1000, 0.1, 'triangle'), 80);
}

function playLevelUpSound() {
    playSound(523, 0.15); // C5
    setTimeout(() => playSound(659, 0.15), 150); // E5
    setTimeout(() => playSound(784, 0.25), 300); // G5
}

function playGameOverSound() {
    playSound(400, 0.15);
    setTimeout(() => playSound(350, 0.15), 150);
    setTimeout(() => playSound(300, 0.3), 300);
}

// ==========================================
// 初始化游戏
// ==========================================

function initGame() {
    // 从本地存储读取最高分和最高关卡
    highScore = parseInt(localStorage.getItem('snakeHighScore')) || 0;
    highLevel = parseInt(localStorage.getItem('snakeHighLevel')) || 1;
    highScoreEl.textContent = highScore;
    highLevelEl.textContent = highLevel;

    // 初始化蛇的位置（从中间开始，长度为3）
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];

    // 重置游戏状态
    direction = 'RIGHT';
    nextDirection = 'RIGHT';
    score = 0;
    level = 1;
    timeLeft = TIME_LIMIT;
    gameSpeed = 200;

    // 更新UI
    currentScoreEl.textContent = score;
    currentLevelEl.textContent = level;
    levelTargetEl.textContent = '目标: ' + getLevelTarget(level);
    timerEl.textContent = timeLeft;

    // 生成食物
    generateFood();

    // 绘制初始画面
    drawGame();
}

// ==========================================
// 生成食物
// ==========================================

function generateFood() {
    // 清空现有食物
    foods = [];

    // 生成两个食物（30%概率生成金色食物）
    for (let i = 0; i < 2; i++) {
        let newFood;
        const isGolden = Math.random() < 0.3; // 30%概率为金色

        // 随机生成食物位置，确保不在蛇身上且不与已有食物重叠
        do {
            newFood = {
                x: Math.floor(Math.random() * GRID_COUNT),
                y: Math.floor(Math.random() * GRID_COUNT),
                type: isGolden ? 'golden' : 'normal',
                points: isGolden ? 20 : 10,
                color: isGolden ? '#FFD700' : '#FF3B30'
            };
        } while (isOnSnake(newFood) || isOnFoods(newFood));

        foods.push(newFood);
    }
}

// 检查位置是否在蛇身上
function isOnSnake(position) {
    return snake.some(segment => segment.x === position.x && segment.y === position.y);
}

// 检查位置是否在已有食物上
function isOnFoods(position) {
    return foods.some(food => food.x === position.x && food.y === position.y);
}

// 生成单个食物（用于吃掉一个后补充）
function generateSingleFood() {
    let newFood;
    const isGolden = Math.random() < 0.3; // 30%概率为金色

    // 随机生成食物位置，确保不在蛇身上且不与已有食物重叠
    do {
        newFood = {
            x: Math.floor(Math.random() * GRID_COUNT),
            y: Math.floor(Math.random() * GRID_COUNT),
            type: isGolden ? 'golden' : 'normal',
            points: isGolden ? 20 : 10,
            color: isGolden ? '#FFD700' : '#FF3B30'
        };
    } while (isOnSnake(newFood) || isOnFoods(newFood));

    foods.push(newFood);
}

// ==========================================
// 游戏主循环
// ==========================================

function gameUpdate() {
    if (isPaused) return;

    // 更新方向
    direction = nextDirection;

    // 计算蛇头的新位置
    const head = { ...snake[0] };

    switch (direction) {
        case 'UP':
            head.y -= 1;
            break;
        case 'DOWN':
            head.y += 1;
            break;
        case 'LEFT':
            head.x -= 1;
            break;
        case 'RIGHT':
            head.x += 1;
            break;
    }

    // 检查是否撞墙
    if (head.x < 0 || head.x >= GRID_COUNT || head.y < 0 || head.y >= GRID_COUNT) {
        gameOver();
        return;
    }

    // 检查是否撞到自己
    if (isOnSnake(head)) {
        gameOver();
        return;
    }

    // 将新头部添加到蛇身
    snake.unshift(head);

    // 检查是否吃到食物
    let ateFood = false;
    for (let i = 0; i < foods.length; i++) {
        if (head.x === foods[i].x && head.y === foods[i].y) {
            ateFood = true;
            const food = foods[i];

            // 计算屏幕坐标
            const pixelX = food.x * GRID_SIZE + GRID_SIZE / 2;
            const pixelY = food.y * GRID_SIZE + GRID_SIZE / 2;

            // 增加分数（根据食物类型）
            score += food.points;
            currentScoreEl.textContent = score;

            // 增加连击
            increaseCombo();

            // 创建粒子爆炸效果
            const particleColor = food.type === 'golden' ? '#FFD700' : '#FF3B30';
            createParticleExplosion(pixelX, pixelY, particleColor, food.type === 'golden' ? 20 : 15);

            // 创建飘浮分数文字
            const scoreText = `+${food.points}`;
            const textColor = food.type === 'golden' ? '#FFD700' : '#34C759';
            createFloatingText(scoreText, pixelX, pixelY, textColor);

            // 显示连击
            if (combo >= 3) {
                createFloatingText(`连击 ×${combo}!`, pixelX, pixelY - 20, '#FF3B30');
            }

            // 播放音效
            if (food.type === 'golden') {
                playGoldenEatSound();
            } else {
                playEatSound();
            }

            // 更新最高分
            if (score > highScore) {
                highScore = score;
                highScoreEl.textContent = highScore;
                localStorage.setItem('snakeHighScore', highScore);
            }

            // 检查是否达到关卡目标
            if (score >= getLevelTarget(level)) {
                levelUp();
            }

            // 移除被吃掉的食物，生成新的食物
            foods.splice(i, 1);
            generateSingleFood();

            // 添加吃到食物的动画效果
            animateScoreUpdate();
            break;
        }
    }

    // 如果没吃到食物，移除尾部
    if (!ateFood) {
        snake.pop();
    }

    // 更新粒子效果
    updateParticles();

    // 更新食物呼吸动画时间
    foodPulseTime += 0.05;

    // 重绘游戏画面
    drawGame();
}

// ==========================================
// 关卡升级
// ==========================================

function levelUp() {
    // 停止当前游戏和计时器
    clearInterval(gameLoop);
    clearInterval(timerLoop);
    gameLoop = null;
    timerLoop = null;
    isPlaying = false;
    isPaused = false;

    // 升级关卡
    level++;
    currentLevelEl.textContent = level;

    // 更新最高关卡
    if (level > highLevel) {
        highLevel = level;
        highLevelEl.textContent = highLevel;
        localStorage.setItem('snakeHighLevel', highLevel);
    }

    // 更新目标分数（动态计算）
    const nextTarget = getLevelTarget(level);
    levelTargetEl.textContent = '目标: ' + nextTarget;

    // 重置时间
    timeLeft = TIME_LIMIT;
    timerEl.textContent = timeLeft;
    timerEl.style.animation = ''; // 清除闪烁动画
    canvasWrapper.classList.remove('warning'); // 清除边框警告

    // 动态计算速度
    gameSpeed = getLevelSpeed(level);

    // 播放升级音效
    playLevelUpSound();

    // 显示过关提示
    overlayTitle.textContent = '🎉 通过第 ' + (level - 1) + ' 关！';
    overlayMessage.textContent = `准备进入第 ${level} 关\n目标分数: ${nextTarget} 分\n速度: ${gameSpeed}ms`;
    startButton.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M 5 3 L 17 10 L 5 17 Z"/>
        </svg>
        继续游戏
    `;
    gameOverlay.classList.remove('hidden');

    // 重置蛇的位置
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    direction = 'RIGHT';
    nextDirection = 'RIGHT';

    // 重新生成食物
    generateFood();
    drawGame();
}

// ==========================================
// 绘制游戏画面
// ==========================================

function drawGame() {
    // 清空画布
    ctx.fillStyle = '#f5f5f7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 绘制网格线（淡淡的）
    ctx.strokeStyle = '#e8e8ed';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_COUNT; i++) {
        // 垂直线
        ctx.beginPath();
        ctx.moveTo(i * GRID_SIZE, 0);
        ctx.lineTo(i * GRID_SIZE, canvas.height);
        ctx.stroke();

        // 水平线
        ctx.beginPath();
        ctx.moveTo(0, i * GRID_SIZE);
        ctx.lineTo(canvas.width, i * GRID_SIZE);
        ctx.stroke();
    }

    // 绘制食物（奶酪样式，不同边框颜色）
    foods.forEach(food => {
        const x = food.x * GRID_SIZE + 1;
        const y = food.y * GRID_SIZE + 1;
        const size = GRID_SIZE - 2;

        // 奶酪主体颜色（淡黄色）
        const cheeseColor = '#F5DEB3';
        const holeColor = '#E6C78A';

        // 根据食物类型设置边框颜色
        const borderColor = food.type === 'golden' ? '#FFD700' : '#FF3B30';
        const borderWidth = 2.5;

        // 呼吸动画效果（光晕脉冲）
        const pulseScale = 1 + Math.sin(foodPulseTime) * 0.15;
        const glowIntensity = 6 + Math.sin(foodPulseTime) * 4;

        // 绘制边框（外层方块）带呼吸效果
        ctx.shadowBlur = (food.type === 'golden' ? 10 : 6) * pulseScale + glowIntensity;
        ctx.shadowColor = food.type === 'golden' ? 'rgba(255, 215, 0, 0.6)' : 'rgba(255, 59, 48, 0.5)';
        ctx.fillStyle = borderColor;
        ctx.beginPath();
        ctx.roundRect(x, y, size, size, 3);
        ctx.fill();

        // 绘制奶酪主体（内层方块）
        ctx.shadowBlur = 0;
        ctx.fillStyle = cheeseColor;
        ctx.beginPath();
        ctx.roundRect(x + borderWidth, y + borderWidth, size - borderWidth * 2, size - borderWidth * 2, 2);
        ctx.fill();

        // 绘制奶酪孔洞（圆形）
        const innerX = x + borderWidth;
        const innerY = y + borderWidth;
        const innerSize = size - borderWidth * 2;

        ctx.fillStyle = holeColor;

        // 三个不同大小的孔洞
        ctx.beginPath();
        ctx.arc(innerX + innerSize * 0.35, innerY + innerSize * 0.35, innerSize * 0.12, 0, Math.PI * 2);
        ctx.arc(innerX + innerSize * 0.7, innerY + innerSize * 0.5, innerSize * 0.16, 0, Math.PI * 2);
        ctx.arc(innerX + innerSize * 0.45, innerY + innerSize * 0.75, innerSize * 0.1, 0, Math.PI * 2);
        ctx.fill();

        // 为金色食物添加光泽效果
        if (food.type === 'golden') {
            const gradient = ctx.createLinearGradient(innerX, innerY, innerX + innerSize, innerY + innerSize);
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.3)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.roundRect(innerX, innerY, innerSize, innerSize, 2);
            ctx.fill();
        }
    });

    ctx.shadowBlur = 0;

    // 绘制蛇（绿色渐变）
    snake.forEach((segment, index) => {
        // 头部颜色更深
        const alpha = index === 0 ? 1 : 0.8 - (index / snake.length) * 0.3;
        ctx.fillStyle = `rgba(52, 199, 89, ${alpha})`;

        // 圆角矩形
        const x = segment.x * GRID_SIZE + 1;
        const y = segment.y * GRID_SIZE + 1;
        const size = GRID_SIZE - 2;
        const radius = 6;

        ctx.beginPath();
        ctx.roundRect(x, y, size, size, radius);
        ctx.fill();

        // 蛇头添加眼睛
        if (index === 0) {
            const eyeWhiteSize = 4.5; // 眼白大小
            const eyePupilSize = 2.5; // 瞳孔大小
            let eye1X, eye1Y, eye2X, eye2Y;

            // 根据方向调整眼睛位置
            switch (direction) {
                case 'UP':
                    eye1X = x + size * 0.3;
                    eye1Y = y + size * 0.3;
                    eye2X = x + size * 0.7;
                    eye2Y = y + size * 0.3;
                    break;
                case 'DOWN':
                    eye1X = x + size * 0.3;
                    eye1Y = y + size * 0.7;
                    eye2X = x + size * 0.7;
                    eye2Y = y + size * 0.7;
                    break;
                case 'LEFT':
                    eye1X = x + size * 0.3;
                    eye1Y = y + size * 0.3;
                    eye2X = x + size * 0.3;
                    eye2Y = y + size * 0.7;
                    break;
                case 'RIGHT':
                    eye1X = x + size * 0.7;
                    eye1Y = y + size * 0.3;
                    eye2X = x + size * 0.7;
                    eye2Y = y + size * 0.7;
                    break;
            }

            // 绘制眼白
            ctx.fillStyle = 'white';
            ctx.beginPath();
            ctx.arc(eye1X, eye1Y, eyeWhiteSize, 0, Math.PI * 2);
            ctx.arc(eye2X, eye2Y, eyeWhiteSize, 0, Math.PI * 2);
            ctx.fill();

            // 绘制瞳孔
            ctx.fillStyle = 'black';
            ctx.beginPath();
            ctx.arc(eye1X, eye1Y, eyePupilSize, 0, Math.PI * 2);
            ctx.arc(eye2X, eye2Y, eyePupilSize, 0, Math.PI * 2);
            ctx.fill();

            // 绘制高光（让眼睛更有神）
            ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.beginPath();
            ctx.arc(eye1X + 1, eye1Y - 1, 1.5, 0, Math.PI * 2);
            ctx.arc(eye2X + 1, eye2Y - 1, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
    });

    // 绘制粒子和飘浮文字（在最上层）
    drawParticles();
}

// ==========================================
// 游戏控制函数
// ==========================================

// 开始游戏
function startGame() {
    if (isPlaying && !isPaused) return;

    // 如果是从暂停恢复
    if (isPaused) {
        isPlaying = true;
        isPaused = false;
        gameOverlay.classList.add('hidden');
        updatePauseButton();

        // 继续游戏循环（使用当前关卡的速度）
        gameLoop = setInterval(gameUpdate, gameSpeed);

        // 继续倒计时
        timerLoop = setInterval(updateTimer, 1000);
        return;
    }

    isPlaying = true;
    isPaused = false;
    gameOverlay.classList.add('hidden');
    updatePauseButton();

    // 启动游戏循环（使用当前关卡的速度）
    gameLoop = setInterval(gameUpdate, gameSpeed);

    // 启动倒计时
    timerLoop = setInterval(updateTimer, 1000);
}

// 倒计时更新
function updateTimer() {
    if (isPaused) return;

    timeLeft--;
    timerEl.textContent = timeLeft;

    // 时间不足10秒时，倒计时变红并闪烁，画布边框脉冲
    if (timeLeft <= 10) {
        timerEl.style.animation = 'pulse 0.5s ease-in-out';
        canvasWrapper.classList.add('warning');
    } else {
        canvasWrapper.classList.remove('warning');
    }

    // 时间耗尽
    if (timeLeft <= 0) {
        timeUp();
    }
}

// 时间耗尽
function timeUp() {
    clearInterval(gameLoop);
    clearInterval(timerLoop);
    gameLoop = null;
    timerLoop = null;
    isPlaying = false;
    isPaused = false;

    // 清除边框警告
    canvasWrapper.classList.remove('warning');

    playGameOverSound();

    // 显示时间耗尽界面
    overlayTitle.textContent = '⏰ 时间耗尽';
    overlayMessage.textContent = `第 ${level} 关挑战失败\n得分：${score} 分\n目标：${getLevelTarget(level)} 分`;
    startButton.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M 5 3 L 17 10 L 5 17 Z"/>
        </svg>
        重新挑战
    `;
    gameOverlay.classList.remove('hidden');
}

// 暂停/继续游戏
function togglePause() {
    if (!isPlaying) return;

    isPaused = !isPaused;
    updatePauseButton();

    if (isPaused) {
        // 暂停时停止计时器
        clearInterval(timerLoop);
    } else {
        // 继续时恢复计时器
        timerLoop = setInterval(updateTimer, 1000);
    }
}

// 更新暂停按钮状态
function updatePauseButton() {
    if (isPaused) {
        pauseButton.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <path d="M 5 4 L 15 10 L 5 16 Z"/>
            </svg>
            继续
        `;
    } else {
        pauseButton.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
                <rect x="5" y="4" width="3" height="12" rx="1"/>
                <rect x="12" y="4" width="3" height="12" rx="1"/>
            </svg>
            暂停
        `;
    }
}

// 重新开始游戏
function restartGame() {
    // 停止当前游戏和计时器
    if (gameLoop) {
        clearInterval(gameLoop);
        gameLoop = null;
    }
    if (timerLoop) {
        clearInterval(timerLoop);
        timerLoop = null;
    }

    isPlaying = false;
    isPaused = false;

    // 重新初始化
    initGame();

    // 立即开始新游戏
    startGame();
}

// 游戏结束（撞墙或撞到自己）
function gameOver() {
    // 停止游戏循环和计时器
    clearInterval(gameLoop);
    clearInterval(timerLoop);
    gameLoop = null;
    timerLoop = null;
    isPlaying = false;
    isPaused = false;

    // 清除边框警告和连击
    canvasWrapper.classList.remove('warning');
    resetCombo();

    // 播放游戏结束音效
    playGameOverSound();

    // 显示游戏结束界面
    overlayTitle.textContent = '💥 游戏结束';
    overlayMessage.textContent = `第 ${level} 关挑战失败\n得分：${score} 分\n${score === highScore && score > 0 ? '🎉 恭喜！新纪录！' : '再接再厉！'}`;
    startButton.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
            <path d="M 5 3 L 17 10 L 5 17 Z"/>
        </svg>
        再玩一次
    `;
    gameOverlay.classList.remove('hidden');
}

// ==========================================
// 动画效果
// ==========================================

function animateScoreUpdate() {
    currentScoreEl.style.transform = 'scale(1.2)';
    setTimeout(() => {
        currentScoreEl.style.transform = 'scale(1)';
    }, 200);
}

// ==========================================
// 键盘控制
// ==========================================

document.addEventListener('keydown', (e) => {
    // 防止方向键滚动页面
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
        e.preventDefault();
    }

    // 空格键：开始游戏或暂停/继续
    if (e.key === ' ') {
        if (!isPlaying) {
            startGame();
        } else {
            togglePause();
        }
        return;
    }

    // 方向键控制（防止反向移动）
    if (!isPlaying || isPaused) return;

    switch (e.key) {
        case 'ArrowUp':
            if (direction !== 'DOWN') nextDirection = 'UP';
            break;
        case 'ArrowDown':
            if (direction !== 'UP') nextDirection = 'DOWN';
            break;
        case 'ArrowLeft':
            if (direction !== 'RIGHT') nextDirection = 'LEFT';
            break;
        case 'ArrowRight':
            if (direction !== 'LEFT') nextDirection = 'RIGHT';
            break;
    }
});

// ==========================================
// 按钮事件监听
// ==========================================

startButton.addEventListener('click', () => {
    if (!isPlaying) {
        startGame();
    }
});

pauseButton.addEventListener('click', togglePause);
restartButton.addEventListener('click', restartGame);

// ==========================================
// 页面加载完成后初始化
// ==========================================

window.addEventListener('load', () => {
    initGame();
});

// 为分数添加平滑过渡效果
currentScoreEl.style.transition = 'transform 0.2s ease';
