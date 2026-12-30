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
        int w = ClientSize.Width, h = ClientSize.Height, m = S(20), top = S(54), bar = h - S(140);
        screen = new(0, top, w, bar - top);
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

        Box(screen, C(0x080B10));
        Box(new(0, bar, w, h - bar), Panel);
        Key(new(m, S(10), S(112), S(34)), "動画を開く", Choose);
        bool loaded = movie != null && view != null && view.Current >= 0;
        bool ready = loaded && loading == null;
        Label(new(S(146), 0, w - S(392), top), movie == null ? "コマ再生" : Path.GetFileName(movie.Path), Ink, 15, true);
        if (movie != null)
            Label(new(w - S(244), 0, S(224), top), $"{movie.Width} × {movie.Height}     {movie.Fps:0.###} fps", Muted, 14, false, 2);

        if (loaded)
        {
            double k = Math.Min(w / (double)movie!.Width, screen.Height / (double)movie.Height);
            int iw = (int)Math.Round(movie.Width * k), ih = (int)Math.Round(movie.Height * k);
            g.InterpolationMode = InterpolationMode.Bilinear;
            g.PixelOffsetMode = PixelOffsetMode.Half;
            g.DrawImage(view!.Image, new Rectangle((w - iw) / 2, top + (screen.Height - ih) / 2, iw, ih));
        }
        else
        {
            int mid = (top + bar) / 2;
            Label(new(0, mid - S(48), w, S(40)), loading == null && movie == null ? "動画をここにドロップ" : "動画を読み込み中…", Ink, 23, true, 1);
            Label(new(0, mid - S(4), w, S(30)), loading == null && movie == null ? "または  Ctrl + O  でファイルを選択" : "Esc  でキャンセル", Muted, 15, false, 1);
        }

        int index = loaded ? view!.Current : 0;
        var number = new Rectangle(m, bar + S(6), S(128), S(36));
        Box(number, number.Contains(pointer) && ready ? Hover : Canvas, 6);
        Label(number, typed != null ? typed + "│" : loaded ? $"{index:D4}" : "—", Mint, 23, true, 1);
        if (ready) actions.Add((number, Jump));
        Label(new(S(158), bar + S(6), S(230), S(36)), loaded ? $"/ {movie!.Last}     全 {movie.Last + 1} コマ" : "フレーム番号", Muted, 15, true);
        string Time(int n) => TimeSpan.FromSeconds(movie!.Time(n)).ToString(movie.Time(n) >= 3600 ? @"h\:mm\:ss\.fff" : @"mm\:ss\.fff");
        Label(new(w - S(300), bar + S(6), S(280), S(36)), loaded ? Time(index) + "   /   " + Time(movie!.Last) : "00:00.000", Ink, 16, true, 2);

        track = new(m, bar + S(43), w - m * 2, S(22));
        int y = track.Top + track.Height / 2;
        int x = m + (int)Math.Round(track.Width * (double)index / Math.Max(1, movie?.Last ?? 1));
        Box(new(m, y - S(2), track.Width, S(4)), Hover, 2);
        if (loaded)
        {
            if (x > m) Box(new(m, y - S(2), x - m, S(4)), Mint);
            using var brush = new SolidBrush(Mint);
            g.FillEllipse(brush, x - S(6), y - S(6), S(12), S(12));
        }

        int by = bar + S(68), bh = S(38);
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
            "Space  再生 / 停止　　 ← →  1コマ　　 Shift + ← →  1秒　　 G  番号指定　　 Shift + S  保存先を選んで保存";
        Label(new(m, bar + S(108), w - m * 2, S(30)), hint, notice != "" ? Mint : Muted, 13);
    }

    void Scrub(int x)
    {
        if (movie != null) Seek((int)Math.Round(Math.Clamp((x - track.Left) / (double)track.Width, 0, 1) * movie.Last));
    }

    protected override void OnMouseDown(MouseEventArgs e)
    {
        if (e.Button != MouseButtons.Left) return;
        typed = null;
        Invalidate();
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
        Cursor = track.Contains(pointer) || actions.Any(a => a.rect.Contains(pointer)) ? Cursors.Hand : Cursors.Default;
        if (changed) Invalidate();
    }

    protected override void OnMouseCaptureChanged(EventArgs e) { if (!Capture) dragging = false; }
    protected override void OnMouseLeave(EventArgs e) { pointer = new(-1, -1); Invalidate(); }
    protected override void OnMouseWheel(MouseEventArgs e) { if (view != null) Seek(view.Target - Math.Sign(e.Delta)); }
}
