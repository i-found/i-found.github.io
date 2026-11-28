/* 全屏壁纸页的歌词（目前收了《一直很安静》《爱你》《盛夏的果实》《富士山下》四首）。
   挂载只认一件事：卡片详情开没开。详情一开就挂上，按那首歌的播放进度
   填「上一句 / 当前句 / 下一句」，一直挂到详情卡片关掉才重置收起。
   播着就露出来，暂停就藏起来，进度不动所以恢复播放能接着唱。
   全屏层只是把这块歌词露出来的那扇窗，不影响挂载。
   播放本身照旧由外面的播放按钮 / 快捷键控制，这里绝不去开始、暂停或跳进度。 */
(function () {
  'use strict';

  /* 原始 LRC 直接粘过来，时间轴与音频文件对得上，不做任何平移。
     带时间标签但没字的行（00:00 开头、01:20.91、02:32.76、3:31.62）是空档标记：
     到那一刻就没有词可唱了，前奏和间奏都靠它们把歌词收起来 */
  var LRC = {
    '一直很安静': [
      '[00:00.00] ',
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
      '[01:20.91] ',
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
      '[02:32.76] ',
      '[02:57.96] 給你的愛一直很安靜',
      '[03:01.96] 來交換你偶爾給的關心',
      '[03:06.44] 明明是三個人的電影',
      '[03:10.31] 我卻始終不能有姓名',
      '[03:15.07] 給你的愛一直很安靜',
      '[03:19.31] 除了淚在我的臉上任性',
      '[03:23.82] 原來緣份是用來說明',
      '[03:28.14] 你突然不愛我這件事情',
      '[03:31.62] '
    ].join('\n'),

    '爱你': [
      /* 原本开头有一行「偶像劇翻糖花園片尾曲」，会挂到 8.27 秒才换真歌词，
         看着像一直不进歌词，干脆去掉——前奏这 8 秒不显示，开口才出现 */
      '[00:06.27] 我閉上眼睛 貼著你心跳呼吸',
      '[00:12.71] 而此刻地球 只剩我們而已',
      '[00:18.68] 你微笑的唇型 總勾著我的心',
      '[00:26.51] 每一秒初吻 我每一秒都想要吻你',
      '[00:35.76] 就這樣 愛你 愛你 愛你 隨時都要一起',
      '[00:42.14] 我喜歡 愛你 外套 味道 還有你的懷裡',
      '[00:48.54] 把我們衣服鈕扣互扣 那就不用分離',
      '[00:55.96] 美好愛情 我就愛這樣貼近 因為你',
      '[01:15.76] 有時沒生氣 故意鬧脾氣',
      '[01:23.11] 你的緊張在意 讓我覺得安心',
      '[01:29.75] 從你某個角度 我總看見自己',
      '[01:36.16] 到底你懂我 或其實我本來就像你',
      '[01:45.65] 就這樣 愛你 愛你 愛你 隨時都要一起',
      '[01:51.93] 我喜歡 愛你 外套 味道 還有你的懷裡',
      '[01:58.97] 把我們衣服鈕扣互扣 那就不用分離',
      '[02:06.47] 美好愛情 我就愛這樣貼近 因為你',
      '[02:17.06] 想變成你的氧氣 溜進你身體裡',
      '[02:31.44] 好好看看在你心裡 你有多麼寶貝 我愛你',
      '[02:43.12] 就這樣 愛你 愛你 愛你 隨時都要一起 (愛你)',
      '[02:48.84] 我喜歡 愛你 外套 味道 還有你的懷裡',
      '[02:55.64] 把我們衣服鈕扣互扣 那就不用分離',
      '[03:03.15] 美好愛情 我就愛這樣貼近 因為你',
      '[03:10.55] 我們愛情 會一直沒有距離 最美麗',
      '[03:22.66] '
    ].join('\n'),

    '盛夏的果实': [
      '[00:06.13] 也許放棄 才能靠近你 不再見你 你才會把我記起',
      '[00:17.50] 時間累積 這盛夏的果實 回憶裡寂寞的香氣',
      '[00:28.52] 我要試著離開你 不要再想你 雖然這並不是我本意',
      '[00:40.64] 你曾說過 會永遠愛我 也許承諾 不過因為沒把握',
      '[00:52.34] 別用沉默 再去掩飾甚麼 當結果是那麼赤裸裸',
      '[01:03.44] 以為你會說甚麼 才會離開我 你只是轉過頭不看我',
      '[01:15.21] 不要刻意說 你還愛我 當看盡潮起潮落 只要你記得我',
      '[01:44.56] 你曾說過 會永遠愛我 也許承諾 不過證明沒把握',
      '[01:56.08] 不用難過 不用掩飾甚麼 當結果是那麼赤裸裸',
      '[02:07.26] 其實不必說什麼 才能離開我 起碼那些經過屬於我',
      '[02:42.29] 也許放棄 才能靠近你 不再見你 你才會把我記起',
      '[02:53.77] 時間累積 這盛夏的果實 回憶裡愛情的香氣',
      '[03:04.65] 我以為不露痕跡 思念卻滿溢 或許這代表了我的心',
      '[03:16.98] 不要刻意說 你還愛我 當看盡潮起潮落 只要你記得我',
      '[03:42.74] '
    ].join('\n'),

    '富士山下': [
      '[00:22.41] 攔路雨偏似雪花 飲泣的你凍嗎',
      '[00:26.84] 這風褸我給你磨到有襟花',
      '[00:31.30] 連調了職也不怕 怎麼始終牽掛',
      '[00:35.94] 苦心選中今天想車你回家',
      '[00:40.63] 原諒我不再送花 傷口應要結疤',
      '[00:44.97] 花瓣鋪滿心裡墳場才害怕',
      '[00:49.51] 如若你非我不嫁 彼此終必火化',
      '[00:54.33] 一生一世等一天需要代價',
      '[00:58.53] 誰都只得那雙手 靠擁抱亦難任你擁有',
      '[01:04.04] 要擁有必先懂失去怎接受',
      '[01:08.52] 曾沿著雪路浪遊 為何為好事淚流',
      '[01:13.04] 誰能憑愛意要富士山私有',
      '[01:17.78] 何不把悲哀感覺 假設是來自你虛構',
      '[01:22.30] 試管裡找不到它染污眼眸',
      '[01:27.18] 前塵硬化像石頭 隨緣地拋下便逃走',
      '[01:34.69] 我絕不罕有 往街裡繞過一周 我便化烏有',
      '[01:43.16] 情人節不要說穿 只敢撫你髮端',
      '[01:47.54] 這種姿態可會令你更心酸',
      '[01:52.19] 留在汽車裡取暖 應該怎麼規勸',
      '[01:56.85] 怎麼可以將手腕忍痛劃損',
      '[02:01.01] 人活到幾歲算短 失戀只有更短',
      '[02:05.79] 歸家需要幾里路誰能預算',
      '[02:10.35] 忘掉我跟你恩怨 櫻花開了幾轉',
      '[02:14.63] 東京之旅一早比一世遙遠',
      '[02:19.42] 誰都只得那雙手 靠擁抱亦難任你擁有',
      '[02:24.65] 要擁有必先懂失去怎接受',
      '[02:29.19] 曾沿著雪路浪遊 為何為好事淚流',
      '[02:34.14] 誰能憑愛意要富士山私有',
      '[02:38.48] 何不把悲哀感覺 假設是來自你虛構',
      '[02:42.84] 試管裡找不到它染污眼眸',
      '[02:47.44] 前塵硬化像石頭 隨緣地拋下便逃走',
      '[02:54.90] 我絕不罕有 往街裡繞過一周 我便化烏有',
      '[03:03.80] 誰都只得那雙手 靠擁抱亦難任你擁有',
      '[03:08.85] 要擁有必先懂失去怎接受',
      '[03:13.44] 曾沿著雪路浪遊 為何為好事淚流',
      '[03:18.51] 誰能憑愛意要富士山私有',
      '[03:23.03] 何不把悲哀感覺 假設是來自你虛構',
      '[03:27.87] 試管裡找不到它染污眼眸',
      '[03:32.66] 前塵硬化像石頭 隨緣地拋下便逃走',
      '[03:41.35] 我絕不罕有 往街裡繞過一周 我便化烏有',
      '[03:52.11] 你還嫌不夠 我把這陳年風褸 送贈你解咒',
      '[04:02.35] '
    ].join('\n')
  };

  /* 只有时间标签、没有文字的行不能丢：那是前奏 / 间奏的起点，
     到那一刻起没有词，歌词整块就该淡出去。所以空行照收，text 留空串 */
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
      if (!times.length) return; /* 连时间都没有的行是注释，跳过 */
      var line = row.replace(/\[[^\]]*\]/g, '').trim();
      times.forEach(function (t) { out.push({ t: t, text: line }); });
    });
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  /* 二分找「最后一句已经开始」的下标；还没唱到第一句时返回 -1 */
  function indexAt(t) {
    var lo = 0;
    var hi = lines.length - 1;
    var ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else { hi = mid - 1; }
    }
    return ans;
  }

  /* 一句词大概要唱多久：中文按每字 .4 秒算，再加 2 秒的换气和尾音，最少 4 秒。
     这个数只用来判断「下一句隔太远，说明是间奏」，不需要精确到秒 */
  function lineSpan(text) {
    var n = text.replace(/\s/g, '').length;
    return Math.max(4, n * 0.4 + 2);
  }

  /* 判定「这一拍到底有没有词在唱」，返回歌词下标，没有就返回 -1。
     三种算没词：
       1. 还没到第一句（前奏。LRC 里补不补 [00:00] 都行，这里自然算没词）
       2. LRC 自带的空档标记（带时间没字的行，比如间奏起点）
       3. 本句离下一句隔得太远——那就是间奏，唱完这句就该收起来，
          不能一直挂到下一句出现才换 */
  var GAP_MIN = 8; /* 句间隔超过「本句时长 + 8 秒」才认定中间有段没词的间隙 */
  function lineAt(t) {
    var i = indexAt(t);
    if (i < 0) return -1;
    var cur = lines[i];
    if (!cur.text) return -1;
    var next = lines[i + 1];
    var end = cur.t + lineSpan(cur.text); /* 按估算，这句大概唱到这里 */
    /* 最后一句：唱完就收，别一直挂到尾奏结束 */
    if (!next) return t > end ? -1 : i;
    /* 下一行就是空档标记：唱完或者标记到点，哪个早算哪个。
       标记本身通常就压在伴奏进来的那一刻，两边取早不会拖进间奏 */
    if (!next.text) return t > Math.min(next.t, end) ? -1 : i;
    /* 本句和下一句隔得特别远：中间是段间奏，唱完这句先收 */
    if (next.t - cur.t > lineSpan(cur.text) + GAP_MIN && t > end) return -1;
    return i;
  }

  var ss = document.getElementById('screensaver');
  var box = document.getElementById('ssLyric');
  var detail = document.getElementById('homeDetail');

  /* 排查用：控制台敲 __ssLyricDebug() 能看到当前挂到哪路音频、命中哪份歌词 */
  window.__ssLyricDebug = function () {
    var t = document.getElementById('homeDetailTitle');
    var name = t ? (t.textContent || '').trim() : '';
    return {
      标题: name,
      命中手抄: lrcKey ? lrcKey(name) : 'n/a',
      歌词行数: lines ? lines.length : 0,
      音频: audio ? (fileName(audio) + ' @' + audio.currentTime.toFixed(1) + (audio.paused ? ' 停着' : ' 在放')) : '没挂上',
      在播放: !!audio && !audio.paused && !audio.ended,
      歌词块可见: !!box && !box.hidden,
      当前行: idx,
      元素: { 全屏层: !!ss, 歌词块: !!box, 详情层: !!detail }
    };
  };

  if (!ss || !box || !detail) return;

  var rows = box.querySelectorAll('.ss-lyric-row');
  var lines = null;
  var audio = null;
  var idx = -1;
  var timer = null;
  var shown = null;      /* 上一次的可见状态，省得每一拍都去写 class */
  var offTimer = null;   /* 淡出走完再把整块 display:none */
  var mainFound = false; /* 是否已经挂到真正出声的那个 audio 上 */
  var hasLine = false;   /* 当前这一拍是否真有词在唱（前奏、间奏是 false） */

  /* 详情层里那个 <audio> 是替身：preload 被设成 none 并且一直停着，
     真正出声的是首页卡片里同名文件那一个（详情页的圆按钮也点在它上面）。
     跟着出声的走，在外面点播放、按快捷键暂停，歌词才对得上 */
  /* 标题、文件名里偶尔混个全角空格、零宽字符，或者大小写不同，
     直接拿字符串比就会漏掉，统一抹干净再对 */
  function norm(s) {
    return (s || '').replace(/[\s\u3000\u200b-\u200f\ufeff]/g, '').toLowerCase();
  }

  /* 归一化之后到 LRC 里找键，返回原来的键名 */
  function lrcKey(name) {
    var n = norm(name);
    if (!n) return null;
    var hit = null;
    Object.keys(LRC).some(function (k) {
      if (norm(k) === n) { hit = k; return true; }
      return false;
    });
    return hit;
  }

  function fileName(a) {
    var f = (a.getAttribute('src') || a.src || a.currentSrc || '').split('/').pop();
    try { f = decodeURIComponent(f); } catch (e) {}
    return f;
  }

  function mainAudioByFile(fn) {
    var want = norm(fn);
    var found = null;
    document.querySelectorAll('audio').forEach(function (a) {
      /* 详情层里的替身不算 */
      if (a.closest && a.closest('[class^="detailMusic"]')) return;
      if (norm(fileName(a)) === want) found = a;
    });
    return found;
  }

  /* 最可靠的一条：谁真的在出声就跟谁。详情层的结构、替身 audio 的命名
     怎么变都不影响，只要页面里有一路在放 */
  function audibleAudio() {
    var list = document.querySelectorAll('audio');
    var spare = null;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.paused || a.ended) continue;
      if (a.closest && a.closest('[class^="detailMusic"]')) { if (!spare) spare = a; continue; }
      return a;
    }
    return spare;
  }

  function pickAudio() {
    var live = audibleAudio();
    if (live) { mainFound = true; return live; }
    var wrap = document.querySelector('.detail-player-wrap:not([hidden])');
    var stand = wrap ? wrap.querySelector('audio') : null;
    if (!stand) return null;
    var main = mainAudioByFile(fileName(stand));
    mainFound = !!main;
    return main || stand;
  }

  /* ---- lrclib.net 兜底 ----
     上面手抄的几首是逐句校对过的，优先用；没收录的歌就去 lrclib 按「标题 + 歌手」
     搜一条带时间轴的回来，走同一套解析。搜不到、网断了，就当这首没歌词，静默。 */
  var LRCLIB_SEARCH = 'https://lrclib.net/api/search';
  var CACHE_PREFIX = 'ssLyric.v1:';
  var CACHE_TTL = 30 * 24 * 3600 * 1000; /* 歌词基本不变，存三十天够了 */
  var CACHE_FAIL_TTL = 3600 * 1000;      /* 没搜到的记一小时，免得每开一次详情就打一次 */
  var lyricMemo = {};   /* 标题 -> 歌词串 / null，这次会话里不再重复请求 */
  var startSeq = 0;     /* 切歌、关详情都加一；异步回来的结果对不上号就丢掉 */
  var fetchCtrl = null; /* 正在飞的那一个，切歌时中止 */

  /* 详情页的作者写在「陈奕迅 · 2006/11/11」里，取前半截 */
  function artistOf() {
    var m = document.getElementById('homeDetailMeta');
    var s = m ? (m.textContent || '') : '';
    return s.split('·')[0].trim();
  }

  function readCache(key) {
    if (Object.prototype.hasOwnProperty.call(lyricMemo, key)) return lyricMemo[key];
    try {
      var raw = localStorage.getItem(CACHE_PREFIX + key);
      var obj = raw ? JSON.parse(raw) : null;
      if (!obj) return undefined;
      var ttl = obj.text ? CACHE_TTL : CACHE_FAIL_TTL;
      if (Date.now() - (obj.ts || 0) > ttl) { localStorage.removeItem(CACHE_PREFIX + key); return undefined; }
      lyricMemo[key] = obj.text || null;
      return lyricMemo[key];
    } catch (e) { return undefined; }
  }

  function writeCache(key, text) {
    lyricMemo[key] = text || null;
    try {
      localStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ text: text || null, ts: Date.now() }));
    } catch (e) {}
  }

  /* 同名歌在 lrclib 里往往十几条：优先挑时长跟手上这个录音最接近的。
     差太多说明是另一个版本（前奏长度都不同），宁可不套也不要整首错位 */
  function pickCandidate(list, dur) {
    var best = null;
    var bestDiff = Infinity;
    (list || []).forEach(function (it) {
      if (!it || it.instrumental || !it.syncedLyrics) return;
      var d = typeof it.duration === 'number' && dur ? Math.abs(it.duration - dur) : Infinity;
      if (!best || d < bestDiff) { best = it; bestDiff = d; }
    });
    if (best && dur && bestDiff > 12) return null;
    return best;
  }

  function fetchLyric(key, seq) {
    var artist = artistOf();
    var url = LRCLIB_SEARCH + '?track_name=' + encodeURIComponent(key) +
              (artist ? '&artist_name=' + encodeURIComponent(artist) : '');
    if (fetchCtrl) { try { fetchCtrl.abort(); } catch (e) {} }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    fetchCtrl = ctrl;
    fetch(url, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (list) {
        if (seq !== startSeq) return; /* 期间切歌了，这份结果作废 */
        var dur = audio && isFinite(audio.duration) ? audio.duration : 0;
        var hit = pickCandidate(list, dur);
        if (!hit) { writeCache(key, null); return; }
        writeCache(key, hit.syncedLyrics);
        beginTicker(hit.syncedLyrics); /* 已经唱到中段也无妨，tick 直接按当前进度落位 */
      })
      .catch(function () {
        if (seq !== startSeq) return;
      });
  }

  /* 露出来的条件：详情开着、这首有歌词、当前这一拍确实有一句在唱、而且在放。
     暂停就淡出去，恢复播放再淡回来——进度没动，所以接得上。
     收的时候不用 hidden 硬切，先挂 is-off 走完 .55s 过渡，再彻底 display:none */
  function syncVisible(playing) {
    var want = !!(lines && hasLine && playing && !ss.hasAttribute('hidden'));
    if (want === shown) return;
    shown = want;
    if (offTimer) { clearTimeout(offTimer); offTimer = null; }
    if (want) {
      if (box.hidden) {
        /* 从 display:none 回来时浏览器不会补过渡，先摆成「关着」再强制一次布局，
           让 opacity 的起点落在 0 上，接着去掉 is-off 才有淡入 */
        box.hidden = false;
        box.classList.add('is-off');
        void box.offsetWidth;
      }
      box.classList.remove('is-off');
    } else {
      box.classList.add('is-off');
      offTimer = setTimeout(function () {
        offTimer = null;
        if (shown === false) box.hidden = true;
      }, 620);
    }
  }

  function render(i) {
    var cur = i >= 0 ? lines[i] : null;
    /* 前奏、间奏这些空档：没有词可唱，三行清空，整块交给 syncVisible 淡出去，
       等下一句真到了再淡回来。这样没开口的时候画面上是干净的 */
    if (!cur || !cur.text) {
      hasLine = false;
      rows[0].textContent = '';
      rows[1].className = 'ss-lyric-row is-cur';
      rows[1].textContent = '';
      rows[2].textContent = '';
      return;
    }
    hasLine = true;
    /* 前后各找最近的非空句，跳过间奏标记，免得上一句位置空着 */
    var p = i - 1;
    while (p >= 0 && !lines[p].text) p--;
    var n = i + 1;
    while (n < lines.length && !lines[n].text) n++;
    rows[0].textContent = p >= 0 ? lines[p].text : '';
    rows[1].className = 'ss-lyric-row is-cur';
    rows[1].textContent = cur.text;
    rows[2].textContent = n < lines.length ? lines[n].text : '';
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
    /* 每一拍都重新认一次「谁在出声」：详情刚打开时播放器可能还没建好，
       换歌、从详情页的圆按钮起播，也都由这一句兜住 */
    var live = audibleAudio();
    if (live) { audio = live; mainFound = true; }
    else if (!mainFound) audio = pickAudio() || audio;
    var playing = !!audio && !audio.paused && !audio.ended;
    /* 暂停期间不推进下标，恢复播放时从停下的地方接着走 */
    if (playing) {
      var i = lineAt(audio.currentTime);
      if (i !== idx) { idx = i; render(i); }
    }
    syncVisible(playing);
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    startSeq++; /* 关掉之后回来的请求结果直接作废 */
    if (fetchCtrl) { try { fetchCtrl.abort(); } catch (e) {} fetchCtrl = null; }
    lines = null;
    audio = null;
    mainFound = false;
    hasLine = false;
    idx = -1;
    /* 不直接 hidden：交给 syncVisible 淡出，等过渡走完它自己收起来 */
    syncVisible(false);
  }

  /* 拿到歌词串之后接上计时器；传 null 表示这首没词，收起来等下一首 */
  function beginTicker(text) {
    if (timer) { clearInterval(timer); timer = null; }
    lines = text ? parseLrc(text) : null;
    if (!lines || !lines.length) { lines = null; hasLine = false; syncVisible(false); return; }
    hasLine = false;
    /* 不能写 -1：空档期算出来的下标正好也是 -1，那样第一帧会被当成
       「没变化」跳过，三行一直是上一次的残留 */
    idx = -99;
    tick();
    timer = setInterval(tick, 180);
  }

  function start() {
    var name = '';
    var t = document.getElementById('homeDetailTitle');
    if (t) name = (t.textContent || '').trim();
    startSeq++;
    var seq = startSeq;
    mainFound = false;
    audio = pickAudio();
    /* 先按标题对一遍手抄的（抹掉空白、零宽字符再比，标题里藏了个看不见的字符也不会漏） */
    var hit = lrcKey(name);
    if (hit) { beginTicker(LRC[hit]); return; }
    var variant = false;
    if (audio) {
      var src = audio.currentSrc || audio.src || '';
      try { src = decodeURIComponent(src); } catch (e) {}
      /* 现场版 / 伴奏 / remix 的时间轴跟原版对不上，按文件名硬套只会词画不同步，
         这类干脆不套。同名不同版本（比如《爱你》和《爱你(Live)》）靠这条挡住 */
      variant = /live|伴奏|純音樂|纯音乐|remix/i.test(name) || /live|伴奏|純音樂|纯音乐|remix/i.test(src);
      if (!variant) {
        var s = norm(src);
        Object.keys(LRC).some(function (k) {
          if (s.indexOf(norm(k)) >= 0) { hit = k; return true; }
          return false;
        });
        if (hit) { beginTicker(LRC[hit]); return; } /* 标题对不上但文件名对得上，也用它 */
      }
    }
    if (variant) { beginTicker(null); return; }         /* 现场版不硬套，也别拿去搜原版 */
    var cached = readCache(name);
    if (cached !== undefined) { beginTicker(cached); return; }
    beginTicker(null);   /* 先清屏，等 lrclib 回来再补 */
    fetchLyric(name, seq);
  }

  /* 挂载只跟着详情卡片走：开着就挂，关掉就重置 */
  new MutationObserver(function () {
    if (detail.hasAttribute('hidden')) stop(); else start();
  }).observe(detail, { attributes: true, attributeFilter: ['hidden'] });

  /* 全屏层只决定露不露，不干预挂载 */
  new MutationObserver(function () {
    tick();
  }).observe(ss, { attributes: true, attributeFilter: ['hidden'] });

  if (detail.hasAttribute('hidden')) stop(); else start();
})();
