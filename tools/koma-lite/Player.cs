using System.Diagnostics;
using System.Runtime.InteropServices;

namespace KomaLite;

sealed partial class Player : Form
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
#if SELFTEST
        RunTests(args);
#else
        Application.Run(new Player(args.FirstOrDefault()));
#endif
    }

    readonly System.Windows.Forms.Timer tick = new() { Interval = 10 };
    readonly Stopwatch clock = new();
    readonly CancellationTokenSource lifetime = new();
    CancellationTokenSource? loading;
    Movie? movie;
    Preview? view;
    Sound? sound;
    bool playing, muted, dragging, saving;
    int anchor;
    double position;
    string? typed;
    string notice = "";
    long until;
    string? output;
    string Folder => output ?? Path.Combine(Path.GetDirectoryName(movie!.Path)!, "captures");

    public Player(string? initial)
    {
        Text = "コマ再生  1.2";
        SetupVideoMenu();
        BackColor = Canvas;
        DoubleBuffered = true;
        ResizeRedraw = true;
        AllowDrop = true;
        StartPosition = FormStartPosition.CenterScreen;
        ClientSize = new(S(960), S(752));
        MinimumSize = new(S(732), S(466));
        tick.Tick += (_, _) => UpdateFrame();
        DragEnter += (_, e) => e.Effect = e.Data?.GetDataPresent(DataFormats.FileDrop) == true ?
            DragDropEffects.Copy : DragDropEffects.None;
        DragDrop += async (_, e) => {
            if (e.Data?.GetData(DataFormats.FileDrop) is string[] files && files.Length > 0) await Open(files[0]);
        };
        Shown += async (_, _) => {
            int dark = 1;
            DwmSetWindowAttribute(Handle, 20, ref dark, 4);
            if (initial != null) await Open(initial);
        };
        FormClosed += (_, _) => {
            videoMenu.Dispose();
            tick.Dispose();
            lifetime.Cancel();
            ResetCadence();
            loading?.Cancel();
            Pause();
            view?.Dispose();
            foreach (var font in fonts.Values) font.Dispose();
        };
    }

    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(nint h, int key, ref int value, int size);

    void Message(string message, int ms = 3200)
    {
        notice = message;
        until = Environment.TickCount64 + ms;
        tick.Start();
        Invalidate();
    }

    void Choose()
    {
        Pause();
        using var dialog = new OpenFileDialog {
            Title = "動画を開く",
            Filter = "動画|*.mp4;*.mov;*.mkv;*.avi;*.webm;*.m4v;*.mts;*.m2ts;*.ts;*.wmv;*.mpg;*.mxf|すべてのファイル|*.*"
        };
        if (dialog.ShowDialog(this) == DialogResult.OK) _ = Open(dialog.FileName);
    }

    async Task Open(string file)
    {
        videoMenu.Close();
        Pause();
        typed = null;
        dragging = false;
        loading?.Cancel();
        using var request = new CancellationTokenSource();
        loading = request;
        notice = "";
        Invalidate();
        try
        {
            var next = await Task.Run(() => Movie.Open(file, request.Token));
            if (request.IsCancellationRequested) return;
            var player = new Preview(next);
            ResetCadence();
            view?.Dispose();
            movie = next;
            view = player;
            output = null;
            Text = Path.GetFileName(file) + "   —   コマ再生  1.2";
            tick.Start();
        }
        catch (Exception ex)
        {
            if (!request.IsCancellationRequested) Message(ex.Message.Split('\n')[0], 6000);
        }
        finally
        {
            if (loading == request) loading = null;
            Invalidate();
        }
    }

    void Pause()
    {
        playing = false;
        clock.Reset();
        sound?.Dispose();
        sound = null;
        Invalidate();
    }

    void Toggle()
    {
        if (view == null || movie == null || loading != null) return;
        if (playing) { Pause(); view.Seek(Math.Max(0, view.Current)); return; }
        if (view.Target == movie.Last) view.Seek(0);
        playing = true;
        anchor = view.Target;
        tick.Start();
        Invalidate();
    }

    void Mute()
    {
        if (movie?.Sound != true) return;
        bool resume = playing;
        Pause();
        muted = !muted;
        if (resume) Toggle();
    }

    void Seek(int frame)
    {
        if (view == null || loading != null) return;
        Pause();
        view.Seek(frame);
        tick.Start();
    }

    void UpdateFrame()
    {
        if (notice != "" && Environment.TickCount64 >= until) { notice = ""; Invalidate(); }
        if (view == null || movie == null)
        {
            if (notice == "") tick.Stop();
            return;
        }
        try
        {
            if (view.Present())
            {
                if (cadence == null && !scanFailed && sensitivity >= 0) _ = Analyze(movie);
                Invalidate();
            }
            if (playing && !clock.IsRunning && view.Current == anchor)
            {
                if (movie.Sound && !muted) sound ??= new Sound(movie, anchor);
                if (sound == null || sound.Start.IsCompleted)
                {
                    position = movie.Time(anchor);
                    clock.Restart();
                }
            }
            if (sound?.Failed == true)
            {
                muted = true;
                sound.Dispose();
                sound = null;
                Message("音声を出力できないため、無音で再生します。");
            }
            if (playing && clock.IsRunning)
            {
                int n = movie.At(position + clock.Elapsed.TotalSeconds);
                if (view.Current == movie.Last) Pause();
                else if (view.Current == view.Target && n != view.Target)
                {
                    view.Seek(n);
                    if (view.Present()) Invalidate();
                }
            }
            if (!playing && view.Current == view.Target && notice == "") tick.Stop();
        }
        catch (Exception ex)
        {
            Pause();
            videoMenu.Close();
            if (fullScreen) ToggleScreen();
            ResetCadence();
            view.Dispose();
            view = null;
            movie = null;
            Message(ex.Message.Split('\n')[0], 6000);
        }
    }

    async Task CaptureFrame(bool chooseFolder = false)
    {
        if (view == null || movie == null || view.Current < 0 || saving || loading != null) return;
        if (chooseFolder)
        {
            Pause();
            using var dialog = new FolderBrowserDialog { Description = "PNGの保存先を選択", UseDescriptionForTitle = true };
            if (dialog.ShowDialog(this) != DialogResult.OK) return;
            output = dialog.SelectedPath;
        }
        var source = movie;
        int frame = playing ? view.Current : view.Target;
        string dest = Folder;
        saving = true;
        Invalidate();
        try
        {
            string path = await Task.Run(() => source.Save(frame, dest, lifetime.Token));
            if (movie == source && !lifetime.IsCancellationRequested) Message("保存しました　" + Path.GetFileName(path));
        }
        catch (Exception ex)
        {
            if (!lifetime.IsCancellationRequested)
                Message("保存失敗　Shift + S で保存先を選択　" + ex.Message.Split('\n')[0], 7000);
        }
        finally { saving = false; Invalidate(); }
    }

    void ShowFolder()
    {
        if (movie == null) return;
        try
        {
            if (Directory.Exists(Folder)) Process.Start(new ProcessStartInfo(Folder) { UseShellExecute = true });
            else Message("最初の保存時に動画と同じ場所に captures フォルダーを作ります。");
        }
        catch (Exception ex) { Message(ex.Message); }
    }

    void Jump()
    {
        Pause();
        typed = "";
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys key)
    {
        if (key == (Keys.Control | Keys.O)) { Choose(); return true; }
        if (key == Keys.Escape)
        {
            if (typed != null) typed = null;
            else if (loading != null) loading.Cancel();
            else if (fullScreen) ToggleScreen();
            Invalidate();
            return true;
        }
        if (key == Keys.F11 && (fullScreen || CanUseVideo)) { ToggleScreen(); return true; }
        if (key == (Keys.Control | Keys.C) && CanUseVideo) { CopyVideoPath(); return true; }
        if (view == null || movie == null || loading != null || key.HasFlag(Keys.Alt)) return base.ProcessCmdKey(ref msg, key);
        var k = key & Keys.KeyCode;
        bool shift = key.HasFlag(Keys.Shift);
        if (typed != null)
        {
            if (k is >= Keys.D0 and <= Keys.D9 or >= Keys.NumPad0 and <= Keys.NumPad9)
            {
                if (typed.Length < 9) typed += (int)k - (int)(k >= Keys.NumPad0 ? Keys.NumPad0 : Keys.D0);
            }
            else if (k == Keys.Back && typed.Length > 0) typed = typed[..^1];
            else if (k == Keys.Enter)
            {
                if (int.TryParse(typed, out var n)) Seek(n);
                typed = null;
            }
            Invalidate();
            return true;
        }
        switch (k)
        {
            case Keys.G: Jump(); break;
            case Keys.H: ChangeSensitivity(); break;
            case Keys.Oemcomma: JumpDrawing(-1); break;
            case Keys.OemPeriod: JumpDrawing(1); break;
            case Keys.S: _ = CaptureFrame(shift); break;
            case Keys.M: Mute(); break;
            case Keys.Space: Toggle(); break;
            case Keys.Home: Seek(0); break;
            case Keys.End: Seek(movie.Last); break;
            case Keys.Left: case Keys.Right:
                int dir = k == Keys.Left ? -1 : 1;
                Seek(shift ? movie.At(movie.Time(view.Target) + dir) : view.Target + dir);
                break;
            default: return base.ProcessCmdKey(ref msg, key);
        }
        return true;
    }
}
