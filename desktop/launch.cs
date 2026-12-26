using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
class Launcher {
    [STAThread]
    static void Main() {
        string page = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "site", "index.html");
        if (!File.Exists(page)) {
            MessageBox.Show("Не найдена папка site. Распакуйте архив целиком.", "Рецепты");
            return;
        }
        try { Process.Start(new ProcessStartInfo(new Uri(page).AbsoluteUri) { UseShellExecute = true }); }
        catch (Exception e) { MessageBox.Show(e.Message, "Рецепты"); }
    }
}
