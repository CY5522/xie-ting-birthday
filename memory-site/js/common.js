/* =========================================================
   曹源 & 谢婷 专属纪念站 —— 共享脚本
   - 音乐播放（微信安全：首次点击后才触发）
   - 导航高亮 / 页面动画
   - 相册灯箱
   - 全局事件：避免依赖隐式 event
   ========================================================= */

(function () {
  'use strict';

  /* ---------- 1. 音乐播放器（微信兼容） ----------
     优先使用 audio/music.mp3；若加载失败则自动切换到
     Web Audio API 程序化生成的轻柔钢琴 ambient 音乐。
     微信/iOS 禁止 autoplay，必须在用户手势里启动。
  */
  var audioBtn = document.getElementById('musicBtn');
  var audio = document.getElementById('bgMusic');
  var musicPlayed = false;
  var usingGenerated = false;   // 是否在使用程序化钢琴
  var pianoEngine = null;

  function updateBtnIcon(playing) {
    if (!audioBtn) return;
    audioBtn.classList.toggle('playing', playing);
    audioBtn.innerHTML = playing
      ? '<i aria-label="音乐播放中">♫</i>'
      : '<i aria-label="播放音乐">♪</i>';
  }

  /* === 程序化轻柔钢琴曲引擎 ===
     用 triangle 波 + 钢琴式 ADSR 包络，编排 C-G-Am-F
     温柔和弦进行，加反馈延迟营造空间混响感。 */
  function createPianoEngine() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    var ctx = new AC();

    // 主增益（音量低，作为背景）
    var master = ctx.createGain();
    master.gain.value = 0.12;
    master.connect(ctx.destination);

    // 简易混响：反馈延迟营造空间感
    var delay = ctx.createDelay();
    delay.delayTime.value = 0.28;
    var delayGain = ctx.createGain();
    delayGain.gain.value = 0.22;
    delay.connect(delayGain);
    delayGain.connect(delay);      // 反馈
    delayGain.connect(master);     // 混响输出

    // 温柔和弦进行 1-5-6-4：C - G - Am - F
    var progression = [
      { root: 130.81, chord: [261.63, 329.63, 392.00], melody: 523.25 }, // C
      { root: 196.00, chord: [392.00, 493.88, 587.33], melody: 587.33 }, // G
      { root: 110.00, chord: [261.63, 329.63, 440.00], melody: 523.25 }, // Am
      { root: 174.61, chord: [349.23, 440.00, 523.25], melody: 698.46 }  // F
    ];

    // 播放单个钢琴音符
    function playNote(freq, time, duration, vol) {
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      // 钢琴式 ADSR：快速攻击 + 指数衰减
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(vol, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(gain);
      gain.connect(master);
      gain.connect(delay);   // 送一份到混响
      osc.start(time);
      osc.stop(time + duration + 0.1);
    }

    var chordIndex = 0;
    var timerId = null;
    var running = false;

    function scheduleNext() {
      if (!running) return;
      var c = progression[chordIndex];
      var t = ctx.currentTime;
      // 低音根音（长音，铺底）
      playNote(c.root, t, 3.5, 0.20);
      // 中音三和弦（柱式，温柔）
      c.chord.forEach(function (f) {
        playNote(f, t + 0.05, 3, 0.14);
      });
      // 高音旋律点缀（琶音感）
      playNote(c.melody, t + 0.8, 1.8, 0.12);
      playNote(c.melody * 1.5, t + 1.6, 1.2, 0.08);

      chordIndex = (chordIndex + 1) % progression.length;
      timerId = setTimeout(scheduleNext, 3500);
    }

    return {
      start: function () {
        if (ctx.state === 'suspended') ctx.resume();
        running = true;
        chordIndex = 0;
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(0.001, ctx.currentTime);
        master.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.8);
        scheduleNext();
      },
      stop: function () {
        running = false;
        if (timerId) clearTimeout(timerId);
        // 渐弱收尾
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
        master.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      }
    };
  }

  // 切换到程序化钢琴（mp3 不可用时调用）
  function switchToGenerated() {
    if (usingGenerated) return;
    usingGenerated = true;
    if (!pianoEngine) pianoEngine = createPianoEngine();
  }

  function playMusic() {
    if (usingGenerated && pianoEngine) {
      pianoEngine.start();
    } else if (audio) {
      var p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(function () {
          /* mp3 播放失败 → 回退到程序化钢琴 */
          switchToGenerated();
          if (pianoEngine) pianoEngine.start();
        });
      }
    } else {
      switchToGenerated();
      if (pianoEngine) pianoEngine.start();
    }
    musicPlayed = true;
    updateBtnIcon(true);
  }

  function pauseMusic() {
    if (usingGenerated && pianoEngine) {
      pianoEngine.stop();
    } else if (audio) {
      audio.pause();
    }
    musicPlayed = false;
    updateBtnIcon(false);
  }

  // 检测 mp3 是否可用：加载失败则切换到程序化钢琴
  if (audio) {
    audio.addEventListener('error', function () {
      if (!musicPlayed) switchToGenerated();
    });
  }

  if (audioBtn) {
    audioBtn.addEventListener('click', function (ev) {
      ev.preventDefault();
      // 没有 audio 元素时直接用程序化钢琴
      if (!audio && !usingGenerated) switchToGenerated();
      if (musicPlayed) {
        pauseMusic();
      } else {
        playMusic();
      }
    });

    // 用户首次与页面交互时尝试启动音乐
    var kick = function () {
      if (!musicPlayed) playMusic();
      document.removeEventListener('touchstart', kick, { passive: true });
      document.removeEventListener('click', kick);
      document.removeEventListener('keydown', kick);
    };
    document.addEventListener('touchstart', kick, { passive: true });
    document.addEventListener('click', kick);
    document.addEventListener('keydown', kick);
  }

  /* ---------- 2. 导航栏：根据当前页面高亮 ---------- */
  var path = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav a').forEach(function (a) {
    var href = a.getAttribute('href');
    if (href === path) a.classList.add('active');
  });

  /* ---------- 3. 相册 placeholder 处理 ----------
     .photo 里同时存在 .placeholder 和 <img>；
     图片加载成功则隐藏 placeholder（露出真图），
     加载失败则保留 placeholder 作为降级显示。
  */
  document.querySelectorAll('.photo').forEach(function (photo) {
    var img = photo.querySelector('img');
    var ph = photo.querySelector('.placeholder');
    if (!img || !ph) return;
    function hidePlaceholder() { ph.style.display = 'none'; }
    function showPlaceholder() { ph.style.display = 'flex'; }
    if (img.complete && img.naturalWidth > 0) {
      hidePlaceholder();
    } else {
      img.addEventListener('load', hidePlaceholder);
      img.addEventListener('error', showPlaceholder);
    }
  });

  /* ---------- 4. 相册灯箱 ---------- */
  var lightbox = document.getElementById('lightbox');
  if (lightbox) {
    document.querySelectorAll('.photo').forEach(function (p) {
      p.addEventListener('click', function () {
        var img = p.querySelector('img');
        var ph = p.querySelector('.placeholder');
        var inner = '';
        if (img && img.src) {
          inner = '<img src="' + img.src + '" alt="">';
        } else if (ph) {
          inner = '<div class="placeholder-lg">' + ph.textContent.trim() + '</div>';
        }
        lightbox.innerHTML =
          '<button class="lightbox-close" id="lightboxClose" aria-label="关闭">×</button>' +
          inner;
        lightbox.classList.add('active');
        var closeBtn = document.getElementById('lightboxClose');
        if (closeBtn) {
          closeBtn.addEventListener('click', closeLightbox);
        }
      });
    });

    lightbox.addEventListener('click', function (ev) {
      if (ev.target === lightbox) closeLightbox();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && lightbox.classList.contains('active')) {
        closeLightbox();
      }
    });

    function closeLightbox() {
      lightbox.classList.remove('active');
      lightbox.innerHTML = '';
    }
  }

  /* ---------- 5. 生日倒计时：距离指定时刻 ----------
     在页面上放 [data-countdown-target="2026-08-10 00:00:00"] 就会自动绑定
  */
  var countdownBox = document.getElementById('countdownBox');
  if (countdownBox) {
    var targetStr = countdownBox.getAttribute('data-target') || '2026-08-10 00:00:00';
    var target = new Date(targetStr.replace(/-/g, '/')).getTime();
    var dayEl = document.getElementById('countDay');
    var hourEl = document.getElementById('countHour');
    var minEl = document.getElementById('countMin');
    var secEl = document.getElementById('countSec');

    function pad(n, l) {
      return String(n).padStart(l || 2, '0');
    }
    function tick() {
      var now = new Date().getTime();
      var diff = Math.max(0, target - now);
      var d = Math.floor(diff / 86400000);
      var h = Math.floor((diff % 86400000) / 3600000);
      var m = Math.floor((diff % 3600000) / 60000);
      var s = Math.floor((diff % 60000) / 1000);
      if (dayEl) dayEl.textContent = pad(d, 4);
      if (hourEl) hourEl.textContent = pad(h);
      if (minEl) minEl.textContent = pad(m);
      if (secEl) secEl.textContent = pad(s);
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ---------- 6. 红包互动 ---------- */
  var redPacket = document.getElementById('redPacket');
  var redModal = document.getElementById('redModal');
  if (redPacket && redModal) {
    function openRedPacket() {
      if (redPacket.classList.contains('opened')) {
        redModal.classList.add('active');
        return;
      }
      // 随机祝福语
      var msgs = [
        '生日快乐 🌸\n不在身边的日子\n要记得好好吃饭、好好睡觉',
        '每天都要开开心心的哦\n你笑起来的样子\n是我最喜欢的风景',
        '愿你被温柔以待\n愿所有好运\n都在这个夏天拥抱你',
        '照顾好自己\n等你过生日那天\n我一定第一个送上祝福',
        '今天的云很好看\n想你了\n收下这份小小的心意'
      ];
      var msg = msgs[Math.floor(Math.random() * msgs.length)];
      redPacket.classList.add('opened');
      redPacket.querySelector('.red-packet-icon').textContent = '✓';
      redPacket.querySelector('.red-packet-title').textContent = '已领取';
      // 填入弹窗：金额 + 祝福语 + 收款码占位
      redModal.innerHTML =
        '<div class="red-modal-content">' +
          '<div style="font-size:48px;">🧧</div>' +
          '<div style="color:#e8574f;font-size:16px;font-weight:500;margin-top:12px;letter-spacing:0.1em;">CY 发了一个 520 红包</div>' +
          '<div style="color:#7a94b4;font-size:12px;margin-top:4px;">520.00 元</div>' +
          '<div class="red-modal-amount" style="font-size:48px;">520.00</div>' +
          '<div class="red-modal-msg">' + msg + '</div>' +
          '<div style="background:#f7f9fc;border-radius:12px;padding:16px;margin:8px 0;">' +
            '<div style="color:#7a94b4;font-size:12px;margin-bottom:8px;">💫 扫描下面的收款码领取</div>' +
            '<div style="width:140px;height:140px;margin:0 auto;background:#fff;border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;">' +
              '<img src="./img/qr.png" alt="收款码" style="width:100%;height:100%;object-fit:contain;" onerror="this.style.display=\'none\';this.parentNode.innerHTML=\'<span style=\\\'color:#aac;font-size:11px;text-align:center;\\\'>把你的微信/支付宝<br>收款码存为<br>img/qr.png</span>\'">' +
            '</div>' +
          '</div>' +
          '<button class="red-modal-close" id="redModalClose">收下啦</button>' +
        '</div>';
      redModal.classList.add('active');
      document.getElementById('redModalClose').addEventListener('click', closeRedModal);
    }

    redPacket.addEventListener('click', function (ev) {
      ev.preventDefault();
      openRedPacket();
    });
    // 键盘可访问性：Enter / Space
    redPacket.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openRedPacket();
      }
    });
    redModal.addEventListener('click', function (ev) {
      if (ev.target === redModal) closeRedModal();
    });
  }

  function closeRedModal() {
    if (redModal) redModal.classList.remove('active');
  }

})();
