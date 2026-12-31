namespace KomaLite;

sealed partial class Player
{
    static readonly Color[] HoldColors = [C(0x66758D), C(0xFF98A5), C(0x85D1FF), C(0xB6A2FF)];
    static readonly string[] Modes = ["標準", "細かく", "緩め"];
    Cadence? cadence;
    CancellationTokenSource? scanning;
    int sensitivity, scanned;
    bool scanFailed;
    Bitmap? overview;
    (int Mode, int Count, int Width) overviewKey;
    Rectangle nearby;
    int nearbyStart, nearbyCount;

    void ResetCadence()
    {
        scanning?.Cancel();
        scanning = null;
        cadence = null;
        scanned = 0;
        scanFailed = false;
        overview?.Dispose();
        overview = null;
    }

    async Task Analyze(Movie source)
    {
        using var request = new CancellationTokenSource();
        scanning = request;
        var result = new Cadence(source.Last + 1);
        cadence = result;
        var progress = new Progress<int>(n => {
            if (scanning != request) return;
            scanned = n;
            Invalidate();
        });
        try
        {
            await Task.Run(() => result.Scan(source, progress, request.Token));
            if (scanning == request) scanned = source.Last + 1;
        }
        catch (Exception ex)
        {
            if (scanning != request) return;
            ResetCadence();
            scanFailed = true;
            Message("コマ割りを検出できませんでした。 " + ex.Message.Split('\n')[0], 6000);
        }
        finally
        {
            if (scanning == request) scanning = null;
            if (!IsDisposed) Invalidate();
        }
    }

    void ChangeSensitivity()
    {
        if (movie == null) return;
        sensitivity = scanFailed ? 0 : sensitivity == 2 ? -1 : sensitivity + 1;
        if (sensitivity < 0) ResetCadence();
        else if (cadence == null)
        {
            scanFailed = false;
            _ = Analyze(movie);
        }
        Invalidate();
    }

    Hold? SpanAt(int n) => cadence?.Get(sensitivity, n);

    void JumpDrawing(int direction)
    {
        if (view == null || movie == null) return;
        if (SpanAt(view.Target) is not Hold here)
        {
            Message(sensitivity < 0 ? "H でコマ割り検出をオンにできます。" : scanFailed ? "H で再試行できます。" : "この位置は検出中です。");
            return;
        }
        int dest = direction > 0 ? here.Last + 1 : SpanAt(here.First - 1)?.First ?? 0;
        Seek(dest > movie.Last ? here.Last : dest);
    }

    // Cache a single row so playback only needs one blit, even for a long clip.
    void PaintOverview(Graphics g, Rectangle area)
    {
        if (cadence == null || movie == null) return;
        int count = cadence.Ready(sensitivity);
        var key = (sensitivity, count, area.Width);
        if (overview == null || overviewKey != key)
        {
            overview?.Dispose();
            overview = new Bitmap(area.Width, 1);
            overviewKey = key;
            for (int i = 0; i < area.Width; ++i)
            {
                int n = (int)((long)i * (movie.Last + 1) / area.Width);
                if (n >= count) break;
                var span = SpanAt(n)!.Value;
                overview.SetPixel(i, 0, HoldColors[Math.Min(4, span.Length) - 1]);
            }
        }
        var state = g.Save();
        g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.NearestNeighbor;
        g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.Half;
        g.DrawImage(overview, area);
        g.Restore(state);
    }

    int NearbyFrame(int x) => nearbyStart + Math.Clamp((x - nearby.Left) * nearbyCount / nearby.Width, 0, nearbyCount - 1);
}
