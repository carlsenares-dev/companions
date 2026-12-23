// Ordinary windows for the live test on Windows (tests/live/windows.mjs compiles and starts it): it
// reads one JSON command a line and answers each with one JSON line. Coordinates are physical
// pixels, as in the app; a window's frame is the visible one, without its invisible resize
// borders. Its windows are plain ones filled with one color, so a screenshot can tell them. It also moves
// the real pointer and presses its button, counts the presses its windows get, and notes how late one of them comes to
// its turn. One can have a text that is scrolled.
// (C# 5: what the compiler that comes with Windows knows.)
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

// (The Alt key that lets it come to the front would open its menu, and Windows would wait in there
// for the next key before anything else here went on.)
class PlainWindow : Form {
    const int WM_SYSCOMMAND = 0x0112, SC_KEYMENU = 0xF100, WM_LBUTTONDOWN = 0x0201, WM_LBUTTONUP = 0x0202, WM_LBUTTONDBLCLK = 0x0203;
    public int Downs, Ups;   // of the left button (the second one of a double click is a message of its own)
    protected override void WndProc(ref Message m) {
        if (m.Msg == WM_LBUTTONDOWN || m.Msg == WM_LBUTTONDBLCLK) Downs++;
        if (m.Msg == WM_LBUTTONUP) Ups++;
        if (m.Msg == WM_SYSCOMMAND && (m.WParam.ToInt64() & 0xFFF0) == SC_KEYMENU) return;
        base.WndProc(ref m);
    }
}

// How late a window is that wants to be drawn anew every 33 ms, as one of somebody at the computer is: for each time
// how many ms after it was due its turn came, and how many until its picture was on the screen. A thread of its own
// says when it is due, as a window's own timers here only know 16 ms steps.
class Watch {
    const double EveryMs = 33;
    [DllImport("winmm.dll")] static extern uint timeBeginPeriod(uint ms);
    [DllImport("winmm.dll")] static extern uint timeEndPeriod(uint ms);
    [DllImport("dwmapi.dll")] static extern int DwmFlush();
    readonly Form window;
    readonly long began = Stopwatch.GetTimestamp();
    readonly List<double[]> late = new List<double[]>();
    volatile bool over;

    public Watch(Form f) {
        window = f;
        var thread = new Thread(Run);
        thread.IsBackground = true;
        thread.Start();
    }

    void Run() {
        long every = (long)(EveryMs * Stopwatch.Frequency / 1000), due = began + every;
        timeBeginPeriod(1);   // sleeps to the millisecond, for this program alone
        try {
            while (!over) {
                long left = due - Stopwatch.GetTimestamp();
                if (left > 0) { Thread.Sleep((int)(left * 1000 / Stopwatch.Frequency)); continue; }
                long now = 0;
                window.Invoke(new Action(() => { now = Stopwatch.GetTimestamp(); window.Refresh(); }));
                DwmFlush();
                long drawn = Stopwatch.GetTimestamp();
                lock (late) { late.Add(new[] { Ms(now - due), Ms(drawn - due) }); }
                // (Turns that were missed altogether are this one's lateness, and don't come later.)
                do { due += every; } while (due <= now);
            }
        } catch (InvalidOperationException) { }   // the window is closed
        finally { timeEndPeriod(1); }
    }

    static double Ms(long ticks) { return Math.Round(ticks * 1000.0 / Stopwatch.Frequency, 1); }

    public Dictionary<string, object> End() {
        over = true;
        lock (late) return new Dictionary<string, object> { { "from", began }, { "to", Stopwatch.GetTimestamp() }, { "late", late.ToArray() } };
    }
}

public static class LiveWindows {
    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] static extern void mouse_event(uint flags, int x, int y, uint data, UIntPtr extra);
    [DllImport("user32.dll")] static extern IntPtr GetTopWindow(IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint which);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h, int what);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint process);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out int value, int size);
    [DllImport("kernel32.dll")] static extern IntPtr GetCurrentThread();
    [DllImport("kernel32.dll")] static extern bool QueryThreadCycleTime(IntPtr thread, out ulong cycles);
    [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int what, out RECT r, int size);
    [StructLayout(LayoutKind.Sequential)] struct LASTINPUTINFO { public uint Size, Time; }
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LASTINPUTINFO info);
    [DllImport("user32.dll")] static extern bool SystemParametersInfo(uint what, uint more, out int value, uint keep);
    [DllImport("user32.dll", SetLastError = true)] static extern bool SystemParametersInfo(uint what, uint more, IntPtr value, uint keep);

    static readonly Dictionary<long, PlainWindow> open = new Dictionary<long, PlainWindow>();
    static readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
    static Watch watch;

    static RECT Visible(IntPtr h) {
        RECT r;
        if (DwmGetWindowAttribute(h, 9, out r, Marshal.SizeOf(typeof(RECT))) != 0) GetWindowRect(h, out r);   // DWMWA_EXTENDED_FRAME_BOUNDS
        return r;
    }
    static RECT Visible(Form f) { return Visible(f.Handle); }

    // Which other window is in front of that one at a point, for the mouse, or null: one that lets clicks through or that
    // nobody sees is none. (`apart`: the app's process, whose windows are passed over.)
    static string Over(Form f, int x, int y, uint apart) {
        const uint GW_HWNDNEXT = 2;
        const int GWL_EXSTYLE = -20, WS_EX_TRANSPARENT = 0x20, DWMWA_CLOAKED = 14;
        for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, GW_HWNDNEXT)) {
            uint process;
            int cloaked;
            GetWindowThreadProcessId(h, out process);
            if (process == apart || !IsWindowVisible(h) || IsIconic(h) || (GetWindowLong(h, GWL_EXSTYLE) & WS_EX_TRANSPARENT) != 0) continue;
            if (DwmGetWindowAttribute(h, DWMWA_CLOAKED, out cloaked, sizeof(int)) == 0 && cloaked != 0) continue;
            RECT r = Visible(h);
            if (x < r.Left || x >= r.Right || y < r.Top || y >= r.Bottom) continue;
            if (h == f.Handle) return null;
            try { return "a window of " + Process.GetProcessById((int)process).ProcessName; } catch (Exception) { return "a window of process " + process; }
        }
        return "nothing of it is there";
    }

    static Dictionary<string, object> Box(int x, int y, int width, int height) {
        return new Dictionary<string, object> { { "x", x }, { "y", y }, { "width", width }, { "height", height } };
    }

    static Dictionary<string, object> Told(Form f) {
        RECT r = Visible(f);
        return new Dictionary<string, object> { { "id", f.Handle.ToInt64() }, { "frame", Box(r.Left, r.Top, r.Right - r.Left, r.Bottom - r.Top) } };
    }

    // Whether it is full screen as Windows sees it: over all of the screen, and in front with the focus.
    static Dictionary<string, object> ToldFull(Form f) {
        RECT r = Visible(f);
        Rectangle s = Screen.PrimaryScreen.Bounds;
        bool covers = r.Left <= s.Left && r.Top <= s.Top && r.Right >= s.Right && r.Bottom >= s.Bottom;
        bool front = GetForegroundWindow() == f.Handle;
        var answer = Told(f);
        answer["full"] = covers && front;
        if (!covers) answer["why"] = "it does not cover the screen";
        else if (!front) answer["why"] = "Windows did not bring it to the front";
        return answer;
    }

    // The system's own clock, as the app's log has it with each line (`qpc`).
    static Dictionary<string, object> Now() { return new Dictionary<string, object> { { "clock", Stopwatch.GetTimestamp() } }; }

    // How fast the processor counts: a hundred times 10 ms of work, each as [ms, cycles of this thread].
    static Dictionary<string, object> Rate() {
        IntPtr self = GetCurrentThread();
        ThreadPriority usual = Thread.CurrentThread.Priority;
        var pieces = new List<double[]>();
        long piece = Stopwatch.Frequency / 100;
        Thread.CurrentThread.Priority = ThreadPriority.Highest;
        try {
            for (int i = 0; i < 100; i++) {
                // (The time is read first and last, so whoever gets in between only makes a piece longer.)
                ulong first, last;
                long from = Stopwatch.GetTimestamp();
                if (!QueryThreadCycleTime(self, out first)) break;
                while (Stopwatch.GetTimestamp() - from < piece) { }
                if (!QueryThreadCycleTime(self, out last)) break;
                pieces.Add(new[] { (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency, (double)(last - first) });
            }
        } finally { Thread.CurrentThread.Priority = usual; }
        object registry = Microsoft.Win32.Registry.GetValue(@"HKEY_LOCAL_MACHINE\HARDWARE\DESCRIPTION\System\CentralProcessor\0", "~MHz", null);
        return new Dictionary<string, object> { { "pieces", pieces.ToArray() }, { "registry", registry } };
    }

    // How many ms ago the last input was, asked as the app does it (src-tauri/src/system/windows.rs, idle_ms).
    static double Idle() {
        var last = new LASTINPUTINFO { Size = (uint)Marshal.SizeOf(typeof(LASTINPUTINFO)) };
        return GetLastInputInfo(ref last) ? unchecked((uint)Environment.TickCount - last.Time) : 0;
    }

    // Whether Windows shows animations. Where it doesn't, a web page is told that less motion is wanted.
    static bool Animations() {
        const uint SPI_GETCLIENTAREAANIMATION = 0x1042;
        int on;
        return !SystemParametersInfo(SPI_GETCLIENTAREAANIMATION, 0, out on, 0) || on != 0;
    }

    static int Int(Dictionary<string, object> c, string key) { return Convert.ToInt32(c[key]); }

    // Puts its visible frame there: what the borders add is measured once it's shown.
    static void Place(Form f, Dictionary<string, object> c) {
        f.WindowState = FormWindowState.Normal;
        f.Bounds = new Rectangle(Int(c, "x"), Int(c, "y"), Int(c, "width"), Int(c, "height"));
        Application.DoEvents();
        RECT seen = Visible(f), all;
        GetWindowRect(f.Handle, out all);
        f.Bounds = Rectangle.FromLTRB(Int(c, "x") - (seen.Left - all.Left), Int(c, "y") - (seen.Top - all.Top),
            Int(c, "x") + Int(c, "width") + (all.Right - seen.Right), Int(c, "y") + Int(c, "height") + (all.Bottom - seen.Bottom));
        Application.DoEvents();
    }

    // In front with the keyboard focus: Windows only lets a program that has just had a key do that.
    static void Front(Form f) {
        keybd_event(0x12, 0, 0, UIntPtr.Zero);   // Alt down and up
        keybd_event(0x12, 0, 2, UIntPtr.Zero);
        f.BringToFront();
        SetForegroundWindow(f.Handle);
        Application.DoEvents();
    }

    static Dictionary<string, object> Handle(Dictionary<string, object> c) {
        PlainWindow f = null;
        if (c.ContainsKey("id")) open.TryGetValue(Convert.ToInt64(c["id"]), out f);
        switch ((string)c["do"]) {
            case "screen": {
                Rectangle b = Screen.PrimaryScreen.Bounds, w = Screen.PrimaryScreen.WorkingArea;
                return new Dictionary<string, object> { { "width", b.Width }, { "height", b.Height }, { "scale", 1 }, { "work", Box(w.X, w.Y, w.Width, w.Height) } };
            }
            case "open": {
                f = new PlainWindow { Text = "Live test", StartPosition = FormStartPosition.Manual, BackColor = Color.FromArgb(0x2E, 0x9E, 0x5B), MinimumSize = new Size(1, 1) };
                f.Show();
                Place(f, c);
                Front(f);
                open[f.Handle.ToInt64()] = f;
                return Told(f);
            }
            case "hasKeyboard":
                if (f == null) break;
                return new Dictionary<string, object> { { "keyboard", GetForegroundWindow() == f.Handle } };
            // As the mouse itself does it: Windows decides which window gets it.
            case "point":
                Cursor.Position = new Point(Int(c, "x"), Int(c, "y"));
                return new Dictionary<string, object>();
            case "button":
                mouse_event((bool)c["down"] ? 0x0002u : 0x0004u, 0, 0, 0, UIntPtr.Zero);
                return new Dictionary<string, object>();
            case "pointer":   // where it is, whoever moved it
                return new Dictionary<string, object> { { "x", Cursor.Position.X }, { "y", Cursor.Position.Y } };
            case "clicks":
                if (f == null) break;
                return new Dictionary<string, object> { { "down", f.Downs }, { "up", f.Ups } };
            case "over":
                if (f == null) break;
                return new Dictionary<string, object> { { "over", Over(f, Int(c, "x"), Int(c, "y"), (uint)Int(c, "apart")) } };
            case "place":
                if (f == null) break;
                Place(f, c);
                return Told(f);
            case "drag": {   // as by its title bar: there, at the size it has
                if (f == null) break;
                RECT seen = Visible(f);
                f.Location = new Point(f.Left + Int(c, "x") - seen.Left, f.Top + Int(c, "y") - seen.Top);
                return Now();
            }
            // A text fills the window, one that could be typed in as in any editor; but nobody is in it.
            case "write": {
                if (f == null) break;
                var text = new TextBox { Multiline = true, WordWrap = false, ScrollBars = ScrollBars.Vertical, Dock = DockStyle.Fill, TabStop = false, Font = new Font("Consolas", 10) };
                text.Lines = (string[])((ArrayList)c["lines"]).ToArray(typeof(string));
                f.Controls.Add(text);
                f.ActiveControl = null;
                return new Dictionary<string, object>();
            }
            // That line of it (from 0) comes to the top, as far as the text goes. As a program does it: neither the pointer
            // nor the keyboard has a part in it.
            case "scroll": {
                var text = f == null || f.Controls.Count == 0 ? null : f.Controls[0] as TextBox;
                if (text == null) return new Dictionary<string, object> { { "error", "no text in that window" } };
                const uint EM_GETFIRSTVISIBLELINE = 0x00CE, EM_LINESCROLL = 0x00B6;
                int first = SendMessage(text.Handle, EM_GETFIRSTVISIBLELINE, IntPtr.Zero, IntPtr.Zero).ToInt32();
                SendMessage(text.Handle, EM_LINESCROLL, IntPtr.Zero, new IntPtr(Int(c, "line") - first));
                return new Dictionary<string, object> { { "first", SendMessage(text.Handle, EM_GETFIRSTVISIBLELINE, IntPtr.Zero, IntPtr.Zero).ToInt32() } };
            }
            case "warp":
                SetCursorPos(Int(c, "x"), Int(c, "y"));
                return Now();
            // One step to the side and one back. Answers how long ago the last input was right before and right after it, and
            // whether Windows shows animations.
            case "nudge": {
                double before = Idle();
                mouse_event(0x0001, 1, 0, 0, UIntPtr.Zero);
                mouse_event(0x0001, -1, 0, 0, UIntPtr.Zero);
                Thread.Sleep(100);   // (until it has come through)
                return new Dictionary<string, object> { { "idle", new[] { before, Idle() } }, { "animations", Animations() } };
            }
            // Has Windows show animations, or none, until somebody logs off: with the 0 at the end it isn't kept for later.
            case "animate": {
                const uint SPI_SETCLIENTAREAANIMATION = 0x1043;
                bool on = (bool)c["on"];
                if (!SystemParametersInfo(SPI_SETCLIENTAREAANIMATION, 0, new IntPtr(on ? 1 : 0), 0)) return new Dictionary<string, object> { { "why", "Windows refused it (error " + Marshal.GetLastWin32Error() + ")" } };
                return Animations() == on ? new Dictionary<string, object>() : new Dictionary<string, object> { { "why", "Windows took it and changed nothing" } };
            }
            case "clock":
                return Now();
            case "rate":
                return Rate();
            case "watch":
                if (f == null) break;
                if (watch != null) watch.End();
                watch = new Watch(f);
                return new Dictionary<string, object>();
            case "watched": {
                if (watch == null) return new Dictionary<string, object> { { "error", "nothing is watched" } };
                var told = watch.End();
                watch = null;
                return told;
            }
            case "minimize":
                if (f == null) break;
                f.WindowState = FormWindowState.Minimized;
                Application.DoEvents();
                return new Dictionary<string, object>();
            case "restore":
                if (f == null) break;
                f.WindowState = FormWindowState.Normal;
                Front(f);
                return Told(f);
            case "close":
                if (f == null) break;
                open.Remove(f.Handle.ToInt64());
                f.Close();
                return new Dictionary<string, object>();
            case "fullScreen":   // as players and games do it: no borders, all of the screen; again: back
                if (f == null) break;
                if (f.FormBorderStyle != FormBorderStyle.None) {
                    f.Tag = f.Bounds;
                    f.FormBorderStyle = FormBorderStyle.None;
                    f.Bounds = Screen.PrimaryScreen.Bounds;
                } else {
                    f.FormBorderStyle = FormBorderStyle.Sizable;
                    f.Bounds = (Rectangle)f.Tag;
                }
                Front(f);
                return ToldFull(f);
            case "quit":
                Application.Exit();
                return new Dictionary<string, object>();
            default:
                return new Dictionary<string, object> { { "error", "unknown command" } };
        }
        return new Dictionary<string, object> { { "error", "no such window" } };
    }

    [STAThread] public static void Main() {
        SetProcessDPIAware();
        var host = new Form { ShowInTaskbar = false };   // never shown: commands come to its thread
        var handle = host.Handle;
        var reader = new Thread(() => {
            string line;
            while ((line = Console.In.ReadLine()) != null) {
                var command = json.Deserialize<Dictionary<string, object>>(line);
                host.BeginInvoke(new Action(() => {
                    Dictionary<string, object> answer;
                    try { answer = Handle(command); } catch (Exception e) { answer = new Dictionary<string, object> { { "error", e.Message } }; }
                    answer["n"] = command["n"];
                    Console.Out.WriteLine(json.Serialize(answer));
                    Console.Out.Flush();
                }));
            }
            host.BeginInvoke(new Action(Application.Exit));   // the test is gone, and so are its windows
        });
        reader.IsBackground = true;
        reader.Start();
        Application.Run();
    }
}
