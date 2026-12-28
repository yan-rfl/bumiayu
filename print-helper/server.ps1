Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;

public class RawPrinterHelper {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Ansi)]
    public class DOCINFOA {
        [MarshalAs(UnmanagedType.LPStr)] public string pDocName;
        [MarshalAs(UnmanagedType.LPStr)] public string pOutputFile;
        [MarshalAs(UnmanagedType.LPStr)] public string pDataType;
    }

    [DllImport("winspool.Drv", EntryPoint = "OpenPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool OpenPrinter([MarshalAs(UnmanagedType.LPStr)] string szPrinter, out IntPtr hPrinter, IntPtr pd);

    [DllImport("winspool.Drv", EntryPoint = "ClosePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool ClosePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterA", SetLastError = true, CharSet = CharSet.Ansi, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOA di);

    [DllImport("winspool.Drv", EntryPoint = "EndDocPrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndDocPrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "StartPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool StartPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "EndPagePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool EndPagePrinter(IntPtr hPrinter);

    [DllImport("winspool.Drv", EntryPoint = "WritePrinter", SetLastError = true, ExactSpelling = true, CallingConvention = CallingConvention.StdCall)]
    public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

    public static void SendBytesToPrinter(string szPrinterName, byte[] bytes) {
        IntPtr hPrinter = IntPtr.Zero;
        DOCINFOA di = new DOCINFOA();
        di.pDocName = "BumiAyu Faktur ESC/P";
        di.pDataType = "RAW";

        if (!OpenPrinter(szPrinterName.Normalize(), out hPrinter, IntPtr.Zero)) {
            throw new Exception("Gagal membuka printer: " + szPrinterName + " (Win32 Error: " + Marshal.GetLastWin32Error() + ")");
        }
        try {
            if (!StartDocPrinter(hPrinter, 1, di)) throw new Exception("StartDocPrinter gagal.");
            try {
                if (!StartPagePrinter(hPrinter)) throw new Exception("StartPagePrinter gagal.");
                try {
                    IntPtr pUnmanagedBytes = Marshal.AllocCoTaskMem(bytes.Length);
                    try {
                        Marshal.Copy(bytes, 0, pUnmanagedBytes, bytes.Length);
                        int dwWritten = 0;
                        if (!WritePrinter(hPrinter, pUnmanagedBytes, bytes.Length, out dwWritten)) {
                            throw new Exception("WritePrinter gagal.");
                        }
                    } finally {
                        Marshal.FreeCoTaskMem(pUnmanagedBytes);
                    }
                } finally {
                    EndPagePrinter(hPrinter);
                }
            } finally {
                EndDocPrinter(hPrinter);
            }
        } finally {
            ClosePrinter(hPrinter);
        }
    }
}
"@

Add-Type -AssemblyName System.Drawing

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:9100/")
$listener.Start()

Write-Host "=================================================" -ForegroundColor Green
Write-Host " BumiAyu ESC/P Print Helper berjalan di :9100" -ForegroundColor Green
Write-Host " Printer Default: $((New-Object System.Drawing.Printing.PrinterSettings).PrinterName)" -ForegroundColor Cyan
Write-Host " Jangan tutup jendela ini saat mencetak faktur." -ForegroundColor Yellow
Write-Host "=================================================" -ForegroundColor Green

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $response.Headers.Add("Access-Control-Allow-Origin", "*")
    $response.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $response.Headers.Add("Access-Control-Allow-Headers", "Content-Type")
    $response.Headers.Add("Access-Control-Allow-Private-Network", "true")

    if ($request.HttpMethod -eq "OPTIONS") {
        $response.StatusCode = 204
        $response.Close()
        continue
    }

    try {
        $defaultPrinter = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
        if ($request.HttpMethod -eq "GET" -and $request.Url.AbsolutePath -eq "/status") {
            $json = (@{ ok = $true; printer = $defaultPrinter } | ConvertTo-Json -Compress)
            $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json"
            $response.OutputStream.Write($buf, 0, $buf.Length)
        }
        elseif ($request.HttpMethod -eq "POST" -and $request.Url.AbsolutePath -eq "/print") {
            $reader = New-Object System.IO.StreamReader($request.InputStream, [System.Text.Encoding]::UTF8)
            $bodyText = $reader.ReadToEnd()
            $payload = $bodyText | ConvertFrom-Json

            $targetPrinter = if ($payload.printerName) { $payload.printerName } else { $defaultPrinter }
            $rawBytes = if ($payload.isBase64) {
                [System.Convert]::FromBase64String($payload.raw)
            } else {
                [System.Text.Encoding]::GetEncoding(437).GetBytes([string]$payload.raw)
            }

            [RawPrinterHelper]::SendBytesToPrinter($targetPrinter, $rawBytes)
            Write-Host "[$(Get-Date -Format 'HH:mm:ss')] Printed $($rawBytes.Length) bytes -> $targetPrinter" -ForegroundColor Green

            $json = (@{ ok = $true; printer = $targetPrinter; bytes = $rawBytes.Length } | ConvertTo-Json -Compress)
            $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
            $response.ContentType = "application/json"
            $response.OutputStream.Write($buf, 0, $buf.Length)
        }
        else {
            $response.StatusCode = 404
        }
    } catch {
        $response.StatusCode = 500
        $errJson = (@{ ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress)
        $buf = [System.Text.Encoding]::UTF8.GetBytes($errJson)
        $response.ContentType = "application/json"
        $response.OutputStream.Write($buf, 0, $buf.Length)
        Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    } finally {
        $response.Close()
    }
}
