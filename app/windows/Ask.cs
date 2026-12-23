// The window that asks for one text: an invite, or where the page of the console is.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

sealed class Ask : Form {
    readonly Label status = Line(false), label = Line(true), about = Line(false);
    readonly Wrong wrong = new Wrong { UseMnemonic = false, Visible = false };
    readonly TextBox box = new TextBox { MaxLength = 4000 };
    readonly Button yes = new Button(), no = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel };
    readonly Func<string, CancellationToken, Task<string>> act;
    readonly CancellationTokenSource cancel = new CancellationTokenSource();
    readonly int lines;
    int dpi = 96;

    /// <summary>"act" gets the text and answers what is wrong with it, or null to close the window.</summary>
    public Ask(string title, string question, string explanation, string button, int lines, Func<string, CancellationToken, Task<string>> act) {
        this.act = act;
        this.lines = lines;
        Text = title;
        label.Text = question;
        about.Text = explanation;
        yes.Text = button;
        box.Multiline = lines > 1;
        if (lines > 1) box.ScrollBars = ScrollBars.Vertical;
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = MinimizeBox = false;
        StartPosition = FormStartPosition.Manual;
        AutoScaleMode = AutoScaleMode.None;
        // The label comes right before the field, which is how a screen reader finds the name of it.
        Controls.AddRange(new Control[] { status, label, box, wrong, about, yes, no });
        for (int i = 0; i < Controls.Count; i++) Controls[i].TabIndex = i;
        AcceptButton = yes;
        CancelButton = no;
        yes.Click += async (s, e) => await Try();
        no.Click += (s, e) => Close();
        FormClosed += (s, e) => cancel.Cancel();
    }

    static Label Line(bool mnemonic) { return new Label { UseMnemonic = mnemonic }; }

    public string Value { get { return box.Text; } set { box.Text = value; } }

    /// <summary>How Vein is now, above the question. Empty for nothing.</summary>
    public string Status { set { if (status.Text != value) { status.Text = value; if (IsHandleCreated) Arrange(); } } }

    /// <summary>To the front, with the text selected so that typing replaces it.</summary>
    public void Raise() {
        Show();
        Activate();
        Win32.SetForegroundWindow(Handle);
        box.Focus();
        box.SelectAll();
    }

    async Task Try() {
        if (!yes.Enabled) return;
        Tell("");
        yes.Enabled = false;
        box.ReadOnly = true;
        UseWaitCursor = true;
        var why = await act(box.Text, cancel.Token);
        if (IsDisposed) return;
        if (why == null) { Close(); return; }
        UseWaitCursor = false;
        box.ReadOnly = false;
        yes.Enabled = true;
        Tell(why);
        box.Focus();
    }

    void Tell(string why) {
        wrong.Text = why;
        wrong.Visible = why.Length > 0;
        // Read with the field when the focus comes back to it, for screen readers that miss the alert.
        box.AccessibleDescription = why;
        Arrange();
        if (why.Length > 0) wrong.Alert();
    }

    protected override void OnHandleCreated(EventArgs e) {
        base.OnHandleCreated(e);
        dpi = Win32.DpiOf(Handle);
        Arrange();
    }

    /// <summary>In the middle of the screen with the mouse. Windows Forms would do that before the window has its size.</summary>
    protected override void OnLoad(EventArgs e) {
        base.OnLoad(e);
        var screen = Screen.FromPoint(Cursor.Position).WorkingArea;
        // Moving it to a screen with other pixels changes its size, so it goes there first.
        Location = screen.Location;
        Location = new Point(screen.Left + Math.Max(0, screen.Width - Width) / 2, screen.Top + Math.Max(0, screen.Height - Height) / 2);
    }

    protected override void WndProc(ref Message m) {
        base.WndProc(ref m);
        if (m.Msg != Win32.WM_DPICHANGED) return;
        // It came to a screen with other pixels. Windows says where it should be there.
        dpi = (int)m.WParam & 0xffff;
        var to = (Win32.Rect)System.Runtime.InteropServices.Marshal.PtrToStructure(m.LParam, typeof(Win32.Rect));
        Location = new Point(to.Left, to.Top);
        Arrange();
    }

    /// <summary>Puts everything below each other. By hand, so that it is right for the pixels of this screen and the length of the texts.</summary>
    void Arrange() {
        Func<int, int> px = n => n * dpi / 96;
        SuspendLayout();
        var normal = SystemFonts.MessageBoxFont;
        Font = new Font(normal.FontFamily, normal.SizeInPoints * dpi / 72, normal.Style, GraphicsUnit.Pixel);
        wrong.ForeColor = SystemInformation.HighContrast || BackColor.GetBrightness() < .5 ? SystemColors.ControlText : Color.FromArgb(0xb0, 0x10, 0x28);
        int edge = px(14), wide = px(430), y = edge, row = Font.Height;
        Action<Control, int> put = (c, gap) => {
            if (c.Text.Length == 0) return;
            var size = TextRenderer.MeasureText(c.Text, Font, new Size(wide, int.MaxValue), TextFormatFlags.WordBreak | (c == label ? 0 : TextFormatFlags.NoPrefix));
            // A label keeps a little room before its text. This brings the text to the edge of the field.
            c.SetBounds(edge - px(3), y, wide + px(6), size.Height + px(2));
            y += size.Height + px(2) + gap;
        };
        status.Visible = status.Text.Length > 0;
        put(status, px(12));
        put(label, px(3));
        box.SetBounds(edge, y, wide, lines > 1 ? lines * row + px(8) : row + px(8));
        y += box.Height + px(6);
        put(wrong, px(6));
        put(about, px(14));
        int bw = px(88), bh = row + px(12);
        no.SetBounds(edge + wide - bw, y, bw, bh);
        yes.SetBounds(edge + wide - 2 * bw - px(8), y, bw, bh);
        ClientSize = new Size(wide + 2 * edge, y + bh + edge);
        ResumeLayout();
        if (!Visible) return;
        // A reason makes it taller. The buttons have to stay on the screen.
        var screen = Screen.FromControl(this).WorkingArea;
        if (Bottom > screen.Bottom) Top = Math.Max(screen.Top, screen.Bottom - Height);
    }

    /// <summary>A label that tells screen readers when it has something new.</summary>
    sealed class Wrong : Label {
        public Wrong() { AccessibleRole = AccessibleRole.Alert; }
        public void Alert() { AccessibilityNotifyClients(AccessibleEvents.SystemAlert, -1); }
    }
}
