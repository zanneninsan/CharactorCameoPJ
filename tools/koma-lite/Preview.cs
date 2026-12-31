using System.Drawing.Imaging;
using System.Runtime.InteropServices;

namespace KomaLite;

// One decoder follows the playhead. A short history makes reverse steps instant.
sealed class Preview : IDisposable
{
    readonly Movie movie;
    readonly CancellationTokenSource stop = new();
    readonly object gate = new();
    readonly Dictionary<int, byte[]> cache = [];
    readonly Stack<byte[]> spare = [];
    readonly int width, height;
    int target;
    Exception? error;
    public Bitmap Image { get; }
    public int Current { get; private set; } = -1;
    public int Target { get { lock (gate) return target; } }

    public Preview(Movie movie)
    {
        this.movie = movie;
        double scale = Math.Min(1, Math.Sqrt(921600.0 / movie.Width / movie.Height));
        width = Math.Max(1, (int)Math.Round(movie.Width * scale));
        height = Math.Max(1, (int)Math.Round(movie.Height * scale));
        Image = new Bitmap(width, height, PixelFormat.Format32bppRgb);
        Task.Factory.StartNew(() => Decode(stop.Token), TaskCreationOptions.LongRunning);
    }

    public void Seek(int value)
    {
        lock (gate)
        {
            target = Math.Clamp(value, 0, movie.Last);
            Monitor.Pulse(gate);
        }
    }

    void Decode(CancellationToken token)
    {
        Pipe? pipe = null;
        int next = -1;
        try
        {
            while (true)
            {
                int read;
                bool restart;
                byte[] data;
                lock (gate)
                {
                    while (!token.IsCancellationRequested && cache.ContainsKey(target)
                        && (next > Math.Min(movie.Last, target + 3) || next <= target))
                    {
                        // Keep the small history but release FFmpeg's codec buffers when idle.
                        if (pipe == null) Monitor.Wait(gate);
                        else if (!Monitor.Wait(gate, 1800))
                        {
                            pipe.Dispose();
                            pipe = null;
                        }
                    }
                    token.ThrowIfCancellationRequested();
                    restart = next < 0 || next > target + 3 || next < target - 8
                        || (next > target && !cache.ContainsKey(target));
                    if (restart)
                    {
                        foreach (var pixels in cache.Values) spare.Push(pixels);
                        cache.Clear();
                        next = Math.Max(0, target - 5);
                    }
                    read = next;
                    if (cache.Count >= 10)
                    {
                        int first = cache.Keys.Min();
                        spare.Push(cache[first]);
                        cache.Remove(first);
                    }
                    data = spare.TryPop(out var buffer) ? buffer : new byte[width * height * 4];
                }
                if (restart || pipe == null)
                {
                    pipe?.Dispose();
                    pipe = movie.Video(read, token, $"scale={width}:{height}:flags=bilinear",
                        "-c:v", "rawvideo", "-pix_fmt", "bgr0", "-f", "rawvideo");
                }
                if (pipe.Output.ReadAtLeast(data, data.Length, false) != data.Length)
                {
                    pipe.Check();
                    throw new InvalidDataException($"コマ {read} を読み込めませんでした。");
                }
                lock (gate) cache[next++] = data;
            }
        }
        catch (Exception ex) { lock (gate) error = ex; }
        finally { pipe?.Dispose(); }
    }

    // Only the UI thread touches the bitmap.
    public bool Present()
    {
        lock (gate)
        {
            if (error != null) throw error;
            if (Current == target || !cache.TryGetValue(target, out var data)) return false;
            var bits = Image.LockBits(new(0, 0, width, height), ImageLockMode.WriteOnly, Image.PixelFormat);
            try { Marshal.Copy(data, 0, bits.Scan0, data.Length); }
            finally { Image.UnlockBits(bits); }
            Current = target;
            return true;
        }
    }

    public void Dispose()
    {
        stop.Cancel();
        lock (gate) Monitor.Pulse(gate);
        Image.Dispose();
    }
}
