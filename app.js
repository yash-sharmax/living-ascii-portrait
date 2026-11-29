// Living ASCII Portrait — custom build
// Photo -> live ASCII art with custom movements:
// cinematic reveal, breathing, cursor ripple, wave sweep,
// shimmer and a gentle tilt toward the cursor.
// No pre-baked data file: any photo works, swap it anytime.

(function () {
  "use strict";

  var canvas = document.getElementById("portrait");
  var ctx = canvas.getContext("2d");

  var COLS = 96;
  // Dense ramp: dark -> bright. Tuned for portraits.
  var RAMP = " .,:;irsXA253hMHGS#9B&@";
  var RAMP_LEN = RAMP.length;

  var PHOTOS = {
    photo1: "photos/photo1.jpg",
    photo2: "photos/photo2.jpg",
  };
  var currentPhoto = "photo2";

  var cells = []; // {ch, bright, cx, cy, revealAt, shimmerPhase}
  var cols = 0;
  var rows = 0;
  var cellW = 0;
  var cellH = 0;
  var fontPx = 12;
  var offsetX = 0;
  var offsetY = 0;
  var gridW = 0;
  var gridH = 0;

  var mouse = { x: -99999, y: -99999, active: false };
  var startTime = performance.now();
  var revealDuration = 1400; // ms for the cinematic reveal
  var builtAt = 0;
  var img = null;
  var rafId = 0;

  function fitCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + "px";
    canvas.style.height = window.innerHeight + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    layout();
  }

  function layout() {
    if (!img || !img.naturalWidth) return;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var imgAspect = img.naturalWidth / img.naturalHeight;
    // Monospace glyphs are roughly twice as tall as wide.
    var charAspect = 0.5; // width / height
    // Rows needed so the ASCII keeps the photo's proportions.
    rows = Math.max(40, Math.round(COLS * (img.naturalHeight / img.naturalWidth) * charAspect));
    cols = COLS;
    // Fit the grid into the viewport, leaving room for the toolbar.
    var availH = vh - 70;
    cellH = Math.min((availH / rows), (vw / cols) * 2);
    cellW = cellH * charAspect;
    // Keep the font matched to the cell.
    fontPx = Math.max(6, Math.floor(cellH * 0.92));
    gridW = cols * cellW;
    gridH = rows * cellH;
    offsetX = (vw - gridW) / 2;
    offsetY = Math.max(8, (availH - gridH) / 2);
  }

  function buildGrid() {
    // Draw the photo small, read brightness per cell.
    var off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    var octx = off.getContext("2d", { willReadFrequently: true });
    octx.drawImage(img, 0, 0, cols, rows);
    var data;
    try {
      data = octx.getImageData(0, 0, cols, rows).data;
    } catch (e) {
      return;
    }
    cells = [];
    var now = performance.now();
    builtAt = now;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var i = (r * cols + c) * 4;
        var lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
        var v = lum / 255;
        // Slight contrast lift so faces read clearly.
        v = Math.max(0, Math.min(1, (v - 0.08) / 0.84));
        var chIdx = Math.min(RAMP_LEN - 1, Math.floor(v * RAMP_LEN));
        cells.push({
          ch: RAMP[chIdx],
          bright: v,
          cx: offsetX + (c + 0.5) * cellW,
          cy: offsetY + (r + 0.5) * cellH,
          revealAt: (r / rows) * revealDuration * 0.8 + Math.random() * revealDuration * 0.35,
          shimmerPhase: Math.random() * Math.PI * 2,
        });
      }
    }
  }

  function loadPhoto(key, src) {
    var next = new Image();
    next.crossOrigin = "anonymous";
    next.onload = function () {
      img = next;
      currentPhoto = key;
      layout();
      buildGrid();
      document.getElementById("photo1Btn").classList.toggle("active", key === "photo1");
      document.getElementById("photo2Btn").classList.toggle("active", key === "photo2");
    };
    next.onerror = function () {
      // Keep the current portrait if the new one fails to load.
    };
    next.src = src;
  }

  function render(now) {
    var t = now - startTime;
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    ctx.clearRect(0, 0, vw, vh);
    if (!cells.length) {
      rafId = requestAnimationFrame(render);
      return;
    }

    // Breathing: the whole portrait gently grows and settles.
    var breathe = 1 + 0.012 * Math.sin(t * 0.0009);
    // Gentle tilt toward the cursor (parallax).
    var tiltX = 0;
    var tiltY = 0;
    if (mouse.active) {
      tiltX = ((mouse.x - vw / 2) / vw) * 10;
      tiltY = ((mouse.y - vh / 2) / vh) * 8;
    }

    ctx.save();
    ctx.translate(vw / 2, vh / 2);
    ctx.scale(breathe, breathe);
    ctx.translate(-vw / 2 + tiltX, -vh / 2 + tiltY);
    ctx.font = fontPx + "px ui-monospace, Menlo, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Wave sweep: a soft band of light crosses the portrait every ~5s.
    var wavePeriod = 5200;
    var waveX = ((t % wavePeriod) / wavePeriod) * (gridW + 320) - 160 + offsetX;

    var RIPPLE_R = 130;
    for (var i = 0; i < cells.length; i++) {
      var cell = cells[i];
      var age = now - builtAt;
      if (age < cell.revealAt) continue; // not revealed yet
      var revealK = Math.min(1, (age - cell.revealAt) / 260);

      var x = cell.cx;
      var y = cell.cy;
      var bright = cell.bright;

      // Cursor ripple: push chars away from the pointer and brighten them.
      if (mouse.active) {
        var dx = x - mouse.x;
        var dy = y - mouse.y;
        var d2 = dx * dx + dy * dy;
        if (d2 < RIPPLE_R * RIPPLE_R) {
          var d = Math.sqrt(d2) || 1;
          var k = 1 - d / RIPPLE_R;
          x += (dx / d) * k * 14;
          y += (dy / d) * k * 14;
          bright = Math.min(1, bright + k * 0.45);
        }
      }

      // Wave band.
      var waveD = Math.abs(x - waveX);
      if (waveD < 90) {
        bright = Math.min(1, bright + (1 - waveD / 90) * 0.35);
      }

      // Shimmer: a faint twinkle on random characters.
      var shimmer = 0.5 + 0.5 * Math.sin(t * 0.0016 + cell.shimmerPhase);
      bright = Math.min(1, bright + (shimmer - 0.5) * 0.08);

      var alpha = revealK * (0.35 + 0.65 * bright);
      var shade = Math.floor(200 + bright * 55);
      ctx.fillStyle = "rgba(" + shade + "," + shade + "," + shade + "," + alpha.toFixed(3) + ")";
      ctx.fillText(cell.ch, x, y);
    }
    ctx.restore();

    rafId = requestAnimationFrame(render);
  }

  // Pointer tracking (mouse + touch).
  function setPointer(clientX, clientY) {
    mouse.x = clientX;
    mouse.y = clientY;
    mouse.active = true;
  }
  window.addEventListener("mousemove", function (e) {
    setPointer(e.clientX, e.clientY);
  });
  window.addEventListener("touchmove", function (e) {
    if (e.touches.length) setPointer(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  window.addEventListener("touchstart", function (e) {
    if (e.touches.length) setPointer(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });

  window.addEventListener("resize", fitCanvas);

  document.getElementById("photo1Btn").addEventListener("click", function () {
    if (currentPhoto !== "photo1") loadPhoto("photo1", PHOTOS.photo1);
  });
  document.getElementById("photo2Btn").addEventListener("click", function () {
    if (currentPhoto !== "photo2") loadPhoto("photo2", PHOTOS.photo2);
  });
  document.getElementById("uploadInput").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      loadPhoto("custom", reader.result);
      document.getElementById("photo1Btn").classList.remove("active");
      document.getElementById("photo2Btn").classList.remove("active");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });

  fitCanvas();
  loadPhoto("photo2", PHOTOS.photo2);
  rafId = requestAnimationFrame(render);
})();
