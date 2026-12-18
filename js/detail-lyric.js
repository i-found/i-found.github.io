/* 全屏壁纸页的歌词（手抄的只剩《一直很安静》《爱你》《盛夏的果实》三首，其余走 lrclib）。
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

    /* 用户提供的官方 LRC（GBK 转 UTF-8），时间轴与 R2 上的 mp3 对得上 */
    '体面': [
      '[00:00.000]体面 - 于文文 (Kelly)',
      '[00:04.820]词：唐恬',
      '[00:09.650]曲：于文文',
      '[00:14.470]编曲：郑楠',
      '[00:19.300]和声/和声设计：于文文',
      '[00:24.125]别堆砌怀念让剧情',
      '[00:27.605]变得狗血',
      '[00:35.488]深爱了多年又何必',
      '[00:38.896]毁了经典',
      '[00:44.356]都已成年不拖不欠',
      '[00:50.036]浪费时间是我情愿',
      '[00:55.644]像谢幕的演员',
      '[00:59.042]眼看着灯光熄灭',
      '[01:06.859]来不及',
      '[01:07.899]再轰轰烈烈',
      '[01:12.490]就保留',
      '[01:13.515]告别的尊严',
      '[01:18.107]我爱你不后悔',
      '[01:21.659]也尊重故事结尾',
      '[01:29.585]分手应该体面',
      '[01:32.601]谁都不要说抱歉',
      '[01:36.576]何来亏欠',
      '[01:38.272]我敢给就敢心碎',
      '[01:42.152]镜头前面是从前的我们',
      '[01:46.658]在喝彩',
      '[01:48.182]流着泪声嘶力竭',
      '[01:52.062]离开也很体面',
      '[01:55.183]才没辜负这些年',
      '[01:59.087]爱得热烈',
      '[02:00.871]认真付出的画面',
      '[02:04.821]别让执念',
      '[02:06.455]毁掉了昨天',
      '[02:09.335]我爱过你',
      '[02:11.087]利落干脆',
      '[02:36.951]最熟悉的街主角却',
      '[02:40.411]换了人演',
      '[02:48.170]我哭到哽咽心再痛',
      '[02:51.554]就当破茧',
      '[02:57.114]来不及',
      '[02:58.115]再轰轰烈烈',
      '[03:02.626]就保留',
      '[03:03.711]告别的尊严',
      '[03:08.256]我爱你不后悔',
      '[03:12.184]也尊重故事结尾',
      '[03:19.615]分手应该体面',
      '[03:22.722]谁都不要说抱歉',
      '[03:26.639]何来亏欠',
      '[03:28.383]我敢给就敢心碎',
      '[03:32.215]镜头前面是从前的我们',
      '[03:36.840]在喝彩',
      '[03:38.423]流着泪声嘶力竭',
      '[03:42.135]离开也很体面',
      '[03:45.143]才没辜负这些年',
      '[03:49.151]爱得热烈',
      '[03:50.879]认真付出的画面',
      '[03:54.816]别让执念',
      '[03:56.519]毁掉了昨天',
      '[03:59.502]我爱过你',
      '[04:01.158]利落干脆',
      '[04:05.486]再见',
      '[04:06.974]不负遇见'
    ].join('\n'),

    /* KIM CHAEWON《First Love》翻唱版：歌词数据在 js/first-love-lrc.js
       （那个文件必须先加载）。MP3 与 MV 是同一版录音，时间轴不需要平移。 */
    'First Love': (window.FIRST_LOVE_LRC || ''),

    /* 颜人中《嗜好》：音频内嵌的 LRC 标签，时间轴原样沿用 */
    '嗜好': '[00:00.000]作词 : 张鹏鹏\n[00:01.000]作曲 : 郑国锋\n[00:02.000]编曲 : 关天天\n[00:03.000]制作人 : 关天天/姚政\n[00:04.000]总策划 : 唐晶晶\n[00:05.000]监制 : 姚政/余竑龍\n[00:06.000]企划 : 牛雪吟/罗旭\n[00:07.000]混音 : 刘城函\n[00:08.000]伴唱 : 俞建明\n[00:09.000]弦乐 : 国际首席爱乐乐团\n[00:10.000]封面设计 : 武中奇\n[00:25.390]我以为 能戒掉 不让回忆 打扰\n[00:33.706]谁知越努力抗拒 你越是喧闹\n[00:40.494]街道上人来人往 我手心里的空荡\n[00:48.825]以后会有 谁会前来造访\n[00:57.942]在拥挤 的人潮 寂寞一旦猖狂\n[01:05.944]心就立刻被丢到 旷野里流浪\n[01:13.129]当世界荒凉如岛 只有你能做停靠\n[01:20.813]也难免我 拉着过去不放\n[01:28.254]治不好 想念你的嗜好\n[01:33.141]再多时光 都徒劳\n[01:37.129]有谁能替代 你给的怀抱\n[01:44.355]忘不掉 想念你的嗜好\n[01:49.259]像囚禁人的监牢\n[01:53.296]我要关多久 才能够释放\n[02:18.437]在拥挤 的人潮 寂寞一旦猖狂\n[02:26.756]心就立刻被丢到 旷野里流浪\n[02:33.490]当世界荒凉如岛 只有你能做停靠\n[02:41.705]也难免我 拉着过去不放\n[02:48.985]治不好 想念你的嗜好\n[02:53.756]再多时光 都徒劳\n[02:57.774]有谁能替代 你给的怀抱\n[03:04.953]忘不掉 想念你的嗜好\n[03:09.836]像囚禁人的监牢\n[03:14.156]我要关多久 才能够释放\n[03:35.206]治不好 想念你的嗜好\n[03:40.169]再多时光 都徒劳\n[03:44.224]有谁能替代 你给的怀抱\n[03:51.456]忘不掉 想念你的嗜好\n[03:56.190]像囚禁人的监牢\n[04:00.437]我要关多久 才能够释放\n[04:08.338]这嗜好多久 才能戒得掉\n[04:24.839]网易云音乐特别企划“星辰集”出品'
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
      时长: audio && isFinite(audio.duration) ? Math.round(audio.duration) : 0,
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
  var curTitle = '';     /* 眼下挂的是哪首，用来发现「详情没关、歌换了」 */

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
  var CACHE_PREFIX = 'ssLyric.v2:'; /* 换搜索策略了，旧的失败记录一并作废 */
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

  /* 同名歌在 lrclib 里往往十几条。挑法：先看标题对不对得上，再比时长。
     时长差太多说明是另一个版本（前奏长度都不同），宁可不套也不要整首错位 */
  function pickCandidate(list, dur, name) {
    var n = norm(name);
    var best = null;
    var bestScore = -Infinity;
    (list || []).forEach(function (it) {
      if (!it || it.instrumental || !it.syncedLyrics) return;
      var tn = norm(it.trackName);
      var same = !!n && !!tn && (tn === n || tn.indexOf(n) >= 0 || n.indexOf(tn) >= 0);
      /* 时长短于 60 秒的多半是元数据没读全（流式加载、ogg 只认到头一段），
         这种不可信，直接当没有时长用，免得把对的歌词筛掉 */
      var trust = dur >= 60;
      var d = (typeof it.duration === 'number' && trust) ? Math.abs(it.duration - dur) : 0;
      if (trust && d > (same ? 20 : 12)) return;  /* 时长对不上，整首会错位 */
      if (!trust && !same) return;                /* 没有可信时长时，标题必须对得上 */
      var score = (same ? 1000 : 0) - d;
      if (score > bestScore) { bestScore = score; best = it; }
    });
    return best;
  }

  /* 歌手字段常写成「音阙诗听,李佳思」「A / B」这种多作者，
     整串丢给 lrclib 一条都搜不到，得拆开挨个试 */
  function artistList() {
    var s = artistOf();
    var out = [];
    if (s) out.push(s);
    s.split(/[,，、;；/&]+/).forEach(function (p) {
      p = p.trim();
      if (p && out.indexOf(p) < 0) out.push(p);
    });
    return out;
  }

  function lrclibSearch(params, signal) {
    var qs = Object.keys(params).map(function (k) {
      return k + '=' + encodeURIComponent(params[k]);
    }).join('&');
    return fetch(LRCLIB_SEARCH + '?' + qs, { signal: signal, headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; });
  }

  function fetchLyric(key, seq) {
    if (fetchCtrl) { try { fetchCtrl.abort(); } catch (e) {} }
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    fetchCtrl = ctrl;
    var signal = ctrl ? ctrl.signal : undefined;
    /* 时长用来挑版本，元数据没加载完时先当没有；每轮再取一次，
       等音频 metadata 回来之后就能按时长筛 */
    function durNow() { return audio && isFinite(audio.duration) ? audio.duration : 0; }

    /* 一轮比一轮松：整串歌手 → 拆开的单个作者 → 只要歌名 → 全文搜索。
       拿到带时间轴的就停，全都没有才记「没词」 */
    var rounds = [];
    artistList().forEach(function (a) { rounds.push({ track_name: key, artist_name: a }); });
    rounds.push({ track_name: key });
    var top = artistList()[0];
    if (top) rounds.push({ q: key + ' ' + top });

    var i = 0;
    function step() {
      if (seq !== startSeq) return;
      if (i >= rounds.length) { writeCache(key, null); return; }
      var params = rounds[i++];
      lrclibSearch(params, signal).then(function (list) {
        if (seq !== startSeq) return;
        var hit = pickCandidate(list, durNow(), key);
        if (hit) {
          writeCache(key, hit.syncedLyrics);
          beginTicker(hit.syncedLyrics); /* 已经唱到中段也无妨，tick 直接按当前进度落位 */
          return;
        }
        step();
      });
    }
    step();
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
    /* 没词就把三行也擦掉：只淡出不擦文字的话，切歌瞬间旧词还在，
       等新词回来之前一直挂着上一首的句子 */
    if (!lines || !lines.length) { lines = null; hasLine = false; render(-1); syncVisible(false); return; }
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
    curTitle = name;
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
      /* 标题带后缀的（爱你f）用「标题里包含哪首」来兜。
         注意别拿音频文件名去兜：详情换歌的瞬间新歌还没起播，手上这路音频还是上一首，
         按它的文件名匹配就会把上一首的词顶到新标题上，看着就是「歌词乱串」 */
      if (!variant) {
        var n = norm(name);
        Object.keys(LRC).some(function (k) {
          if (norm(k) && n.indexOf(norm(k)) >= 0) { hit = k; return true; }
          return false;
        });
        if (hit) { beginTicker(LRC[hit]); return; }
      }
    }
    if (variant) { beginTicker(null); return; }         /* 现场版不硬套，也别拿去搜原版 */
    var cached = readCache(name);
    if (cached !== undefined) { beginTicker(cached); return; }
    beginTicker(null);   /* 先清屏，等 lrclib 回来再补 */
    fetchLyric(name, seq);
  }

  /* 详情层不关、只换歌的时候 hidden 不会动，但标题会变；
     切歌那一瞬间词还是上一首的。每 400ms 对一眼标题，换了就整份重来 */
  setInterval(function () {
    if (detail.hasAttribute('hidden')) return;
    var t = document.getElementById('homeDetailTitle');
    var now = t ? (t.textContent || '').trim() : '';
    if (now && norm(now) !== norm(curTitle)) start();
  }, 400);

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
