import { subjectPalette } from "./theme";

/// The party for a top score: confetti cannons from both bottom corners and
/// a shower from the top for 95 and up, and for a perfect 100 also a Cessna
/// 172 crossing the top of the screen towing a waving "Yay!!" banner.
///
/// It draws on its own full-screen canvas on top of everything, so it keeps
/// going if the exam's sheet closes underneath it, and it ignores taps, so
/// nothing waits for it. With Reduce Motion on it doesn't play at all.

type Piece = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  shape: "rect" | "strip" | "circle";
  color: string;
  rot: number;
  spin: number;
  flip: number;
  flipSpeed: number;
  sway: number;
  swaySpeed: number;
  maxFall: number;
  /// Drawn in front of the plane rather than behind it, for a bit of depth.
  front: boolean;
};

/// The first nine subject colours: the rainbow ones, leaving out brown and grey.
const colors = subjectPalette.slice(0, 9);

/// When each part starts, in milliseconds after the score is saved.
const cannonDelay = 100;
const showerDelay = 400;
const planeDelay = 500;
/// How long the plane takes to cross the screen.
const planeDuration = 5200;

/// The banner's cloth, in the plane's own units.
const bannerWidth = 150;
const bannerHeight = 40;
/// Where the banner's front edge hangs behind the plane.
const bannerFront = -80;
const bannerTop = -14;

let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let width = 0;
let height = 0;
let dpr = 1;
let pieces: Piece[] = [];
let plane: { start: number } | null = null;
/// Keeps the loop alive until the confetti has been fired: without the
/// plane, nothing else is on screen until the cannons go off.
let holdUntil = 0;
let running = false;
let lastFrame = 0;
let bannerArt: { scale: number; canvas: HTMLCanvasElement } | null = null;
const timers: number[] = [];

/// Scores from this up get the confetti.
export const celebratedScore = 95;

/// Plays the party for `score`: nothing below 95, confetti from 95, and the
/// plane as well for 100.
export function celebrateScore(score: number) {
  if (score < celebratedScore) return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  setUp();
  timers.push(window.setTimeout(() => cannon(1), cannonDelay));
  timers.push(window.setTimeout(() => cannon(-1), cannonDelay));
  timers.push(window.setTimeout(shower, showerDelay));
  holdUntil = Math.max(holdUntil, performance.now() + showerDelay + 100);
  if (score === 100) plane = { start: performance.now() + planeDelay };
  if (!running) {
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  }
}

function setUp() {
  if (!canvas) {
    canvas = document.createElement("canvas");
    canvas.className = "celebration";
    canvas.setAttribute("aria-hidden", "true");
    document.body.appendChild(canvas);
    ctx = canvas.getContext("2d");
    window.addEventListener("resize", resize);
  }
  resize();
}

function tearDown() {
  window.removeEventListener("resize", resize);
  canvas?.remove();
  canvas = null;
  ctx = null;
  pieces = [];
  plane = null;
  holdUntil = 0;
  running = false;
  bannerArt = null;
  timers.splice(0).forEach((timer) => window.clearTimeout(timer));
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  bannerArt = null;
}

const random = (low: number, high: number) => low + Math.random() * (high - low);

function makePiece(x: number, y: number, vx: number, vy: number, front: boolean): Piece {
  const shape = Math.random() < 0.18 ? "circle" : Math.random() < 0.35 ? "strip" : "rect";
  return {
    x,
    y,
    vx,
    vy,
    w: shape === "strip" ? random(3, 4) : random(7, 11),
    h: shape === "strip" ? random(12, 16) : random(4, 7),
    shape,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: random(0, Math.PI * 2),
    spin: random(-8, 8),
    flip: random(0, Math.PI * 2),
    flipSpeed: random(6, 14),
    sway: random(0, Math.PI * 2),
    swaySpeed: random(2, 4),
    maxFall: random(80, 150),
    front,
  };
}

/// Fires from a bottom corner, up and in: 1 from the left, -1 from the right.
function cannon(direction: 1 | -1) {
  for (let i = 0; i < 110; i++) {
    const angle = (random(58, 82) * Math.PI) / 180;
    const speed = random(820, 1350) * (height / 760);
    pieces.push(
      makePiece(
        direction === 1 ? -6 : width + 6,
        height * 0.94,
        Math.cos(angle) * speed * direction,
        -Math.sin(angle) * speed,
        i % 2 === 0,
      ),
    );
  }
}

function shower() {
  for (let i = 0; i < 150; i++) {
    pieces.push(makePiece(random(0, width), random(-260, -10), random(-40, 40), random(60, 180), i % 3 !== 0));
  }
}

/// Shoots up fast, slows in the air, then flutters down at its own gentle
/// pace, swaying side to side and flipping over as it goes.
function step(piece: Piece, dt: number) {
  const gravity = 1500 * (height / 760);
  piece.vy += gravity * dt;
  const drag = Math.pow(0.28, dt);
  piece.vx *= drag;
  if (piece.vy < 0) piece.vy *= drag;
  if (piece.vy > piece.maxFall) piece.vy += (piece.maxFall - piece.vy) * Math.min(1, dt * 6);
  piece.sway += piece.swaySpeed * dt;
  piece.x += (piece.vx + Math.sin(piece.sway) * 38) * dt;
  piece.y += piece.vy * dt;
  piece.rot += piece.spin * dt;
  piece.flip += piece.flipSpeed * dt;
}

function drawPiece(c: CanvasRenderingContext2D, piece: Piece) {
  c.save();
  c.translate(piece.x, piece.y);
  c.rotate(piece.rot);
  c.scale(1, Math.cos(piece.flip));
  c.fillStyle = piece.color;
  if (piece.shape === "circle") {
    c.beginPath();
    c.arc(0, 0, piece.h * 0.6, 0, Math.PI * 2);
    c.fill();
  } else {
    c.fillRect(-piece.w / 2, -piece.h / 2, piece.w, piece.h);
  }
  c.restore();
}

/// The banner drawn flat once per size; each frame slices it into thin
/// strips and shifts them up and down to make it wave.
function bannerCanvas(scale: number) {
  if (bannerArt && bannerArt.scale === scale) return bannerArt.canvas;
  const art = document.createElement("canvas");
  art.width = Math.ceil(bannerWidth * scale);
  art.height = Math.ceil(bannerHeight * scale);
  const b = art.getContext("2d")!;
  b.scale(scale, scale);
  b.fillStyle = "#FFFFFF";
  b.fillRect(0, 0, bannerWidth, bannerHeight);
  b.strokeStyle = "rgba(60, 60, 67, 0.35)";
  b.lineWidth = 1;
  b.strokeRect(0.5, 0.5, bannerWidth - 1, bannerHeight - 1);
  b.fillStyle = "#FF2D55";
  b.fillRect(0, 0, bannerWidth, 3);
  b.fillRect(0, bannerHeight - 3, bannerWidth, 3);
  b.font = '800 25px ui-rounded, "SF Pro Rounded", -apple-system, "Segoe UI", sans-serif';
  b.textAlign = "center";
  b.textBaseline = "middle";
  b.fillText(" Yay!! ", bannerWidth / 2, bannerHeight / 2 + 1);
  bannerArt = { scale, canvas: art };
  return art;
}

/// Draws the plane and its banner; false once it has left the screen.
function drawPlane(c: CanvasRenderingContext2D, now: number, start: number) {
  const t = (now - start) / 1000;
  const progress = (now - start) / planeDuration;
  if (progress < 0) return true;
  if (progress > 1) return false;

  const scale = Math.max(0.8, Math.min(width, 600) / 390) * 1.3;
  const startX = -60 * scale;
  const endX = width + 250 * scale;
  const x = startX + (endX - startX) * progress;
  const top = Math.max(height * 0.155, 110);
  const y = top - progress * 14 + Math.sin(t * 1.7) * 5;
  const pitch = -0.035 + Math.cos(t * 1.7) * 0.025;

  c.save();
  c.translate(x, y);
  c.rotate(pitch);
  c.scale(scale, scale);

  const art = bannerCanvas(scale * dpr);
  const k = art.width / bannerWidth;
  const strip = 2;
  for (let i = 0; i < bannerWidth; i += strip) {
    // Still at the pole, flapping more and more toward the trailing end.
    const phase = i * 0.075 - t * 9;
    const amplitude = 0.4 + (i / bannerWidth) * 5.5;
    const dy = Math.sin(phase) * amplitude;
    const dx = bannerFront - i - strip;
    c.drawImage(art, (bannerWidth - i - strip) * k, 0, strip * k, art.height, dx, bannerTop + dy, strip + 0.6, bannerHeight);
    const shade = Math.cos(phase) * (0.3 + i / bannerWidth);
    c.fillStyle = shade > 0 ? `rgba(0,0,0,${shade * 0.09})` : `rgba(255,255,255,${-shade * 0.05})`;
    c.fillRect(dx, bannerTop + dy, strip + 0.6, bannerHeight);
  }

  // The pole along the banner's front edge, and the tow lines to the tail.
  c.strokeStyle = "#8E8E93";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(bannerFront, bannerTop - 2);
  c.lineTo(bannerFront, bannerTop + bannerHeight + 2);
  c.stroke();
  c.lineWidth = 0.8;
  c.beginPath();
  c.moveTo(-49, -2);
  c.quadraticCurveTo(-64, 0, bannerFront, bannerTop);
  c.moveTo(-49, -2);
  c.quadraticCurveTo(-64, 5, bannerFront, bannerTop + bannerHeight);
  c.stroke();

  drawCessna(c, t);
  c.restore();
  return true;
}

/// A Cessna 172 in side view, nose to the right, about 100 units long: high
/// wing on a strut, fixed tricycle gear with wheel pants, and a spinning
/// propeller.
function drawCessna(c: CanvasRenderingContext2D, t: number) {
  const outline = "rgba(60, 60, 67, 0.5)";
  c.lineJoin = "round";
  c.lineWidth = 0.9;
  c.strokeStyle = outline;

  // Fin and tailplane.
  c.fillStyle = "#FFFFFF";
  shape(c, [[-28, -6], [-41, -25], [-48, -25], [-48, -4]]);
  c.fill();
  c.stroke();
  c.fillStyle = "#007AFF";
  shape(c, [[-36, -17], [-39.5, -22], [-48, -22], [-48, -17]]);
  c.fill();
  c.fillStyle = "#F2F2F7";
  shape(c, [[-36, -2.5], [-53, -3.5], [-53, -0.8], [-38, 0]]);
  c.fill();
  c.stroke();

  // Landing gear: spring legs and wheels under their pants.
  c.strokeStyle = "#8E8E93";
  c.lineWidth = 1.6;
  c.beginPath();
  c.moveTo(10, 4);
  c.lineTo(5, 12);
  c.moveTo(40, 4);
  c.lineTo(41, 11);
  c.stroke();
  c.lineWidth = 0.9;
  c.strokeStyle = outline;
  for (const [wx, wy, r] of [[5, 13, 3.4], [41, 12.5, 2.8]]) {
    c.fillStyle = "#3A3A3C";
    c.beginPath();
    c.arc(wx, wy, r, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#FFFFFF";
    c.beginPath();
    c.ellipse(wx + 0.5, wy - 0.6, r + 2.6, r - 0.4, 0, Math.PI, Math.PI * 2);
    c.closePath();
    c.fill();
    c.stroke();
  }

  // Fuselage: cowling, tall cabin, long tailcone.
  c.beginPath();
  c.moveTo(50, -1.5);
  c.lineTo(48.5, -7);
  c.lineTo(37, -9);
  c.lineTo(27, -16);
  c.lineTo(5, -16);
  c.lineTo(-6, -10);
  c.lineTo(-44, -5.5);
  c.lineTo(-49, -4.5);
  c.lineTo(-49, -0.5);
  c.lineTo(-40, 0.5);
  c.lineTo(4, 4.5);
  c.lineTo(37, 4.5);
  c.quadraticCurveTo(48, 4.5, 50, 1.5);
  c.closePath();
  c.fillStyle = "#FFFFFF";
  c.fill();
  c.save();
  c.clip();
  // A blue band with a red pinstripe, sweeping up toward the tail.
  c.fillStyle = "#007AFF";
  shape(c, [[52, -1], [0, 0.5], [-50, -5.5], [-50, -2.5], [0, 3], [52, 1.5]]);
  c.fill();
  c.fillStyle = "#FF2D55";
  shape(c, [[52, 2.2], [0, 3.6], [-50, -2], [-50, -1], [0, 4.6], [52, 3.2]]);
  c.fill();
  c.fillStyle = "rgba(0, 0, 0, 0.05)";
  c.fillRect(-50, 3, 102, 3);
  c.restore();
  c.stroke();

  // Windshield, side windows and a glint.
  c.fillStyle = "#2C3E50";
  shape(c, [[35.5, -9], [27, -15], [17, -15], [17, -8.8]]);
  c.fill();
  shape(c, [[15, -15], [5.5, -15], [-3, -9.8], [15, -8.8]]);
  c.fill();
  c.fillStyle = "rgba(255, 255, 255, 0.35)";
  shape(c, [[30, -12], [27.5, -14], [22, -14], [24, -12]]);
  c.fill();

  // The high wing on the cabin roof, and its strut down to the fuselage.
  c.fillStyle = "#FFFFFF";
  c.beginPath();
  c.roundRect(1, -19, 31, 3.4, 1.7);
  c.fill();
  c.stroke();
  c.fillStyle = "#FF2D55";
  c.fillRect(28, -18.6, 2.5, 2.6);
  c.strokeStyle = "#AEAEB2";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(14, 3.5);
  c.lineTo(17, -15.6);
  c.stroke();

  // Spinner, the propeller's blur, and its blade.
  c.lineWidth = 0.9;
  c.strokeStyle = outline;
  c.fillStyle = "#FF2D55";
  c.beginPath();
  c.ellipse(50, 0, 4, 3.2, 0, -Math.PI / 2, Math.PI / 2);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "rgba(142, 142, 147, 0.22)";
  c.beginPath();
  c.ellipse(53, 0, 1.4, 14, 0, 0, Math.PI * 2);
  c.fill();
  const blade = Math.cos(t * 55) * 14;
  c.strokeStyle = "#3A3A3C";
  c.lineWidth = 1.8;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(53, -blade);
  c.lineTo(53, blade);
  c.stroke();
  c.lineCap = "butt";
}

function shape(c: CanvasRenderingContext2D, points: number[][]) {
  c.beginPath();
  points.forEach(([px, py], index) => (index === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
  c.closePath();
}

function frame(now: number) {
  const c = ctx;
  if (!c || !running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, width, height);

  for (const piece of pieces) step(piece, dt);
  pieces = pieces.filter((piece) => piece.y < height + 40 && piece.x > -60 && piece.x < width + 60);
  for (const piece of pieces) if (!piece.front) drawPiece(c, piece);
  if (plane && !drawPlane(c, now, plane.start)) plane = null;
  for (const piece of pieces) if (piece.front) drawPiece(c, piece);

  if (pieces.length > 0 || plane || now < holdUntil) {
    requestAnimationFrame(frame);
  } else {
    tearDown();
  }
}
