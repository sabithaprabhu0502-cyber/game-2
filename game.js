(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const FLOOR_Y = 570;
  const PLAYER_WIDTH = 27;
  const PLAYER_HEIGHT = 36;
  const PLAYER_LEFT_BOUNDARY = 34;
  const PLAYER_RIGHT_BOUNDARY = WIDTH - PLAYER_LEFT_BOUNDARY - PLAYER_WIDTH;
  const GRAVITY = 1800;
  const PLAYER_SPEED = 240;
  const HORIZONTAL_ACCELERATION = 1600;
  const HORIZONTAL_FRICTION = 1900;
  const JUMP_FORCE = -760;
  const KILN_TEMPERATURE_MIN = 600;
  const KILN_TEMPERATURE_MAX = 1050;
  const REQUIRED_TEMPERATURE_STABILITY = 0.8;
  const CALIBRATION_TEMPERATURE_TOLERANCE = 20;
  const REQUIRED_TARGET_VISIBILITY = 0.58;
  const FOG_VISIBILITY_RAMP_START =
    (1 - REQUIRED_TARGET_VISIBILITY) / 0.52;
  const FINAL_ELEVATION_PAIRS = [[0, 1], [1, 2], [0, 2]];
  const SCORE_REWARDS = {
    accurateMeasurement: 200,
    differenceAnswer: 50,
    nodeSynchronization: 300,
    hazardFreeCompletion: 400,
    calibrationBeforeFog: 350
  };
  const SOUND_EFFECTS = {
    step: [{ frequency: 105, endFrequency: 75, duration: 0.06, volume: 0.018, type: "triangle" }],
    jump: [{ frequency: 230, endFrequency: 390, duration: 0.14, volume: 0.028, type: "sine" }],
    activate: [{ frequency: 440, endFrequency: 660, duration: 0.18, volume: 0.035, type: "sine" }],
    stabilize: [{ frequency: 520, endFrequency: 760, duration: 0.22, volume: 0.035, type: "sine" }],
    calibrate: [
      { frequency: 480, endFrequency: 620, duration: 0.2, volume: 0.035, type: "triangle" },
      { frequency: 640, endFrequency: 880, duration: 0.24, volume: 0.03, type: "sine", delay: 0.1 }
    ],
    measure: [
      { frequency: 560, endFrequency: 740, duration: 0.18, volume: 0.035, type: "sine" },
      { frequency: 760, endFrequency: 980, duration: 0.2, volume: 0.03, type: "sine", delay: 0.09 }
    ],
    hazard: [{ frequency: 170, endFrequency: 58, duration: 0.38, volume: 0.045, type: "sawtooth" }],
    error: [{ frequency: 260, endFrequency: 150, duration: 0.18, volume: 0.025, type: "triangle" }]
  };
  const PHASES = [
    { name: "WARMING", duration: 5, color: "#f29b55", targetTemperature: 780 },
    { name: "FIRING", duration: 4, color: "#ff634b", targetTemperature: 930 },
    { name: "COOLING", duration: 5, color: "#8fc6c3", targetTemperature: 700 },
    { name: "READY", duration: 3, color: "#f3d283", targetTemperature: 760 }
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

  const kilnWall = {
    bounds: { x: 28, y: 30, width: 904, height: 582 },
    brick: { width: 56, height: 38 },
    colors: ["#3b2425", "#512d29", "#26191b"],
    arch: { left: 115, right: 845, top: 49, shoulder: 77, bottom: 122 }
  };
  const platforms = [
    { id: "kiln-floor", x: 45, y: FLOOR_Y, width: 870, height: 28 },
    { id: "lower-ledge", x: 92, y: 477, width: 208, height: 17 },
    { id: "middle-ledge", x: 370, y: 390, width: 205, height: 17 },
    { id: "upper-ledge", x: 625, y: 303, width: 207, height: 17 },
    { id: "crown-ledge", x: 770, y: 216, width: 132, height: 17 }
  ];
  const thermalCracks = [
    {
      id: "lower-crack", platformId: "lower-ledge", nodeId: "node-a", orientation: "horizontal",
      x: 130, y: 464, minX: 118, maxX: 274, minY: 454, maxY: 475,
      speedX: 62, speedY: 16, directionX: 1, directionY: -1,
      initialX: 130, initialY: 464, initialDirectionX: 1, initialDirectionY: -1,
      active: false, activePhase: "FIRING", activeFrom: 0, activeUntil: 2.1,
      collisionRadius: 17
    },
    {
      id: "middle-crack", platformId: "middle-ledge", nodeId: "node-b", orientation: "vertical",
      x: 475, y: 375, minX: 394, maxX: 548, minY: 363, maxY: 386,
      speedX: 28, speedY: 42, directionX: -1, directionY: 1,
      initialX: 475, initialY: 375, initialDirectionX: -1, initialDirectionY: 1,
      active: false, activePhase: "FIRING", activeFrom: 0.9, activeUntil: 3.1,
      collisionRadius: 16
    },
    {
      id: "upper-crack", platformId: "upper-ledge", nodeId: "node-c", orientation: "horizontal",
      x: 688, y: 290, minX: 650, maxX: 808, minY: 278, maxY: 300,
      speedX: 54, speedY: 20, directionX: 1, directionY: -1,
      initialX: 688, initialY: 290, initialDirectionX: 1, initialDirectionY: -1,
      active: false, activePhase: "FIRING", activeFrom: 1.8, activeUntil: 4,
      collisionRadius: 17
    }
  ];
  const shafts = [
    { id: "lower-flue", x: 315, y: 330, width: 42, height: FLOOR_Y - 330, seed: 0.4 },
    { id: "middle-flue", x: 568, y: 235, width: 42, height: FLOOR_Y - 235, seed: 2.2 },
    { id: "upper-flue", x: 822, y: 140, width: 42, height: FLOOR_Y - 140, seed: 4.1 }
  ];
  const measurementStations = [
    { id: "temperature", x: 47, y: 170, width: 42, height: 80, label: "TEMP", reading: "980C", value: 0.78, color: "#f39b5d" },
    { id: "draft", x: 871, y: 270, width: 42, height: 80, label: "DRAFT", reading: "0.8", value: 0.45, color: "#8fc6c3" },
    { id: "calibration-reset", x: 47, y: 395, width: 42, height: 80, label: "RESET", reading: "E", value: 0.62, color: "#f3d283", interactionRadius: 64 }
  ];
  const calibrationResetStation = measurementStations.find(
    (station) => station.id === "calibration-reset"
  );
  if (!calibrationResetStation) {
    throw new Error("Calibration reset station is missing");
  }
  const potteryObjects = [
    { id: "blue-urn", x: 145, y: 477, width: 22, height: 30, neck: 10, color: "#71989a", pattern: "bands" },
    { id: "glaze-vase", x: 531, y: 390, width: 25, height: 34, neck: 11, color: "#d68a5f", pattern: "waves" },
    { id: "clay-jar", x: 650, y: 303, width: 23, height: 31, neck: 12, color: "#ba7051", pattern: "dots" },
    { id: "kiln-amphora", x: 875, y: FLOOR_Y, width: 31, height: 43, neck: 13, color: "#8d727d", pattern: "bands" }
  ];
  const hypsometerNodes = [
    {
      id: "node-a", label: "Node A", letter: "A", x: 364, y: 351,
      width: 32, height: 34, interactionRadius: 58,
      elevation: 2.4, elevationReading: null,
      indicatorVisibility: 1,
      maxCalibrationAttempts: 3, calibrationAttempts: 3,
      activated: false, calibrated: false, calibrationComplete: false, calibrating: false,
      calibrationProgress: 0, measuring: false, measurementProgress: 0,
      measurementAccuracy: null, measurementPointsAwarded: false,
      measurementSelectedPosition: null,
      measurementTargetPosition: null, measured: false, result: null,
      tube: {
        active: false, temperature: 20, targetTemperature: 82, heatRate: 18,
        pressureReading: 980, targetPressure: 1005, ambientPressure: 980,
        pressureRate: 14, boilingPoint: 72, boiling: false, stabilized: false,
        stabilizationProgress: 0, stabilizationTimer: 0,
        stabilizationDuration: 1.4, liquidLevel: 0.12
      }
    },
    {
      id: "node-b", label: "Node B", letter: "B", x: 620, y: 264,
      width: 32, height: 34, interactionRadius: 58,
      elevation: 5.1, elevationReading: null,
      indicatorVisibility: 1,
      maxCalibrationAttempts: 3, calibrationAttempts: 3,
      activated: false, calibrated: false, calibrationComplete: false, calibrating: false,
      calibrationProgress: 0, measuring: false, measurementProgress: 0,
      measurementAccuracy: null, measurementPointsAwarded: false,
      measurementSelectedPosition: null,
      measurementTargetPosition: null, measured: false, result: null,
      tube: {
        active: false, temperature: 20, targetTemperature: 96, heatRate: 19,
        pressureReading: 980, targetPressure: 1016, ambientPressure: 980,
        pressureRate: 15, boilingPoint: 84, boiling: false, stabilized: false,
        stabilizationProgress: 0, stabilizationTimer: 0,
        stabilizationDuration: 1.6, liquidLevel: 0.12
      }
    },
    {
      id: "node-c", label: "Node C", letter: "C", x: 779, y: 177,
      width: 32, height: 34, interactionRadius: 58,
      elevation: 7.8, elevationReading: null,
      indicatorVisibility: 1,
      maxCalibrationAttempts: 3, calibrationAttempts: 3,
      activated: false, calibrated: false, calibrationComplete: false, calibrating: false,
      calibrationProgress: 0, measuring: false, measurementProgress: 0,
      measurementAccuracy: null, measurementPointsAwarded: false,
      measurementSelectedPosition: null,
      measurementTargetPosition: null, measured: false, result: null,
      tube: {
        active: false, temperature: 20, targetTemperature: 108, heatRate: 20,
        pressureReading: 980, targetPressure: 1032, ambientPressure: 980,
        pressureRate: 16, boilingPoint: 96, boiling: false, stabilized: false,
        stabilizationProgress: 0, stabilizationTimer: 0,
        stabilizationDuration: 1.8, liquidLevel: 0.12
      }
    }
  ];
  const movingPlatforms = [
    {
      id: "moving-lower-ledge", x: 130, y: 430, minX: 130, maxX: 215,
      width: 100, height: 12, direction: 1, speed: 34,
      previousX: 130, deltaX: 0
    },
    {
      id: "moving-middle-ledge", x: 470, y: 332, minX: 435, maxX: 470,
      width: 96, height: 12, direction: -1, speed: 28,
      previousX: 470, deltaX: 0
    },
    {
      id: "moving-upper-ledge", x: 705, y: 276, minX: 705, maxX: 760,
      width: 96, height: 12, direction: 1, speed: 32,
      previousX: 705, deltaX: 0
    }
  ];
  const allPlatforms = platforms.concat(movingPlatforms);
  const kilnObjectColliders = [
    ...measurementStations.map((station) => ({
      id: station.id,
      x: Math.max(station.x, PLAYER_LEFT_BOUNDARY + PLAYER_WIDTH),
      y: station.y,
      width: Math.min(
        station.x + station.width,
        PLAYER_RIGHT_BOUNDARY
      ) - Math.max(station.x, PLAYER_LEFT_BOUNDARY + PLAYER_WIDTH),
      height: station.height
    })),
    ...potteryObjects.map((pot) => ({
      id: pot.id,
      x: pot.x - pot.width / 2,
      y: pot.y - pot.height,
      width: pot.width,
      height: pot.height
    }))
  ];
  const allCollisionSurfaces = allPlatforms.concat(kilnObjectColliders);
  const movingTargets = hypsometerNodes.map((node, index) => {
    const shaft = shafts[index];
    const initialY = node.y + node.height / 2;
    return {
      id: `${node.id}-target`,
      nodeId: node.id,
      x: shaft.x + shaft.width / 2,
      y: initialY,
      minY: initialY - 32,
      maxY: initialY + 32,
      direction: index % 2 === 0 ? 1 : -1,
      speed: 22 + index * 6,
      collisionRadius: 9,
      playerContact: false
    };
  });
  const fog = {
    density: 0.12,
    maximumDensity: 1,
    densityGrowthRate: 0.014,
    direction: 1,
    speed: 9,
    visibility: 0.94,
    particles: Array.from({ length: 24 }, (_, index) => {
      const node = hypsometerNodes[index % hypsometerNodes.length];
      return {
        x: (index * 163 + 37) % WIDTH,
        y: node.y + node.height / 2 + ((index % 5) - 2) * 23,
        radius: 42 + (index % 4) * 13,
        opacity: 0.16 + (index % 3) * 0.025,
        speedFactor: 0.65 + (index % 4) * 0.14,
        phase: index * 1.7
      };
    })
  };
  const seals = [
    { x: 190, y: 446, collected: false },
    { x: 472, y: 359, collected: false },
    { x: 714, y: 272, collected: false }
  ];
  const exit = { x: 858, y: 177, width: 25, height: 39 };

  function validateMovingPlatformClearance() {
    movingPlatforms.forEach((platform) => {
      const sweptLeft = platform.minX;
      const sweptRight = platform.maxX + platform.width;
      const top = platform.y;
      const bottom = platform.y + platform.height;
      const riderLeft = platform.minX - player.width / 2;
      const riderRight = platform.maxX + platform.width + player.width / 2;
      const riderY = platform.y - player.height / 2;

      hypsometerNodes.forEach((node) => {
        const nodeX = node.x + node.width / 2;
        const nodeY = node.y + node.height / 2;
        const distanceX = nodeX < sweptLeft
          ? sweptLeft - nodeX
          : nodeX > sweptRight
            ? nodeX - sweptRight
            : 0;
        const distanceY = nodeY < top
          ? top - nodeY
          : nodeY > bottom
            ? nodeY - bottom
            : 0;
        const riderDistanceX = nodeX < riderLeft
          ? riderLeft - nodeX
          : nodeX > riderRight
            ? nodeX - riderRight
            : 0;
        if (distanceX * distanceX + distanceY * distanceY <=
              node.interactionRadius * node.interactionRadius ||
            riderDistanceX * riderDistanceX +
              (nodeY - riderY) * (nodeY - riderY) <=
            node.interactionRadius * node.interactionRadius) {
          throw new Error(`${platform.id} overlaps ${node.label}'s interaction zone`);
        }
      });
    });
  }

  const keys = new Set();
  const player = {
    x: 65,
    y: FLOOR_Y - PLAYER_HEIGHT,
    previousY: FLOOR_Y - PLAYER_HEIGHT,
    width: PLAYER_WIDTH,
    height: PLAYER_HEIGHT,
    hitbox: { offsetX: 0, offsetY: 0, width: PLAYER_WIDTH, height: PLAYER_HEIGHT },
    velocityX: 0,
    velocityY: 0,
    grounded: true,
    landedOn: "kiln-floor",
    facing: 1,
    invulnerable: 0,
    recoveryTimer: 0,
    selectedTargetNodeId: null,
    selectedTargetPosition: null,
    sprite: { state: "idle", frame: 0, timer: 0 }
  };
  validateMovingPlatformClearance();
  let gameStatus = "playing";
  let currentPhase = PHASES[0];
  let phaseTime = 0;
  let currentTemperature = 650;
  let targetTemperature = currentPhase.targetTemperature;
  let temperatureStability = 0;
  let comparisonVisible = false;
  let finalMeasurementUnlocked = false;
  let finalMeasurementComplete = false;
  let finalMeasurementResult = null;
  let finalPuzzleActive = false;
  let finalPuzzleProgress = 0;
  let finalPuzzleSelectedOption = 0;
  let finalPuzzleFeedback = "";
  let finalPuzzleFeedbackSuccess = false;
  let thermalWarningTimer = 0;
  let thermalWarningMessage = "";
  let calibrationFeedbackMessage = "ACTIVATE NODE A";
  let calibrationFeedbackSuccess = false;
  let calibrationFeedbackTimer = 0;
  let fogChallengeFailed = false;
  let lives = 3;
  let totalScore = 0;
  let hazardHits = 0;
  let synchronizationBonusAwarded = false;
  let fogCalibrationBonusAwarded = false;
  let hazardAvoidanceBonusAwarded = false;
  let scoreFeedbackMessage = "";
  let scoreFeedbackTimer = 0;
  let lastFrame = 0;
  let animationTime = 0;
  let audioContext = null;
  let audioResumePromise = null;
  let footstepTimer = 0;
  let thermalFlashTimer = 0;
  const visualParticles = [];
  const MAX_VISUAL_PARTICLES = 96;

  function initializeAudio() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return;

    if (!audioContext) {
      try {
        audioContext = new AudioContextConstructor();
      } catch (error) {
        console.warn("Web Audio could not be initialized", error);
        return;
      }
    }

    if (audioContext.state === "suspended" && !audioResumePromise) {
      audioResumePromise = audioContext.resume().then(
        () => {
          audioResumePromise = null;
          return true;
        },
        (error) => {
          audioResumePromise = null;
          console.warn("Web Audio could not be resumed", error);
          return false;
        }
      );
    }
  }

  function playSound(effect) {
    if (!audioContext) return;
    if (audioContext.state === "suspended") {
      initializeAudio();
      if (audioResumePromise) {
        audioResumePromise.then((resumed) => {
          if (resumed) playSound(effect);
        });
      }
      return;
    }
    if (audioContext.state !== "running") return;
    const notes = SOUND_EFFECTS[effect];
    if (!notes) return;

    const startTime = audioContext.currentTime;
    notes.forEach((note) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      const noteStart = startTime + (note.delay || 0);
      const noteEnd = noteStart + note.duration;
      oscillator.type = note.type;
      oscillator.frequency.setValueAtTime(note.frequency, noteStart);
      oscillator.frequency.exponentialRampToValueAtTime(note.endFrequency, noteEnd);
      gain.gain.setValueAtTime(0.0001, noteStart);
      gain.gain.exponentialRampToValueAtTime(note.volume, noteStart + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteEnd);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(noteStart);
      oscillator.stop(noteEnd + 0.02);
    });
  }

  function spawnParticles(x, y, count, color, spread) {
    for (let index = 0; index < count; index++) {
      if (visualParticles.length >= MAX_VISUAL_PARTICLES) {
        visualParticles.shift();
      }
      const lifetime = 0.28 + Math.random() * 0.28;
      visualParticles.push({
        x,
        y,
        velocityX: (Math.random() - 0.5) * spread * 2,
        velocityY: -Math.random() * spread,
        gravity: 42 + Math.random() * 35,
        size: 1 + Math.random() * 2,
        color,
        lifetime,
        remaining: lifetime
      });
    }
  }

  function updateVisualParticles(delta) {
    for (let index = visualParticles.length - 1; index >= 0; index--) {
      const particle = visualParticles[index];
      particle.x += particle.velocityX * delta;
      particle.y += particle.velocityY * delta;
      particle.velocityY += particle.gravity * delta;
      particle.remaining -= delta;
      if (particle.remaining <= 0) visualParticles.splice(index, 1);
    }
  }

  function drawVisualParticles() {
    ctx.save();
    visualParticles.forEach((particle) => {
      ctx.globalAlpha = particle.remaining / particle.lifetime;
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function updateFootsteps(delta) {
    if (!player.grounded || Math.abs(player.velocityX) < 70 ||
        player.recoveryTimer > 0) {
      footstepTimer = 0;
      return;
    }

    footstepTimer -= delta;
    if (footstepTimer <= 0) {
      playSound("step");
      spawnParticles(
        player.x + player.width / 2,
        player.y + player.height - 2,
        2,
        "#c89868",
        20
      );
      footstepTimer = 0.34;
    }
  }

  function awardScore(points, reason) {
    if (points <= 0) return;
    totalScore += points;
    scoreFeedbackMessage = `+${points} ${reason}`;
    scoreFeedbackTimer = 2.2;
  }

  function restart() {
    keys.clear();
    player.x = 65;
    player.y = FLOOR_Y - player.height;
    player.previousY = player.y;
    player.velocityX = 0;
    player.velocityY = 0;
    player.grounded = true;
    player.landedOn = "kiln-floor";
    player.facing = 1;
    player.invulnerable = 0;
    player.recoveryTimer = 0;
    player.selectedTargetNodeId = null;
    player.selectedTargetPosition = null;
    player.sprite.state = "idle";
    player.sprite.frame = 0;
    player.sprite.timer = 0;
    footstepTimer = 0;
    thermalFlashTimer = 0;
    visualParticles.length = 0;
    totalScore = 0;
    hazardHits = 0;
    synchronizationBonusAwarded = false;
    fogCalibrationBonusAwarded = false;
    hazardAvoidanceBonusAwarded = false;
    scoreFeedbackMessage = "";
    scoreFeedbackTimer = 0;
    hypsometerNodes.forEach((node) => {
      node.indicatorVisibility = 1;
      node.activated = false;
      node.calibrated = false;
      node.calibrationComplete = false;
      node.calibrating = false;
      node.calibrationProgress = 0;
      node.calibrationAttempts = node.maxCalibrationAttempts;
      node.measuring = false;
      node.measurementProgress = 0;
      node.measurementAccuracy = null;
      node.measurementPointsAwarded = false;
      node.measurementSelectedPosition = null;
      node.measurementTargetPosition = null;
      node.measured = false;
      node.result = null;
      node.elevationReading = null;
      node.tube.active = false;
      node.tube.temperature = 20;
      node.tube.pressureReading = node.tube.ambientPressure;
      node.tube.boiling = false;
      node.tube.stabilized = false;
      node.tube.stabilizationProgress = 0;
      node.tube.stabilizationTimer = 0;
      node.tube.liquidLevel = 0.12;
    });
    thermalCracks.forEach((crack) => {
      crack.x = crack.initialX;
      crack.y = crack.initialY;
      crack.directionX = crack.initialDirectionX;
      crack.directionY = crack.initialDirectionY;
      crack.active = false;
    });
    movingTargets.forEach((target, index) => {
      const node = hypsometerNodes[index];
      target.y = node.y + node.height / 2;
      target.direction = index % 2 === 0 ? 1 : -1;
      target.playerContact = false;
    });
    fog.density = 0.12;
    fog.visibility = 1 - fog.density * 0.52;
    fog.direction = 1;
    fog.particles.forEach((particle, index) => {
      const node = hypsometerNodes[index % hypsometerNodes.length];
      particle.x = (index * 163 + 37) % WIDTH;
      particle.y = node.y + node.height / 2 + ((index % 5) - 2) * 23;
    });
    movingPlatforms.forEach((platform, index) => {
      platform.direction = index === 1 ? -1 : 1;
      platform.x = platform.direction > 0 ? platform.minX : platform.maxX;
      platform.previousX = platform.x;
      platform.deltaX = 0;
    });
    seals.forEach((seal) => { seal.collected = false; });
    gameStatus = "playing";
    currentPhase = PHASES[0];
    phaseTime = 0;
    currentTemperature = 650;
    targetTemperature = currentPhase.targetTemperature;
    temperatureStability = 0;
    comparisonVisible = false;
    finalMeasurementUnlocked = false;
    finalMeasurementComplete = false;
    finalMeasurementResult = null;
    finalPuzzleActive = false;
    finalPuzzleProgress = 0;
    finalPuzzleSelectedOption = 0;
    finalPuzzleFeedback = "";
    finalPuzzleFeedbackSuccess = false;
    thermalWarningTimer = 0;
    thermalWarningMessage = "";
    calibrationFeedbackMessage = "ACTIVATE NODE A";
    calibrationFeedbackSuccess = false;
    calibrationFeedbackTimer = 0;
    fogChallengeFailed = false;
    lives = 3;
  }

  function jump() {
    if (gameStatus === "won" || gameStatus === "lost") {
      restart();
      return;
    }
    if (player.recoveryTimer > 0) return;
    if (player.grounded) {
      player.velocityY = JUMP_FORCE;
      player.grounded = false;
      playSound("jump");
      spawnParticles(
        player.x + player.width / 2,
        player.y + player.height,
        5,
        "#e2b87e",
        36
      );
    }
  }

  function getNearbyHypsometerNode() {
    const playerX = player.x + player.width / 2;
    const playerY = player.y + player.height / 2;
    let nearestNode = null;
    let nearestDistance = Infinity;

    hypsometerNodes.forEach((node) => {
      const nodeX = node.x + node.width / 2;
      const nodeY = node.y + node.height / 2;
      const distance = Math.hypot(playerX - nodeX, playerY - nodeY);
      if (distance <= node.interactionRadius && distance < nearestDistance) {
        nearestNode = node;
        nearestDistance = distance;
      }
    });
    return nearestNode;
  }

  function isNearFinalMeasurementStation() {
    const playerX = player.x + player.width / 2;
    const playerY = player.y + player.height / 2;
    const stationX = exit.x + exit.width / 2;
    const stationY = exit.y + exit.height / 2;
    return Math.hypot(playerX - stationX, playerY - stationY) <= 64;
  }

  function isNearCalibrationResetStation() {
    const playerX = player.x + player.width / 2;
    const playerY = player.y + player.height / 2;
    const stationX = calibrationResetStation.x + calibrationResetStation.width / 2;
    const stationY = calibrationResetStation.y + calibrationResetStation.height / 2;
    return Math.hypot(playerX - stationX, playerY - stationY) <=
      calibrationResetStation.interactionRadius;
  }

  function resetCalibrationAttempts() {
    let restoredAttempts = false;
    hypsometerNodes.forEach((node) => {
      if (node.calibrationAttempts < node.maxCalibrationAttempts) {
        node.calibrationAttempts = node.maxCalibrationAttempts;
        restoredAttempts = true;
      }
    });

    setCalibrationFeedback(
      restoredAttempts
        ? "CALIBRATION ATTEMPTS RESTORED"
        : "ALL CALIBRATION ATTEMPTS ARE AVAILABLE",
      true
    );
    if (restoredAttempts) playSound("activate");
  }

  function failCalibrationAttempt(node, reason) {
    if (node.calibrationAttempts <= 0) return;
    playSound("error");
    spawnParticles(node.x + node.width / 2, node.y + node.height / 2, 6, "#ff9a76", 42);
    node.calibrationAttempts -= 1;
    node.calibrating = false;
    node.calibrationProgress = 0;
    setCalibrationFeedback(
      node.calibrationAttempts > 0
        ? `${node.label.toUpperCase()} FAILED: ${reason} - ${node.calibrationAttempts} LEFT`
        : `${node.label.toUpperCase()} LOCKED - USE RESET STATION`,
      false
    );
  }

  function getMovingTargetForNode(node) {
    return movingTargets.find((target) => target.nodeId === node.id);
  }

  function getNextCalibrationNode() {
    return hypsometerNodes.find((node) => !node.calibrationComplete) || null;
  }

  function getNextActivationNode() {
    return hypsometerNodes.find((node) => !node.activated) || null;
  }

  function isCalibrationTemperatureValid() {
    const temperatureRange = getCalibrationTemperatureRange();
    return temperatureStability >= REQUIRED_TEMPERATURE_STABILITY &&
      currentTemperature >= temperatureRange.minimum &&
      currentTemperature <= temperatureRange.maximum;
  }

  function getCalibrationTemperatureRange() {
    return {
      minimum: targetTemperature - CALIBRATION_TEMPERATURE_TOLERANCE,
      maximum: targetTemperature + CALIBRATION_TEMPERATURE_TOLERANCE
    };
  }

  function getCalibrationTemperatureRangeText() {
    const range = getCalibrationTemperatureRange();
    return `${Math.round(range.minimum)}-${Math.round(range.maximum)} C`;
  }

  function setCalibrationFeedback(message, success) {
    calibrationFeedbackMessage = message;
    calibrationFeedbackSuccess = success;
    calibrationFeedbackTimer = 2.4;
  }

  function getCalibrationAttemptSummary() {
    return hypsometerNodes
      .map((node) =>
        `${node.letter}:${node.calibrationAttempts}/${node.maxCalibrationAttempts}`
      )
      .join(" ");
  }

  function getCalibrationSequenceInstruction(node) {
    if (!node.activated) return `ACTIVATE ${node.label}`;
    if (!node.tube.stabilized) return `WAIT FOR ${node.label.toUpperCase()} STABILIZATION`;
    if (!isCalibrationTemperatureValid()) {
      return "WAIT FOR CALIBRATION TEMPERATURE";
    }
    return `CALIBRATE ${node.label}`;
  }

  function selectTargetForNode(node) {
    const target = getMovingTargetForNode(node);
    if (!target) return null;
    if (player.selectedTargetNodeId !== node.id) {
      player.selectedTargetNodeId = node.id;
      player.selectedTargetPosition = target.y;
    }
    return target;
  }

  function adjustTargetAim(direction) {
    if (gameStatus !== "playing" || player.recoveryTimer > 0) return;
    const node = getNearbyHypsometerNode();
    if (!node || node.measuring) return;
    const target = selectTargetForNode(node);
    if (!target) return;

    player.selectedTargetPosition = Math.max(
      target.minY,
      Math.min(target.maxY, player.selectedTargetPosition + direction * 8)
    );
  }

  function getTargetPositionAccuracy(node, selectedPosition, targetPosition) {
    const target = getMovingTargetForNode(node);
    if (!target) return 0;
    const halfRange = (target.maxY - target.minY) / 2;
    return Math.max(0, 1 - Math.abs(selectedPosition - targetPosition) / halfRange);
  }

  function interactWithNearestHypsometerNode() {
    if (gameStatus !== "playing" || player.recoveryTimer > 0) return;
    if (finalPuzzleActive) {
      submitFinalElevationAnswer();
      return;
    }
    if (finalMeasurementUnlocked &&
        !finalMeasurementComplete &&
        isNearFinalMeasurementStation()) {
      finalPuzzleActive = true;
      finalPuzzleFeedback = "Select the correct difference, then press E to submit.";
      finalPuzzleFeedbackSuccess = true;
      return;
    }
    if (isNearCalibrationResetStation()) {
      resetCalibrationAttempts();
      return;
    }

    const node = getNearbyHypsometerNode();
    if (!node) return;
    const target = selectTargetForNode(node);

    if (!node.activated) {
      const nextActivationNode = getNextActivationNode();
      if (nextActivationNode !== node) {
        setCalibrationFeedback(
          `ACTIVATE ${nextActivationNode.label.toUpperCase()} FIRST`,
          false
        );
        return;
      }
      node.activated = true;
      node.tube.active = true;
      playSound("activate");
      spawnParticles(
        node.x + node.width / 2,
        node.y - 23,
        9,
        "#f3d283",
        48
      );
      setCalibrationFeedback(
        `${node.label.toUpperCase()} ACTIVATED - STABILIZE TUBE`,
        true
      );
      return;
    }

    if (!node.calibrationComplete) {
      const nextCalibrationNode = getNextCalibrationNode();
      if (nextCalibrationNode !== node) {
        if (node.calibrationAttempts <= 0) {
          setCalibrationFeedback(
            `${node.label.toUpperCase()} LOCKED - USE RESET STATION`,
            false
          );
        } else {
          failCalibrationAttempt(
            node,
            `CALIBRATE ${nextCalibrationNode.label.toUpperCase()} FIRST`
          );
        }
      } else if (node.calibrationAttempts <= 0) {
        setCalibrationFeedback(
          `${node.label.toUpperCase()} LOCKED - USE RESET STATION`,
          false
        );
      } else if (!node.tube.stabilized) {
        failCalibrationAttempt(node, "TUBE NOT STABLE");
      } else if (!isCalibrationTemperatureValid()) {
        failCalibrationAttempt(
          node,
          `TEMP OUT OF RANGE (${getCalibrationTemperatureRangeText()})`
        );
      } else if (node.calibrating) {
        setCalibrationFeedback(
          `${node.label.toUpperCase()} CALIBRATION IN PROGRESS`,
          true
        );
      } else {
        node.calibrating = true;
        setCalibrationFeedback(
          `${node.label.toUpperCase()} CALIBRATION STARTED`,
          true
        );
      }
      return;
    }

    if (node.tube.stabilized &&
        !node.measuring &&
        (!node.measured || getNodeMeasurementStatus(node) === "INCORRECT")) {
      if (node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY) {
        return;
      }
      node.measured = false;
      node.result = null;
      node.elevationReading = null;
      node.measurementSelectedPosition = player.selectedTargetPosition;
      node.measurementTargetPosition = target.y;
      node.measurementAccuracy = getTargetPositionAccuracy(
        node,
        node.measurementSelectedPosition,
        node.measurementTargetPosition
      );
      node.measuring = true;
      node.measurementProgress = 0;
      setCalibrationFeedback(`${node.label.toUpperCase()} MEASUREMENT STARTED`, true);
    }
  }

  function updateHypsometerTube(tube, delta) {
    if (!tube.active || tube.stabilized) return;

    tube.temperature = moveTowards(
      tube.temperature,
      tube.targetTemperature,
      tube.heatRate * delta
    );
    const temperatureProgress =
      (tube.temperature - 20) / (tube.targetTemperature - 20);
    const pressureTarget = tube.ambientPressure +
      (tube.targetPressure - tube.ambientPressure) * temperatureProgress;
    tube.pressureReading = moveTowards(
      tube.pressureReading,
      pressureTarget,
      tube.pressureRate * delta
    );
    tube.boiling = tube.temperature >= tube.boilingPoint;

    const temperatureSettled = tube.temperature >= tube.targetTemperature - 0.05;
    const pressureSettled = Math.abs(tube.pressureReading - tube.targetPressure) < 0.25;
    const isReadyToSettle = temperatureSettled && pressureSettled;
    if (isReadyToSettle) {
      tube.stabilizationTimer += delta;
    } else {
      tube.stabilizationTimer = 0;
    }

    const pressureProgress = Math.max(0, Math.min(
      1,
      (tube.pressureReading - tube.ambientPressure) /
        (tube.targetPressure - tube.ambientPressure)
    ));
    const warmupProgress = Math.max(0, Math.min(1, Math.min(temperatureProgress, pressureProgress)));
    const holdProgress = Math.min(1, tube.stabilizationTimer / tube.stabilizationDuration);
    tube.stabilizationProgress = isReadyToSettle
      ? 0.75 + holdProgress * 0.25
      : warmupProgress * 0.75;
    tube.stabilized = isReadyToSettle && holdProgress >= 1;
    if (tube.stabilized) tube.boiling = false;

    tube.liquidLevel = Math.max(0.12, Math.min(0.88, 0.12 + pressureProgress * 0.72));
  }

  function updateNodeCalibration(node, delta) {
    if (!node.calibrating ||
        node.calibrated ||
        node.calibrationAttempts <= 0 ||
        !node.tube.stabilized ||
        !isCalibrationTemperatureValid()) {
      return;
    }

    node.calibrationProgress = Math.min(1, node.calibrationProgress + delta / 1.25);
    if (node.calibrationProgress >= 1) {
      node.calibrating = false;
      node.calibrated = true;
      node.calibrationComplete = true;
    }
  }

  function updateNodeMeasurement(node, delta) {
    if (!node.measuring) return;
    if (!node.calibrated || !node.tube.stabilized) {
      node.measuring = false;
      node.measurementProgress = 0;
      return;
    }
    if (node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY) return;

    node.measurementProgress = Math.min(1, node.measurementProgress + delta / 1.1);
    if (node.measurementProgress >= 1) {
      const target = getMovingTargetForNode(node);
      const halfRange = (target.maxY - target.minY) / 2;
      const positionError = node.measurementSelectedPosition - node.measurementTargetPosition;
      node.measuring = false;
      node.measured = true;
      node.result = `${node.tube.pressureReading.toFixed(1)} hPa / ${Math.round(node.measurementAccuracy * 100)}% ACC`;
      node.elevationReading = node.elevation +
        (-positionError / halfRange) * 0.2;
    }
  }

  function moveTowards(value, target, amount) {
    if (value < target) return Math.min(value + amount, target);
    return Math.max(value - amount, target);
  }

  function getPlayerHitboxAt(x, y) {
    const { offsetX, offsetY, width, height } = player.hitbox;
    return {
      left: x + offsetX,
      top: y + offsetY,
      right: x + offsetX + width,
      bottom: y + offsetY + height
    };
  }

  function getPlayerHitbox() {
    return getPlayerHitboxAt(player.x, player.y);
  }

  function overlapsRect(hitbox, rect) {
    return hitbox.right > rect.x &&
      hitbox.left < rect.x + rect.width &&
      hitbox.bottom > rect.y &&
      hitbox.top < rect.y + rect.height;
  }

  function aabbIntersects(first, second) {
    return first.left < second.right &&
      first.right > second.left &&
      first.top < second.bottom &&
      first.bottom > second.top;
  }

  function circleIntersectsAabb(circle, bounds) {
    const closestX = Math.max(bounds.left, Math.min(circle.x, bounds.right));
    const closestY = Math.max(bounds.top, Math.min(circle.y, bounds.bottom));
    const distanceX = circle.x - closestX;
    const distanceY = circle.y - closestY;
    return distanceX * distanceX + distanceY * distanceY <=
      circle.radius * circle.radius;
  }

  function crackIntersectsAabb(crack, bounds) {
    let distanceX = 0;
    let distanceY = 0;
    if (crack.orientation === "vertical") {
      const lineTop = crack.y - 20;
      const lineBottom = crack.y + 20;
      distanceY = lineBottom < bounds.top
        ? bounds.top - lineBottom
        : lineTop > bounds.bottom
          ? lineTop - bounds.bottom
          : 0;
      distanceX = crack.x < bounds.left
        ? bounds.left - crack.x
        : crack.x > bounds.right
          ? crack.x - bounds.right
          : 0;
    } else {
      const lineLeft = crack.x - 22;
      const lineRight = crack.x + 22;
      distanceX = lineRight < bounds.left
        ? bounds.left - lineRight
        : lineLeft > bounds.right
          ? lineLeft - bounds.right
          : 0;
      distanceY = crack.y < bounds.top
        ? bounds.top - crack.y
        : crack.y > bounds.bottom
          ? crack.y - bounds.bottom
          : 0;
    }
    return distanceX * distanceX + distanceY * distanceY <=
      crack.collisionRadius * crack.collisionRadius;
  }

  function getObjectBounds(object) {
    return {
      left: object.x,
      top: object.y,
      right: object.x + object.width,
      bottom: object.y + object.height
    };
  }

  function resolveHorizontalObjectCollisions(previousHitbox) {
    for (const object of kilnObjectColliders) {
      const bounds = getObjectBounds(object);
      const currentHitbox = getPlayerHitbox();
      const overlapsVertically = currentHitbox.bottom > bounds.top &&
        currentHitbox.top < bounds.bottom;
      if (!overlapsVertically || !aabbIntersects(currentHitbox, bounds)) continue;

      if (player.velocityX > 0 && previousHitbox.right <= bounds.left) {
        player.x = bounds.left - player.hitbox.offsetX - player.hitbox.width;
        player.velocityX = 0;
      } else if (player.velocityX < 0 && previousHitbox.left >= bounds.right) {
        player.x = bounds.right - player.hitbox.offsetX;
        player.velocityX = 0;
      }
    }
  }

  function resolveObjectHeadCollision(previousHitbox) {
    if (player.velocityY >= 0) return;
    let nearestCeiling = null;
    let nearestDistance = Infinity;
    const currentHitbox = getPlayerHitbox();

    for (const object of kilnObjectColliders) {
      const bounds = getObjectBounds(object);
      const crossedBottom = previousHitbox.top >= bounds.bottom &&
        currentHitbox.top <= bounds.bottom;
      const horizontalOverlap = currentHitbox.right > bounds.left &&
        currentHitbox.left < bounds.right;
      const distance = previousHitbox.top - bounds.bottom;
      if (crossedBottom && horizontalOverlap && distance < nearestDistance) {
        nearestCeiling = bounds;
        nearestDistance = distance;
      }
    }

    if (nearestCeiling) {
      player.y = nearestCeiling.bottom - player.hitbox.offsetY;
      player.velocityY = 0;
    }
  }

  function resolveKilnObjectOverlap(previousHitbox) {
    for (const object of kilnObjectColliders) {
      const bounds = getObjectBounds(object);
      const currentHitbox = getPlayerHitbox();
      if (!aabbIntersects(currentHitbox, bounds)) continue;

      const overlapLeft = currentHitbox.right - bounds.left;
      const overlapRight = bounds.right - currentHitbox.left;
      const overlapTop = currentHitbox.bottom - bounds.top;
      const overlapBottom = bounds.bottom - currentHitbox.top;

      if (previousHitbox.right <= bounds.left) {
        player.x -= overlapLeft;
        player.velocityX = 0;
      } else if (previousHitbox.left >= bounds.right) {
        player.x += overlapRight;
        player.velocityX = 0;
      } else if (player.velocityY >= 0 && previousHitbox.bottom <= bounds.top) {
        player.y -= overlapTop;
        player.velocityY = 0;
        player.grounded = true;
        player.landedOn = object.id;
      } else if (player.velocityY < 0 && previousHitbox.top >= bounds.bottom) {
        player.y += overlapBottom;
        player.velocityY = 0;
      } else if (Math.min(overlapLeft, overlapRight) <
          Math.min(overlapTop, overlapBottom)) {
        const pushLeft = overlapLeft < overlapRight;
        player.x += pushLeft ? -overlapLeft : overlapRight;
        player.velocityX = 0;
      } else {
        const pushUp = player.velocityY >= 0;
        player.y += pushUp ? -overlapTop : overlapBottom;
        player.velocityY = 0;
        if (pushUp) {
          player.grounded = true;
          player.landedOn = object.id;
        }
      }
    }
  }

  function updateMovingTargetContacts(playerHitbox) {
    movingTargets.forEach((target) => {
      target.playerContact = circleIntersectsAabb({
        x: target.x,
        y: target.y,
        radius: target.collisionRadius
      }, playerHitbox);
    });
  }

  function resolvePlayerHazardCollision(playerHitbox) {
    let collisionEvent = null;
    if (currentPhase.name === "FIRING") {
      const shaft = shafts.find((entry) => overlapsRect(
        playerHitbox,
        { x: entry.x + 7, y: entry.y, width: entry.width - 14, height: entry.height }
      ));
      if (shaft && player.invulnerable === 0) {
        collisionEvent = { type: "hot-shaft" };
      }
    }

    if (!collisionEvent && player.invulnerable === 0) {
      const crack = thermalCracks.find((entry) =>
        entry.active && crackIntersectsAabb(entry, playerHitbox)
      );
      if (crack) collisionEvent = { type: "thermal-crack", crack };
    }

    if (!collisionEvent && playerHitbox.top > HEIGHT + 30) {
      collisionEvent = { type: "fall" };
    }

    if (!collisionEvent) return false;
    if (collisionEvent.type === "thermal-crack") {
      handleThermalCrackHit(collisionEvent.crack);
    } else {
      loseLife();
    }
    return true;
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
    initializeAudio();
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " "].includes(key)) {
      event.preventDefault();
    }
    if (finalPuzzleActive) {
      if (["1", "2", "3"].includes(key)) {
        finalPuzzleSelectedOption = Number(key) - 1;
      } else if (key === "e" && !event.repeat) {
        submitFinalElevationAnswer();
      } else if (key === "escape") {
        finalPuzzleActive = false;
        keys.clear();
      } else if (key === "r") {
        restart();
      }
      return;
    }
    keys.add(key);
    if (key === " " || key === "arrowup" || key === "w") {
      if (!event.repeat) jump();
    }
    if ((key === "i" || key === "k") && !event.repeat) {
      adjustTargetAim(key === "i" ? -1 : 1);
    }
    if (key === "e" && !event.repeat) {
      interactWithNearestHypsometerNode();
    }
    if (key === "c" && !event.repeat && !finalPuzzleActive) {
      comparisonVisible = !comparisonVisible;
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
      targetTemperature = currentPhase.targetTemperature;
    }
  }

  function updateKilnTemperature(delta) {
    const response = 1 - Math.exp(-0.9 * delta);
    currentTemperature += (targetTemperature - currentTemperature) * response;
    const temperatureError = Math.abs(targetTemperature - currentTemperature);
    temperatureStability = Math.max(0, Math.min(1, 1 - temperatureError / 100));
  }

  function updateThermalCracks(delta) {
    thermalCracks.forEach((crack) => {
      crack.x += crack.speedX * crack.directionX * delta;
      crack.y += crack.speedY * crack.directionY * delta;

      if (crack.x < crack.minX || crack.x > crack.maxX) {
        crack.x = Math.max(crack.minX, Math.min(crack.maxX, crack.x));
        crack.directionX *= -1;
      }
      if (crack.y < crack.minY || crack.y > crack.maxY) {
        crack.y = Math.max(crack.minY, Math.min(crack.maxY, crack.y));
        crack.directionY *= -1;
      }

      crack.active = currentPhase.name === crack.activePhase &&
        phaseTime >= crack.activeFrom &&
        phaseTime < crack.activeUntil;
    });
  }

  function updateFog(delta) {
    fog.density = Math.min(
      fog.maximumDensity,
      fog.density + fog.densityGrowthRate * delta
    );
    if (fog.density <= FOG_VISIBILITY_RAMP_START) {
      fog.visibility = 1 - fog.density * 0.52;
    } else {
      const remainingVisibility = Math.max(
        0,
        (fog.maximumDensity - fog.density) /
          (fog.maximumDensity - FOG_VISIBILITY_RAMP_START)
      );
      fog.visibility = REQUIRED_TARGET_VISIBILITY * remainingVisibility;
    }
    fog.particles.forEach((particle) => {
      particle.x += fog.direction * fog.speed * particle.speedFactor * delta;
      particle.y += Math.sin(animationTime * 0.35 + particle.phase) * 1.2 * delta;

      if (fog.direction > 0 && particle.x - particle.radius > WIDTH) {
        particle.x = -particle.radius;
      } else if (fog.direction < 0 && particle.x + particle.radius < 0) {
        particle.x = WIDTH + particle.radius;
      }
    });
  }

  function updateMovingPlatforms(delta) {
    movingPlatforms.forEach((platform) => {
      platform.previousX = platform.x;
      platform.x += platform.direction * platform.speed * delta;
      if (platform.x < platform.minX || platform.x > platform.maxX) {
        platform.x = Math.max(platform.minX, Math.min(platform.maxX, platform.x));
        platform.direction *= -1;
      }
      platform.deltaX = platform.x - platform.previousX;
    });
  }

  function updateMovingTargets(delta) {
    movingTargets.forEach((target) => {
      target.y += target.direction * target.speed * delta;
      if (target.y < target.minY || target.y > target.maxY) {
        target.y = Math.max(target.minY, Math.min(target.maxY, target.y));
        target.direction *= -1;
      }
    });
  }

  function updateTargetVisibility(delta) {
    hypsometerNodes.forEach((node) => {
      const movingTarget = getMovingTargetForNode(node);
      const targetX = movingTarget.x;
      const targetY = movingTarget.y;
      let localFogOcclusion = 0;

      fog.particles.forEach((particle) => {
        const normalizedX = (targetX - particle.x) / (particle.radius * 1.55);
        const normalizedY = (targetY - particle.y) / (particle.radius * 0.62);
        const distance = Math.hypot(normalizedX, normalizedY);
        if (distance < 1) {
          localFogOcclusion += (1 - distance) *
            particle.opacity *
            fog.density *
            1.2;
        }
      });

      const targetVisibility = Math.max(0, fog.visibility - localFogOcclusion);
      node.indicatorVisibility = fog.density >= fog.maximumDensity
        ? 0
        : moveTowards(node.indicatorVisibility, targetVisibility, delta * 1.5);
    });
  }

  function update(delta) {
    animationTime += delta;
    updateVisualParticles(delta);
    thermalFlashTimer = Math.max(0, thermalFlashTimer - delta);
    thermalWarningTimer = Math.max(0, thermalWarningTimer - delta);
    calibrationFeedbackTimer = Math.max(0, calibrationFeedbackTimer - delta);
    scoreFeedbackTimer = Math.max(0, scoreFeedbackTimer - delta);
    if (finalPuzzleActive) return;
    if (gameStatus !== "playing") return;
    player.recoveryTimer = Math.max(0, player.recoveryTimer - delta);
    const wasCalibrationTemperatureValid = isCalibrationTemperatureValid();
    updatePhase(delta);
    updateKilnTemperature(delta);
    const calibrationTemperatureValid = isCalibrationTemperatureValid();
    if (wasCalibrationTemperatureValid && !calibrationTemperatureValid &&
        hypsometerNodes.some((node) => node.calibrating)) {
      setCalibrationFeedback("TEMPERATURE OUT OF RANGE - CALIBRATION PAUSED", false);
    } else if (!wasCalibrationTemperatureValid && calibrationTemperatureValid &&
        hypsometerNodes.some((node) =>
          node.activated && !node.calibrationComplete && node.tube.stabilized
        )) {
      setCalibrationFeedback("KILN ENTERED CALIBRATION RANGE", true);
      playSound("stabilize");
      spawnParticles(68, 210, 8, "#f3d283", 40);
    }
    updateThermalCracks(delta);
    updateMovingPlatforms(delta);
    updateMovingTargets(delta);
    updateFog(delta);
    updateTargetVisibility(delta);
    hypsometerNodes.forEach((node) => {
      const tubeWasStabilized = node.tube.stabilized;
      updateHypsometerTube(node.tube, delta);
      if (!tubeWasStabilized && node.tube.stabilized) {
        playSound("stabilize");
        spawnParticles(node.x + node.width / 2, node.y - 28, 10, "#8fc6c3", 42);
        setCalibrationFeedback(
          `${node.label.toUpperCase()} TUBE STABLE - WAIT FOR ${getCalibrationTemperatureRangeText()}`,
          true
        );
      }
      const wasCalibrated = node.calibrationComplete;
      updateNodeCalibration(node, delta);
      if (!wasCalibrated && node.calibrationComplete) {
        playSound("calibrate");
        spawnParticles(node.x + node.width / 2, node.y + node.height / 2, 14, "#f3d283", 55);
        setCalibrationFeedback(`${node.label.toUpperCase()} CALIBRATION SUCCESS`, true);
      }
      const wasMeasured = node.measured;
      updateNodeMeasurement(node, delta);
      if (!wasMeasured && node.measured) {
        const measurementCorrect = getNodeMeasurementStatus(node) === "CORRECT";
        playSound(measurementCorrect ? "measure" : "error");
        if (measurementCorrect && !node.measurementPointsAwarded) {
          awardScore(
            Math.round(node.measurementAccuracy * SCORE_REWARDS.accurateMeasurement),
            `${node.label.toUpperCase()} ACCURACY`
          );
          node.measurementPointsAwarded = true;
        }
        spawnParticles(
          node.x + node.width / 2,
          node.y + node.height / 2,
          measurementCorrect ? 14 : 7,
          measurementCorrect ? "#8fc6c3" : "#ff9a76",
          58
        );
        setCalibrationFeedback(
          measurementCorrect
            ? `${node.label.toUpperCase()} MEASUREMENT VERIFIED`
            : `${node.label.toUpperCase()} MEASURED - RETAKE FOR ACCURACY`,
          measurementCorrect
        );
      }
    });
    updateFinalMeasurementState();
    const allElevationMeasurementsCorrect = hypsometerNodes.every(
      (node) => getNodeMeasurementStatus(node) === "CORRECT"
    );
    if (fog.density >= fog.maximumDensity &&
        !allElevationMeasurementsCorrect) {
      fogChallengeFailed = true;
      gameStatus = "lost";
      keys.clear();
      return;
    }

    if (player.grounded) {
      const supportingPlatform = movingPlatforms.find(
        (platform) => platform.id === player.landedOn
      );
      if (supportingPlatform) player.x += supportingPlatform.deltaX;
    }

    const movingLeft = keys.has("a") || keys.has("arrowleft");
    const movingRight = keys.has("d") || keys.has("arrowright");
    const recovering = player.recoveryTimer > 0;
    const direction = recovering ? 0 : Number(movingRight) - Number(movingLeft);
    if (recovering) {
      player.velocityX = 0;
    } else if (direction !== 0) {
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

    const previousHitbox = getPlayerHitboxAt(player.x, player.previousY);
    player.x += player.velocityX * delta;
    const leftBoundary = PLAYER_LEFT_BOUNDARY;
    const rightBoundary = PLAYER_RIGHT_BOUNDARY;
    if (player.x < leftBoundary) {
      player.x = leftBoundary;
      player.velocityX = Math.max(0, player.velocityX);
    } else if (player.x > rightBoundary) {
      player.x = rightBoundary;
      player.velocityX = Math.min(0, player.velocityX);
    }
    resolveHorizontalObjectCollisions(previousHitbox);

    player.velocityY += GRAVITY * delta;
    player.y += player.velocityY * delta;
    const movedHitbox = getPlayerHitbox();
    if (movedHitbox.top < 34) {
      player.y = 34 - player.hitbox.offsetY;
      player.velocityY = Math.max(0, player.velocityY);
    }
    resolveObjectHeadCollision(previousHitbox);
    player.grounded = false;
    player.landedOn = null;

    const currentHitbox = getPlayerHitbox();
    let landingPlatform = null;
    let nearestLandingDistance = Infinity;
    for (const platform of allCollisionSurfaces) {
      const platformBounds = getObjectBounds(platform);
      const sweptBounds = {
        left: currentHitbox.left,
        top: previousHitbox.bottom,
        right: currentHitbox.right,
        bottom: currentHitbox.bottom
      };
      const crossedTop = previousHitbox.bottom <= platformBounds.top &&
        currentHitbox.bottom >= platformBounds.top;
      const landingDistance = platformBounds.top - previousHitbox.bottom;
      if (player.velocityY >= 0 &&
          crossedTop &&
          landingDistance < nearestLandingDistance &&
          aabbIntersects(sweptBounds, platformBounds)) {
        landingPlatform = platform;
        nearestLandingDistance = landingDistance;
      }
    }
    if (landingPlatform) {
      player.y = landingPlatform.y - player.hitbox.offsetY - player.hitbox.height;
      player.velocityY = 0;
      player.grounded = true;
      player.landedOn = landingPlatform.id;
    }
    resolveKilnObjectOverlap(previousHitbox);
    player.previousY = player.y;
    updatePlayerAnimation(delta);
    updateFootsteps(delta);
    updateMovingTargetContacts(getPlayerHitbox());

    if (player.invulnerable > 0) {
      player.invulnerable = Math.max(0, player.invulnerable - delta);
    }
    if (resolvePlayerHazardCollision(getPlayerHitbox())) return;

    for (const seal of seals) {
      if (!seal.collected && overlapsRect(
        getPlayerHitbox(),
        { x: seal.x - 14, y: seal.y - 14, width: 28, height: 28 }
      )) {
        seal.collected = true;
      }
    }

    const allSealsCollected = seals.every((seal) => seal.collected);
    if (allSealsCollected &&
        finalMeasurementComplete &&
        overlapsRect(getPlayerHitbox(), exit)) {
      if (hazardHits === 0 && !hazardAvoidanceBonusAwarded) {
        awardScore(SCORE_REWARDS.hazardFreeCompletion, "HAZARD-FREE RUN");
        hazardAvoidanceBonusAwarded = true;
      }
      gameStatus = "won";
    }
  }

  function handleThermalCrackHit(crack) {
    playSound("hazard");
    thermalFlashTimer = 0.32;
    spawnParticles(crack.x, crack.y, 22, "#ff7048", 92);
    let interruptedMeasurement = false;
    hypsometerNodes.forEach((node) => {
      if (!node.measuring) return;
      node.measuring = false;
      node.measurementProgress = 0;
      node.measurementAccuracy = null;
      node.measurementSelectedPosition = null;
      node.measurementTargetPosition = null;
      interruptedMeasurement = true;
    });

    const affectedNode = hypsometerNodes.find((node) => node.id === crack.nodeId);
    if (affectedNode) {
      affectedNode.calibrating = false;
      affectedNode.calibrated = false;
      affectedNode.calibrationComplete = false;
      affectedNode.calibrationProgress = 0;
      affectedNode.measuring = false;
      affectedNode.measurementProgress = 0;
      affectedNode.measurementAccuracy = null;
      affectedNode.measurementSelectedPosition = null;
      affectedNode.measurementTargetPosition = null;
      affectedNode.measured = false;
      affectedNode.result = null;
      affectedNode.elevationReading = null;
      setCalibrationFeedback(
        `${affectedNode.label.toUpperCase()} CALIBRATION RESET BY HEAT`,
        false
      );
    }

    const nodeLabel = affectedNode ? affectedNode.label.toUpperCase() : "KILN";
    thermalWarningMessage = interruptedMeasurement
      ? `MEASUREMENT INTERRUPTED - ${nodeLabel} CALIBRATION RESET`
      : `${nodeLabel} CALIBRATION RESET`;
    thermalWarningTimer = 1.5;
    keys.clear();
    loseLife();
    player.recoveryTimer = 1.25;
  }

  function loseLife() {
    hazardHits += 1;
    lives -= 1;
    if (lives <= 0) {
      gameStatus = "lost";
      return;
    }
    player.x = 65;
    player.y = FLOOR_Y - player.height;
    player.previousY = player.y;
    player.velocityX = 0;
    player.velocityY = 0;
    player.grounded = true;
    player.landedOn = "kiln-floor";
    player.invulnerable = 1.2;
    updatePlayerAnimation(0);
  }

  function drawBackground() {
    const wall = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    wall.addColorStop(0, kilnWall.colors[0]);
    wall.addColorStop(0.55, kilnWall.colors[1]);
    wall.addColorStop(1, kilnWall.colors[2]);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const glow = ctx.createRadialGradient(500, 485, 20, 500, 485, 520);
    const kilnPulse = 0.9 + Math.sin(animationTime * 2.1) * 0.08;
    const glowStrength = currentPhase.name === "FIRING" ? 0.2 : 0.11;
    glow.addColorStop(
      0,
      `rgba(255, 109, 48, ${glowStrength * kilnPulse})`
    );
    glow.addColorStop(1, "#f08c2000");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 90, WIDTH, HEIGHT - 90);

    const { bounds, brick } = kilnWall;
    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.clip();
    for (let row = 0, y = bounds.y + 22; y < FLOOR_Y; row++, y += brick.height) {
      const offset = row % 2 === 0 ? 0 : brick.width / 2;
      for (let x = bounds.x - offset; x < bounds.x + bounds.width; x += brick.width) {
        ctx.strokeStyle = row % 2 === 0 ? "#d28a5a20" : "#e19a6820";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 2, y + 2, brick.width - 4, brick.height - 4);
        ctx.fillStyle = "#ffcc8a08";
        ctx.fillRect(x + 6, y + 5, 3, 2);
      }
    }
    ctx.restore();

    drawShafts();
    drawMeasurementStations();
    ctx.strokeStyle = "#d89262";
    ctx.lineWidth = 5;
    ctx.strokeRect(bounds.x, bounds.y, bounds.width, bounds.height);
    ctx.strokeStyle = "#f4c18b55";
    ctx.lineWidth = 1;
    ctx.strokeRect(bounds.x + 8, bounds.y + 8, bounds.width - 16, bounds.height - 16);
    drawKilnArch();
  }

  function drawKilnArch() {
    const { left, right, top, shoulder, bottom } = kilnWall.arch;
    ctx.save();
    ctx.strokeStyle = "#c17a52";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(left, bottom);
    ctx.lineTo(left, shoulder);
    ctx.quadraticCurveTo(left, top, left + 28, top);
    ctx.lineTo(right - 28, top);
    ctx.quadraticCurveTo(right, top, right, shoulder);
    ctx.lineTo(right, bottom);
    ctx.stroke();
    ctx.strokeStyle = "#ffd19b44";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function drawShafts() {
    shafts.forEach((shaft) => {
      const x = shaft.x;
      const top = shaft.y;
      const bottom = shaft.y + shaft.height;
      ctx.fillStyle = "#1b1518";
      ctx.fillRect(x, top, shaft.width, shaft.height);
      ctx.fillStyle = "#130f12";
      ctx.fillRect(x + 7, top + 8, shaft.width - 14, shaft.height - 8);

      const phasePulse = currentPhase.name === "FIRING" ? 0.65 : 0.25;
      const pulse = 0.3 + Math.sin(animationTime * 2.4 + shaft.seed) * 0.12 + phasePulse;
      const shaftGlow = ctx.createLinearGradient(x, 0, x + shaft.width, 0);
      shaftGlow.addColorStop(0, "#f0843820");
      shaftGlow.addColorStop(0.5, `rgba(255, 112, 43, ${Math.min(0.5, pulse)})`);
      shaftGlow.addColorStop(1, "#f0843820");
      ctx.fillStyle = shaftGlow;
      ctx.fillRect(x + 9, top + 18, shaft.width - 18, shaft.height - 18);

      ctx.fillStyle = "#a85c3d";
      ctx.fillRect(x - 5, top, 5, shaft.height);
      ctx.fillRect(x + shaft.width, top, 5, shaft.height);
      ctx.fillStyle = "#f2ae6b";
      for (let y = top + 28; y < bottom - 10; y += 74) {
        ctx.fillRect(x - 5, y, 5, 4);
        ctx.fillRect(x + shaft.width, y + 34, 5, 4);
      }
      if (currentPhase.name === "FIRING") {
        ctx.save();
        ctx.globalAlpha = 0.28 + Math.sin(animationTime * 8 + shaft.seed) * 0.1;
        ctx.fillStyle = "#ff7041";
        ctx.fillRect(x + 15, top + 20, 12, shaft.height - 30);
        ctx.restore();
      }
    });
  }

  function drawMeasurementStations() {
    measurementStations.forEach((station) => {
      const { x, y, width, height } = station;
      ctx.fillStyle = "#21171a";
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = "#76503e";
      ctx.fillRect(x + 2, y + 2, width - 4, height - 4);
      ctx.strokeStyle = "#e3b27a";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 3.5, y + 3.5, width - 7, height - 7);

      ctx.fillStyle = "#f4dfbf";
      ctx.font = "bold 7px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(station.label, x + width / 2, y + 11);

      const dialX = x + width / 2;
      const dialY = y + 34;
      ctx.fillStyle = "#282023";
      ctx.beginPath();
      ctx.arc(dialX, dialY, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d8b27f";
      ctx.stroke();
      for (let tick = 0; tick <= 6; tick++) {
        const angle = Math.PI * 0.8 + (tick / 6) * Math.PI * 1.4;
        ctx.beginPath();
        ctx.moveTo(dialX + Math.cos(angle) * 9, dialY + Math.sin(angle) * 9);
        ctx.lineTo(dialX + Math.cos(angle) * 11, dialY + Math.sin(angle) * 11);
        ctx.stroke();
      }
      const stationValue = station.id === "temperature"
        ? Math.max(0, Math.min(
          1,
          (currentTemperature - KILN_TEMPERATURE_MIN) /
            (KILN_TEMPERATURE_MAX - KILN_TEMPERATURE_MIN)
        ))
        : station.value;
      const needleAngle = Math.PI * 0.8 + stationValue * Math.PI * 1.4;
      ctx.strokeStyle = station.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dialX, dialY);
      ctx.lineTo(
        dialX + Math.cos(needleAngle) * 8,
        dialY + Math.sin(needleAngle) * 8
      );
      ctx.stroke();
      ctx.fillStyle = station.color;
      ctx.beginPath();
      ctx.arc(dialX, dialY, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#21171a";
      ctx.fillRect(x + 5, y + 55, width - 10, 15);
      ctx.fillStyle = station.color;
      ctx.font = "bold 8px Consolas, monospace";
      const reading = station.id === "temperature"
        ? `${Math.round(currentTemperature)}C`
        : station.reading;
      ctx.fillText(reading, dialX, y + 62.5);
      ctx.textAlign = "left";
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

  function drawMovingPlatforms() {
    movingPlatforms.forEach((platform) => {
      const surface = ctx.createLinearGradient(
        0,
        platform.y,
        0,
        platform.y + platform.height
      );
      surface.addColorStop(0, "#e5aa68");
      surface.addColorStop(0.35, "#aa6342");
      surface.addColorStop(1, "#573430");
      ctx.fillStyle = surface;
      ctx.fillRect(platform.x, platform.y, platform.width, platform.height);
      ctx.fillStyle = "#ffe0a0";
      ctx.fillRect(platform.x, platform.y, platform.width, 3);
      ctx.fillStyle = "#3e2827";
      ctx.fillRect(platform.x + 7, platform.y + platform.height - 3, platform.width - 14, 2);
      ctx.fillStyle = "#f4d28c";
      ctx.beginPath();
      ctx.arc(platform.x + 7, platform.y + 6, 1.5, 0, Math.PI * 2);
      ctx.arc(platform.x + platform.width - 7, platform.y + 6, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawThermalCracks() {
    thermalCracks.forEach((crack) => {
      ctx.save();
      ctx.globalAlpha = crack.active ? 1 : 0.4;
      ctx.strokeStyle = crack.active ? "#ff6048" : "#c77e52";
      ctx.lineWidth = crack.active ? 3 : 2;
      ctx.shadowColor = crack.active ? "#ff5b35" : "transparent";
      ctx.shadowBlur = crack.active ? 13 : 0;
      ctx.beginPath();
      if (crack.orientation === "vertical") {
        ctx.moveTo(crack.x, crack.y - 20);
        ctx.lineTo(crack.x - 4, crack.y - 12);
        ctx.lineTo(crack.x + 3, crack.y - 5);
        ctx.lineTo(crack.x - 3, crack.y + 2);
        ctx.lineTo(crack.x + 4, crack.y + 10);
        ctx.lineTo(crack.x, crack.y + 20);
      } else {
        ctx.moveTo(crack.x - 22, crack.y);
        ctx.lineTo(crack.x - 14, crack.y - 4);
        ctx.lineTo(crack.x - 6, crack.y + 3);
        ctx.lineTo(crack.x + 2, crack.y - 3);
        ctx.lineTo(crack.x + 10, crack.y + 4);
        ctx.lineTo(crack.x + 17, crack.y - 2);
        ctx.lineTo(crack.x + 22, crack.y);
      }
      ctx.stroke();
      if (crack.active) {
        ctx.fillStyle = "#ffd08b";
        ctx.beginPath();
        ctx.arc(crack.x, crack.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  function drawFog() {
    fog.particles.forEach((particle) => {
      const alpha = (1 - fog.visibility) * particle.opacity * 2;
      const gradient = ctx.createRadialGradient(
        particle.x,
        particle.y,
        particle.radius * 0.08,
        particle.x,
        particle.y,
        particle.radius
      );
      gradient.addColorStop(0, `rgba(218, 222, 211, ${alpha})`);
      gradient.addColorStop(0.58, `rgba(198, 207, 198, ${alpha * 0.55})`);
      gradient.addColorStop(1, "rgba(198, 207, 198, 0)");

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.ellipse(
        particle.x,
        particle.y,
        particle.radius * 1.55,
        particle.radius * 0.62,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
    });
  }

  function drawPotteryObjects() {
    potteryObjects.forEach((pot) => {
      const { width, height, neck } = pot;
      ctx.save();
      ctx.translate(pot.x, pot.y);
      ctx.fillStyle = "#1d121544";
      ctx.beginPath();
      ctx.ellipse(0, 1, width * 0.58, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      const glaze = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
      glaze.addColorStop(0, "#57372f");
      glaze.addColorStop(0.28, pot.color);
      glaze.addColorStop(0.72, pot.color);
      glaze.addColorStop(1, "#4c302d");
      ctx.fillStyle = glaze;
      ctx.beginPath();
      ctx.moveTo(-neck / 2, -height);
      ctx.lineTo(neck / 2, -height);
      ctx.quadraticCurveTo(neck / 2, -height * 0.68, width * 0.39, -height * 0.48);
      ctx.quadraticCurveTo(width * 0.54, -height * 0.24, width * 0.45, -height * 0.1);
      ctx.quadraticCurveTo(width * 0.38, 0, 0, 0);
      ctx.quadraticCurveTo(-width * 0.38, 0, -width * 0.45, -height * 0.1);
      ctx.quadraticCurveTo(-width * 0.54, -height * 0.24, -width * 0.39, -height * 0.48);
      ctx.quadraticCurveTo(-neck / 2, -height * 0.68, -neck / 2, -height);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#f3c58a";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.strokeStyle = "#f1c48b";
      ctx.lineWidth = 1.2;
      if (pot.pattern === "bands") {
        ctx.beginPath();
        ctx.ellipse(0, -height * 0.42, width * 0.39, 2, 0, 0, Math.PI * 2);
        ctx.ellipse(0, -height * 0.32, width * 0.45, 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pot.pattern === "waves") {
        ctx.beginPath();
        ctx.moveTo(-width * 0.36, -height * 0.38);
        ctx.quadraticCurveTo(-width * 0.12, -height * 0.48, 0, -height * 0.38);
        ctx.quadraticCurveTo(width * 0.15, -height * 0.28, width * 0.36, -height * 0.38);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#f1c48b";
        [-0.2, 0, 0.2].forEach((offset) => {
          ctx.beginPath();
          ctx.arc(offset * width, -height * 0.36, 1.3, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      ctx.fillStyle = "#f3c58a";
      ctx.fillRect(-neck / 2 - 1, -height - 1, neck + 2, 3);
      ctx.restore();
    });
  }

  function drawHypsometerNodes() {
    hypsometerNodes.forEach((node) => {
      const tube = node.tube;
      let statusColor = "#a98569";
      if (node.activated) statusColor = "#f39b5d";
      if (tube.boiling) statusColor = "#ff7551";
      if (node.calibrating) statusColor = "#f3d283";
      if (node.calibrated || node.measured) statusColor = "#8fc6c3";
      const { x, y, width, height } = node;
      const tubeWidth = 8;
      const tubeHeight = 40;
      const tubeX = x + width / 2 - tubeWidth / 2;
      const tubeY = y - tubeHeight - 4;
      const liquidHeight = (tubeHeight - 4) * tube.liquidLevel;

      if (tube.active) {
        ctx.save();
        ctx.globalAlpha = 0.16 + Math.sin(animationTime * 4 + x) * 0.035;
        ctx.fillStyle = tube.stabilized ? "#8fc6c3" : "#f39b5d";
        ctx.shadowColor = ctx.fillStyle;
        ctx.shadowBlur = 12;
        ctx.fillRect(tubeX - 3, tubeY - 2, tubeWidth + 6, tubeHeight + 4);
        ctx.restore();
      }

      ctx.fillStyle = "#b17b50";
      ctx.fillRect(x + width / 2 - 1, y - 4, 2, 5);
      ctx.fillStyle = "#20171a";
      ctx.fillRect(tubeX - 2, tubeY - 2, tubeWidth + 4, tubeHeight + 4);
      ctx.fillStyle = "#31413e";
      ctx.fillRect(tubeX, tubeY, tubeWidth, tubeHeight);
      ctx.fillStyle = tube.boiling ? "#ef7048" : tube.stabilized ? "#78c5b7" : "#7ea8a1";
      ctx.fillRect(
        tubeX + 2,
        tubeY + tubeHeight - 2 - liquidHeight,
        tubeWidth - 4,
        liquidHeight
      );
      ctx.strokeStyle = "#dfbd8c";
      ctx.lineWidth = 1;
      ctx.strokeRect(tubeX - 1.5, tubeY - 1.5, tubeWidth + 3, tubeHeight + 3);
      for (let tick = 0; tick < 4; tick++) {
        const tickY = tubeY + 6 + tick * 8;
        ctx.strokeStyle = "#efdbbb";
        ctx.beginPath();
        ctx.moveTo(tubeX - 4, tickY);
        ctx.lineTo(tubeX - 1, tickY);
        ctx.stroke();
      }
      if (tube.boiling) {
        ctx.fillStyle = "#ffe0a6";
        for (let bubble = 0; bubble < 3; bubble++) {
          const bubbleOffset = (animationTime * 14 + bubble * 9) % Math.max(5, liquidHeight);
          ctx.beginPath();
          ctx.arc(
            tubeX + 3 + (bubble % 2) * 2,
            tubeY + tubeHeight - 2 - bubbleOffset,
            1,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      }

      ctx.fillStyle = "#20171a";
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = "#6e4939";
      ctx.fillRect(x + 2, y + 2, width - 4, height - 4);
      ctx.strokeStyle = "#e2b77f";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y + 2.5, width - 5, height - 5);

      ctx.fillStyle = "#281d20";
      ctx.fillRect(x + 7, y + 6, width - 10, 13);
      ctx.fillStyle = statusColor;
      ctx.font = "bold 6px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const tubeDisplay = node.measured
        ? Math.round(tube.pressureReading).toString()
        : tube.stabilized
          ? "STABLE"
          : tube.active
            ? `${Math.round(tube.temperature)}C`
            : "IDLE";
      ctx.fillText(tubeDisplay, x + 18, y + 12.5);

      ctx.fillStyle = statusColor;
      ctx.fillRect(x + 5, y + 7, 2, height - 14);
      ctx.fillStyle = "#f4dfbf";
      ctx.font = "bold 10px Georgia, serif";
      ctx.fillText(node.letter, x + width / 2 + 1, y + 26);

      ctx.fillStyle = statusColor;
      ctx.beginPath();
      const statePulse = node.calibrating
        ? 2.8 + Math.sin(animationTime * 9) * 0.8
        : 2;
      ctx.arc(x + width - 5, y + height - 5, statePulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f0d7b8";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText(node.label, x + width / 2, tubeY - 8);

      ctx.fillStyle = "#49332d";
      ctx.fillRect(x + 5, y + height - 4, width - 10, 2);
      ctx.fillStyle = statusColor;
      ctx.fillRect(
        x + 5,
        y + height - 4,
        (width - 10) * node.calibrationProgress,
        2
      );
    });
    ctx.textAlign = "left";
  }

  function drawMovingTargets() {
    movingTargets.forEach((target) => {
      const node = hypsometerNodes.find((entry) => entry.id === target.nodeId);
      if (!node) return;

      ctx.save();
      ctx.globalAlpha = node.indicatorVisibility;
      ctx.strokeStyle = "#ffcf77";
      ctx.fillStyle = "#ffcf77";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(target.x, target.minY);
      ctx.lineTo(target.x, target.maxY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.shadowColor = "#ffb94e";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      const targetPulse = 6 + Math.sin(animationTime * 6 + target.y * 0.02) * 1.2;
      ctx.arc(target.x, target.y, targetPulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fff1bd";
      ctx.globalAlpha = node.indicatorVisibility * 0.65;
      ctx.beginPath();
      ctx.arc(target.x, target.y, targetPulse + 3 + Math.sin(animationTime * 5) * 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = node.indicatorVisibility;
      ctx.shadowBlur = 0;
      if (target.playerContact) {
        ctx.strokeStyle = "#b8f0df";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(target.x, target.y, target.collisionRadius + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = "#fff1bd";
      ctx.beginPath();
      ctx.moveTo(target.x - 12, target.y);
      ctx.lineTo(target.x + 12, target.y);
      ctx.moveTo(target.x, target.y - 12);
      ctx.lineTo(target.x, target.y + 12);
      ctx.stroke();

      ctx.fillStyle = "#fff1bd";
      ctx.font = "bold 8px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(node.letter, target.x, target.y - 17);
      ctx.restore();
    });
  }

  function drawSelectedTargetAim() {
    const node = getNearbyHypsometerNode();
    if (!node) return;
    const target = selectTargetForNode(node);
    if (!target) return;

    ctx.save();
    ctx.strokeStyle = "#8fc6c3";
    ctx.fillStyle = "#b8f0df";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(target.x - 15, player.selectedTargetPosition);
    ctx.lineTo(target.x + 15, player.selectedTargetPosition);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(target.x, player.selectedTargetPosition - 5);
    ctx.lineTo(target.x + 5, player.selectedTargetPosition);
    ctx.lineTo(target.x, player.selectedTargetPosition + 5);
    ctx.lineTo(target.x - 5, player.selectedTargetPosition);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawHypsometerPrompt() {
    const node = getNearbyHypsometerNode();
    if (!node) return;
    if (finalMeasurementUnlocked && isNearFinalMeasurementStation()) return;
    const target = selectTargetForNode(node);
    const aimAccuracy = target
      ? getTargetPositionAccuracy(node, player.selectedTargetPosition, target.y)
      : 0;

    let message;
    if (node.measured && getNodeMeasurementStatus(node) === "CORRECT") {
      message = `${node.label}  ${node.result}  MEASURED`;
    } else if (!node.activated) {
      const nextActivationNode = getNextActivationNode();
      message = nextActivationNode === node
        ? `E ACTIVATE ${node.label}  ${hypsometerNodes.indexOf(node) + 1}/3`
        : `ACTIVATE ${nextActivationNode.label.toUpperCase()} FIRST`;
    } else if (!node.calibrationComplete &&
        getNextCalibrationNode() !== node) {
      message = `CALIBRATE ${getNextCalibrationNode().label.toUpperCase()} FIRST`;
    } else if (!node.calibrationComplete && node.calibrationAttempts <= 0) {
      message = "NO TRIES LEFT - USE RESET STATION";
    } else if (!node.tube.stabilized) {
      const state = node.tube.boiling ? "BOILING" : "STABILIZING";
      message = `${node.label}  ${state}  ${Math.round(node.tube.stabilizationProgress * 100)}%`;
    } else if (node.measuring) {
      message = `${node.label}  MEASURING ${Math.round(node.measurementProgress * 100)}%  ACC ${Math.round(node.measurementAccuracy * 100)}%`;
    } else if (node.calibrating) {
      const state = isCalibrationTemperatureValid()
        ? "CALIBRATING"
        : "CALIBRATION PAUSED";
      message = `${node.label}  ${state}  ${Math.round(node.calibrationProgress * 100)}%`;
    } else if (node.activated && !node.calibrationComplete) {
      const nextNode = getNextCalibrationNode();
      if (nextNode && nextNode !== node) {
        message = `${getCalibrationSequenceInstruction(nextNode)} FIRST`;
      } else if (node.calibrationAttempts <= 0) {
        message = "NO TRIES LEFT - USE RESET STATION";
      } else if (!isCalibrationTemperatureValid()) {
        message = `WAIT FOR ${getCalibrationTemperatureRangeText()}  ${Math.round(temperatureStability * 100)}%`;
      } else {
        message = `E  CALIBRATE ${node.label}  ${node.calibrationAttempts} LEFT`;
      }
    } else if (node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY) {
      message = `LOW VISIBILITY  ${Math.round(node.indicatorVisibility * 100)}% - WAIT`;
    } else if (node.calibrationComplete) {
      message = node.measured
        ? `E  RETAKE ${node.label}  ACC ${Math.round(node.measurementAccuracy * 100)}%`
        : `I/K AIM ${Math.round(aimAccuracy * 100)}%  E MEASURE ${node.label}`;
    } else {
      message = `E  ACTIVATE ${node.label}`;
    }

    ctx.save();
    ctx.font = "bold 11px Segoe UI, sans-serif";
    const boxWidth = ctx.measureText(message).width + 18;
    const rightX = node.x + node.width + 8;
    const preferredX = rightX + boxWidth <= WIDTH - 36
      ? rightX
      : node.x - boxWidth - 8;
    const x = Math.max(36, Math.min(WIDTH - 36 - boxWidth, preferredX));
    const y = node.y + node.height / 2 - 12;
    ctx.fillStyle = "#1b1217eF";
    ctx.fillRect(x, y, boxWidth, 24);
    const lowVisibility = node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY &&
      !node.measured;
    const calibrationLocked = node.calibrationAttempts <= 0 &&
      !node.calibrationComplete;
    ctx.strokeStyle = node.measured
      ? "#8fc6c3"
      : lowVisibility
        ? "#ff7551"
        : calibrationLocked
          ? "#ff7551"
        : "#f3d283";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, 23);
    ctx.fillStyle = node.measured
      ? "#8fc6c3"
      : lowVisibility
        ? "#ff9a76"
        : calibrationLocked
          ? "#ff9a76"
        : "#f7e6cb";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(message, x + boxWidth / 2, y + 12);
    ctx.restore();
  }

  function drawCalibrationResetPrompt() {
    if (!isNearCalibrationResetStation()) return;

    const message = `E  RESET CALIBRATION ATTEMPTS  ${getCalibrationAttemptSummary()}`;
    ctx.save();
    ctx.font = "bold 10px Segoe UI, sans-serif";
    const boxWidth = ctx.measureText(message).width + 18;
    const x = Math.max(
      34,
      Math.min(WIDTH - 34 - boxWidth, calibrationResetStation.x + calibrationResetStation.width + 8)
    );
    const y = calibrationResetStation.y + calibrationResetStation.height / 2 - 12;
    ctx.fillStyle = "#1b1217ef";
    ctx.fillRect(x, y, boxWidth, 24);
    ctx.strokeStyle = "#f3d283";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, 23);
    ctx.fillStyle = "#ffe5bf";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(message, x + boxWidth / 2, y + 12);
    ctx.restore();
  }

  function drawFinalMeasurementPrompt() {
    if (finalPuzzleActive || !isNearFinalMeasurementStation()) return;

    const message = getFinalStageMessage();
    ctx.save();
    ctx.font = "bold 10px Segoe UI, sans-serif";
    const boxWidth = ctx.measureText(message).width + 20;
    const x = Math.max(34, Math.min(WIDTH - 34 - boxWidth, exit.x - boxWidth - 10));
    const y = exit.y + exit.height + 8;
    ctx.fillStyle = "#1b1217ed";
    ctx.fillRect(x, y, boxWidth, 25);
    ctx.strokeStyle = finalMeasurementComplete
      ? "#8fc6c3"
      : finalMeasurementUnlocked
        ? "#f3d283"
        : "#a98569";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, boxWidth - 1, 24);
    ctx.fillStyle = finalMeasurementComplete
      ? "#8fc6c3"
      : finalMeasurementUnlocked
        ? "#ffe5bf"
        : "#c9ab91";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(message, x + boxWidth / 2, y + 12.5);
    ctx.restore();
  }

  function getNodeMeasurementStatus(node) {
    if (!node.activated ||
        !node.tube.stabilized ||
        !node.calibrationComplete ||
        !node.measured ||
        node.elevationReading === null) {
      return "INCOMPLETE";
    }
    return Math.abs(node.elevationReading - node.elevation) <= 0.05
      ? "CORRECT"
      : "INCORRECT";
  }

  function getLeastVisibleUnmeasuredNode() {
    return hypsometerNodes.reduce((leastVisible, node) => {
      if (node.measured) return leastVisible;
      return !leastVisible || node.indicatorVisibility < leastVisible.indicatorVisibility
        ? node
        : leastVisible;
    }, null);
  }

  function getPairMeasurementStatus(first, second) {
    const firstStatus = getNodeMeasurementStatus(first);
    const secondStatus = getNodeMeasurementStatus(second);
    if (firstStatus === "INCORRECT" || secondStatus === "INCORRECT") {
      return "INCORRECT";
    }
    if (firstStatus !== "CORRECT" || secondStatus !== "CORRECT") {
      return "INCOMPLETE";
    }

    const measuredDifference = Math.abs(first.elevationReading - second.elevationReading);
    const expectedDifference = Math.abs(first.elevation - second.elevation);
    return Math.abs(measuredDifference - expectedDifference) <= 0.05
      ? "CORRECT"
      : "INCORRECT";
  }

  function getFinalElevationPair(questionIndex) {
    const [firstIndex, secondIndex] = FINAL_ELEVATION_PAIRS[questionIndex];
    const first = hypsometerNodes[firstIndex];
    const second = hypsometerNodes[secondIndex];
    return {
      first,
      second,
      difference: Math.abs(first.elevationReading - second.elevationReading)
    };
  }

  function getFinalElevationOptions(questionIndex) {
    const difference = getFinalElevationPair(questionIndex).difference;
    const roundedDifference = Number(difference.toFixed(1));
    const correctIndex = (questionIndex + 1) % 3;
    const distractors = [
      Number((roundedDifference - 0.5).toFixed(1)),
      Number((roundedDifference + 0.5).toFixed(1))
    ];
    let distractorIndex = 0;
    return [0, 1, 2].map((optionIndex) => {
      if (optionIndex === correctIndex) {
        return roundedDifference;
      }
      return distractors[distractorIndex++];
    });
  }

  function submitFinalElevationAnswer() {
    if (!finalPuzzleActive ||
        finalPuzzleProgress >= FINAL_ELEVATION_PAIRS.length) {
      return;
    }

    const { difference } = getFinalElevationPair(finalPuzzleProgress);
    const options = getFinalElevationOptions(finalPuzzleProgress);
    const selectedDifference = options[finalPuzzleSelectedOption];
    if (Math.abs(selectedDifference - difference) > 0.05 + Number.EPSILON) {
      playSound("error");
      finalPuzzleFeedback = "Incorrect. Recheck the measured elevations and try again.";
      finalPuzzleFeedbackSuccess = false;
      return;
    }

    playSound("measure");
    spawnParticles(exit.x + exit.width / 2, exit.y + exit.height / 2, 8, "#8fc6c3", 48);
    awardScore(SCORE_REWARDS.differenceAnswer, "CORRECT DIFFERENCE");
    finalPuzzleProgress += 1;
    finalPuzzleSelectedOption = 0;
    finalPuzzleFeedbackSuccess = true;
    if (finalPuzzleProgress === FINAL_ELEVATION_PAIRS.length) {
      finalMeasurementComplete = true;
      finalMeasurementResult =
        `${finalPuzzleProgress}/${FINAL_ELEVATION_PAIRS.length} elevation differences correct`;
      finalPuzzleFeedback = "All three elevation differences are correct.";
      spawnParticles(exit.x + exit.width / 2, exit.y + exit.height / 2, 20, "#f3d283", 80);
      return;
    }
    finalPuzzleFeedback =
      `Correct! Progress ${finalPuzzleProgress}/${FINAL_ELEVATION_PAIRS.length}.`;
  }

  function updateFinalMeasurementState() {
    const allCalibrated = hypsometerNodes.every((node) => node.calibrationComplete);
    if (allCalibrated && !synchronizationBonusAwarded) {
      awardScore(SCORE_REWARDS.nodeSynchronization, "NODES SYNCHRONIZED");
      synchronizationBonusAwarded = true;
    }
    if (allCalibrated &&
        !fogCalibrationBonusAwarded &&
        hypsometerNodes.every(
          (node) => node.indicatorVisibility >= REQUIRED_TARGET_VISIBILITY
        )) {
      awardScore(SCORE_REWARDS.calibrationBeforeFog, "CALIBRATED BEFORE FOG");
      fogCalibrationBonusAwarded = true;
    }
    const allReadingsCaptured = hypsometerNodes.every((node) =>
      node.measured && node.elevationReading !== null
    );
    const readingsAgree = allReadingsCaptured &&
      [
        [hypsometerNodes[0], hypsometerNodes[1]],
        [hypsometerNodes[1], hypsometerNodes[2]],
        [hypsometerNodes[0], hypsometerNodes[2]]
      ].every(([first, second]) =>
        getPairMeasurementStatus(first, second) === "CORRECT"
      );

    finalMeasurementUnlocked = allCalibrated && readingsAgree;
    if (!finalMeasurementUnlocked) {
      finalMeasurementComplete = false;
      finalMeasurementResult = null;
    }
  }

  function getFinalStageMessage() {
    if (finalMeasurementComplete) {
      return `FINAL MEASUREMENT COMPLETE - ${finalMeasurementResult}`;
    }
    if (finalMeasurementUnlocked) {
      return "E  START ELEVATION DIFFERENCE PUZZLE";
    }

    const nextCalibrationNode = getNextCalibrationNode();
    if (nextCalibrationNode) {
      return `SEQUENCE: ${getCalibrationSequenceInstruction(nextCalibrationNode)}`;
    }
    const unreadNode = hypsometerNodes.find((node) => !node.measured);
    if (unreadNode) {
      return `TAKE ${unreadNode.label.toUpperCase()} ELEVATION READING`;
    }
    return "READINGS MUST MATCH BEFORE FINAL MEASUREMENT";
  }

  function getNodeChallengeStatus(node) {
    if (!node.activated) {
      return getNextActivationNode() === node ? "ACTIVATE" : "LOCKED";
    }
    if (!node.calibrationComplete && node.calibrationAttempts <= 0) return "NO TRIES";
    if (node.measuring) return `MEASURING ${Math.round(node.measurementProgress * 100)}%`;
    if (node.measured) {
      return `${getNodeMeasurementStatus(node)} ${Math.round(node.measurementAccuracy * 100)}%`;
    }
    if (!node.tube.stabilized) {
      return `TUBE ${Math.round(node.tube.stabilizationProgress * 100)}%`;
    }
    if (node.calibrating) {
      return isCalibrationTemperatureValid()
        ? `CAL ${Math.round(node.calibrationProgress * 100)}%`
        : "CAL PAUSED";
    }
    if (!node.calibrationComplete && !isCalibrationTemperatureValid()) return "WAIT TEMP";
    if (node.calibrationComplete &&
        node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY) {
      return `LOW VIS ${Math.round(node.indicatorVisibility * 100)}%`;
    }
    if (node.calibrationComplete) return "CALIBRATED";
    return getNextCalibrationNode() === node ? "READY" : "LOCKED";
  }

  function drawMeasurementIndicator(status, x, y) {
    const colors = {
      CORRECT: "#8fc6c3",
      INCORRECT: "#ff7551",
      INCOMPLETE: "#f3d283",
      MEASURING: "#f3d283",
      "VIS OK": "#8fc6c3",
      "VIS LOW": "#ff7551",
      STABLE: "#8fc6c3",
      SETTLING: "#f3d283",
      "IN RANGE": "#8fc6c3",
      "WAIT TEMP": "#f3d283",
      "NO TRIES": "#ff7551",
      CALIBRATED: "#8fc6c3",
      READY: "#8fc6c3",
      LOCKED: "#ff7551",
      ACTIVATE: "#f3d283"
    };
    const indicatorColor = status.startsWith("LOW VIS") || status.startsWith("INCORRECT")
      ? colors["VIS LOW"] || colors.INCORRECT
      : status.startsWith("CORRECT")
        ? colors.CORRECT
        : status.startsWith("MEASURING")
          ? colors.MEASURING
          : colors[status] || "#f3d283";
    if (status.startsWith("CORRECT") || status.startsWith("MEASURING")) {
      const pulse = 0.5 + (Math.sin(animationTime * 7) + 1) * 0.25;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = indicatorColor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 5 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = indicatorColor;
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      status.startsWith("CORRECT") ? 4 + Math.sin(animationTime * 7) * 0.45 : 4,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = "#f3e5d1";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(status, x + 9, y);
  }

  function drawMeasurementConsole() {
    if (!comparisonVisible) return;

    const panel = { x: 205, y: 132, width: 550, height: 390 };
    ctx.fillStyle = "#160f16ed";
    ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
    ctx.strokeStyle = "#d49a69";
    ctx.lineWidth = 2;
    ctx.strokeRect(panel.x + 1, panel.y + 1, panel.width - 2, panel.height - 2);

    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffe5bf";
    ctx.font = "bold 19px Georgia, serif";
    ctx.fillText("KILN MEASUREMENT CONSOLE", panel.x + 22, panel.y + 25);
    ctx.fillStyle = "#c9ab91";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText(
      `A -> B -> C; stabilize tubes; ${getCalibrationTemperatureRangeText()}; wrong calibration costs 1 try; RESET restores`,
      panel.x + 22,
      panel.y + 45
    );

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.fillText(
      `KILN ${Math.round(currentTemperature)} C  /  TARGET ${targetTemperature} C`,
      panel.x + 22,
      panel.y + 66
    );
    drawMeasurementIndicator(
      isCalibrationTemperatureValid() ? "IN RANGE" : "WAIT TEMP",
      panel.x + 370,
      panel.y + 66
    );
    const leastVisibleNode = getLeastVisibleUnmeasuredNode();
    drawMeasurementIndicator(
      leastVisibleNode &&
        leastVisibleNode.indicatorVisibility < REQUIRED_TARGET_VISIBILITY
        ? "VIS LOW"
        : "VIS OK",
      panel.x + 450,
      panel.y + 66
    );

    const temperatureProgress = Math.max(0, Math.min(
      1,
      (currentTemperature - KILN_TEMPERATURE_MIN) /
        (KILN_TEMPERATURE_MAX - KILN_TEMPERATURE_MIN)
    ));
    const gaugeX = panel.x + 22;
    const gaugeWidth = panel.width - 44;
    ctx.fillStyle = "#493632";
    ctx.fillRect(gaugeX, panel.y + 77, gaugeWidth, 6);
    ctx.fillStyle = currentPhase.color;
    ctx.fillRect(gaugeX, panel.y + 77, gaugeWidth * temperatureProgress, 6);
    const targetX = gaugeX + gaugeWidth * (
      (targetTemperature - KILN_TEMPERATURE_MIN) /
      (KILN_TEMPERATURE_MAX - KILN_TEMPERATURE_MIN)
    );
    ctx.fillStyle = "#fff1d5";
    ctx.fillRect(targetX - 1, panel.y + 75, 2, 10);
    ctx.fillStyle = "#493632";
    ctx.fillRect(gaugeX, panel.y + 87, gaugeWidth, 4);
    ctx.fillStyle = temperatureStability >= REQUIRED_TEMPERATURE_STABILITY
      ? "#8fc6c3"
      : "#f3d283";
    ctx.fillRect(gaugeX, panel.y + 87, gaugeWidth * temperatureStability, 4);

    const headerY = panel.y + 106;
    ctx.fillStyle = "#c9ab91";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.fillText("NODE", panel.x + 22, headerY);
    ctx.fillText("ELEV", panel.x + 95, headerY);
    ctx.fillText("PRESSURE", panel.x + 148, headerY);
    ctx.fillText("CAL / TUBE", panel.x + 221, headerY);
    ctx.fillText("VIS", panel.x + 316, headerY);
    ctx.fillText("STATUS", panel.x + 357, headerY);

    hypsometerNodes.forEach((node, index) => {
      const rowY = panel.y + 128 + index * 24;
      const lowVisibility = node.indicatorVisibility < REQUIRED_TARGET_VISIBILITY &&
        !node.measured;
      const status = getNodeChallengeStatus(node);
      ctx.fillStyle = "#f7e6cb";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.fillText(node.label, panel.x + 22, rowY);
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(
        node.elevationReading === null
          ? "--"
          : `${node.elevationReading.toFixed(1)} m`,
        panel.x + 95,
        rowY
      );
      ctx.fillText(
        node.measured ? node.tube.pressureReading.toFixed(1) : "--",
        panel.x + 148,
        rowY
      );

      const progressX = panel.x + 221;
      ctx.fillStyle = "#493632";
      ctx.fillRect(progressX, rowY - 5, 68, 4);
      ctx.fillStyle = node.calibrated
        ? "#8fc6c3"
        : node.calibrationAttempts <= 0
          ? "#ff7551"
          : "#f3d283";
      ctx.fillRect(progressX, rowY - 5, 68 * node.calibrationProgress, 4);
      ctx.fillStyle = "#493632";
      ctx.fillRect(progressX, rowY + 1, 68, 4);
      ctx.fillStyle = node.tube.stabilized ? "#8fc6c3" : "#78c5b7";
      ctx.fillRect(
        progressX,
        rowY + 1,
        68 * node.tube.stabilizationProgress,
        4
      );
      ctx.fillStyle = "#d7bca2";
      ctx.font = "9px Segoe UI, sans-serif";
      ctx.fillText(`${Math.round(node.calibrationProgress * 100)}%`, progressX + 71, rowY);
      ctx.fillStyle = lowVisibility ? "#ff9a76" : "#d7bca2";
      ctx.fillText(
        `${Math.round(node.indicatorVisibility * 100)}%`,
        panel.x + 316,
        rowY
      );
      drawMeasurementIndicator(status, panel.x + 365, rowY);
    });

    ctx.strokeStyle = "#8b6653";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panel.x + 22, panel.y + 207);
    ctx.lineTo(panel.x + panel.width - 22, panel.y + 207);
    ctx.stroke();
    ctx.fillStyle = "#ffe5bf";
    ctx.font = "bold 12px Segoe UI, sans-serif";
    ctx.fillText("ELEVATION DIFFERENCES", panel.x + 22, panel.y + 225);

    const pairs = [
      [hypsometerNodes[0], hypsometerNodes[1]],
      [hypsometerNodes[1], hypsometerNodes[2]],
      [hypsometerNodes[0], hypsometerNodes[2]]
    ];
    pairs.forEach((pair, index) => {
      const [first, second] = pair;
      const status = getPairMeasurementStatus(first, second);
      const difference = finalMeasurementComplete && status === "CORRECT"
        ? `${Math.abs(first.elevationReading - second.elevationReading).toFixed(1)} m`
        : status === "INCOMPLETE"
          ? "--"
          : "SOLVE";
      const rowY = panel.y + 247 + index * 21;
      ctx.fillStyle = "#d7bca2";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText(`${first.label} - ${second.label}`, panel.x + 22, rowY);
      ctx.fillStyle = "#f7e6cb";
      ctx.fillText(difference, panel.x + 142, rowY);
      drawMeasurementIndicator(status, panel.x + 365, rowY);
    });

    ctx.strokeStyle = "#8b6653";
    ctx.beginPath();
    ctx.moveTo(panel.x + 22, panel.y + 307);
    ctx.lineTo(panel.x + panel.width - 22, panel.y + 307);
    ctx.stroke();
    ctx.fillStyle = "#ffe5bf";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.fillText("FINAL MEASUREMENT STAGE", panel.x + 22, panel.y + 322);
    ctx.fillStyle = finalMeasurementComplete
      ? "#8fc6c3"
      : finalMeasurementUnlocked
        ? "#f3d283"
        : "#c9ab91";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText(getFinalStageMessage(), panel.x + 22, panel.y + 341);

    ctx.fillStyle = "#a98569";
    ctx.font = "10px Segoe UI, sans-serif";
    ctx.fillText("C  close console", panel.x + 22, panel.y + panel.height - 15);
  }

  function drawFinalElevationPuzzle() {
    if (!finalPuzzleActive) return;

    const panel = { x: 170, y: 100, width: 620, height: 440 };
    ctx.save();
    ctx.fillStyle = "#160f16f5";
    ctx.fillRect(panel.x, panel.y, panel.width, panel.height);
    ctx.strokeStyle = "#f3d283";
    ctx.lineWidth = 2;
    ctx.strokeRect(panel.x + 1, panel.y + 1, panel.width - 2, panel.height - 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "#ffe5bf";
    ctx.font = "bold 21px Georgia, serif";
    ctx.fillText("FINAL ELEVATION PUZZLE", WIDTH / 2, panel.y + 32);
    ctx.fillStyle = "#c9ab91";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(
      "Use the measured node elevations to calculate each difference.",
      WIDTH / 2,
      panel.y + 57
    );

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.fillText("MEASURED ELEVATIONS", WIDTH / 2, panel.y + 91);
    hypsometerNodes.forEach((node, index) => {
      const cellX = panel.x + 38 + index * 184;
      ctx.fillStyle = "#251b20";
      ctx.fillRect(cellX, panel.y + 108, 168, 48);
      ctx.strokeStyle = "#8b6653";
      ctx.lineWidth = 1;
      ctx.strokeRect(cellX + 0.5, panel.y + 108.5, 167, 47);
      ctx.fillStyle = "#c9ab91";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText(node.label, cellX + 84, panel.y + 122);
      ctx.fillStyle = "#fff1d5";
      ctx.font = "bold 16px Segoe UI, sans-serif";
      ctx.fillText(
        node.elevationReading === null
          ? "--"
          : `${node.elevationReading.toFixed(1)} m`,
        cellX + 84,
        panel.y + 142
      );
    });

    const complete = finalPuzzleProgress >= FINAL_ELEVATION_PAIRS.length;
    if (!complete) {
      const { first, second } = getFinalElevationPair(finalPuzzleProgress);
      const options = getFinalElevationOptions(finalPuzzleProgress);
      ctx.fillStyle = "#c9ab91";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.fillText(
        `QUESTION ${finalPuzzleProgress + 1} / ${FINAL_ELEVATION_PAIRS.length}`,
        WIDTH / 2,
        panel.y + 183
      );
      ctx.fillStyle = "#ffe5bf";
      ctx.font = "bold 15px Segoe UI, sans-serif";
      ctx.fillText(
        `What is the elevation difference between ${first.label} and ${second.label}?`,
        WIDTH / 2,
        panel.y + 212
      );

      options.forEach((difference, index) => {
        const x = panel.x + 32 + index * 184;
        const y = panel.y + 240;
        ctx.fillStyle = index === finalPuzzleSelectedOption ? "#493632" : "#251b20";
        ctx.fillRect(x, y, 170, 68);
        ctx.strokeStyle = index === finalPuzzleSelectedOption ? "#f3d283" : "#8b6653";
        ctx.lineWidth = index === finalPuzzleSelectedOption ? 2 : 1;
        ctx.strokeRect(x + 0.5, y + 0.5, 169, 67);
        ctx.fillStyle = "#c9ab91";
        ctx.font = "10px Segoe UI, sans-serif";
        ctx.fillText(`PRESS ${index + 1}`, x + 85, y + 17);
        ctx.fillStyle = "#fff1d5";
        ctx.font = "bold 17px Segoe UI, sans-serif";
        ctx.fillText(`${difference.toFixed(1)} m`, x + 85, y + 45);
      });

      ctx.fillStyle = finalPuzzleFeedbackSuccess ? "#8fc6c3" : "#ff9a76";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.fillText(finalPuzzleFeedback, WIDTH / 2, panel.y + 336);
      ctx.fillStyle = "#c9ab91";
      ctx.font = "10px Segoe UI, sans-serif";
      ctx.fillText("1-3 choose   E submit   ESC close", WIDTH / 2, panel.y + 393);
    } else {
      ctx.fillStyle = "#8fc6c3";
      ctx.font = "bold 16px Segoe UI, sans-serif";
      ctx.fillText("All three elevation differences are correct!", WIDTH / 2, panel.y + 230);
      ctx.fillStyle = "#c9ab91";
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText("Press ESC to leave the puzzle and complete the kiln run.", WIDTH / 2, panel.y + 270);
    }

    ctx.restore();
  }

  function drawThermalWarning() {
    if (thermalWarningTimer <= 0) return;

    const warning = { x: 210, y: 105, width: 540, height: 54 };
    ctx.save();
    ctx.fillStyle = "#351411ed";
    ctx.fillRect(warning.x, warning.y, warning.width, warning.height);
    ctx.strokeStyle = "#ff7551";
    ctx.lineWidth = 2;
    ctx.strokeRect(warning.x + 1, warning.y + 1, warning.width - 2, warning.height - 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd1aa";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.fillText(`THERMAL SHOCK - ${thermalWarningMessage}`, WIDTH / 2, warning.y + 16);

    const recoveryProgress = Math.max(0, Math.min(1, player.recoveryTimer / 1.25));
    ctx.fillStyle = "#6d3930";
    ctx.fillRect(warning.x + 18, warning.y + 34, warning.width - 36, 6);
    ctx.fillStyle = "#ff9a67";
    ctx.fillRect(warning.x + 18, warning.y + 34, (warning.width - 36) * recoveryProgress, 6);
    ctx.fillStyle = "#f3d7c2";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText(
      player.recoveryTimer > 0 ? "RECOVERING - MOVEMENT LOCKED" : "RECOVERY COMPLETE",
      WIDTH / 2,
      warning.y + 47
    );
    ctx.restore();
  }

  function drawThermalFlash() {
    if (thermalFlashTimer <= 0) return;
    ctx.save();
    ctx.globalAlpha = (thermalFlashTimer / 0.32) * 0.12;
    ctx.fillStyle = "#ff3b22";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  function drawCalibrationFeedback() {
    if (gameStatus !== "playing" || comparisonVisible || calibrationFeedbackTimer <= 0) return;

    const feedback = { x: 206, y: 165, width: 548, height: 36 };
    const color = calibrationFeedbackSuccess ? "#8fc6c3" : "#ff7551";
    ctx.save();
    ctx.fillStyle = "#1b1217ed";
    ctx.fillRect(feedback.x, feedback.y, feedback.width, feedback.height);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(feedback.x + 1, feedback.y + 1, feedback.width - 2, feedback.height - 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.fillText(
      calibrationFeedbackSuccess ? "CHALLENGE SUCCESS" : "CHALLENGE STEP FAILED",
      WIDTH / 2,
      feedback.y + 11
    );
    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.fillText(calibrationFeedbackMessage, WIDTH / 2, feedback.y + 25);
    ctx.restore();
  }

  function drawTargetVisibilityWarning() {
    const node = getLeastVisibleUnmeasuredNode();
    if (!node || node.indicatorVisibility >= REQUIRED_TARGET_VISIBILITY) return;

    ctx.save();
    ctx.fillStyle = "#351411ed";
    ctx.fillRect(36, 105, 160, 54);
    ctx.strokeStyle = "#ff7551";
    ctx.lineWidth = 2;
    ctx.strokeRect(37, 106, 158, 52);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffd1aa";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.fillText("LOW TARGET VISIBILITY", 116, 119);
    ctx.fillStyle = "#f3d7c2";
    ctx.font = "9px Segoe UI, sans-serif";
    ctx.fillText(
      `${node.label}  ${Math.round(node.indicatorVisibility * 100)}% - WAIT`,
      116,
      139
    );
    ctx.restore();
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
    const unlocked = seals.every((seal) => seal.collected) && finalMeasurementComplete;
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

    const phaseWidth = 95;
    const phaseProgress = phaseTime / currentPhase.duration;
    ctx.fillStyle = "#513a36";
    ctx.fillRect(155, 71, phaseWidth, 7);
    ctx.fillStyle = currentPhase.color;
    ctx.fillRect(155, 71, phaseWidth * phaseProgress, 7);

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.fillText(`KILN TEMP  ${Math.round(currentTemperature)} C`, 278, 62);
    const temperatureWidth = 170;
    const temperatureProgress = Math.max(0, Math.min(
      1,
      (currentTemperature - KILN_TEMPERATURE_MIN) /
        (KILN_TEMPERATURE_MAX - KILN_TEMPERATURE_MIN)
    ));
    ctx.fillStyle = "#493632";
    ctx.fillRect(278, 71, temperatureWidth, 7);
    const temperatureGradient = ctx.createLinearGradient(278, 0, 278 + temperatureWidth, 0);
    temperatureGradient.addColorStop(0, "#8fc6c3");
    temperatureGradient.addColorStop(0.55, "#f3d283");
    temperatureGradient.addColorStop(1, "#ff634b");
    ctx.fillStyle = temperatureGradient;
    ctx.fillRect(278, 71, temperatureWidth * temperatureProgress, 7);
    const targetX = 278 + temperatureWidth * (
      (targetTemperature - KILN_TEMPERATURE_MIN) /
      (KILN_TEMPERATURE_MAX - KILN_TEMPERATURE_MIN)
    );
    ctx.fillStyle = "#fff1d5";
    ctx.fillRect(targetX - 1, 69, 2, 11);

    ctx.fillStyle = "#d7bca2";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.fillText("STABILITY", 278, 87);
    ctx.fillStyle = "#493632";
    ctx.fillRect(337, 84, 111, 5);
    ctx.fillStyle = temperatureStability >= REQUIRED_TEMPERATURE_STABILITY
      ? "#8fc6c3"
      : "#f3d283";
    ctx.fillRect(337, 84, 111 * temperatureStability, 5);
    ctx.fillStyle = isCalibrationTemperatureValid() ? "#8fc6c3" : "#f3d283";
    ctx.font = "8px Segoe UI, sans-serif";
    ctx.fillText(`RANGE ${getCalibrationTemperatureRangeText()}`, 278, 92);
    ctx.fillStyle = hypsometerNodes.some((node) => node.calibrationAttempts === 0)
      ? "#ff7551"
      : "#d7bca2";
    ctx.fillText(`CAL TRIES ${getCalibrationAttemptSummary()}`, 480, 91);
    ctx.fillStyle = fog.density >= 0.65 ? "#ff9a76" : "#d7bca2";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.fillText(`FOG ${Math.round(fog.density * 100)}%`, 650, 91);
    ctx.fillStyle = "#493632";
    ctx.fillRect(704, 88, 166, 6);
    ctx.fillStyle = fog.density >= 0.65 ? "#ff7551" : "#8fc6c3";
    ctx.fillRect(704, 88, 166 * fog.density, 6);

    ctx.fillStyle = "#f7e6cb";
    ctx.font = "bold 13px Segoe UI, sans-serif";
    ctx.fillText("FIRE SEALS", 480, 66);
    seals.forEach((seal, index) => {
      ctx.beginPath();
      ctx.arc(565 + index * 23, 76, 7, 0, Math.PI * 2);
      ctx.fillStyle = seal.collected ? "#ffdc87" : "#61443a";
      ctx.fill();
      ctx.strokeStyle = seal.collected ? "#fff0bd" : "#b77a55";
      ctx.stroke();
    });

    ctx.fillStyle = "#f7e6cb";
    ctx.fillText("POT HEALTH", 664, 66);
    for (let i = 0; i < 3; i++) {
      drawHeart(755 + i * 22, 76, i < lives);
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#d7bca2";
    ctx.font = "bold 11px Segoe UI, sans-serif";
    ctx.fillText(`SCORE ${totalScore.toLocaleString()}`, 893, 59);
    ctx.fillStyle = "#d7bca2";
    ctx.font = "12px Segoe UI, sans-serif";
    const exitStatus = finalMeasurementComplete
      ? seals.every((seal) => seal.collected) ? "EXIT OPEN" : "FINAL DONE"
      : finalMeasurementUnlocked
        ? "FINAL READY"
        : "FINAL LOCKED";
    ctx.fillText(exitStatus, 893, 78);
    ctx.textAlign = "left";
  }

  function drawScoreFeedback() {
    if (scoreFeedbackTimer <= 0 || !scoreFeedbackMessage) return;

    const progress = 1 - scoreFeedbackTimer / 2.2;
    const alpha = Math.min(1, scoreFeedbackTimer / 0.35);
    const y = Math.max(112, player.y - 20 - progress * 12);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = "bold 10px Segoe UI, sans-serif";
    const width = ctx.measureText(scoreFeedbackMessage).width + 18;
    const x = Math.max(34, Math.min(WIDTH - 34 - width, player.x + player.width / 2 - width / 2));
    ctx.fillStyle = "#1b1217eF";
    ctx.fillRect(x, y, width, 22);
    ctx.strokeStyle = "#f3d283";
    ctx.strokeRect(x + 0.5, y + 0.5, width - 1, 21);
    ctx.fillStyle = "#ffe5bf";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(scoreFeedbackMessage, x + width / 2, y + 11);
    ctx.restore();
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

  function drawCompletionMetric(x, label, value, color) {
    ctx.fillStyle = "#251b20";
    ctx.fillRect(x, 258, 183, 102);
    ctx.strokeStyle = "#8b6653";
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, 258.5, 182, 101);
    ctx.textAlign = "center";
    ctx.fillStyle = "#c9ab91";
    ctx.font = "bold 9px Segoe UI, sans-serif";
    ctx.fillText(label, x + 91.5, 282);
    ctx.fillStyle = color;
    ctx.font = "bold 16px Segoe UI, sans-serif";
    ctx.fillText(value, x + 91.5, 321);
  }

  function drawOverlay() {
    if (gameStatus === "playing") return;
    if (gameStatus === "won") {
      const completedNodes = hypsometerNodes.filter(
        (node) => getNodeMeasurementStatus(node) === "CORRECT"
      ).length;
      const measuredNodes = hypsometerNodes.filter(
        (node) => node.measurementAccuracy !== null
      );
      const averageAccuracy = measuredNodes.length
        ? measuredNodes.reduce((total, node) => total + node.measurementAccuracy, 0) /
          measuredNodes.length
        : 0;

      ctx.fillStyle = "#120d12f2";
      ctx.fillRect(28, 30, 904, 582);
      ctx.strokeStyle = "#f3d283";
      ctx.lineWidth = 2;
      ctx.strokeRect(29, 31, 902, 580);
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffe5a7";
      ctx.font = "bold 36px Georgia, serif";
      ctx.fillText("LEVEL 3 COMPLETE", WIDTH / 2, 91);
      ctx.fillStyle = "#f7e6cb";
      ctx.font = "15px Segoe UI, sans-serif";
      ctx.fillText("The kiln is synchronized and all seals are home.", WIDTH / 2, 124);
      ctx.fillStyle = "#c9ab91";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.fillText("TOTAL SCORE", WIDTH / 2, 172);
      ctx.fillStyle = "#fff1d5";
      ctx.font = "bold 34px Segoe UI, sans-serif";
      ctx.fillText(totalScore.toLocaleString(), WIDTH / 2, 215);

      drawCompletionMetric(
        96,
        "COMPLETED NODES",
        `${completedNodes} / ${hypsometerNodes.length}`,
        "#8fc6c3"
      );
      drawCompletionMetric(
        291,
        "MEAN ACCURACY",
        `${Math.round(averageAccuracy * 100)}%`,
        "#8fc6c3"
      );
      drawCompletionMetric(
        486,
        "HAZARD AVOIDANCE",
        hazardHits === 0 ? "CLEAN +400" : `${hazardHits} HITS`,
        hazardHits === 0 ? "#8fc6c3" : "#ff9a76"
      );
      drawCompletionMetric(
        681,
        "CALIBRATION / FOG",
        fogCalibrationBonusAwarded ? "EARLY +350" : "BONUS MISSED",
        fogCalibrationBonusAwarded ? "#8fc6c3" : "#ff9a76"
      );

      ctx.fillStyle = "#f3d283";
      ctx.font = "bold 12px Segoe UI, sans-serif";
      ctx.fillText(
        `NODE SYNCHRONIZATION: ${synchronizationBonusAwarded ? "BONUS AWARDED (+300)" : "INCOMPLETE"}`,
        WIDTH / 2,
        401
      );
      ctx.fillStyle = "#8fc6c3";
      ctx.font = "bold 15px Segoe UI, sans-serif";
      ctx.fillText("LEVEL COMPLETION STATUS: COMPLETE", WIDTH / 2, 461);
      ctx.fillStyle = "#d7bca2";
      ctx.font = "13px Segoe UI, sans-serif";
      ctx.fillText("Press R or jump to play again", WIDTH / 2, 535);
      ctx.textAlign = "left";
      return;
    }

    const fogFailed = gameStatus === "lost" && fogChallengeFailed;
    ctx.fillStyle = "#120d12bd";
    ctx.fillRect(28, 30, 904, 582);
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffb08e";
    ctx.font = "bold 38px Georgia, serif";
    ctx.fillText(
      fogFailed ? "THE FOG HID THE TARGETS" : "THE KILN WENT COLD",
      WIDTH / 2,
      270
    );
    ctx.fillStyle = "#f7e6cb";
    ctx.font = "17px Segoe UI, sans-serif";
    ctx.fillText(
      fogFailed
        ? "Elevation readings were incomplete when the targets disappeared."
        : "Your little pot needs another try.",
      WIDTH / 2,
      310
    );
    ctx.fillStyle = "#d7bca2";
    ctx.font = "14px Segoe UI, sans-serif";
    ctx.fillText("Press R or jump to play again", WIDTH / 2, 350);
    ctx.textAlign = "left";
  }

  function render() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    drawPlatforms();
    drawMovingPlatforms();
    drawThermalCracks();
    drawPotteryObjects();
    drawHypsometerNodes();
    drawMovingTargets();
    drawFog();
    drawSelectedTargetAim();
    drawExit();
    seals.forEach(drawSeal);
    drawPlayer();
    drawVisualParticles();
    drawThermalFlash();
    drawHypsometerPrompt();
    drawCalibrationResetPrompt();
    drawHud();
    drawMeasurementConsole();
    drawThermalWarning();
    drawTargetVisibilityWarning();
    drawCalibrationFeedback();
    drawScoreFeedback();
    drawFinalMeasurementPrompt();
    drawFinalElevationPuzzle();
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
