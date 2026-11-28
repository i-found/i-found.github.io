/* 全屏壁纸页的歌词（目前只给《一直很安静》一首）。
   声音来自详情页里那个 mini 播放器的 <audio>，这里不碰播放，只按它的播放进度
   把「上一句 / 当前句 / 下一句」三行贴到全屏页上，
   位置由 CSS 的 .screensaver-lyric 决定（底部往上约三分之一处）。 */
(function () {
  'use strict';

  /* 原始 LRC 直接粘过来，时间轴与音频文件对得上，不做任何平移 */
  var LRC = {
    '一直很安静': [
      '[00:26.47] 空蕩的街景',
      '[00:30.33] 想找個人放感情',
      '[00:35.38] 做這種決定',
      '[00:38.61] 是寂寞與我為鄰',
      '[00:43.14] 我們的愛情',
      '[00:47.72] 像你路過的風景',
      '[00:51.61] 一直在進行',
      '[00:55.46] 腳步卻從來不會為我而停',
      '[01:02.56] 給你的愛一直很安靜',
      '[01:06.45] 來交換你偶爾給的關心',
      '[01:11.21] 明明是三個人的電影',
      '[01:15.07] 我卻始終不能有姓名',
      '[01:40.32] 你說愛像雲',
      '[01:44.09] 要自在飄浮才美麗',
      '[01:49.03] 我終於相信',
      '[01:52.22] 分手的理由有時候很動聽',
      '[01:56.87] 給你的愛一直很安靜',
      '[02:00.99] 來交換你偶爾給的關心',
      '[02:05.40] 明明是三個人的電影',
      '[02:09.51] 我卻始終不能有姓名',
      '[02:14.62] 給你的愛一直很安靜',
      '[02:18.42] 我從一開始就下定決心',
      '[02:23.50] 以為自己要的是曾經',
      '[02:27.19] 卻發現愛一定要有回音',
      '[02:57.96] 給你的愛一直很安靜',
      '[03:01.96] 來交換你偶爾給的關心',
      '[03:06.44] 明明是三個人的電影',
      '[03:10.31] 我卻始終不能有姓名',
      '[03:15.07] 給你的愛一直很安靜',
      '[03:19.31] 除了淚在我的臉上任性',
      '[03:23.82] 原來緣份是用來說明',
      '[03:28.14] 你突然不愛我這件事情'
    ].join('\n')
  };

  /* LRC 里只有时间标签、没有文字的行（间奏）会被丢掉，不留空档 */
  function parseLrc(text) {
    var out = [];
    var re = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
    text.split(/\r?\n/).forEach(function (row) {
      var times = [];
      var m;
      re.lastIndex = 0;
      while ((m = re.exec(row))) {
        times.push(+m[1] * 60 + +m[2] + (m[3] ? +('0.' + m[3]) : 0));
      }
      var line = row.replace(/\[[^\]]*\]/g, '').trim();
      if (!line || !times.length) return;
      times.forEach(function (t) { out.push({ t: t, text: line }); });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* 二分找「最后一句已经开始」的下标；还没唱到第一句时返回 -1 */
  function indexAt(lines, t) {
    var lo = 0;
    var hi = lines.length - 1;
    var ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans;
  }

  var ss = document.getElementById('screensaver');
  var box = document.getElementById('ssLyric');
  if (!ss || !box) return;

  var rows = box.querySelectorAll('.ss-lyric-row');
  var lines = null;
  var audio = null;
  var idx = -1;
  var timer = null;

  function detailAudio() {
    /* 详情页一次只亮一个播放器，跟着那个走 */
    var wrap = document.querySelector('.detail-player-wrap:not([hidden])');
    return wrap ? wrap.querySelector('audio') : null;
  }

  function render(i) {
    /* 前奏那二十几秒下标是 -1，照实渲染就只剩孤零零一行暗字，看着像坏了。
       这里把下标先钉在 0，第一句垫在当前行位置上、只给六成亮度当预告，
       真唱到它才升到全亮——既不会空着，也不会提前抢成「当前句」 */
    var soon = i < 0;
    var k = soon ? 0 : i;
    var pre = k > 0 ? lines[k - 1] : null;
    var cur = lines[k];
    var next = lines[k + 1] || null;
    rows[1].className = 'ss-lyric-row is-cur' + (soon ? ' is-soon' : '');
    rows[0].textContent = pre ? pre.text : '';
    rows[1].textContent = cur ? cur.text : '';
    rows[2].textContent = next ? next.text : '';
    /* 换句时三行整体淡上一点，替掉生硬的文字直接跳变；
       transform 里必须带上居中用的 -50%,50%，否则动画期间会跳到左上角 */
    if (box.animate) {
      box.animate(
        [{ opacity: 0.3, transform: 'translate(-50%,50%) translateY(6px)' },
          { opacity: 1, transform: 'translate(-50%,50%)' }],
        { duration: 420, easing: 'ease-out' }
      );
    }
  }

  function tick() {
    if (!lines) return;
    var t = audio ? audio.currentTime : 0;
    var i = indexAt(lines, t);
    if (i === idx) return;
    idx = i;
    render(i);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    lines = null;
    idx = -1;
    box.hidden = true;
  }

  function start() {
    var name = '';
    var t = document.getElementById('homeDetailTitle');
    if (t) name = (t.textContent || '').trim();
    audio = detailAudio();
    if (!LRC[name] && audio) {
      var src = audio.currentSrc || audio.src || '';
      try { src = decodeURIComponent(src); } catch (e) {}
      Object.keys(LRC).some(function (k) {
        if (src.indexOf(k) >= 0) { name = k; return true; }
        return false;
      });
    }
    lines = LRC[name] ? parseLrc(LRC[name]) : null;
    if (!lines || !lines.length) { stop(); return; }
    /* 进全屏就把歌放上：点放大按钮、双击封面本来就是用户手势，
       这时 play() 不会被浏览器拦。不主动放的话音频一直是暂停的，
       currentTime 卡在 0，歌词永远停在第一句，看着就是「不会动」 */
    if (audio && audio.paused) {
      var pr = audio.play();
      if (pr && pr.catch) pr.catch(function () {});
    }
    box.hidden = false;
    /* 不能写 -1：前奏还没到第一句时算出来的下标正好也是 -1，
       那样第一帧会被当成「没变化」跳过，三行一直是空的 */
    idx = -99;
    tick();
    timer = setInterval(tick, 180);
  }

  if (ss.hasAttribute('hidden')) box.hidden = true;
  new MutationObserver(function () {
    if (ss.hasAttribute('hidden')) stop(); else start();
  }).observe(ss, { attributes: true, attributeFilter: ['hidden'] });
})();
