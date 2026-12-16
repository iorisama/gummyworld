# 🍬 GummyLand — Happy2ndAnnivGummy

Aplikasi web multiplayer 3D bertema **Kerajaan Permen (Candy Kingdom)** untuk berkumpul, berjalan-jalan, mengobrol, dan merayakan **Happy2ndAnnivGummy**!

## ✨ Fitur Utama
- **Dunia 3D Kerajaan Permen (Three.js)**: Kastil permen pastel, panggung & monumen utama **"Happy2ndAnnivGummy"**, balon melayang, sungai susu stroberi, jembatan wafer cokelat, pohon lolipop & permen kapas, makaron & donat raksasa.
- **Multiplayer Real-time (Lokal & Vercel-Ready)**:
  - Saat dijalankan secara lokal (`npm run dev`), otomatis menggunakan **Node.js + Socket.IO**.
  - Saat di-deploy ke **Vercel**, otomatis beralih ke **WebRTC P2P Mesh (Trystero) + BroadcastChannel** sehingga pemain lintas perangkat tetap bisa jalan-jalan, chat, emote, dan menyalakan kembang api bersama tanpa perlu setup server tambahan.
  - Opsional: Jika nanti Anda men-deploy `server/index.js` ke Render/Railway/Fly.io, cukup tambahkan environment variable `VITE_SOCKET_URL` di Vercel.
- **Chat Global & Chat Bubble**: Pesan tampil di panel obrolan sekaligus sebagai gelembung teks di atas kepala karakter.
- **Emote & Kembang Api**: Kirim ❤️ Hati, 🎉 Konfeti, 👋 Melambai, 🎆 Kembang Api (sinkron ke semua pemain), 🎂 Teleport ke Panggung, dan 📸 Mode Foto.
- **Sistem Avatar Modular**: Menggunakan avatar Gummy default (Gummy Bear, Marshmallow, Candy Slime + warna & aksesoris) yang siap diganti dengan model karakter 3D Anda sendiri nanti.

## 🚀 Menjalankan Secara Lokal
```bash
npm install
npm run dev
```
Buka browser di `http://localhost:5173`. Anda bisa membuka 2 tab browser untuk langsung mencoba multiplayer!

## ☁️ Deploy ke Vercel
Proyek ini sudah dilengkapi `vercel.json`:
1. Push folder ini ke GitHub (atau jalankan `npx vercel`).
2. Import repository di [Vercel](https://vercel.com), klik **Deploy** (Framework Preset: Vite, Build Command: `npm run build`, Output Directory: `dist`).

## 🎨 Mengganti Karakter Player (Custom 3D Model)
Saat Anda sudah menyiapkan karakter player berformat `.glb` / `.gltf`:
1. Simpan file di `public/models/player.glb`.
2. Buka `src/game/AvatarFactory.js` dan ubah `CUSTOM_AVATAR_CONFIG.enabled = true`.
3. Sesuaikan `scale`, `yOffset`, serta nama animasi (`idleClip`, `walkClip`) bila diperlukan.
