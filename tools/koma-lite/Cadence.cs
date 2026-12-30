using System.Diagnostics;

namespace KomaLite;

readonly record struct Hold(int First, int Last)
{
    public int Length => Last - First + 1;
}

// A pass retains only a few thumbnails. Completed spans are immutable once published.
sealed class Cadence
{
    readonly record struct Limit(double Luma, double LocalY, double Chroma, double LocalC);
    static readonly Limit[] Limits = [
        new(.11, 1.6, .085, 1.25), // Standard
        new(.03, .6, .03, .6),    // Small movements
        new(.38, 6, .22, 3)       // More compression noise
    ];

    readonly Hold[][] spans;
    readonly int[] ready = new int[Limits.Length];
    public int Ready(int mode) => Volatile.Read(ref ready[mode]);
    public Hold? Get(int mode, int n) => n >= 0 && n < Ready(mode) ? spans[mode][n] : null;

    public Cadence(int count) => spans = Limits.Select(_ => new Hold[count]).ToArray();

    // Average difference catches global fades. Peak block difference catches small areas
    // such as mouths. Check chroma too, including edits that preserve brightness.
    static (double Mean, double Peak) Difference(ReadOnlySpan<byte> a, ReadOnlySpan<byte> b, int width, int block)
    {
        int sum = 0, max = 0;
        for (int row = 0; row < a.Length; row += width * block)
        for (int col = 0; col < width; col += block)
        {
            int local = 0;
            for (int y = 0; y < block; ++y)
            {
                int p = row + col + y * width;
                for (int x = p; x < p + block; ++x) local += Math.Abs(a[x] - b[x]);
            }
            sum += local;
            max = Math.Max(max, local);
        }
        return (sum / (double)a.Length, max / (double)(block * block));
    }

    static Limit Measure(byte[] a, byte[] b, int w, int h)
    {
        var y = Difference(a.AsSpan(0, w * h), b.AsSpan(0, w * h), w, 8);
        // U and V are two complete planes with the same stride and block alignment.
        var c = Difference(a.AsSpan(w * h), b.AsSpan(w * h), w / 2, 4);
        return new(y.Mean, y.Peak, c.Mean, c.Peak);
    }

    public void Scan(Movie movie, IProgress<int> progress, CancellationToken token)
    {
        var (w, h) = movie.Width >= movie.Height ? (256, 144) : (144, 256);
        using var stream = new Pipe("ffmpeg", token, "-nostdin", "-threads", "2", "-i", movie.Path,
            "-map", "0:V:0", "-an", "-sn", "-dn", "-filter_threads", "1", "-vf", $"scale={w}:{h}:flags=area",
            "-fps_mode", "passthrough", "-c:v", "rawvideo", "-threads", "1", "-pix_fmt", "yuv420p", "-f", "rawvideo", "pipe:1");
        byte[] frame = new byte[w * h * 3 / 2];
        byte[][] first = Limits.Select(_ => new byte[frame.Length]).ToArray();
        int[] start = new int[Limits.Length];
        void Finish(int mode, int end)
        {
            Array.Fill(spans[mode], new Hold(start[mode], end - 1), start[mode], end - start[mode]);
            Volatile.Write(ref ready[mode], end);
            start[mode] = end;
        }

        var timer = Stopwatch.StartNew();
        int count = spans[0].Length;
        for (int n = 0; n < count; n++)
        {
            token.ThrowIfCancellationRequested();
            stream.Output.ReadExactly(frame);
            // Always compare against the first frame of this hold to avoid merging a slow drift.
            Limit delta = default;
            int measured = -1;
            for (int mode = 0; mode < Limits.Length; ++mode)
            {
                if (n > 0)
                {
                    if (start[mode] != measured)
                    {
                        delta = Measure(first[mode], frame, w, h);
                        measured = start[mode];
                    }
                    var limit = Limits[mode];
                    if (delta.Luma <= limit.Luma && delta.LocalY <= limit.LocalY &&
                        delta.Chroma <= limit.Chroma && delta.LocalC <= limit.LocalC) continue;
                    Finish(mode, n);
                }
                frame.CopyTo(first[mode], 0);
            }
            if (timer.ElapsedMilliseconds >= 200)
            {
                progress.Report(n);
                timer.Restart();
            }
        }
        if (stream.Output.ReadByte() >= 0) throw new InvalidDataException("フレーム数が一致しません。");
        stream.Check();
        for (int mode = 0; mode < Limits.Length; ++mode) Finish(mode, count);
    }
}
