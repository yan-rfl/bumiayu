# BumiAyu ESC/P Print Helper (Windows)

Helper ringan tanpa instalasi tambahan (menggunakan PowerShell bawaan Windows 10/11) agar web app BumiAyu dapat mengirim perintah **Raw ESC/P** langsung ke printer dot-matrix (**Epson LX-310**) memakai font Draft bawaan printer.

## Cara Menjalankan di PC Kasir / Admin (Windows)
1. Pastikan printer **Epson LX-310** sudah diset sebagai **Default Printer** di Windows.
2. Salin folder `print-helper` ke PC Windows (misal `C:\BumiAyu\print-helper`).
3. Klik dua kali **`start-print-helper.bat`**.
   - *(Opsional agar otomatis jalan tiap PC dinyalakan: buat shortcut `start-print-helper.bat`, tekan `Win + R`, ketik `shell:startup`, lalu tempel shortcut-nya di sana).*
4. Di aplikasi web BumiAyu → **Cetak Faktur**, pilih mode **Preview Dot-Matrix (ESC/P)** lalu klik **Cetak Dot-Matrix (ESC/P)**.
