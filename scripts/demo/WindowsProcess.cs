// Built into a temporary directory with the Windows .NET Framework compiler.
// Keep the original process handle open from identity verification through stop.
using System;
using System.Diagnostics;
using System.Globalization;
using System.Management;
using System.Text;
using System.Web.Script.Serialization;

static class WindowsProcess
{
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    static object Inspect(int pid, string expected)
    {
        Process process;
        try { process = Process.GetProcessById(pid); }
        catch (ArgumentException) { return null; }

        using (process)
        {
            if (process.HasExited) return null;
            var handle = process.Handle;
            var startedAt = process.StartTime.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture);
            using (var item = new ManagementObject("Win32_Process.Handle='" + pid + "'"))
            {
                try { item.Get(); }
                catch (ManagementException error)
                {
                    if (error.ErrorCode == ManagementStatus.NotFound) return null;
                    throw;
                }
                if (process.HasExited) return null;
                var executable = (string)item["ExecutablePath"];
                var commandLine = (string)item["CommandLine"];
                var identity = new { pid, startedAt, executable, commandLine };
                if (expected == null) return identity;

                var previous = Json.Deserialize<Identity>(Encoding.UTF8.GetString(Convert.FromBase64String(expected)));
                if (previous.pid != pid || previous.startedAt != startedAt ||
                    previous.executable != executable || previous.commandLine != commandLine ||
                    String.IsNullOrEmpty(executable) || String.IsNullOrEmpty(commandLine))
                    return "foreign";
                process.Kill();
                if (!process.WaitForExit(5000)) throw new TimeoutException();
                return "stopped";
            }
        }
    }

    public class Identity
    {
        public int pid { get; set; }
        public string startedAt { get; set; }
        public string executable { get; set; }
        public string commandLine { get; set; }
    }

    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        int pid;
        if (args.Length < 1 || args.Length > 2 || !Int32.TryParse(args[0], out pid) || pid <= 0)
            return 2;
        var result = Inspect(pid, args.Length == 2 ? args[1] : null);
        Console.Write(Json.Serialize(result));
        return 0;
    }
}
