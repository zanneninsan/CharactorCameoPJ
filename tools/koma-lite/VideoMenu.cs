using System.Runtime.InteropServices;

namespace KomaLite;

sealed partial class Player
{
    readonly ContextMenuStrip videoMenu = new() { ShowImageMargin = false };
    readonly ToolStripMenuItem screenItem = new() { ShortcutKeyDisplayString = "F11" };
    bool fullScreen;
    Rectangle windowBounds;
    FormWindowState windowState;
    bool CanUseVideo => movie != null && view is { Current: >= 0 } && loading == null;

    void SetupVideoMenu()
    {
        var copy = new ToolStripMenuItem("ファイルパスをコピー") { ShortcutKeyDisplayString = "Ctrl+C" };
        copy.Click += (_, _) => CopyVideoPath();
        screenItem.Click += (_, _) => {
            if (!CanUseVideo) return;
            ToggleScreen();
            if (fullScreen && !playing) Toggle();
        };
        videoMenu.Items.AddRange(new ToolStripItem[] { copy, screenItem });
        videoMenu.Opening += (_, e) => {
            e.Cancel = !CanUseVideo;
            screenItem.Text = fullScreen ? "全画面を終了" : "全画面再生";
        };
    }

    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        if (e.Button == MouseButtons.Right && CanUseVideo && screen.Contains(e.Location))
            videoMenu.Show(this, e.Location);
    }

    Action<string> writeClipboard = Clipboard.SetText;

    void CopyVideoPath()
    {
        if (!CanUseVideo) return;
        try
        {
            writeClipboard(movie!.Path);
            Message("動画のファイルパスをコピーしました。", 1800);
        }
        catch (ExternalException)
        {
            Message("クリップボードが使用中です。もう一度コピーしてください。");
        }
    }

    void ToggleScreen()
    {
        dragging = Capture = false;
        typed = null;
        Cursor = Cursors.Default;
        if (!fullScreen)
        {
            var display = Screen.FromControl(this).Bounds;
            windowState = WindowState;
            windowBounds = windowState == FormWindowState.Normal ? Bounds : RestoreBounds;
            fullScreen = true;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = display;
            Message("Esc で全画面を終了", 1600);
        }
        else
        {
            fullScreen = false;
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = windowBounds;
            WindowState = windowState;
            notice = "";
        }
        Invalidate();
    }
}
