using System.Globalization;
using System.Runtime.InteropServices;

namespace KomaLite;

// Stream stereo PCM to Windows in 40 ms blocks. The form never waits on the audio device.
sealed class Sound : IDisposable
{
    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    struct Format
    {
        public ushort Tag, Channels;
        public uint Rate, BytesPerSecond;
        public ushort Align, Bits, Extra;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Header
    {
        public nint Data;
        public uint Size, Recorded;
        public nint User;
        public uint Flags, Loops;
        public nint Next, Reserved;
    }

    [DllImport("winmm")] static extern int waveOutOpen(out nint device, int id, ref Format format, nint callback, nint instance, int flags);
    [DllImport("winmm")] static extern int waveOutPrepareHeader(nint device, ref Header header, int size);
    [DllImport("winmm")] static extern int waveOutWrite(nint device, ref Header header, int size);
    [DllImport("winmm")] static extern int waveOutUnprepareHeader(nint device, ref Header header, int size);
    [DllImport("winmm")] static extern int waveOutReset(nint device);
    [DllImport("winmm")] static extern int waveOutClose(nint device);

    readonly CancellationTokenSource stop = new();
    public volatile bool Failed;
    public readonly Task<double> Start;
    readonly TaskCompletionSource<double> ready = new(TaskCreationOptions.RunContinuationsAsynchronously);

    public Sound(Movie movie, int frame)
    {
        Start = ready.Task;
        Task.Run(() => Play(movie, frame, stop.Token));
    }

    static void Check(int code)
    {
        if (code != 0) throw new IOException("音声を出力できません。");
    }

    void Play(Movie movie, int frame, CancellationToken token)
    {
        const int block = 7680;
        var format = new Format { Tag = 1, Channels = 2, Rate = 48000, BytesPerSecond = 192000, Align = 4, Bits = 16 };
        var headers = GC.AllocateArray<Header>(4, pinned: true);
        var data = GC.AllocateArray<byte>(block * headers.Length, pinned: true);
        int size = Marshal.SizeOf<Header>(), prepared = 0;
        nint device = 0;
        using var signal = new AutoResetEvent(false);
        try
        {
            double offset = Math.Max(0, movie.Pts[frame] * movie.Unit - movie.Origin);
            using var pcm = new Pipe("ffmpeg", token, "-nostdin", "-ss", offset.ToString("F6", CultureInfo.InvariantCulture),
                "-i", movie.Path, "-map", "0:a:0", "-vn", "-sn", "-dn", "-af", "aresample=async=1:first_pts=0",
                "-ar", "48000", "-ac", "2", "-f", "s16le", "pipe:1");
            Check(waveOutOpen(out device, -1, ref format, signal.SafeWaitHandle.DangerousGetHandle(), 0, 0x50000));
            for (int i = 0; i < headers.Length; ++i)
            {
                headers[i].Data = Marshal.UnsafeAddrOfPinnedArrayElement(data, i * block);
                headers[i].Size = block;
                Check(waveOutPrepareHeader(device, ref headers[i], size));
                prepared++;
            }
            WaitHandle[] handles = [signal, token.WaitHandle];
            void Wait(int i)
            {
                while ((Volatile.Read(ref headers[i].Flags) & 16) != 0)
                    if (WaitHandle.WaitAny(handles) == 1) token.ThrowIfCancellationRequested();
            }
            for (int index = 0; ; index = (index + 1) % headers.Length)
            {
                Wait(index);
                token.ThrowIfCancellationRequested();
                int read = pcm.Output.ReadAtLeast(data.AsSpan(index * block, block), block, false);
                if (read == 0) break;
                token.ThrowIfCancellationRequested();
                headers[index].Size = (uint)read;
                Check(waveOutWrite(device, ref headers[index], size));
                ready.TrySetResult(movie.Time(frame));
            }
            pcm.Check();
            for (int i = 0; i < headers.Length; ++i) Wait(i);
        }
        catch (Exception) { Failed = !token.IsCancellationRequested; }
        finally
        {
            ready.TrySetResult(movie.Time(frame));
            if (device != 0)
            {
                waveOutReset(device);
                for (int i = 0; i < prepared; ++i) waveOutUnprepareHeader(device, ref headers[i], size);
                waveOutClose(device);
            }
            GC.KeepAlive(data);
            GC.KeepAlive(headers);
        }
    }

    public void Dispose() => stop.Cancel();
}
