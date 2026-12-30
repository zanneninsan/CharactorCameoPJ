using System.Diagnostics;
using System.Globalization;
using System.Text.Json;

namespace KomaLite;

// Only run local tools, with individual arguments. A canceled pipe must not leave a decoder running.
sealed class Pipe : IDisposable
{
    readonly Process process;
    readonly CancellationTokenRegistration registration;
    readonly Task<string> error;
    public Stream Output => process.StandardOutput.BaseStream;
    public StreamReader Lines => process.StandardOutput;

    public Pipe(string tool, CancellationToken token, params string[] args)
    {
        token.ThrowIfCancellationRequested();
        var paths = new[] { AppContext.BaseDirectory }.Concat((Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'));
        string exe = paths.Where(Path.IsPathFullyQualified).Select(d => Path.Combine(d, tool + ".exe"))
            .FirstOrDefault(File.Exists) ?? throw new FileNotFoundException(tool + ".exe が見つかりません。");
        var info = new ProcessStartInfo(exe) {
            UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true
        };
        foreach (string arg in new[] { "-v", "error", "-protocol_whitelist", "file,pipe" }.Concat(args))
            info.ArgumentList.Add(arg);
        process = Process.Start(info)!;
        error = process.StandardError.ReadToEndAsync();
        registration = token.Register(Stop);
    }

    void Stop()
    {
        try { if (!process.HasExited) process.Kill(); }
        catch (InvalidOperationException) { }
        catch (System.ComponentModel.Win32Exception) { }
    }

    public void Check()
    {
        process.WaitForExit();
        if (process.ExitCode != 0)
            throw new InvalidDataException("動画を処理できませんでした。\n" + error.Result);
    }

    public void Dispose()
    {
        registration.Dispose();
        Stop();
        process.Dispose();
    }
}

sealed record Movie(string Path, int Width, int Height, double Fps, bool Sound,
                    long[] Pts, double Unit, double Origin)
{
    public int Last => Pts.Length - 1;
    public double Time(int n) => (Pts[n] - Pts[0]) * Unit;
    public int At(double time)
    {
        int pos = Array.BinarySearch(Pts, Pts[0] + (long)Math.Floor(time / Unit + 1e-6));
        return pos >= 0 ? pos : Math.Clamp(~pos - 1, 0, Last);
    }

    static double Rate(string s)
    {
        var pair = s.Split('/');
        return pair.Length == 2 && double.TryParse(pair[0], CultureInfo.InvariantCulture, out var n)
            && double.TryParse(pair[1], CultureInfo.InvariantCulture, out var d) && d > 0 ? n / d : 0;
    }

    public static Movie Open(string file, CancellationToken token)
    {
        if (!File.Exists(file)) throw new FileNotFoundException("動画が見つかりません。");
        file = System.IO.Path.GetFullPath(file);
        using var probe = new Pipe("ffprobe", token, "-show_entries",
            "stream=codec_type,width,height,time_base,avg_frame_rate,r_frame_rate,nb_frames:stream_disposition=attached_pic:stream_side_data=rotation:format=start_time",
            "-of", "json", file);
        var text = probe.Lines.ReadToEnd();
        probe.Check();
        using var doc = JsonDocument.Parse(text);
        var streams = doc.RootElement.GetProperty("streams").EnumerateArray().ToArray();
        var video = streams.FirstOrDefault(s => s.GetProperty("codec_type").GetString() == "video"
            && s.GetProperty("disposition").GetProperty("attached_pic").GetInt32() == 0);
        if (video.ValueKind == JsonValueKind.Undefined) throw new InvalidDataException("映像トラックがありません。");
        string Field(string key) => video.TryGetProperty(key, out var v) ? v.ToString() : "";
        bool audio = streams.Any(s => s.GetProperty("codec_type").GetString() == "audio");
        int w = video.GetProperty("width").GetInt32(), h = video.GetProperty("height").GetInt32();
        if (video.TryGetProperty("side_data_list", out var sides))
            foreach (var side in sides.EnumerateArray())
                if (side.TryGetProperty("rotation", out var rot) && Math.Abs(rot.GetInt32()) % 180 == 90)
                    (w, h) = (h, w);
        double unit = Rate(Field("time_base")), fps = Rate(Field("avg_frame_rate"));
        if (fps <= 0) fps = Rate(Field("r_frame_rate"));
        if (w <= 0 || h <= 0 || unit <= 0) throw new InvalidDataException("動画のサイズまたは時間情報が不正です。");
        double start = 0;
        if (doc.RootElement.GetProperty("format").TryGetProperty("start_time", out var t))
            double.TryParse(t.ToString(), CultureInfo.InvariantCulture, out start);
        int.TryParse(Field("nb_frames"), out var count);

        // Packet PTS is cheap to index even with B frames. Decode timestamps if ambiguous.
        long[] Index(bool decode)
        {
            using var scan = new Pipe("ffprobe", token, "-threads", "3", "-select_streams", "V:0",
                decode ? "-show_frames" : "-show_packets", "-show_entries",
                decode ? "frame=best_effort_timestamp" : "packet=pts,flags", "-of", "csv=p=0", file);
            List<long> list = [];
            while (scan.Lines.ReadLine() is string line)
            {
                if (string.IsNullOrWhiteSpace(line)) continue;
                var fields = line.Split(',');
                if (!decode && fields.Length > 1 && fields[1].Contains('D')) continue;
                if (long.TryParse(fields[0], out long pts)) list.Add(pts);
                else if (!decode) return [];
                else if (fields[0] == "N/A") throw new InvalidDataException("フレーム時刻が不明です。");
            }
            scan.Check();
            if (!decode) list.Sort();
            for (int i = 1; i < list.Count; ++i)
                if (list[i] <= list[i-1]) return [];
            return list.ToArray();
        }
        var times = Index(false);
        if (times.Length == 0 || count > 0 && count != times.Length) times = Index(true);
        if (times.Length == 0) throw new InvalidDataException("コマの順序を特定できません。");
        return new(file, w, h, fps, audio, times, unit, start);
    }

    // Seek before the target, then trim in the original integer time base. No seconds * fps rounding.
    public Pipe Video(int n, CancellationToken token, string filter, params string[] output)
    {
        double offset = Math.Max(0, Pts[n] * Unit - Origin - 0.08);
        List<string> args = ["-nostdin", "-threads", "4", "-copyts"];
        if (offset > 0) args.AddRange(["-ss", offset.ToString("F6", CultureInfo.InvariantCulture), "-noaccurate_seek"]);
        args.AddRange(["-i", Path, "-map", "0:V:0", "-an", "-sn", "-dn", "-filter_threads", "2",
            "-vf", $"trim=start_pts={Pts[n]}" + (filter.Length > 0 ? "," + filter : ""),
            "-fps_mode", "passthrough", "-threads", "1"]);
        args.AddRange(output);
        args.Add("pipe:1");
        return new Pipe("ffmpeg", token, args.ToArray());
    }

    public byte[] Png(int n, CancellationToken token)
    {
        using var png = Video(n, token, "", "-frames:v", "1", "-c:v", "png", "-compression_level", "3", "-f", "image2pipe");
        using var bytes = new MemoryStream();
        png.Output.CopyTo(bytes);
        png.Check();
        if (bytes.Length < 32) throw new InvalidDataException("指定したコマを取得できません。");
        return bytes.ToArray();
    }

    public string Save(int n, string directory, CancellationToken token)
    {
        var data = Png(n, token);
        Directory.CreateDirectory(directory);
        string stem = System.IO.Path.GetFileNameWithoutExtension(Path) + $"_f{n:D6}";
        for (int i = 1; ; ++i)
        {
            token.ThrowIfCancellationRequested();
            string file = System.IO.Path.Combine(directory, stem + (i == 1 ? "" : $"_{i}") + ".png");
            FileStream output;
            try { output = new(file, FileMode.CreateNew, FileAccess.Write); }
            catch (IOException) when (File.Exists(file)) { continue; }
            try { using (output) output.Write(data); }
            catch { File.Delete(file); throw; }
            return file;
        }
    }
}
