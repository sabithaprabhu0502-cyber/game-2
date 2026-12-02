(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const FLOOR_Y = 570;
  const GRAVITY = 1800;
  const PLAYER_SPEED = 240;
  const HORIZONTAL_ACCELERATION = 1600;
  const HORIZONTAL_FRICTION = 1900;
  const JUMP_FORCE = -760;
  const PHASES = [
    { name: "WARMING", duration: 5, color: "#f29b55" },
    { name: "FIRING", duration: 4, color: "#ff634b" },
    { name: "COOLING", duration: 5, color: "#8fc6c3" },
    { name: "READY", duration: 3, color: "#f3d283" }
  ];
  const SPRITE_ANIMATIONS = {
    idle: {
      frameDuration: 0.24,
      frames: [
        { bob: 0, tilt: 0, arm: 0, foot: 0 },
        { bob: -1, tilt: -0.02, arm: -1, foot: 0 },
        { bob: -1.5, tilt: 0, arm: 0, foot: 0 },
        { bob: -1, tilt: 0.02, arm: 1, foot: 0 }
      ]
    },
    walking: {
      frameDuration: 0.1,
      frames: [
        { bob: -1, tilt: -0.04, arm: -2, foot: 2 },
        { bob: 0, tilt: -0.01, arm: 1, foot: -1 },
        { bob: -1, tilt: 0.04, arm: 2, foot: 2 },
        { bob: 0, tilt: 0.01, arm: -1, foot: -1 }
      ]
    },
    jumping: {
      frames: [
        { bob: 0, tilt: -0.1, arm: -4, foot: -2 },
        { bob: 0, tilt: 0.07, arm: 3, foot: 2 }
      ]
    }
  };

  const platforms = [
    { x: 45, y: FLOOR_Y, width: 870, height: 28 },
    { x: 92, y: 477, width: 208, height: 17 },
    { x: 370, y: 390, width: 205, height: 17 },
    { x: 625, y: 303, width: 207, height: 17 },
    { x: 770, y: 216, width: 132, height: 17 }
  ];
  const shafts = [
    { x: 315, width: 42, seed: 0.4 },
    { x: 568, width: 42, seed: 2.2 },
    { x: 822, width: 42, seed: 4.1 }
  ];
  const seals = [
    { x: 190, y: 446, collected: false },
    { x: 472, y: 359, collected: false },
    { x: 714, y: 272, collected: false }
  ];
  const exit = { x: 858, y: 177, width: 25, height: 39 };

  const keys = new Set();
  const player = {
    x: 65,
    y: FLOOR_Y - 36,
    width: 27,
    height: 36,
    hitbox: { offsetX: 0, offsetY: 0, width: 27, height: 36 },
    velocityX: 0,
    velocityY: 0,
    grounded: true,
    facing: 1,
    invulnerable: 0,
    sprite: { state: "idle", frame: 0, timer: 0 }
  };
  let gameStatus = "playing";
  let currentPhase = PHASES[0];
  let phaseTime = 0;
  let lives = 3;
  let lastFrame = 0;
  let animationTime = 0;

  function restart() {
    player.x = 65;
    player.y = FLOOR_Y - player.height;
    player.velocityX = 0;
    player.velocityY = 0;
    player.grounded = true;
    player.facing = 1;
    player.invulnerable = 0;
    player.sprite.state = "idle";
    player.sprite.frame = 0;
    player.sprite.timer = 0;
    seals.forEach((seal) => { seal.collected = false; });
    gameStatus = "playing";
    currentPhase = PHASES[0];
    phaseTime = 0;
    lives = 3;
  }

  function jump() {
    if (gameStatus === "won" || gameStatus === "lost") {
      restart();
      return;
    }
    if (player.grounded) {
      player.velocityY = JUMP_FORCE;
      player.grounded = false;
    }
  }

  function moveTowards(value, target, amount) {
    if (value < target) return Math.min(value + amount, target);
    return Math.max(value - amount, target);
  }

  function getPlayerHitbox() {
    const { offsetX, offsetY, width, height } = player.hitbox;
    return {
      left: player.x + offsetX,
      top: player.y + offsetY,
      right: player.x + offsetX + width,
      bottom: player.y + offsetY + height
    };
  }

  function overlapsRect(hitbox, rect) {
    return hitbox.right > rect.x &&
      hitbox.left < rect.x + rect.width &&
      hitbox.bottom > rect.y &&
      hitbox.top < rect.y + rect.height;
  }

  function updatePlayerAnimation(delta) {
    const nextState = !player.grounded
      ? "jumping"
      : Math.abs(player.velocityX) > 20
        ? "walking"
        : "idle";
    const sprite = player.sprite;
    if (sprite.state !== nextState) {
      sprite.state = nextState;
      sprite.frame = 0;
      sprite.timer = 0;
    }

    if (nextState === "jumping") {
      sprite.frame = player.velocityY < 0 ? 0 : 1;
      return;
    }

    const animation = SPRITE_ANIMATIONS[nextState];
    sprite.timer += delta;
    while (sprite.timer >= animation.frameDuration) {
      sprite.timer -= animation.frameDuration;
      sprite.frame = (sprite.frame + 1) % animation.frames.length;
    }
  }

  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " "].includes(key)) {
      event.preventDefault();
    }
    keys.add(key);
    if (key === " " || key === "arrowup" || key === "w") {
      if (!event.repeat) jump();
    }
    if (key === "r") restart();
  });

  window.addEventListener("keyup", (event) => {
    keys.delete(event.key.toLowerCase());
  });

  window.addEventListener("blur", () => keys.clear());

  function updatePhase(delta) {
    phaseTime += delta;
    if (phaseTime >= currentPhase.duration) {
      phaseTime -= currentPhase.duration;
      const currentIndex = PHASES.indexOf(currentPhase);
      currentPhase = PHASES[(currentIndex + 1) % PHASES.length];
    }
  }

  function update(delta) {
    animationTime += delta;
    if (gameStatus !== "playing") return;
    updatePhase(delta);

    const movingLeft = keys.has("a") || keys.has("arrowleft");
    const movingRight = keys.has("d") || keys.has("arrowright");
    const direction = Number(movingRight) - Number(movingLeft);
    if (direction !== 0) {
      player.velocityX = moveTowards(
        player.velocityX,
        direction * PLAYER_SPEED,
        HORIZONTAL_ACCELERATION * delta
      );
    } else {
      player.velocityX = moveTowards(
        player.velocityX,
        0,
        HORIZONTAL_FRICTION * delta
      );
    }
    if (direction < 0) {
      player.facing = -1;
    }
    if (direction > 0) {
      player.facing = 1;
    }

    const previousBottom = getPlayerHitbox().bottom;
    player.x += player.velocityX * delta;
    const leftBoundary = 34;
    const rightBoundary = WIDTH - 34 - player.width;
    if (player.x < leftBoundary) {
      player.x = leftBoundary;
      player.velocityX = Math.max(0, player.velocityX);
    } else if (player.x > rightBoundary) {
      player.x = rightBoundary;
      player.velocityX = Math.min(0, player.velocityX);
    }

    player.velocityY += GRAVITY * delta;
    player.y += player.velocityY * delta;
    const movedHitbox = getPlayerHitbox();
    if (movedHitbox.top < 34) {
      player.y = 34 - player.hitbox.offsetY;
      player.velocityY = Math.max(0, player.velocityY);
    }
    player.grounded = false;

    for (const platform of platforms) {
      const hitbox = getPlayerHitbox();
      const overlapsX = hitbox.right > platform.x &&
        hitbox.left < platform.x + platform.width;
      const crossedTop = previousBottom <= platform.y &&
        hitbox.bottom >= platform.y;
      if (overlapsX && crossedTop && player.velocityY >= 0) {
        player.y = platform.y - player.hitbox.offsetY - player.hitbox.height;
        player.velocityY = 0;
        player.grounded = true;
      }
    }
    updatePlayerAnimation(delta);

    if (player.invulnerable > 0) {
      player.invulnerable = Math.max(0, player.invulnerable - delta);
    }
    if (currentPhase.name === "FIRING" && player.invulnerable === 0) {
      const inHotShaft = shafts.some((shaft) => overlapsRect(
        getPlayerHitbox(),
        { x: shaft.x + 7, y: 112, width: shaft.width - 14, height: FLOOR_Y - 112 }
      ));
      if (inHotShaft) {
        loseLife();
        return;
      }
    }

    if (getPlayerHitbox().top > HEIGHT + 30) {
      loseLife();
      return;
    }

    for (const seal of seals) {
      if (!seal.collected && overlapsRect(
        getPlayerHitbox(),
        { x: seal.x - 14, y: seal.y - 14, width: 28, height: 28 }
      )) {
        seal.collected = true;
      }
    }

    const allSealsCollected = seals.every((seal) => seal.collected);
    if (allSealsCollected && overlapsRect(getPlayerHitbox(), exit)) {
      gameStatus = "won";
    }
  }

  function loseLife() {
    lives -= 1;
    if (lives <= 0) {
      gameStatus = "lost";
      return;
    }
    player.x = 65;
    player.y = FLOOR_Y - player.height;
    player.velocityX = 0;
    player.velocityY = 0;
    player.grounded = true;
    player.invulnerable = 1.2;
    updatePlayerAnimation(0);
  }

  function drawBackground() {
    const wall = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    wall.addColorStop(0, "#3b2425");
    wall.addColorStop(0.55, "#512d29");
    wall.addColorStop(1, "#26191b");
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = ctx.createRadialGradient(500, 485, 20, 500, 485, 520);
    glow.addColorStop(0, currentPhase.name === "FIRING" ? "#ff6d3034" : "#f8a0441c");
    glow.addColorStop(1, "#f08c2000");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 90, WIDTH, HEIGHT - 90);

    ctx.save();
    ctx.beginPath();
    ctx.rect(28, 30, 904, 582);
    ctx.clip();
    for (let row = 0, y = 52; y < 570; row++, y += 38) {
      const offset = row % 2 === 0 ? 0 : 28;
      for (let x = 28 - offset; x < WIDTH; x += 56) {
        ctx.strokeStyle = row % 2 === 0 ? "#d28a5a20" : "#e19a6820";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, y + 2, 52, 34);
        ctx.fillStyle = "#ffcc8a08";
        ctx.fillRect(x + 6, y + 5, 3, 2);
      }
    }
    ctx.restore();

    drawShafts();
    ctx.strokeStyle = "#d89262";
    ctx.lineWidth = 5;
    ctx.strokeRect(28, 30, 904, 582);
    ctx.strokeStyle = "#f4c18b55";
    ctx.lineWidth = 1;
    ctx.strokeRect(36, 38, 888, 566);
    drawKilnArch();
  }

  function drawKilnArch() {
    ctx.save();
    ctx.strokeStyle = "#c17a52";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(115, 122);
    ctx.lineTo(115, 77);
    ctx.quadraticCurveTo(115, 49, 143, 49);
    ctx.lineTo(817, 49);
    ctx.quadraticCurveTo(845, 49, 845, 77);
    ctx.lineTo(845, 122);
    ctx.stroke();
    ctx.strokeStyle = "#ffd19b44";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawShafts() {
    shafts.forEach((shaft) => {
      const x = shaft.x;
      const top = 105;
      const bottom = FLOOR_Y;
      ctx.fillStyle = "#1b1518";
      ctx.fillRect(x, top, shaft.width, bottom - top);
      ctx.fillStyle = "#130f12";
      ctx.fillRect(x + 7, top + 8, shaft.width - 14, bottom - top - 8);

      const phasePulse = currentPhase.name === "FIRING" ? 0.65 : 0.25;
      const pulse = 0.3 + Math.sin(animationTime * 2.4 + shaft.seed) * 0.12 + phasePulse;
      const shaftGlow = ctx.createLinearGradient(x, 0, x + shaft.width, 0);
      shaftGlow.addColorStop(0, "#f0843820");
      shaftGlow.addColorStop(0.5, `rgba(255, 112, 43, ${Math.min(0.5, pulse)})`);
      shaftGlow.addColorStop(1, "#f0843820");
      ctx.fillStyle = shaftGlow;
      ctx.fillRect(x + 9, top + 18, shaft.width - 18, bottom - top - 18);

      ctx.fillStyle = "#a85c3d";
      ctx.fillRect(x - 5, top, 5, bottom - top);
      ctx.fillRect(x + shaft.width, top, 5, bottom - top);
      ctx.fillStyle = "#f2ae6b";
      for (let y = top + 28; y < bottom - 10; y += 74) {
        ctx.fillRect(x - 5, y, 5, 4);
        ctx.fillRect(x + shaft.width, y + 34, 5, 4);
      }
      if (currentPhase.name === "FIRING") {
        ctx.save();
        ctx.globalAlpha = 0.28 + Math.sin(animationTime * 8 + shaft.seed) * 0.1;
        ctx.fillStyle = "#ff7041";
        ctx.fillRect(x + 15, top + 20, 12, bottom - top - 30);
        ctx.restore();
      }
    });
  }

  function drawPlatforms() {
    platforms.forEach((platform) => {
      const body = ctx.createLinearGradient(0, platform.y, 0, platform.y + platform.height);
      body.addColorStop(0, "#c77e52");
      body.addColorStop(0.24, "#8c4c39");
      body.addColorStop(1, "#512f2d");
      ctx.fillStyle = body;
      ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
      ctx.fillStyle = "#f5bd7d";
      ctx.fillRect(platform.x, platform.y, platform.width, 4);
      ctx.fillStyle = "#442725";
      for (let x = platform.x + 14; x < platform.x + platform.width - 5; x += 34) {
        ctx.fillRect(x, platform.y + 8, 3, Math.max(4, platform.height - 11));
      }
      ctx.strokeStyle = "#edb77b75";
      ctx.lineWidth = 1;
      ctx.strokeRect(platform.x + 0.5, platform.y + 0.5, platform.width - 1, platform.height - 1);
    });
  }

  function drawSeal(seal, index) {
    if (seal.collected) return;
    const bob = Math.sin(animationTime * 3 + index) * 4;
    const y = seal.y + bob;
    const halo = ctx.createRadialGradient(seal.x, y, 2, seal.x, y, 23);
    halo.addColorStop(0, "#ffe8999c");
    halo.addColorStop(1, "#ffc65a00");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(seal.x, y, 23, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(seal.x, y);
    ctx.rotate(Math.sin(animationTime * 1.8 + index) * 0.12);
    ctx.fillStyle = "#ffdf8a";
    ctx.strokeStyle = "#fff2c4";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(9, -5);
    ctx.lineTo(7, 7);
    ctx.lineTo(0, 11);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-9, -5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8b503b";
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawExit() {
    const unlocked = seals.every((seal) => seal.collected);
    ctx.save();
    ctx.translate(exit.x, exit.y);
    ctx.fillStyle = "#382326";
    ctx.fillRect(0, 0, exit.width, exit.height);
    ctx.strokeStyle = unlocked ? "#f5d283" : "#8a6555";
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, exit.width - 3, exit.height - 3);
    ctx.fillStyle = unlocked ? "#f5d283" : "#a87558";
    ctx.beginPath();
    ctx.arc(exit.width / 2, exit.height / 2, unlocked ? 7 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (unlocked) {
      ctx.globalAlpha = 0.35 + Math.sin(animationTime * 5) * 0.15;
      ctx.fillStyle = "#ffe4a0";
      ctx.fillRect(-6, -7, exit.width + 12, exit.height + 14);
    }
    ctx.restore();
  }

  function drawPlayer() {
    if (player.invulnerable > 0 && Math.floor(animationTime * 12) % 2 === 0) return;
    const x = player.x;
    const y = player.y;
    const animation = SPRITE_ANIMATIONS[player.sprite.state];
    const frame = animation.frames[player.sprite.frame];

    ctx.save();
    ctx.translate(
      x + player.width / 2,
      y + player.height / 2 + frame.bob
    );
    ctx.rotate(frame.tilt);
    ctx.scale(player.facing, 1);
    ctx.translate(0, -player.height / 2);

    ctx.fillStyle = "#1d1215";
    ctx.beginPath();
    const footOffset = frame.foot * 0.4;
    ctx.ellipse(-5, 33 + footOffset, 4, 1.8, 0, 0, Math.PI * 2);
    ctx.ellipse(5, 33 - footOffset, 4, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#a85d43";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-8, 20);
    ctx.lineTo(-12, 23 + frame.arm);
    ctx.moveTo(8, 20);
    ctx.lineTo(12, 23 - frame.arm);
    ctx.stroke();

    const clay = ctx.createLinearGradient(-12, 8, 12, 31);
    clay.addColorStop(0, "#f2a66e");
    clay.addColorStop(0.45, "#cc704b");
    clay.addColorStop(1, "#8e473a");
    ctx.fillStyle = clay;
    ctx.beginPath();
    ctx.moveTo(-8, 8);
    ctx.quadraticCurveTo(-12, 18, -11, 28);
    ctx.quadraticCurveTo(-10, 34, 0, 34);
    ctx.quadraticCurveTo(10, 34, 11, 28);
    ctx.quadraticCurveTo(12, 18, 8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#f8c08a";
    ctx.beginPath();
    ctx.ellipse(0, 8, 9, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#9d503c";
    ctx.beginPath();
    ctx.ellipse(0, 8, 5.5, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#321c1b";
    ctx.beginPath();
    ctx.arc(3, 17, 1.4, 0, Math.PI * 2);
    ctx.arc(8, 17, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#713c31";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4, 22);
    ctx.quadraticCurveTo(7, 24, 10, 22);
    ctx.stroke();
    ctx.fillStyle = "#f9d79c";
    ctx.fillRect(-6, 28, 12, 2);
    ctx.restore();
  }

  function drawHud() {
    ctx.fillStyle = "#1b1217e8";
    ctx.fillRect(48, 47, 864, 48);
    ctx.strokeStyle = "#bd8059";
    ctx.lineWidth = 1;
    ctx.strokeRect(48.5, 47.5, 863, 47);

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("KILN PHASE", 65, 66);
    ctx.fillStyle = currentPhase.color;
    ctx.font = "bold 14px Segoe UI, sans-serif";
    ctx.fillText(currentPhase.name, 65, 82);

    const phaseWidth = 170;
    const phaseProgress = phaseTime / currentPhase.duration;
    ctx.fillStyle = "#513a36";
    ctx.fillRect(178, 71, phaseWidth, 7);
    ctx.fillStyle = currentPhase.color;
    ctx.fillRect(178, 71, phaseWidth * phaseProgress, 7);

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.fillText("FIRE SEALS", 408, 66);
    seals.forEach((seal, index) => {
      ctx.beginPath();
      ctx.arc(493 + index * 23, 76, 7, 0, Math.PI * 2);
      ctx.fillStyle = seal.collected ? "#ffdc87" : "#61443a";
      ctx.fill();
      ctx.strokeStyle = seal.collected ? "#fff0bd" : "#b77a55";
      ctx.stroke();
    });

    ctx.fillStyle = "#f7e6cb";
    ctx.fillText("POT HEALTH", 626, 66);
    for (let i = 0; i < 3; i++) {
      drawHeart(718 + i * 22, 76, i < lives);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#d7bca2";
    ctx.font = "12px Segoe UI, sans-serif";
    ctx.fillText(seals.every((seal) => seal.collected) ? "EXIT OPEN" : "EXIT LOCKED", 893, 78);
    ctx.textAlign = "left";
  }

  function drawHeart(x, y, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.65, 0.65);
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.bezierCurveTo(-15, -1, -8, -12, 0, -5);
    ctx.bezierCurveTo(8, -12, 15, -1, 0, 8);
    ctx.fillStyle = filled ? "#f47d68" : "#503a3a";
    ctx.fill();
    ctx.strokeStyle = filled ? "#ffc2a1" : "#9b7463";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawOverlay() {
    if (gameStatus === "playing") return;
    ctx.fillStyle = "#120d12bd";
    ctx.fillRect(28, 30, 904, 582);
    ctx.textAlign = "center";
    ctx.fillStyle = gameStatus === "won" ? "#ffe5a7" : "#ffb08e";
    ctx.font = "bold 38px Georgia, serif";
    ctx.fillText(gameStatus === "won" ? "A PERFECT FIRING" : "THE KILN WENT COLD", WIDTH / 2, 270);
    ctx.fillStyle = "#f7e6cb";
    ctx.font = "17px Segoe UI, sans-serif";
    ctx.fillText(gameStatus === "won" ? "All three seals are home. Beautiful work." : "Your little pot needs another try.", WIDTH / 2, 310);
    ctx.fillStyle = "#d7bca2";
    ctx.font = "14px Segoe UI, sans-serif";
    ctx.fillText("Press R or jump to play again", WIDTH / 2, 350);
    ctx.textAlign = "left";
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    drawPlatforms();
    drawExit();
    seals.forEach(drawSeal);
    drawPlayer();
    drawHud();
    drawOverlay();
  }

  function frame(timestamp) {
    const delta = lastFrame === 0 ? 0 : Math.min((timestamp - lastFrame) / 1000, 0.04);
    lastFrame = timestamp;
    update(delta);
    render();
    window.requestAnimationFrame(frame);
  }

  render();
  window.requestAnimationFrame(frame);
})();
