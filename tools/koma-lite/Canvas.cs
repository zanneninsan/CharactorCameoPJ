using System.Drawing.Drawing2D;

namespace KomaLite;

sealed partial class Player
{
    static Color C(int rgb) => Color.FromArgb(255, Color.FromArgb(rgb));
    static readonly Color Canvas = C(0x12171F), Panel = C(0x1C2430), Ink = C(0xF4F7FD),
        Muted = C(0xACBDD2), Mint = C(0x72E3C5), Button = C(0x2C384A), Hover = C(0x42526A);
    readonly Dictionary<(int, bool), Font> fonts = [];
    readonly List<(Rectangle rect, Action action)> actions = [];
    Point pointer = new(-1, -1);
    Rectangle track, screen;
    int S(int px) => (int)Math.Round(px * DeviceDpi / 96.0);

    protected override void OnPaint(PaintEventArgs e)
    {
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        actions.Clear();
        int w = ClientSize.Width, h = ClientSize.Height, m = S(20), top = S(54), bar = h - S(206);
        screen = fullScreen ? ClientRectangle : new(0, top, w, bar - top);
        void Box(Rectangle r, Color color, int radius = 0)
        {
            using var b = new SolidBrush(color);
            if (radius == 0) g.FillRectangle(b, r);
            else g.FillRoundedRectangle(b, r, new Size(S(radius), S(radius)));
        }
        void Label(Rectangle r, string text, Color color, int size = 14, bool bold = false, int align = 0)
        {
            if (!fonts.TryGetValue((S(size), bold), out var font))
                fonts[(S(size), bold)] = font = new("Yu Gothic UI", S(size), bold ? FontStyle.Bold : FontStyle.Regular, GraphicsUnit.Pixel);
            TextRenderer.DrawText(g, text, font, r, color,
                TextFormatFlags.SingleLine | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPrefix |
                TextFormatFlags.EndEllipsis | (align == 1 ? TextFormatFlags.HorizontalCenter : align == 2 ? TextFormatFlags.Right : 0));
        }
        void Key(Rectangle r, string text, Action action, bool primary = false, bool active = true)
        {
            bool over = active && r.Contains(pointer);
            Box(r, !active ? Panel : primary ? over ? C(0xA4F1DD) : Mint : over ? Hover : Button, 7);
            Label(r, text, !active ? Muted : primary ? Canvas : Ink, 14, true, 1);
            if (active) actions.Add((r, action));
        }

        Box(screen, fullScreen ? Color.Black : C(0x080B10));
        bool loaded = movie != null && view != null && view.Current >= 0;
        bool ready = loaded && loading == null;

        if (loaded)
        {
            double k = Math.Min(w / (double)movie!.Width, screen.Height / (double)movie.Height);
            int iw = (int)Math.Round(movie.Width * k), ih = (int)Math.Round(movie.Height * k);
            g.InterpolationMode = InterpolationMode.Bilinear;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.DrawImage(view!.Image, new Rectangle((w - iw) / 2, screen.Top + (screen.Height - ih) / 2, iw, ih));
        }
        else
        {
            int mid = screen.Top + screen.Height / 2;
            Label(new(0, mid - S(48), w, S(40)), loading == null && movie == null ? "動画をここにドロップ" : "動画を読み込み中…", Ink, 23, true, 1);
            Label(new(0, mid - S(4), w, S(30)), loading == null && movie == null ? "または  Ctrl + O  でファイルを選択" : "Esc  でキャンセル", Muted, 15, false, 1);
        }

        int index = loaded ? view!.Current : 0;
        if (fullScreen)
        {
            track = nearby = Rectangle.Empty;
            nearbyCount = 0;
            string status = loading != null ? "読み込み中…　Esc で取消" :
                typed != null ? $"コマ番号   {typed}│　Enter で移動" :
                notice != "" ? notice : !playing && loaded ? $"一時停止    {index} / {movie!.Last}" : "";
            if (status != "")
            {
                int width = Math.Min(w - 2 * m, S(50 + status.Length * 16));
                Rectangle badge = new((w - width) / 2, h - m - S(40), width, S(40));
                Box(badge, Color.FromArgb(218, Canvas), 7);
                Label(badge, status, Ink, 15, true, 1);
            }
            return;
        }

        Box(new(0, bar, w, h - bar), Panel);
        Key(new(m, S(10), S(112), S(34)), "動画を開く", Choose);
        Label(new(S(146), 0, w - S(392), top), movie == null ? "コマ再生" : Path.GetFileName(movie.Path), Ink, 15, true);
        if (movie != null)
            Label(new(w - S(244), 0, S(224), top), $"{movie.Width} × {movie.Height}     {movie.Fps:0.###} fps", Muted, 14, false, 2);

        var number = new Rectangle(m, bar + S(6), S(128), S(36));
        Box(number, number.Contains(pointer) && ready ? Hover : Canvas, 6);
        Label(number, typed != null ? typed + "│" : loaded ? $"{index:D4}" : "—", Mint, 23, true, 1);
        if (ready) actions.Add((number, Jump));
        Label(new(S(158), bar + S(6), S(230), S(36)), loaded ? $"/ {movie!.Last}     全 {movie.Last + 1} コマ" : "フレーム番号", Muted, 15, true);
        string Time(int n) => TimeSpan.FromSeconds(movie!.Time(n)).ToString(movie.Time(n) >= 3600 ? @"h\:mm\:ss\.fff" : @"mm\:ss\.fff");
        Label(new(w - S(300), bar + S(6), S(280), S(36)), loaded ? Time(index) + "   /   " + Time(movie!.Last) : "00:00.000", Ink, 16, true, 2);

        int row = bar + S(46);
        string mode = scanFailed ? "再試行" : sensitivity < 0 ? "OFF" : Modes[sensitivity];
        Key(new(m, row, S(132), S(28)), "コマ割り  " + mode + "  H", ChangeSensitivity, false, ready);
        for (int j = 0; j < 4; ++j)
        {
            int left = S(164 + j * 39);
            Box(new(left, row + S(9), S(10), S(10)), HoldColors[j], 2);
            Label(new(left + S(11), row, S(30), S(28)), j == 3 ? "4+" : (j + 1).ToString(), Ink, 13, true);
        }
        var current = SpanAt(index);
        string info = current is Hold at
            ? at.Length == 1 ? "推定  1コマ" : $"推定  {at.Length}コマ連続   {at.First}–{at.Last}   ({index - at.First + 1}/{at.Length})"
            : scanning != null ? $"検出中  {100L * scanned / (movie!.Last + 1)}%" :
              scanFailed ? "検出失敗" : sensitivity < 0 ? "検出オフ" : "コマ割りを自動検出";
        if (w >= S(870) && current != null && scanning != null)
            info += $"     検出中 {100L * scanned / (movie!.Last + 1)}%";
        Label(new(S(324), row, w - S(510), S(28)), info, current is Hold range && range.Length > 1
            ? HoldColors[Math.Min(4, range.Length) - 1] : Ink, 14, true, 1);
        Key(new(w - S(178), row, S(76), S(28)), "‹ 前の絵", () => JumpDrawing(-1), false, ready && current?.First > 0);
        Key(new(w - S(96), row, S(76), S(28)), "次の絵 ›", () => JumpDrawing(1), false, ready && current?.Last < movie?.Last);

        // Detail strip. Consecutive holds of equal length must have separate edges.
        nearby = new(m, bar + S(80), w - 2 * m, S(25));
        Box(nearby, Canvas);
        nearbyCount = 0;
        if (loaded && cadence != null)
        {
            nearbyCount = Math.Min(movie!.Last + 1, Math.Max(1, nearby.Width / S(28)) | 1);
            nearbyStart = Math.Clamp(index - nearbyCount / 2, 0, movie.Last + 1 - nearbyCount);
            int X(int n) => nearby.Left + (int)Math.Ceiling((n - nearbyStart) * (double)nearby.Width / nearbyCount);
            int end = nearbyStart + nearbyCount;
            for (int n = nearbyStart; n < end && SpanAt(n) is Hold group; )
            {
                int after = Math.Min(group.Last + 1, end);
                var cell = new Rectangle(X(n), nearby.Top, X(after) - X(n) - S(2), nearby.Height);
                Box(cell, HoldColors[Math.Min(4, group.Length) - 1], 4);
                Label(cell, group.Length.ToString(), group.Length == 1 ? Ink : Canvas, 13, true, 1);
                n = after;
            }
            // A frame outline through the middle of an even hold would obscure the number.
            Box(new(X(index), nearby.Bottom + S(1), X(index + 1) - X(index) - S(2), S(3)), Ink);
        }

        track = new(m, bar + S(109), w - m * 2, S(22));
        int y = track.Top + track.Height / 2;
        int x = m + (int)Math.Round(track.Width * (index + .5) / ((movie?.Last ?? 0) + 1));
        var strip = new Rectangle(m, y - S(5), track.Width, S(10));
        Box(strip, Hover, 2);
        if (loaded)
        {
            if (cadence != null) PaintOverview(g, strip);
            else if (x > m) Box(new(m, y - S(2), x - m, S(4)), Mint);
            Box(new(x - S(3), y - S(9), S(6), S(18)), Canvas, 2);
            Box(new(x - S(1), y - S(8), S(2), S(16)), Ink);
        }

        int by = bar + S(134), bh = S(38);
        Key(new(m, by, S(102), bh), "←  前のコマ", () => Seek(view!.Target - 1), false, ready);
        Key(new(S(130), by, S(112), bh), playing ? "一時停止" : "再生", Toggle, true, ready);
        Key(new(S(250), by, S(102), bh), "次のコマ  →", () => Seek(view!.Target + 1), false, ready);
        Key(new(S(360), by, S(82), bh), movie?.Sound == true ? muted ? "消音中" : "音声 ON" : "音声なし", Mute, false, ready && movie!.Sound);
        Key(new(w - S(252), by, S(96), bh), "保存先", ShowFolder, false, ready);
        Key(new(w - S(148), by, S(128), bh), saving ? "保存中…" : "PNG 保存   S",
            () => _ = CaptureFrame(ModifierKeys.HasFlag(Keys.Shift)), true, ready && !saving);
        string hint = loading != null ? "動画を読み込み中…　Esc でキャンセル" :
            typed != null ? "0 から始まるコマ番号を入力　　Enter で移動　　Esc で取消" :
            notice != "" ? notice :
            !playing && loaded && view!.Target != index ? $"コマ {view.Target} を読み込み中…" :
            "右クリック  パスをコピー / 全画面再生　　 Space  再生・停止　　 ← →  1コマ　　 ,  .  前後の絵　　 G  番号指定";
        Label(new(m, bar + S(174), w - m * 2, S(30)), hint, notice != "" ? Mint : Muted, 13);
    }

    void Scrub(int x)
    {
        if (movie != null) Seek((int)(Math.Clamp((x - track.Left) / (double)track.Width, 0, 1) * (movie.Last + 1)));
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        typed = null;
        Invalidate();
        if (nearbyCount > 0 && nearby.Contains(e.Location)) { Seek(NearbyFrame(e.X)); return; }
        if (track.Contains(e.Location) && view != null) { dragging = Capture = true; Scrub(e.X); return; }
        if (screen.Contains(e.Location)) { if (view == null) Choose(); else Toggle(); return; }
        foreach (var hit in actions)
            if (hit.rect.Contains(e.Location)) { hit.action(); return; }
    }

    protected override void OnMouseMove(MouseEventArgs e)
    {
        if (dragging) { Scrub(e.X); return; }
        bool changed = actions.Any(a => a.rect.Contains(pointer) != a.rect.Contains(e.Location));
        pointer = e.Location;
        Cursor = track.Contains(pointer) || nearbyCount > 0 && nearby.Contains(pointer) || actions.Any(a => a.rect.Contains(pointer)) ? Cursors.Hand : Cursors.Default;
        if (changed) Invalidate();
    }

    protected override void OnMouseCaptureChanged(EventArgs e) { if (!Capture) dragging = false; }
    protected override void OnMouseLeave(EventArgs e) { pointer = new(-1, -1); Invalidate(); }
    protected override void OnMouseWheel(MouseEventArgs e) { if (view != null) Seek(view.Target - Math.Sign(e.Delta)); }
}
