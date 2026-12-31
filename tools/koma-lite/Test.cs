#if SELFTEST
using System.Diagnostics;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace KomaLite;

sealed partial class Player
{
    static void RunTests(string[] args)
    {
        using var app = new Player(null) { ShowInTaskbar = false, Opacity = 0 };
        using var log = new StreamWriter(args[0]) { AutoFlush = true };
        app.Shown += async (_, _) => {
            try
            {
                foreach (var file in args.Skip(1)) await app.Test(file, log);
                log.WriteLine("PASS");
            }
            catch (Exception ex) { log.WriteLine(ex); Environment.ExitCode = 1; }
            finally { app.Close(); }
        };
        Application.Run(app);
    }

    static async Task Until(Func<bool> ok)
    {
        var timer = Stopwatch.StartNew();
        while (!ok())
        {
            if (timer.Elapsed.TotalSeconds > 15) throw new TimeoutException();
            await Task.Delay(12);
        }
    }

    void KeyPressTest(Keys key)
    {
        Message msg = default;
        if (!ProcessCmdKey(ref msg, key)) throw new Exception($"key {key}");
    }

    async Task TestVideoMenu(string path, TextWriter log)
    {
        string? copied = null;
        writeClipboard = value => copied = value;
        bool opened = false;
        // Exercise the menu opening logic without displaying a popup or taking the clipboard.
        void CheckMenu(object? sender, System.ComponentModel.CancelEventArgs e)
        {
            opened = !e.Cancel;
            e.Cancel = true;
        }
        videoMenu.Opening += CheckMenu;
        void Draw()
        {
            using var image = new Bitmap(ClientSize.Width, ClientSize.Height);
            DrawToBitmap(image, ClientRectangle);
        }
        void MenuAt(int x, int y, bool expected)
        {
            opened = false;
            OnMouseUp(new MouseEventArgs(MouseButtons.Right, 1, x, y, 0));
            if (expected != opened) throw new Exception("right click region");
        }
        Draw();
        MenuAt(8, 8, false);
        MenuAt(screen.Left + 10, screen.Top + 10, true);
        videoMenu.Items[0].PerformClick();
        if (copied != Path.GetFullPath(path) || playing) throw new Exception("copy video path");
        Rectangle before = Bounds;
        var monitor = Screen.FromControl(this).Bounds;
        screenItem.PerformClick();
        Draw();
        if (!playing || !fullScreen || screen != ClientRectangle || Bounds != monitor ||
            !track.IsEmpty || nearbyCount != 0 || actions.Count != 0) throw new Exception($"fullscreen {Bounds} / {monitor}");
        await Until(() => view!.Current > 0);
        copied = null;
        KeyPressTest(Keys.Control | Keys.C);
        if (copied != Path.GetFullPath(path) || !playing) throw new Exception("copy during playback");
        KeyPressTest(Keys.Escape);
        if (!playing || fullScreen || Bounds != before) throw new Exception($"restore {before} / {Bounds}");
        KeyPressTest(Keys.Space);
        int n = view!.Current;
        KeyPressTest(Keys.F11);
        Draw();
        MenuAt(8, 8, true);
        if (screenItem.Text != "全画面を終了" || playing || view.Current != n) throw new Exception("paused fullscreen");
        screenItem.PerformClick();
        if (fullScreen || Bounds != before || playing) throw new Exception("menu exit");
        WindowState = FormWindowState.Maximized;
        KeyPressTest(Keys.F11);
        KeyPressTest(Keys.F11);
        if (WindowState != FormWindowState.Maximized) throw new Exception("maximized");
        WindowState = FormWindowState.Normal;
        if (Bounds != before) throw new Exception($"normal after maximize {before} / {Bounds}");
        videoMenu.Opening -= CheckMenu;
        Seek(0);
        await Until(() => view.Current == 0);
        log.WriteLine("right click, copy payload, playback, F11/Esc, window restore OK");
    }

    async Task Test(string path, TextWriter log)
    {
        var load = Stopwatch.StartNew();
        await Open(path);
        var source = movie ?? throw new Exception(notice);
        var preview = view!;
        await Until(() => preview.Current == 0 || view == null);
        if (view == null) throw new Exception(notice);
        muted = true;
        log.WriteLine($"{Path.GetFileName(path)} {source.Width}x{source.Height} frames={source.Last + 1} first={load.ElapsedMilliseconds}ms audio={source.Sound}");
        await Until(() => scanning == null);
        if (scanFailed || cadence == null) throw new Exception(notice);
        log.WriteLine($"scan done {load.ElapsedMilliseconds}ms");
        for (int mode = 0; mode < 3; ++mode)
        {
            if (sensitivity != mode || cadence.Ready(mode) != source.Last + 1) throw new Exception("scan incomplete");
            List<int> runs = [];
            for (int n = 0; n <= source.Last;)
            {
                var span = SpanAt(n)!.Value;
                if (span.First != n || span.Last < n || span.Last > source.Last) throw new Exception("invalid span");
                for (; n <= span.Last; n++)
                    if (SpanAt(n) != span) throw new Exception("inconsistent span");
                runs.Add(span.Length);
            }
            log.WriteLine($"mode={mode} lengths={string.Join(',', runs)}");
            if (mode == 0)
            {
                using var image = new Bitmap(ClientSize.Width, ClientSize.Height);
                DrawToBitmap(image, ClientRectangle);
                if (nearbyCount == 0 || NearbyFrame(nearby.Left) != 0 || NearbyFrame(nearby.Right - 1) != nearbyCount - 1)
                    throw new Exception("detail strip");
                if (runs.Count > 1)
                {
                    KeyPressTest(Keys.OemPeriod);
                    await Until(() => preview.Current == runs[0]);
                    KeyPressTest(Keys.Oemcomma);
                    await Until(() => preview.Current == 0);
                }
            }
            KeyPressTest(Keys.H);
        }
        if (sensitivity != -1 || cadence != null) throw new Exception("scan off");
        KeyPressTest(Keys.H);
        await Until(() => scanning == null);
        if (SpanAt(source.Last) == null) throw new Exception("scan restart");
        await TestVideoMenu(path, log);
        await Task.Delay(2200);
        log.WriteLine($"idle before playback {Environment.WorkingSet / 1048576} MiB");
        int mid = source.Last / 2;
        KeyPressTest(Keys.Right); await Until(() => preview.Current == 1);
        KeyPressTest(Keys.Left); await Until(() => preview.Current == 0);
        KeyPressTest(Keys.Space);
        await Until(() => preview.Current > 0);
        await Task.Delay(550);
        log.WriteLine($"playing frame={preview.Current}, {notice}");
        KeyPressTest(Keys.Space);
        if (playing) throw new Exception("pause");
        KeyPressTest(Keys.G);
        foreach (var c in mid.ToString()) KeyPressTest(Keys.D0 + (c - '0'));
        KeyPressTest(Keys.Enter);
        await Until(() => preview.Current == mid);
        for (int i = 0; i < 9; i++) KeyPressTest(Keys.Left);
        await Until(() => preview.Current == Math.Max(0, mid - 9));

        var dir = Directory.CreateTempSubdirectory("Koma-");
        try
        {
            output = dir.FullName;
            foreach (int n in new[] { mid, source.Last, 0 })
            {
                if (n == 0) KeyPressTest(Keys.Home);
                else if (n == source.Last) KeyPressTest(Keys.End);
                else Seek(n);
                await Until(() => preview.Current == n);
                using var form = new Bitmap(ClientSize.Width, ClientSize.Height);
                DrawToBitmap(form, ClientRectangle);
                if (track.Width < 100) throw new Exception("layout");
                var bmp = preview.Image;
                var bits = bmp.LockBits(new(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadOnly, bmp.PixelFormat);
                var pixels = new byte[bmp.Width * bmp.Height * 4];
                Marshal.Copy(bits.Scan0, pixels, 0, pixels.Length);
                bmp.UnlockBits(bits);
                if (n == mid) KeyPressTest(Keys.Space);
                KeyPressTest(Keys.S);
                await Until(() => !saving);
                Pause();
                var actual = File.ReadAllBytes(Directory.GetFiles(dir.FullName, $"*_f{n:D6}.png").Single());
                byte[] Linear(bool png)
                {
                    string[] format = png
                        ? ["-c:v", "png", "-compression_level", "3", "-f", "image2pipe"]
                        : ["-c:v", "rawvideo", "-pix_fmt", "bgr0", "-f", "rawvideo"];
                    string filter = $"select=eq(n\\,{n})" + (png ? "" : $",scale={bmp.Width}:{bmp.Height}:flags=bilinear");
                    using var pipe = new Pipe("ffmpeg", default, ["-threads", "4", "-i", path, "-map", "0:V:0",
                        "-an", "-filter_threads", "2", "-vf", filter, "-frames:v", "1", "-threads", "1", .. format, "pipe:1"]);
                    using var data = new MemoryStream();
                    pipe.Output.CopyTo(data);
                    pipe.Check();
                    return data.ToArray();
                }
                if (!actual.SequenceEqual(Linear(true))) throw new Exception("PNG mismatch " + n);
                if (!pixels.SequenceEqual(Linear(false))) throw new Exception("Preview mismatch " + n);
                log.WriteLine($"frame={n} display + PNG matched");
            }
            await CaptureFrame();
            if (dir.GetFiles("*_f000000_2.png").Length != 1) throw new Exception("duplicate");
            KeyPressTest(Keys.Right);
            await CaptureFrame();
            if (dir.GetFiles("*_f000001.png").Length != 1) throw new Exception("quick step + save");
            Seek(source.Last - 3);
            await Until(() => preview.Current == source.Last - 3);
            KeyPressTest(Keys.Space);
            await Until(() => !playing && preview.Current == source.Last);
            KeyPressTest(Keys.Space);
            await Until(() => preview.Current < source.Last / 2);
            Pause();
            log.WriteLine($"duplicate OK, working set {Environment.WorkingSet / 1048576} MiB");
        }
        finally { dir.Delete(true); }
    }
}
#endif
