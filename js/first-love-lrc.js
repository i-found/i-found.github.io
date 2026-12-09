/* 《First Love》歌词数据（KIM CHAEWON 翻唱版 MV）
   FIRST_LOVE_LRC   原样 LRC 文本，给 mePlayer 用
   FIRST_LOVE_LYRIC 解析成 [[秒, 文本], ...]，给详情页 MV 的歌词滚动用
   时间轴按 MP3（263.131s）与 MV（263.105s）核对过，两者是同一版录音，偏移为 0。 */
window.FIRST_LOVE_LRC = '[00:23.103]最後のキスは，\n[00:26.854]タバコのflavorがした，\n[00:29.870]ニガくてせつない香り，\n[00:34.104]明日の今頃には，\n[00:44.605]あなたはどこにいるんだろう，\n[00:50.838]誰を想ってるんだろう，\n[01:06.610]You are always gonna be my love，\n[01:08.347]（私もこの大学に入学したらどうでしょうか？）\n[01:12.586]いつか誰かとまた恋に落ちても，\n[01:14.095]（希美が試験を受けたいなら、私も試験を受けなければなりません。）\n[01:18.114]I\'ll remember to love，\n[01:20.351]You taught me how，\n[01:22.857]You are always gonna be the one，\n[01:24.122]（じかい）\n[01:28.091]今はまだ悲しいlove song，\n[01:33.113]新しい歌 うたえるまで，\n[01:36.837]立ち止まる時間が，\n[01:54.077]動き出そうとしてる，\n[01:58.585]忘れたくないことばかり，\n[02:04.855]明日の今頃には，\n[02:08.341]わたしはきっと泣いてる，\n[02:15.589]あなたを想ってるんだろう，\n[02:37.324]You will always be inside my heart，\n[02:42.327]いつもあなただけの場所があるから，\n[02:48.108]I hope that I have a place in your heart too，\n[02:53.347]Now and forever you are still the one，\n[02:59.085]今はまだ悲しいlove song，\n[03:04.867]新しい歌 うたえるまで，\n[03:14.601]You are always gonna be my love，\n[03:19.331]いつか誰かとまた恋に落ちても，\n[03:25.846]I\'ll remember to love，\n[03:27.100]（ずるいですよ,霙）\n[03:28.844]You taught me how，\n[03:30.600]（希美は私にとって特別な存在です）\n[03:31.843]You are always gonna be the one，\n[03:33.097]（希美は私のすべてです）\n[03:35.846]まだ悲しいlove song，\n[03:44.609]Now and forever，';

window.FIRST_LOVE_LYRIC = (function () {
    var re = /\[(\d{2}):(\d{2})\.(\d{2,3})\]/g;
    var out = [];
    window.FIRST_LOVE_LRC.split('\n').forEach(function (line) {
        var m, text = line.replace(re, '').trim();
        re.lastIndex = 0;
        while ((m = re.exec(line))) {
            var ms = m[3].length === 2 ? parseInt(m[3], 10) * 10 : parseInt(m[3], 10);
            out.push([parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + ms / 1000, text]);
        }
    });
    out.sort(function (a, b) { return a[0] - b[0]; });
    return out;
})();
