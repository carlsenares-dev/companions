// Ordinary windows for the live test on Windows (tests/live/windows.mjs compiles and starts it): it
// reads one JSON command a line and answers each with one JSON line. Coordinates are physical
// pixels, as in the app; a window's frame is the visible one, without its invisible resize
// borders. Its windows are plain ones filled with one color, so a screenshot can tell them. It also moves
// the real pointer and presses its button, counts the presses its windows get, and notes how late one of them comes to
// its turn. One can have a text that is scrolled. And it reads the system's own window for saving a file above the app's,
// writes into it and presses its buttons.
// (C# 5: what the compiler that comes with Windows knows.)
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Text;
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

    // ---------- the system's window for saving ----------
    // It is a dialog in the app's own process, with a field and buttons of the usual kinds in it, whatever is drawn around
    // them. So it is read with the messages they all know, and cancelled and answered with them, wherever the keyboard is.
    // (None of these waits for a program that hangs.) A place is typed with the real keyboard, and confirmed with Enter.
    delegate bool Each(IntPtr h, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumWindows(Each each, IntPtr more);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr parent, Each each, IntPtr more);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h, int id);
    [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
    [DllImport("user32.dll", SetLastError = true)] static extern bool PostMessage(IntPtr h, uint message, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder name, int most);
    [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint message, IntPtr w, IntPtr l, uint how, uint ms, out IntPtr result);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr h, uint message, IntPtr w, StringBuilder text, uint how, uint ms, out IntPtr result);
    [StructLayout(LayoutKind.Sequential)] struct GUITHREADINFO { public int Size, Flags; public IntPtr Active, Focus, Capture, MenuOwner, MoveSize, Caret; public RECT CaretPlace; }
    [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref GUITHREADINFO info);
    [StructLayout(LayoutKind.Sequential)] struct MOUSEINPUT { public int X, Y; public uint Data, Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Sequential)] struct KEYBDINPUT { public ushort Key, Scan; public uint Flags, Time; public UIntPtr Extra; }
    [StructLayout(LayoutKind.Explicit)] struct EITHER { [FieldOffset(0)] public MOUSEINPUT Mouse; [FieldOffset(0)] public KEYBDINPUT Keyboard; }
    [StructLayout(LayoutKind.Sequential)] struct INPUT { public uint Type; public EITHER Of; }
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, INPUT[] inputs, int size);
    const uint SMTO_ABORTIFHUNG = 0x0002;
    const int IDOK = 1, IDCANCEL = 2, IDYES = 6, IDNO = 7;

    static string ClassOf(IntPtr h) {
        var name = new StringBuilder(256);
        GetClassName(h, name, name.Capacity);
        return name.ToString();
    }
    static string TextOf(IntPtr h) {
        const uint WM_GETTEXT = 0x000D;
        var text = new StringBuilder(2048);
        IntPtr length;
        return SendMessageTimeout(h, WM_GETTEXT, new IntPtr(text.Capacity), text, SMTO_ABORTIFHUNG, 1000, out length) == IntPtr.Zero ? "" : text.ToString();
    }
    // What can be seen in a window, down to the last control.
    static List<IntPtr> Inside(IntPtr window) {
        var found = new List<IntPtr>();
        EnumChildWindows(window, (h, more) => { if (IsWindowVisible(h)) found.Add(h); return true; }, IntPtr.Zero);
        return found;
    }
    // The dialogs of a process that are on the screen, the one in front first.
    static List<IntPtr> Dialogs(uint process) {
        var found = new List<IntPtr>();
        EnumWindows((h, more) => {
            uint whose;
            GetWindowThreadProcessId(h, out whose);
            if (whose == process && IsWindowVisible(h) && ClassOf(h) == "#32770") found.Add(h);
            return true;
        }, IntPtr.Zero);
        return found;
    }
    // The field for the file's name, by the numbers it has in the windows for saving and for opening. Zero in any other dialog.
    static IntPtr NameField(IntPtr dialog) {
        return Inside(dialog).Find(h => ClassOf(h) == "Edit" && (GetDlgCtrlID(h) == 1001 || GetDlgCtrlID(h) == 1148));
    }
    static List<string> Buttons(IntPtr dialog) {
        return Inside(dialog).FindAll(h => ClassOf(h) == "Button").ConvertAll(h => TextOf(h).Replace("&", "")).FindAll(text => text != "");
    }
    // The folder it shows, as its address bar says it ("Address: C:\Users"). Empty when it says none.
    static string FolderOf(IntPtr dialog) {
        IntPtr bar = Inside(dialog).Find(h => ClassOf(h) == "ToolbarWindow32" && ClassOf(GetParent(h)) == "Breadcrumb Parent");
        string text = bar == IntPtr.Zero ? "" : TextOf(bar);
        return text.Substring(text.IndexOf(": ") < 0 ? 0 : text.IndexOf(": ") + 2);
    }
    // In words, what there was to see: every field, and whatever else has a text.
    static string Saw(uint process) {
        return string.Join("; ", Dialogs(process).ConvertAll(d => "\"" + TextOf(d) + "\" with " + string.Join(", ", Inside(d).FindAll(h => ClassOf(h) == "Edit" || TextOf(h) != "").ConvertAll(h => ClassOf(h) + " " + GetDlgCtrlID(h) + " \"" + TextOf(h) + "\""))));
    }

    // Null when that dialog belongs to the window `own` and is in front of it, else what is wrong.
    static string WhyNotAbove(IntPtr dialog, IntPtr own) {
        const uint GW_HWNDNEXT = 2, GW_OWNER = 4;
        if (GetWindow(dialog, GW_OWNER) != own) return "it does not belong to the settings window";
        for (IntPtr h = GetTopWindow(IntPtr.Zero); h != IntPtr.Zero; h = GetWindow(h, GW_HWNDNEXT)) {
            if (h == dialog) return null;
            if (h == own) return "the settings window is in front of it";
        }
        return "it is not on the screen";
    }

    // The windows for saving of a process, and what Windows asks in front of them. (A question whether a file may be replaced
    // has a title of its own. Whatever Windows says no to has the title of the window for saving.)
    static Dictionary<string, object> Savers(uint process, IntPtr own) {
        var all = Dialogs(process);
        var savers = all.FindAll(d => NameField(d) != IntPtr.Zero);
        IntPtr question = all.Find(d => !savers.Contains(d));
        var open = savers.ConvertAll(d => {
            string behind = WhyNotAbove(d, own);
            var told = new Dictionary<string, object> { { "name", TextOf(NameField(d)) }, { "at", FolderOf(d) }, { "above", behind == null }, { "how", behind ?? "it belongs to the settings window, in front of it" } };
            if (question != IntPtr.Zero) {
                string title = TextOf(question);
                var buttons = Buttons(question);
                var words = Inside(question).FindAll(h => ClassOf(h) == "Static").ConvertAll(h => TextOf(h)).FindAll(text => text != "");
                told["asks"] = new Dictionary<string, object> { { "text", (title + " " + string.Join(" ", words)).Trim() }, { "buttons", buttons }, { "replaces", title != TextOf(d) } };
            }
            return told;
        });
        return new Dictionary<string, object> { { "open", open }, { "saw", Saw(process) } };
    }

    static Dictionary<string, object> Why(string why) {
        var answer = new Dictionary<string, object>();
        if (why != null) answer["why"] = why;
        return answer;
    }

    // Where what is typed goes now.
    static IntPtr Keyboard() {
        var info = new GUITHREADINFO { Size = Marshal.SizeOf(typeof(GUITHREADINFO)) };
        return GetGUIThreadInfo(0, ref info) ? info.Focus : IntPtr.Zero;
    }
    // One key down and up: `key`, or with 0 the one that writes this letter, whatever the keyboard has on it.
    static bool Key(ushort key, char letter) {
        const uint KEYBOARD = 1, UP = 0x0002, UNICODE = 0x0004;
        var down = new INPUT { Type = KEYBOARD };
        down.Of.Keyboard = new KEYBDINPUT { Key = key, Scan = letter, Flags = key == 0 ? UNICODE : 0 };
        var up = down;
        up.Of.Keyboard.Flags |= UP;
        return SendInput(2, new[] { down, up }, Marshal.SizeOf(typeof(INPUT))) == 2;
    }
    static bool Comes(int ms, Func<bool> ok) {
        for (var since = Stopwatch.StartNew(); ; Thread.Sleep(50)) {
            if (ok()) return true;
            if (since.ElapsedMilliseconds > ms) return false;
        }
    }

    // Types the whole path into the field for the name, in place of what is there, as a person does it. (Put there by a
    // message alone, the field shows it, and the file did not go there.) Null, or why not.
    static string Fill(uint process, string place) {
        const uint EM_SETSEL = 0x00B1;
        IntPtr dialog = Dialogs(process).Find(d => NameField(d) != IntPtr.Zero), result;
        if (dialog == IntPtr.Zero) return "there is no window with a field for the name: " + Saw(process);
        IntPtr field = NameField(dialog);
        // (It has the keyboard when it opens. Else a click brings it there.)
        if (!Comes(1000, () => Keyboard() == field)) {
            RECT r;
            GetWindowRect(field, out r);
            Cursor.Position = new Point((r.Left + r.Right) / 2, (r.Top + r.Bottom) / 2);
            mouse_event(0x0002u, 0, 0, 0, UIntPtr.Zero);
            mouse_event(0x0004u, 0, 0, 0, UIntPtr.Zero);
            if (!Comes(2000, () => Keyboard() == field)) return "the keyboard does not come to its field for the name, but is at \"" + ClassOf(Keyboard()) + "\"";
        }
        if (SendMessageTimeout(field, EM_SETSEL, IntPtr.Zero, new IntPtr(-1), SMTO_ABORTIFHUNG, 2000, out result) == IntPtr.Zero) return "its field for the name does not answer";
        foreach (char letter in place) {
            if (!Key(0, letter)) return "Windows does not let this program type (error " + Marshal.GetLastWin32Error() + ")";
            Thread.Sleep(2);
        }
        Comes(3000, () => TextOf(field) == place);
        Thread.Sleep(300);   // (whether it stays: a window that is still busy with its own start may write there, too)
        string has = TextOf(field);
        return has == place ? null : "its field for the name has \"" + has + "\" in it, not \"" + place + "\"";
    }

    // Confirms the place that is typed, cancels, or answers what Windows asks. Null, or why not.
    static string Press(uint process, string what) {
        const uint WM_COMMAND = 0x0111, TDM_CLICK_BUTTON = 0x0466;
        const ushort ENTER = 0x0D;
        var all = Dialogs(process);
        bool answers = what == "yes" || what == "no";
        IntPtr dialog = all.Find(d => (NameField(d) == IntPtr.Zero) == answers);
        if (dialog == IntPtr.Zero) return (answers ? "Windows asks nothing: " : "there is no window for saving: ") + Saw(process);
        if (what == "save") {
            if (Keyboard() != NameField(dialog)) return "the keyboard is not in its field for the name any more, but at \"" + ClassOf(Keyboard()) + "\"";
            return Key(ENTER, '\0') ? null : "Windows does not let this program type (error " + Marshal.GetLastWin32Error() + ")";
        }
        // (What Windows says no to has an OK alone, and the title of the window for saving. A question gets its No, also while
        // not all of its buttons are there yet.)
        bool tells = Buttons(dialog).Count == 1 && TextOf(dialog) == TextOf(all.Find(d => NameField(d) != IntPtr.Zero));
        int id = what == "cancel" ? IDCANCEL : what == "yes" ? IDYES : tells ? IDOK : IDNO;
        IntPtr button = GetDlgItem(dialog, id);
        if (button == IntPtr.Zero && !answers) return "it has no button for \"" + what + "\": " + Saw(process);
        if (button != IntPtr.Zero && !IsWindowEnabled(button)) return "\"" + TextOf(button).Replace("&", "") + "\" is switched off there";
        // (Newer questions have no such buttons, but take the number of one.)
        bool sent = button != IntPtr.Zero ? PostMessage(dialog, WM_COMMAND, new IntPtr(id), button) : PostMessage(dialog, TDM_CLICK_BUTTON, new IntPtr(id), IntPtr.Zero);
        return sent ? null : "\"" + what + "\" could not be pressed (error " + Marshal.GetLastWin32Error() + ")";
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
            case "savers":
                return Savers((uint)Int(c, "app"), new IntPtr(Convert.ToInt64(c["own"])));
            case "fill":
                return Why(Fill((uint)Int(c, "app"), (string)c["folder"] + "\\" + (string)c["name"]));
            case "press":
                return Why(Press((uint)Int(c, "app"), (string)c["button"]));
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
