using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;
using System.Reflection;

[assembly: AssemblyTitle("StickFlow")]
[assembly: AssemblyProduct("StickFlow")]
[assembly: AssemblyDescription("Crea stickers fijos o animados, con sonido o sin el.")]
[assembly: AssemblyVersion("__STICKFLOW_VERSION__")]
[assembly: AssemblyFileVersion("__STICKFLOW_VERSION__")]

internal static class StickFlow
{
    [STAThread]
    private static int Main(string[] args)
    {
        try
        {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            string script = Path.Combine(root, "iniciar_editor.ps1");
            if (!File.Exists(script)) throw new Exception("Extrae la carpeta completa de StickFlow antes de abrir la aplicacion.");
            string arguments = "-NoProfile -ExecutionPolicy Bypass -File \"" + script + "\" -Quiet";
            foreach (string file in args) arguments += " \"" + file.Replace("\"", "") + "\"";
            var start = new ProcessStartInfo("powershell.exe", arguments);
            start.WorkingDirectory = root;
            start.UseShellExecute = false;
            start.CreateNoWindow = true;
            start.RedirectStandardOutput = true;
            start.RedirectStandardError = true;
            using (var process = Process.Start(start))
            {
                string output = process.StandardOutput.ReadToEnd();
                string error = process.StandardError.ReadToEnd();
                process.WaitForExit();
                if (process.ExitCode != 0) throw new Exception(output + "\n" + error);
            }
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "No se pudo abrir StickFlow", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
