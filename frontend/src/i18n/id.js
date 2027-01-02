/**
 * Bahasa Indonesia, by the English the screens are written in.
 *
 * `npm run i18n` lists what is missing. A {number} is where a value goes: it
 * may move or be left out ("style{1}" has an English plural s that Indonesian
 * does not need), but not be made up.
 *
 * The team's own words stay as they are said at the factory: style, colorway,
 * base body, gauge, ply, warehouse, landed, SKU, and every IM and Matrix
 * heading.
 */
export default {

  // The graph (pages/Graph.jsx)
  'See the map Claude uses': 'Lihat peta yang dipakai Claude',
  'Collections': 'Koleksi',
  'Colours': 'Warna',
  'Yarns': 'Benang',
  'Base bodies': 'Base body',
  'Smaller collections': 'Koleksi kecil',
  'SY collection': 'Koleksi SY',
  'Yarn type': 'Jenis benang',
  'Could not load the graph': 'Graph tidak bisa dimuat',
  'There is nothing in {0} yet.': 'Belum ada isi di {0}.',
  'Find a style, a colour, a yarn': 'Cari style, warna, atau benang',
  'What is drawn': 'Yang digambar',
  'Show or hide': 'Tampilkan atau sembunyikan',
  '{0}: {1} things and {2} links. The lists beside it say the same in words.':
    '{0}: {1} hal dan {2} hubungan. Daftar di sampingnya berisi hal yang sama dalam kata-kata.',
  'What is linked to what': 'Apa terhubung dengan apa',
  'Found {0}': 'Ditemukan {0}',
  'Nothing in {0} has that name.': 'Tidak ada yang bernama itu di {0}.',
  'How everything is linked': 'Bagaimana semuanya terhubung',
  'Every shape is one thing in {0}. A line means two of them belong together, like a style and its yarn. The more links, the bigger. Press one to see its links.':
    'Setiap bentuk adalah satu hal di {0}. Garis berarti keduanya berkaitan, seperti style dan benangnya. Makin banyak hubungannya, makin besar. Tekan satu untuk melihat hubungannya.',
  'What it is for': 'Untuk apa',
  'It is the map Claude uses: where to look, and what belongs to what. The figures come from the app\'s tables.':
    'Ini peta yang dipakai Claude: di mana harus mencari, dan apa berkaitan dengan apa. Angkanya diambil dari tabel aplikasi.',
  'Where it is stored': 'Disimpan di mana',
  'In no file. The server makes it from the app\'s data and keeps it in memory, at most 15 seconds behind. All seasons together: {0} things, {1} links.':
    'Tidak di file mana pun. Server membuatnya dari data aplikasi dan menyimpannya di memori, paling lama tertinggal 15 detik. Semua season: {0} hal, {1} hubungan.',
  'Most linked in {0}': 'Paling banyak hubungan di {0}',
  '1 link': '1 hubungan',
  '{0} links': '{0} hubungan',
  'The whole picture': 'Seluruh gambar',

  // The assistant
  'Ask Claude': 'Tanya Claude',
  '{0} Ask': '{0} Tanya',
  'Thinking…': 'Berpikir…',
  'Searching for {0}': 'Mencari {0}',
  'Finding how they are related': 'Mencari hubungannya',
  'Going through the data': 'Memeriksa data',
  'Preparing the changes': 'Menyiapkan perubahan',
  'Reading {0}': 'Membaca {0}',
  'Somebody changed this in between. Read the new list, then save.':
    'Ada yang mengubah ini barusan. Baca daftar yang baru, lalu simpan.',
  'Changes to save': 'Perubahan untuk disimpan',
  'Save 1 change': 'Simpan 1 perubahan',
  'Save {0} changes': 'Simpan {0} perubahan',
  'Not saved': 'Tidak disimpan',
  '{0} Saved{1}': '{0} Tersimpan{1}',
  'Refresh this page to see it': 'Muat ulang halaman ini untuk melihatnya',
  'The connection was cut. Try again.': 'Koneksi terputus. Coba lagi.',
  'Which styles have no base body yet?': 'Style mana yang belum punya base body?',
  'Which yarns are used in the most styles?': 'Benang mana yang dipakai di paling banyak style?',
  'Which styles repeat from last season?': 'Style mana yang repeat dari season lalu?',
  'New chat': 'Chat baru',
  'Earlier chats': 'Chat sebelumnya',
  'No chats yet': 'Belum ada chat',
  'Delete this chat': 'Hapus chat ini',
  'Delete this chat?': 'Hapus chat ini?',
  'The conversation is deleted. Changes that were saved stay saved.':
    'Percakapan dihapus. Perubahan yang sudah disimpan tetap tersimpan.',
  'Model': 'Model',
  '{0} · lowest cost': '{0} · paling murah',
  '{0} · smarter, {1}× the cost': '{0} · lebih pintar, biaya {1}×',
  '{0} · smarter still, {1}× the cost': '{0} · makin pintar, biaya {1}×',
  '{0} · smartest, {1}× the cost': '{0} · paling pintar, biaya {1}×',
  '{0} · {1}× the cost': '{0} · biaya {1}×',
  '{0} · new, cost not known yet': '{0} · baru, biaya belum diketahui',
  'Newest': 'Terbaru',
  'Older versions': 'Versi lama',
  'The assistant is not set up yet: it needs a Claude API key.':
    'Asisten belum siap: perlu API key Claude.',
  'Ask about any style, colour, yarn or season. You can also ask for a change: you will see it first, and nothing is saved until you press Save.':
    'Tanya tentang style, warna, benang, atau season apa saja. Anda juga bisa minta perubahan: Anda melihatnya dulu, dan tidak ada yang tersimpan sebelum Anda menekan Simpan.',
  'Your question': 'Pertanyaan Anda',
  'Ask, or say what to change': 'Tanya, atau sebutkan yang mau diubah',
  'Stop': 'Berhenti',

  // The season summary, and a long tag
  'Season summary': 'Ringkasan season',
  'Could not load the summary': 'Ringkasan tidak bisa dimuat',
  'Close all': 'Tutup semua',
  'Open all': 'Buka semua',
  '{0} is not in the app': '{0} tidak ada di aplikasi',
  'Grand total': 'Total keseluruhan',
  'Without a collection': 'Tanpa koleksi',
  'A style counts on a side when it has a colour there, so one sold on both is in both. One in two collections is in both of them; the rows “not in other collections” count it once, in the upper one. A dash is what the app cannot know: its first season is {0}.{1}':
    'Style dihitung di satu sisi kalau punya warna di sana, jadi yang dijual di keduanya ada di keduanya. Style di dua koleksi ada di keduanya; baris “tidak ada di koleksi lain” menghitungnya sekali, di koleksi yang di atas. Tanda – berarti aplikasi tidak tahu: season pertamanya {0}.{1}',
  '{0} in {1} have no warehouse on any colour and are not counted.':
    '{0} style di {1} tidak punya warehouse di warna mana pun dan tidak dihitung.',
  'Grassy / Poodle': 'Grassy / Poodle',
  'Cotton / Mercer': 'Cotton / Mercer',
  'Mixed yarns': 'Benang campuran',
  'Pullover': 'Pullover',
  'Vest': 'Vest',
  'Tank': 'Tank',
  'Tee (half sleeve, sleeveless)': 'Tee (half sleeve, sleeveless)',
  'Cardigan': 'Cardigan',
  'Styles not in other collections': 'Style yang tidak ada di koleksi lain',
  'All SKU': 'Semua SKU',
  'SKU not in other collections': 'SKU yang tidak ada di koleksi lain',
  'Unique styles': 'Style unik',
  'Unique SKU': 'SKU unik',
  'Smaller collection': 'Koleksi kecil',
  'Pick one': 'Pilih satu',
  'Where the season summary counts it. For two, put a comma between them.':
    'Tempat style ini dihitung di ringkasan season. Kalau dua, beri koma di antaranya.',
  'Average SKU per style': 'Rata-rata SKU per style',
  'See more': 'Selengkapnya',
  'See the whole tag of {0}': 'Lihat tag lengkap {0}',
  'Tag of {0}': 'Tag {0}',
  'A colour with no warehouse is not on this sheet.': 'Warna tanpa warehouse tidak ada di sheet ini.',

  // App.jsx
  'Could not load that screen': 'Layar itu tidak bisa dibuka',
  'The connection dropped or the app was updated underneath this tab. Reloading fixes both.':
    'Koneksi terputus atau aplikasi diperbarui saat tab ini terbuka. Muat ulang untuk memperbaikinya.',
  'Reload': 'Muat ulang',
  'Go to a section': 'Pindah ke bagian',
  '{0} is locked. Unlock it to change it.': '{0} terkunci. Buka kuncinya untuk mengubahnya.',
  'Where is {0} sold?': '{0} dijual di mana?',
  'This changes which availability sheets the style is on.':
    'Ini mengubah di sheet availability mana style ini muncul.',
  'Yes, change it': 'Ya, ubah',
  'Change the highlight on {0}?': 'Ubah stabilo di {0}?',
  'The highlighter bar above the photo.': 'Garis stabilo di atas foto.',
  'Put the purple band on {0}?': 'Pasang pita ungu di {0}?',
  'The bar with the star, above the photo.': 'Garis dengan bintang, di atas foto.',
  'Yes, put it on': 'Ya, pasang',
  'Take the purple band off {0}?': 'Lepas pita ungu dari {0}?',
  'Photo status of {0}': 'Status foto {0}',
  'Photo status: TBD, Need New Photo or Extend': 'Status foto: TBD, Perlu Foto Baru, atau Perlebar',
  'TBD and Need New Photo show on the picture.': 'TBD dan Perlu Foto Baru tampil di fotonya.',
  Extend: 'Perlebar',
  'A wider frame, for a front and back photo': 'Bingkai lebih lebar, untuk foto depan dan belakang',
  'Need New Photo': 'Perlu Foto Baru',
  'now': 'sekarang',
  'Tinggi S/M': 'Tinggi S/M',
  'Tinggi {0} cm': 'Tinggi {0} cm',
  'Lebar S/M': 'Lebar S/M',
  'Lebar {0} cm': 'Lebar {0} cm',
  '{0} — typed in the style editor, Pieces per Box': '{0} — diisi di editor style, Pcs per Box',
  'Not built yet': 'Belum dibuat',
  'This page is not built yet. It will show each style in its rep sample color, with prices and swatches, in the order arranged on Placement.':
    'Halaman ini belum dibuat. Nanti isinya setiap style dalam warna sample rep, dengan harga dan swatch, menurut urutan yang disusun di Placement.',
  'Open Placement': 'Buka Placement',
  'There is no page here': 'Tidak ada halaman di sini',
  'The address may be old or mistyped.': 'Alamatnya mungkin sudah lama atau salah ketik.',
  'Go to the main menu': 'Ke menu utama',

  // api.js
  'Your session has expired — please sign in again': 'Sesi sudah habis — silakan masuk lagi',
  'Request failed ({0})': 'Permintaan gagal ({0})',

  // components/Account.jsx
  'Signed in as {0} — {1}': 'Masuk sebagai {0} — {1}',
  '{0} Change password': '{0} Ganti password',
  '{0} Sign out': '{0} Keluar',
  'Those two do not match': 'Kedua password baru tidak sama',
  'Could not change it': 'Tidak bisa diganti',
  'Password changed. You stay signed in.': 'Password sudah diganti. Sesi tetap berjalan.',
  'Current password': 'Password sekarang',
  'New password': 'Password baru',
  'New password again': 'Ulangi password baru',
  'Cancel': 'Batal',
  'Changing…': 'Mengganti…',
  'Change it': 'Ganti',

  // components/ActualWeight.jsx
  'Actual {0} {1}': 'Aktual {0} {1}',

  // components/AttrFilter.jsx
  'Clear all filters': 'Hapus semua filter',

  // components/FilterPill.jsx
  'Contains “{0}”': 'Berisi “{0}”',
  'Does not contain “{0}”': 'Tidak berisi “{0}”',
  'not “{0}”': 'bukan “{0}”',
  'Search, or type a word': 'Cari, atau ketik kata',
  'Leave out every value with this in it': 'Sembunyikan semua nilai yang berisi teks ini',
  'Cells without “{0}”': 'Sel yang tidak berisi “{0}”',
  'Every value with this in it, the ones added later too':
    'Semua nilai yang berisi teks ini, termasuk yang ditambahkan nanti',

  // components/BandRight.jsx
  'Could not {0} that': 'Itu tidak bisa dilakukan',
  'Undo and redo': 'Undo dan redo',
  'Undo {0} (⌘Z)': 'Undo {0} (⌘Z)',
  'Nothing to undo on this screen': 'Tidak ada yang bisa di-undo di layar ini',
  'Undo {0}': 'Undo {0}',
  'Nothing to undo': 'Tidak ada yang bisa di-undo',
  'Redo {0} (⇧⌘Z)': 'Redo {0} (⇧⌘Z)',
  'Nothing to redo': 'Tidak ada yang bisa di-redo',
  'Redo {0}': 'Redo {0}',

  // components/ColumnFilter.jsx
  'sort and filter': 'urutkan dan filter',
  'Sort and filter {0}': 'Urutkan dan filter {0}',
  'Cells containing “{0}”': 'Sel yang berisi “{0}”',
  'Take it off': 'Lepas filter ini',
  'Search values': 'Cari nilai',
  'Search the values in {0}': 'Cari nilai di {0}',
  'Clear the search': 'Hapus pencarian',
  'Clear these': 'Kosongkan yang ini',
  'Select these': 'Pilih yang ini',
  'Nothing matches.': 'Tidak ada yang cocok.',
  'Show all in this column': 'Tampilkan semua di kolom ini',

  // components/ColumnPicker.jsx
  'Columns {0} of {1}': 'Kolom {0} dari {1}',
  'Choose which columns the sheet draws': 'Pilih kolom yang ditampilkan di sheet',
  'Choose the columns': 'Pilih kolom',
  'Find a column': 'Cari kolom',
  'Close': 'Tutup',
  '{0}{1} of {2} shown': '{0}{1} dari {2} tampil',
  '{0} of': '{0} dari',
  'Always drawn — it is what the row is about': 'Selalu tampil — ini isi utama barisnya',
  'None': 'Tidak ada',
  'All': 'Semua',
  'Clear all': 'Kosongkan semua',
  'Show every column': 'Tampilkan semua kolom',

  // components/DevBanner.jsx
  'Not the live site — this database can be reset without notice':
    'Bukan situs utama — database ini bisa direset kapan saja',
  'UNDER DEVELOPMENT': 'MASIH DIKEMBANGKAN',

  // components/LangSwitch.jsx
  'Could not load Bahasa Indonesia': 'Bahasa Indonesia tidak bisa dimuat',
  'Language': 'Bahasa',

  // components/PhotoViewer.jsx
  'Zoom out': 'Perkecil',
  'Back to the whole photo': 'Kembali ke foto utuh',
  'Zoom in': 'Perbesar',
  'Photo': 'Foto',
  'Click to fill the screen': 'Klik untuk layar penuh',

  // components/SeasonTag.jsx
  'Showing {0} — press to change it': 'Menampilkan {0} — tekan untuk mengganti',
  'Choose a season': 'Pilih season',
  'No season': 'Tanpa season',
  'Change': 'Ganti',
  'Season': 'Season',
  'Loading…': 'Memuat…',
  'No seasons yet': 'Belum ada season',

  // components/Suggest.jsx
  'Nothing matches': 'Tidak ada yang cocok',

  // components/UndoKeys.jsx
  'Undone': 'Sudah di-undo',
  'Redone': 'Sudah di-redo',
  'Could not do that': 'Itu tidak bisa dilakukan',

  // components/ViewSwitch.jsx
  'Windows View': 'Tampilan Windows',
  'Tablet View': 'Tampilan Tablet',
  'View': 'Tampilan',

  // components/ui.jsx
  'Yes, continue': 'Ya, lanjutkan',
  'Saving…': 'Menyimpan…',
  'From': 'Dari',
  'to': 'sampai',
  'To': 'Sampai',
  'Choose which to show under {0}': 'Pilih yang ditampilkan di bawah {0}',
  'Showing all {0}': 'Menampilkan semua {0}',
  'Showing {0} of {1}': 'Menampilkan {0} dari {1}',
  '+ Add “{0}”': '+ Tambah “{0}”',
  'No options yet': 'Belum ada pilihan',
  'Confirmed by {0}. Press to take that off.':
    'Dikonfirmasi oleh {0}. Tekan untuk membatalkan konfirmasi.',
  'Confirm this figure is right': 'Konfirmasi bahwa angka ini benar',
  'Confirmed': 'Terkonfirmasi',
  'Confirm': 'Konfirmasi',
  'Confirmed by {0}': 'Dikonfirmasi oleh {0}',
  '{0} Checked': '{0} Sudah dicek',

  // costing.js
  'Below the minimum': 'Di bawah minimum',
  '{0} is below the margin threshold, {1}': '{0} di bawah batas margin, {1}',
  'Within the band': 'Dalam rentang',
  'Above the maximum': 'Di atas maksimum',
  'distribution weight': 'berat distribusi',
  'finished weight': 'berat jadi',
  'pcs / box': 'pcs / box',
  'knitting minutes': 'menit rajut',
  'admin %': 'admin %',
  'take-home price': 'harga take-home',
  'duty category': 'kategori duty',
  'WHLS price': 'harga WHLS',
  'retail price': 'harga retail',
  'Weight (pre-component)': 'Berat (sebelum komponen)',
  'Finished weight': 'Berat jadi',
  'Pcs / box': 'Pcs / box',
  'Box length': 'Panjang box',
  'Box depth': 'Lebar box',
  'Box height': 'Tinggi box',
  'Empty box': 'Box kosong',
  'Knitting minutes': 'Menit rajut',
  'Admin %': 'Admin %',
  'Take-home price': 'Harga take-home',
  'Duty category': 'Kategori duty',
  'Retail price': 'Harga retail',
  'Operation {0}': 'Operasi {0}',
  'in {0}': 'di {0}',
  '{0}: {1} styles alike by {2} ({3}){4}': '{0}: {1} style yang mirip dalam {2} ({3}){4}',
  '{0}: from {1} × {2}': '{0}: dari {1} × {2}',
  '{0}: the style\'s own {1} kg': '{0}: {1} kg milik style ini sendiri',
  '{0}: {1} styles are category {2}': '{0}: {1} style masuk kategori {2}',
  '{0}: WHLS ${1} × {2}': '{0}: WHLS ${1} × {2}',
  'box + plastic': 'box + plastik',
  'duty (SY rate)': 'duty (tarif SY)',
  'DHL freight': 'freight DHL',
  'outgoing freight': 'freight keluar',
  'SY shipping': 'pengiriman SY',
  'sold {0} on {1}': '{0} dijual di {1}',

  // importParts.js
  'Style card': 'Kartu style',
  'Warehouse, SY name, sub group, style number and code':
    'Warehouse, nama SY, sub group, nomor dan kode style',
  'The garment’s main photo': 'Foto utama garmen',
  'Colourways': 'Colorway',
  'Every colour, with its tag and warehouse': 'Semua warna, dengan tag dan warehouse-nya',
  'The yarns of each colourway, and the trims': 'Benang setiap colorway, dan trim-nya',
  'Gauge, construction, ply, sleeve and length, and the dimensions':
    'Gauge, konstruksi, ply, lengan dan panjang, serta dimensi',
  'Yarn': 'Benang',
  'Composition and care, total ends, colour sequence':
    'Komposisi dan perawatan, total ends, urutan warna',
  'Operations': 'Operasi',
  'The knitting minutes, and each operation and its minutes':
    'Menit rajut, dan setiap operasi beserta menitnya',
  'Shipping': 'Pengiriman',
  'HS code, duty category, ship via, hang tag': 'HS code, kategori duty, ship via, hang tag',
  'Sizes & costing': 'Size & costing',
  'The sizes, their weights and pieces per box, and the costing figures':
    'Size, berat dan pcs per box-nya, serta angka costing',
  'Only the name': 'Hanya namanya',
  '{0} of {1} parts': '{0} dari {1} bagian',

  // pages/BaseBodies.jsx
  '1 style': '1 style',
  '{0} styles': '{0} style',
  'Wholesale price, lowest to highest': 'Harga wholesale, terendah sampai tertinggi',
  'Also written: {0}': 'Ditulis juga: {0}',
  'No photo': 'Tidak ada foto',
  'No construction': 'Tanpa konstruksi',
  'No WHS price': 'Tanpa harga WHS',
  'Show fewer': 'Tampilkan lebih sedikit',
  'Show all {0}': 'Tampilkan semua {0}',
  'Could not load the base bodies': 'Base body tidak bisa dimuat',
  'Search base bodies': 'Cari base body',
  'Search a base body, e.g. raglan': 'Cari base body, mis. raglan',
  'Every season': 'Semua season',
  'Order': 'Urutan',
  'Most styles first': 'Style terbanyak dulu',
  'A to Z': 'A sampai Z',
  'A to Z by collection': 'A sampai Z per koleksi',
  'Same as the Matrix': 'Sama dengan Matrix',
  'OTHER': 'LAINNYA',
  'Type a word, such as poncho': 'Ketik satu kata, misalnya poncho',
  'Neither the style name nor the base body says which': 'Nama style dan base body tidak menyebut jenisnya',
  '1 base body': '1 base body',
  '{0} base bodies': '{0} base body',
  'Loading the base bodies…': 'Memuat base body…',
  'No base body matches{0}{1}.': 'Tidak ada base body yang cocok{0}{1}.',

  // pages/Browse.jsx
  'What it is': 'Jenisnya',
  'Where it is made': 'Tempat pembuatan',
  'The garment': 'Garmen',
  'What it sells for': 'Harga jual',
  'What it costs to land': 'Biaya landed',
  'How it ships': 'Cara pengiriman',
  'Collection': 'Koleksi',
  'Sizes': 'Size',
  'Total cost': 'Total biaya',
  'Duty to USA': 'Duty ke USA',
  '“{0}” deleted': '“{0}” dihapus',
  'Every column, one row per colour': 'Semua kolom, satu baris per warna',
  '{0}{1}Sheet view': '{0}{1}Tampilan sheet',
  'All seasons': 'Semua season',
  'All collections': 'Semua koleksi',
  'Style name': 'Nama style',
  'Find a style': 'Cari style',
  'Viewing as guest': 'Melihat sebagai tamu',
  'View only': 'Hanya lihat',
  'No other season linked.': 'Tidak ada season lain yang terhubung.',
  'No styles match — try clearing a filter.': 'Tidak ada style yang cocok — coba hapus salah satu filter.',
  'No colorways yet.': 'Belum ada colorway.',
  'Nothing here yet.': 'Belum ada apa-apa di sini.',
  'The sales for these dates have not been pulled yet.': 'Penjualan untuk tanggal ini belum diambil.',
  'Set a period for the figures.': 'Atur periode untuk melihat angkanya.',
  'Nothing on this page yet.': 'Belum ada apa-apa di halaman ini.',
  'Loading': 'Memuat',
  'No styles match — try clearing a filter, or add a new style.':
    'Tidak ada style yang cocok — coba hapus filter, atau tambah style baru.',
  '{0} style{1} found{2}{3}': '{0} style ditemukan{2}{3}',
  '· {0} row{1}': '· {0} baris',
  'of {0}': 'dari {0}',
  'The sheet as it stands — these columns, these rows':
    'Sheet seperti yang tampil — kolom ini, baris ini',
  'One row per style, size and colourway, matching these filters':
    'Satu baris per style, size dan colorway, sesuai filter ini',
  '{0} — double-click to open it': '{0} — klik dua kali untuk membuka',
  '({0} colorway{1})': '({0} colorway)',
  'Edit style': 'Ubah style',
  'Delete style': 'Hapus style',
  'Delete {0}': 'Hapus {0}',
  'No colorways yet — open Edit to add them.': 'Belum ada colorway — buka Ubah style untuk menambah.',
  'Nothing entered in this column yet': 'Belum ada isi di kolom ini',
  '{0} — open this style': '{0} — buka style ini',
  'Yes, delete': 'Ya, hapus',

  // pages/Checklist.jsx
  'Could not save that tick': 'Centang itu tidak bisa disimpan',
  'Your name': 'Nama Anda',
  'Recorded against each tick': 'Dicatat pada setiap centang',
  'e.g. Putri': 'mis. Putri',
  '{0} in {1}': '{0} di {1}',
  'Pick a season first': 'Pilih season dulu',
  'All collections in {0}': 'Semua koleksi di {0}',
  '{0}Hide completed': '{0}Sembunyikan yang selesai',
  'Put your name in first. Every tick is recorded against the person who made it, so the sheet can say who did what and when.':
    'Isi nama Anda dulu. Setiap centang dicatat atas nama orang yang melakukannya, supaya sheet bisa menunjukkan siapa mengerjakan apa dan kapan.',
  'No season chosen. Tracking Admin is worked through one season at a time — pick one on the {0}.':
    'Belum ada season yang dipilih. Tracking Admin dikerjakan satu season setiap kali — pilih di {0}.',
  'main menu': 'menu utama',
  'No styles for this selection.': 'Tidak ada style untuk pilihan ini.',
  'No style matches “{0}”{1}.': 'Tidak ada style yang cocok dengan “{0}”{1}.',
  'among the unfinished ones': 'di antara yang belum selesai',
  'Search name or code': 'Cari nama atau kode',
  'Filter styles by name or code': 'Filter style menurut nama atau kode',
  'auto': 'otomatis',
  'Done': 'Selesai',
  'Styles with this done': 'Style yang ini sudah selesai',

  // pages/ColorTable.jsx
  'In use, large quantity': 'Dipakai, jumlah besar',
  'Never used yet': 'Belum pernah dipakai',
  'Used before, not in the running season': 'Pernah dipakai, tidak di season berjalan',
  'In use': 'Dipakai',
  'No O4 status in the loaded file': 'Tidak ada status O4 di file yang dimuat',
  'Always has an extra pad, cannot sell out': 'Selalu ada cadangan lebih, tidak boleh habis',
  'Core, for the Game Day collection': 'Core, untuk koleksi Game Day',
  'Keep ordering, with a small pad': 'Terus dipesan, dengan cadangan kecil',
  'Sub to another colour once it sells out': 'Ganti ke warna lain setelah habis',
  'To be decided': 'Belum diputuskan',
  '"?" in YARN ANALYSIS': '"?" di YARN ANALYSIS',
  'Other status': 'Status lain',
  'A status outside the four': 'Status di luar keempatnya',
  'No status this season': 'Tidak ada status di season ini',
  'The file says nothing for this season': 'File tidak menyebut apa pun untuk season ini',
  'Open changes move this colour by {0}{1} kg':
    'Perubahan yang terbuka menggeser warna ini sebesar {0}{1} kg',
  'With projection — 3 months / full season': 'Dengan proyeksi — 3 bulan / satu season penuh',
  'Without projection — 3 months / full season': 'Tanpa proyeksi — 3 bulan / satu season penuh',
  'Could not load the queue': 'Antrean tidak bisa dimuat',
  'Could not save that answer': 'Jawaban itu tidak bisa disimpan',
  'Rows to check': 'Baris yang perlu dicek',
  'Rows of the loaded YARN ANALYSIS that hold kilos but match no colour of ours, and codes our master spells under another name. An answer is remembered: the next import places that row by itself.':
    'Baris YARN ANALYSIS yang punya kilo tetapi tidak cocok dengan warna kita, dan kode yang di master kita memakai nama lain. Jawaban diingat: import berikutnya menempatkan baris itu sendiri.',
  'Reading the queue…': 'Membaca antrean…',
  'Nothing to check — every row of the file is placed.':
    'Tidak ada yang perlu dicek — semua baris file sudah ditempatkan.',
  'The file says {0} is {1}; our master has it as {2}.':
    'Di file, {0} adalah {1}; di master kita {2}.',
  'It is {0}': 'Ini {0}',
  'Another colour…': 'Warna lain…',
  'Not ours': 'Bukan milik kita',
  'Search our colours…': 'Cari warna kita…',
  'No colour of ours matches.': 'Tidak ada warna kita yang cocok.',
  'Could not load the changes': 'Perubahan tidak bisa dimuat',
  'Could not withdraw that': 'Itu tidak bisa ditarik kembali',
  'Open changes': 'Perubahan terbuka',
  'Suggestions, not stock: nothing here edits a BOM or the figures from YARN ANALYSIS. Each line shows both colours’ available kilos now and after every open change together.':
    'Ini saran, bukan stok: tidak ada yang mengubah BOM atau angka dari YARN ANALYSIS. Setiap baris menampilkan kilo tersedia kedua warna sekarang dan setelah semua perubahan terbuka.',
  'Reading…': 'Membaca…',
  'Nothing open. Propose a swap from a colour’s panel.':
    'Tidak ada yang terbuka. Usulkan penggantian dari panel sebuah warna.',
  'Yarn swaps': 'Penggantian benang',
  '{0} kg moved': '{0} kg dipindah',
  'no kilos stated — AV unchanged': 'kilo tidak disebut — AV tidak berubah',
  'Withdraw': 'Tarik kembali',
  'Colour subs': 'Pengganti warna',
  '{0} covers {1}': '{0} menutup {1}',
  'Hide closed': 'Sembunyikan yang sudah ditutup',
  'Closed changes': 'Perubahan yang sudah ditutup',
  'Nothing closed yet.': 'Belum ada yang ditutup.',
  'by {0}': 'oleh {0}',
  'Could not load': 'Tidak bisa dimuat',
  'Could not save that change': 'Perubahan itu tidak bisa disimpan',
  'Could not move the colour': 'Warna itu tidak bisa dipindah',
  'Save failed': 'Gagal menyimpan',
  'Could not add palette': 'Palet tidak bisa ditambah',
  '{0} qty av — with projection{1}': '{0} qty av — dengan proyeksi{1}',
  '· 3 mo / season': '· 3 bln / season',
  '{0} qty av — without projection{1}': '{0} qty av — tanpa proyeksi{1}',
  '· stock {0}': '· stok {0}',
  '· read {0}': '· dibaca {0}',
  '· {0} of {1} rows placed': '· {0} dari {1} baris ditempatkan',
  'Group the board by': 'Kelompokkan papan menurut',
  'Palette': 'Palet',
  'O4 status': 'Status O4',
  '{0} {1} open change{2}': '{0} {1} perubahan terbuka',
  '{0} {1} to check': '{0} {1} perlu dicek',
  'Palette {0}': 'Palet {0}',
  'Search…': 'Cari…',
  'New palette…': 'Palet baru…',
  'Loading the board…': 'Memuat papan…',
  'No colour here matches the search.': 'Tidak ada warna di sini yang cocok dengan pencarian.',
  'Nothing here yet — drag a colour in, or set its palette in the panel.':
    'Belum ada isinya — seret warna ke sini, atau atur paletnya di panel.',
  'Board facts': 'Data papan',
  'Pick swatch colour': 'Pilih warna swatch',
  'Palette{0}': 'Palet{0}',
  'Save': 'Simpan',
  'As YARN ANALYSIS states it': 'Sesuai YARN ANALYSIS',
  'Qty av — with projection': 'Qty av — dengan proyeksi',
  '3 mo / season': '3 bln / season',
  'Qty av — without projection': 'Qty av — tanpa proyeksi',
  'On hand': 'Stok ada',
  'Colour family': 'Kelompok warna',
  'After the open changes: {0} kg with projection{1}':
    'Setelah perubahan terbuka: {0} kg dengan proyeksi{1}',
  '{0}, stock {1}': '{0}, stok {1}',
  'No YARN ANALYSIS loaded yet.': 'Belum ada YARN ANALYSIS yang dimuat.',
  'Cover a shortage': 'Tutup kekurangan',
  'Looking…': 'Mencari…',
  'PPIC names substitutes for this yarn, but none of them is a colour we hold.':
    'PPIC menyebut pengganti benang ini, tetapi tidak ada yang merupakan warna kita.',
  'PPIC names no substitute for this yarn.': 'PPIC tidak menyebut pengganti benang ini.',
  'Kilos to take from the colour that stands in{0}':
    'Kilo yang diambil dari warna pengganti{0}',
  'Use {0} kg of {1}': 'Pakai {0} kg {1}',
  'Type the kilos first': 'Isi kilonya dulu',
  '· looks similar': '· terlihat mirip',
  'Also named, not ours: {0}': 'Disebut juga, bukan milik kita: {0}',
  'Knitted in {0} colourway{1}': 'Dirajut di {0} colorway',
  'No colourway knits with this colour.': 'Tidak ada colorway yang memakai warna ini.',
  'Swap': 'Ganti',
  'proposed: {0}{1}{2}': 'diusulkan: {0}{1}{2}',
  'Knit this colour instead…': 'Rajut dengan warna ini saja…',
  'kg (optional)': 'kg (opsional)',
  'Show all {0} colourways': 'Tampilkan semua {0} colorway',
  'Not used in any style.': 'Tidak dipakai di style mana pun.',
  'Looking up {0} style{1}…': 'Mencari {0} style…',
  '…and {0} more': '…dan {0} lagi',

  // pages/Design.jsx
  'C{0} — drag onto the garment, or off the photo to put it back':
    'C{0} — seret ke garmen, atau keluarkan dari foto untuk mengembalikannya',
  'Open': 'Buka',
  'No colourways on this style yet.': 'Style ini belum punya colorway.',
  '{0} No photo': '{0} Tidak ada foto',
  'Back to 100%': 'Kembali ke 100%',
  'Not placed yet': 'Belum ditempatkan',
  'All placed': 'Semua sudah ditempatkan',
  'Drag a label onto the part of the garment that uses it. Drag it back off to unplace it.':
    'Seret label ke bagian garmen yang memakainya. Seret keluar untuk melepasnya.',
  'Add a photo to the style before placing these.':
    'Tambahkan foto ke style sebelum menempatkan ini.',
  'No yarn slots on this style yet.': 'Style ini belum punya slot benang.',
  'the marks on {0}': 'tanda pada {0}',
  'No season chosen': 'Belum ada season yang dipilih',
  'e.g. ARGYLE, or K59Y2IW092': 'mis. ARGYLE, atau K59Y2IW092',
  '{0} Print these sheets': '{0} Cetak sheet ini',
  'No season chosen. Pick one on the {0} to see its design sheets.':
    'Belum ada season yang dipilih. Pilih di {0} untuk melihat design sheet-nya.',
  'Could not load the design sheets — check the connection and pick the season again.':
    'Design sheet tidak bisa dimuat — cek koneksi lalu pilih season lagi.',
  'Nothing in {0}{1}.': 'Tidak ada apa pun di {0}{1}.',
  'Nothing matches that.': 'Tidak ada yang cocok.',

  // pages/Home.jsx
  'Back to the order {0} came in': 'Kembali ke urutan awal {0}',
  '{0} made with {1} {2} from {3}': '{0} dibuat dengan {1} {2} dari {3}',
  '{0} made': '{0} dibuat',
  'Loading seasons…': 'Memuat season…',
  'Choose a season…': 'Pilih season…',
  'Make a new season, empty or as a copy of a past one':
    'Buat season baru, kosong atau salinan dari season lalu',
  'New season': 'Season baru',
  'Search': 'Cari',
  'Search the boards': 'Cari papan',
  'The season list did not load. Reload the page — without it there is nothing to choose from.':
    'Daftar season tidak termuat. Muat ulang halaman — tanpa daftar itu tidak ada yang bisa dipilih.',
  'No board called “{0}”.': 'Tidak ada papan bernama “{0}”.',
  'Choose a season in the bar.': 'Pilih season di bar atas.',

  // pages/ImSheet.jsx
  'That did not save.': 'Itu tidak tersimpan.',
  '(not ticked)': '(tidak dicentang)',
  '(blank)': '(kosong)',
  '{0}Double-click to type{1} · changes {2}':
    '{0}Klik dua kali untuk mengetik{1} · mengubah {2}',
  'The sheet did not load.': 'Sheet tidak termuat.',
  'The colour was not saved.': 'Warna tidak tersimpan.',
  '{0}: heading colour {1}. Click for {2}.': '{0}: warna judul {1}. Klik untuk {2}.',
  '{0} — {1} for the next colour': '{0} — {1} untuk warna berikutnya',
  '{0} — nothing entered this season': '{0} — belum ada isi di season ini',
  'Loading {0}…': 'Memuat {0}…',
  'The workbook could not be made': 'Workbook tidak bisa dibuat',
  'That file could not be read': 'File itu tidak bisa dibaca',
  'Updated {0} cell{1} on {2} style{3}': '{0} sel diperbarui di {2} style',
  'Nothing was updated': 'Tidak ada yang diperbarui',
  'Find a style or a colour': 'Cari style atau warna',
  'Find a style, a colour or a style number': 'Cari style, warna atau nomor style',
  'All sizes': 'Semua size',
  'Columns of the workbook that nothing in this season fills in yet':
    'Kolom workbook yang belum diisi apa pun di season ini',
  '{0}Empty columns {1}': '{0}Kolom kosong {1}',
  '{0} {1} a cell to type in it': '{0} {1} sel untuk mengetik',
  'Enter saves · Tab saves and moves along the row · Esc puts it back':
    'Enter menyimpan · Tab menyimpan dan pindah ke samping · Esc mengembalikan',
  'Tap': 'Ketuk',
  'Double-click': 'Klik dua kali',
  'Filtered on {0}': 'Difilter pada {0}',
  'Sorted by {0}, {1}': 'Diurutkan menurut {0}, {1}',
  'Z to A': 'Z ke A',
  'Clear {0} filter{1}{2}': 'Hapus {0} filter{2}',
  'and sort': 'dan urutan',
  'Clear sort': 'Hapus urutan',
  '{0} style{1} · {2} row{3}{4}': '{0} style · {2} baris{4}',
  'The sheet as it stands — these columns, these rows — as Excel or CSV':
    'Sheet seperti yang tampil — kolom ini, baris ini — sebagai Excel atau CSV',
  'Exporting…': 'Mengekspor…',
  'Send back an exported sheet (.csv or .xlsx). Every cell it would change is listed before anything is saved.':
    'Kirim kembali sheet hasil export (.csv atau .xlsx). Semua sel yang akan berubah ditampilkan dulu sebelum disimpan.',
  '{0} has no styles yet.': '{0} belum punya style.',
  'Nothing in this season answers to that.': 'Tidak ada yang cocok di season ini.',
  '{0} · all colours': '{0} · semua warna',
  '{0} · all sizes': '{0} · semua size',
  'Import summary': 'Ringkasan import',
  'Update {0} on {1}?': 'Perbarui {0} di {1}?',
  'Nothing to update': 'Tidak ada yang perlu diperbarui',
  '{0} · {1} read.{2}': '{0} · {1} dibaca.{2}',
  'Nothing is saved until you press Update.':
    'Belum ada yang disimpan sampai Perbarui ditekan.',
  'Every cell the file can change already says what the file says.':
    'Semua sel yang bisa diubah file ini sudah sama isinya.',
  'Where': 'Di mana',
  'Column': 'Kolom',
  'Now': 'Sekarang',
  'New': 'Baru',
  'blank': 'kosong',
  'more change': 'perubahan lagi',
  '…and {0}, all of which will be saved.': '…dan {0}, semuanya akan disimpan.',
  '{0} {1} left alone, because {2} locked: {3}{4}. Unlock in the style editor to change {5}.':
    '{0} {1} dibiarkan karena {2} terkunci: {3}{4}. Buka kuncinya di style editor untuk mengubahnya.',
  'this style is': 'style ini',
  'these styles are': 'style-style ini',
  'and {0} more': 'dan {0} lagi',
  'it': 'itu',
  'them': 'itu semua',
  '{0} will not be imported:': '{0} tidak akan diimpor:',
  'Row {0}, {1}: {2}': 'Baris {0}, {1}: {2}',
  '{0} of the file {1} not in this season and {2} skipped (row {3}{4}).':
    '{0} di file tidak ada di season ini dan dilewati (baris {3}{4}).',
  'Changed in the file but not typed in the sheet, so not imported: {0}{1}.':
    'Berubah di file tetapi tidak diketik di sheet, jadi tidak diimpor: {0}{1}.',
  'Updating…': 'Memperbarui…',
  'Update {0}': 'Perbarui {0}',
  'Choose a season on the {0}.': 'Pilih season di {0}.',

  // pages/Login.jsx
  'Could not sign in': 'Tidak bisa masuk',
  'PT In Fashion — knitwear style master data': 'PT In Fashion — data induk style rajut',
  'e.g. dani': 'mis. dani',
  'Signing in…': 'Sedang masuk…',
  'Sign in': 'Masuk',
  'or': 'atau',
  '{0} Continue as guest': '{0} Lanjut sebagai tamu',
  'A guest can open every page and change nothing. Adding and editing need an account.':
    'Tamu bisa membuka semua halaman tanpa mengubah apa pun. Menambah dan mengubah memerlukan akun.',

  // pages/Margins.jsx
  'Same as Excel': 'Sama dengan Excel',
  'Excel is off its own recipe': 'Excel menyimpang dari rumusnya sendiri',
  'App fills a gap with an estimate': 'Aplikasi mengisi yang kosong dengan perkiraan',
  'Differs, no cause found': 'Berbeda, penyebab belum ditemukan',
  'Not in the app': 'Tidak ada di aplikasi',
  'App cannot cost it yet': 'Aplikasi belum bisa menghitung biayanya',
  'Below band': 'Di bawah rentang',
  'In band': 'Dalam rentang',
  'Above band': 'Di atas rentang',
  'Missing input': 'Data belum lengkap',
  'No {0} target in the sheet': 'Tidak ada target {0} di sheet',
  'band {0} – {1}': 'rentang {0} – {1}',
  'Show': 'Tampilkan',
  'At target': 'Pada target',
  'No {0} styles match.': 'Tidak ada style {0} yang cocok.',
  'missing {0}': 'kurang {0}',
  'FAF or FAH not decided yet: FAF shown': 'FAF atau FAH belum diputuskan: ditampilkan FAF',
  'est.': 'perk.',
  'Cost uses {0} estimated input{1}: {2}': 'Biaya memakai {0} data perkiraan: {2}',
  'Estimated {0} price': 'Harga {0} perkiraan',
  '{0} – {1} across sizes': '{0} – {1} di semua size',
  'Figures at M/L; hover a margin for its band and its spread across sizes. {0} = leans on an estimate · {1} = FAF/FAH not decided, FAF shown · “At target” = the {2} that gives the target margin.{3}':
    'Angka pada M/L; arahkan kursor ke margin untuk melihat rentangnya dan sebarannya antar size. {0} = memakai perkiraan · {1} = FAF/FAH belum diputuskan, ditampilkan FAF · “Pada target” = {2} yang memberi margin target.{3}',
  'Rates from {0}{1}.': 'Tarif dari {0}{1}.',
  ', targets from {0}': ', target dari {0}',
  'Not costed ({0}): {1}': 'Belum dihitung ({0}): {1}',
  '(a size row made into a style)': '(baris size yang menjadi style)',
  '(not a style)': '(bukan style)',
  'Against Excel {0}': 'Dibanding Excel {0}',
  '{0} costed IM rows': '{0} baris IM yang sudah dihitung',
  '{0} of the rows the app can compare land on Excel’s own figure ({1} of {2}).':
    '{0} dari baris yang bisa dibandingkan sama dengan angka Excel ({1} dari {2}).',
  'What': 'Apa',
  'Rows': 'Baris',
  'No IM MASTER has been loaded for {0}.': 'IM MASTER belum dimuat untuk {0}.',
  'review queue': 'antrean review',
  'To check {0}': 'Perlu dicek {0}',
  'Nothing open.': 'Tidak ada yang terbuka.',
  '— row {0}{1}{2}': '— baris {0}{1}{2}',
  '— estimated {0} inputs': '— {0} data perkiraan',
  'Data checks': 'Pengecekan data',

  // pages/Matrix.jsx
  'Remove {0} and everything filed under it': 'Hapus {0} beserta semua isinya',
  'Confirm removing {0}': 'Konfirmasi hapus {0}',
  'Keep it': 'Tetap simpan',
  'Keep {0}': 'Tetap simpan {0}',
  'Remove {0}': 'Hapus {0}',
  'Could not load the season lists — reload the page':
    'Daftar season tidak bisa dimuat — muat ulang halaman',
  'Could not load the sheet': 'Sheet tidak bisa dimuat',
  'Weight S/M (kg)': 'Berat S/M (kg)',
  'Could not save that': 'Itu tidak bisa disimpan',
  'the move in {0}': 'pemindahan di {0}',
  'Could not open that photo': 'Foto itu tidak bisa dibuka',
  'Crop the photo of {0}': 'Crop foto {0}',
  'Drag the photo, or use the arrow keys': 'Geser foto, atau pakai tombol panah',
  'Drag the photo to move it. This is how the card will show it.':
    'Geser foto untuk memindahkannya. Seperti inilah foto tampil di kartu.',
  'Zoom': 'Zoom',
  'Whole photo': 'Foto utuh',
  'Save crop': 'Simpan crop',
  'Zoom or move the photo on the card': 'Zoom atau geser foto di kartu',
  '{0} Crop': '{0} Crop',
  'the crop of {0}': 'crop {0}',
  'Crop saved for {0}': 'Crop {0} disimpan',
  '{0} shows the whole photo': '{0} menampilkan foto utuh',
  'Could not save that crop': 'Crop itu tidak bisa disimpan',
  'Could not save the order': 'Urutan tidak bisa disimpan',
  'Could not undo that': 'Itu tidak bisa di-undo',
  'Could not do that again': 'Itu tidak bisa di-redo',
  'Could not clear the order': 'Urutan tidak bisa dihapus',
  'Undone — {0}': 'Sudah di-undo — {0}',
  'Could not add that style': 'Style itu tidak bisa ditambah',
  'the pen on {0}': 'warna pena pada {0}',
  'Could not colour that name': 'Nama itu tidak bisa diwarnai',
  'Photo added to {0}': 'Foto ditambahkan ke {0}',
  'Could not add that photo': 'Foto itu tidak bisa ditambah',
  'Photo added to {0} · {1}': 'Foto ditambahkan ke {0} · {1}',
  'the bands on {0}': 'band pada {0}',
  'Could not move that colourway': 'Colorway itu tidak bisa dipindah',
  'the highlight on {0}': 'highlight pada {0}',
  'Could not highlight that row': 'Baris itu tidak bisa di-highlight',
  '{0} locked': '{0} dikunci',
  '{0} can be edited again': '{0} bisa diedit lagi',
  'Could not change the lock': 'Kunci tidak bisa diubah',
  'the rename to {0}': 'perubahan nama menjadi {0}',
  'Could not rename that colourway': 'Nama colorway itu tidak bisa diubah',
  'Could not add that colourway': 'Colorway itu tidak bisa ditambah',
  '{0} yarn line{1}': '{0} baris benang',
  '{0} sales row{1}': '{0} baris penjualan',
  '{0} operation{1}': '{0} operasi',
  '{0} removed{1}': '{0} dihapus{1}',
  ', with {0}': ', beserta {0}',
  'Could not remove that colourway': 'Colorway itu tidak bisa dihapus',
  'Give the collection a name': 'Beri nama koleksinya',
  '{0} added to {1}': '{0} ditambahkan ke {1}',
  'Could not add that collection': 'Koleksi itu tidak bisa ditambah',
  'Could not remove that style': 'Style itu tidak bisa dihapus',
  'the reset in {0}': 'reset di {0}',
  'Could not reset the order': 'Urutan tidak bisa direset',
  'Drag to move {0} within {1}': 'Seret untuk memindah {0} di dalam {1}',
  'the note on {0}': 'catatan pada {0}',
  'Which sheet': 'Sheet yang mana',
  'Historical — its own screen': 'Historical — layar tersendiri',
  'Which view': 'Tampilan yang mana',
  'Layout': 'Tata letak',
  'Attributes': 'Atribut',
  'The prepared-steps chips: P, S, C-PB, SW-S/P, SW-R':
    'Chip langkah persiapan: P, S, C-PB, SW-S/P, SW-R',
  'The attribute rows at the foot of the card: armhole, other, Tinggi, Lebar, similar styles':
    'Baris atribut di bagian bawah kartu: armhole, lainnya, Tinggi, Lebar, style mirip',
  'Colorways': 'Colorway',
  'The tag and the color names on each card': 'Tag dan nama warna di setiap kartu',
  'Notes': 'Catatan',
  'The note strip under each photograph': 'Kolom catatan di bawah setiap foto',
  'Editing': 'Pengeditan',
  'The controls on each colourway — the pen, the highlighter, remove — and the + that adds one':
    'Kontrol di setiap colorway — pena, highlighter, hapus — dan tanda + untuk menambah',
  'Show held and discontinued': 'Tampilkan yang ditahan dan dihentikan',
  'Colours pencilled blue (discontinued for SY) or red (held for SY). Off this sheet by default — they are not for sale. Shown here so a hold can be released.':
    'Warna yang ditandai biru (dihentikan untuk SY) atau merah (ditahan untuk SY). Biasanya tidak tampil di sheet ini karena tidak dijual. Ditampilkan supaya yang ditahan bisa dilepas.',
  'Styles with {0} in the name': 'Style dengan {0} di namanya',
  'Styles whose name says none of the other three':
    'Style yang namanya tidak menyebut ketiga lainnya',
  'Styles with POODLE in the name or in the yarn column':
    'Style dengan POODLE di nama atau di kolom benang',
  'Styles sold on Shopify (SY) and nowhere else': 'Style yang hanya dijual di Shopify (SY)',
  'Styles sold from warehouse 000 and nowhere else': 'Style yang hanya dijual dari warehouse 000',
  'Styles sold on Shopify and from warehouse 000': 'Style yang dijual di Shopify dan dari warehouse 000',
  'Every style sold on Shopify (SY), also when warehouse 000 sells it too':
    'Semua style yang dijual di Shopify (SY), termasuk yang juga dijual warehouse 000',
  'Every style sold from warehouse 000, also when Shopify sells it too':
    'Semua style yang dijual dari warehouse 000, termasuk yang juga dijual di Shopify',
  'Categories': 'Kategori',
  'New / Repeat': 'Baru / Repeat',
  'Styles that did not run in any earlier season': 'Style yang belum pernah ada di season sebelumnya',
  'Styles that ran in an earlier season, also with new colours':
    'Style yang pernah ada di season sebelumnya, termasuk yang punya warna baru',
  'Read from the style name': 'Dibaca dari nama style',
  'Not accurate yet: read from the style name, so a collared cardigan can be missing':
    'Belum akurat: dibaca dari nama style, jadi kardigan berkerah bisa terlewat',
  '{0} of {1}': '{0} dari {1}',
  'e.g. CHRISTMAS COTTON': 'mis. CHRISTMAS COTTON',
  'New collection name': 'Nama koleksi baru',
  'Add': 'Tambah',
  '{0} collections in {1}': '{0} koleksi di {1}',
  'Add a collection to {0}': 'Tambah koleksi ke {0}',
  '{0} Print': '{0} Cetak',
  'No season chosen. The sheet is built one season at a time — pick one on the {0} and this opens in it.':
    'Belum ada season yang dipilih. Sheet dibuat satu season setiap kali — pilih di {0} dan sheet ini terbuka di season itu.',
  'Nothing in {0} yet. Add the first style — naming a collection that does not exist creates it.':
    'Belum ada apa pun di {0}. Tambahkan style pertama — koleksi yang belum ada akan dibuat.',
  'Nothing in {0} yet. The operator account adds the first style.':
    'Belum ada apa pun di {0}. Akun operator yang menambah style pertama.',
  'No style matches “{0}”.': 'Tidak ada style yang cocok dengan “{0}”.',
  '{0} of {1} styles · {2} column{3} filtered': '{0} dari {1} style · {2} kolom difilter',
  '{0} Clear filters': '{0} Hapus filter',
  'No style gets past the column filters.': 'Tidak ada style yang lolos filter kolom.',
  'Remove': 'Hapus',
  '{0} Reset order': '{0} Reset urutan',
  'Back to alphabetical order': 'Kembali ke urutan abjad',
  'New style in {0}': 'Style baru di {0}',
  'Adding…': 'Menambah…',
  'Import an existing style': 'Impor style yang sudah ada',
  'Add a style{0}to {1}': 'Tambah style{0}ke {1}',
  '{0} of {1} styles{2}': '{0} dari {1} style{2}',
  '{0} colour{1}{2} · {3} of {4} styles{5}': '{0} warna{2} · {3} dari {4} style{5}',
  'on {0}': 'di {0}',
  '· arranged': '· disusun',
  'Matrix Master order': 'Urutan Matrix Master',
  'Put {0} back to the Matrix Master order': 'Kembalikan {0} ke urutan Matrix Master',
  '{0} Undo': '{0} Undo',
  'Put it here': 'Taruh di sini',
  'Styles in row {0}': 'Style di baris {0}',
  'Row {0} holds up to {1}': 'Baris {0} memuat paling banyak {1}',
  'Row {0} is full. An extended picture takes two places, so reduce the number of the row first.':
    'Baris {0} penuh. Gambar yang diperlebar memakai dua tempat, jadi kurangi dulu angka barisnya.',
  'Row {0} has one place left, and the next style takes two.':
    'Baris {0} tinggal satu tempat, dan style berikutnya memakai dua.',
  'Extend {0}: twice as wide, for a front and back photo':
    'Perlebar {0}: dua kali lebar, untuk foto depan dan belakang',
  'Put {0} back to one place': 'Kembalikan {0} ke satu tempat',
  'Put the photos of {0} back to one column': 'Kembalikan foto {0} ke satu kolom',
  'One more': 'Tambah satu',
  'One less': 'Kurangi satu',
  'Undo the last move in {0} — ⌘Z, and only while this page is open':
    'Undo pemindahan terakhir di {0} — ⌘Z, hanya selama halaman ini terbuka',
  'No colour in {0} is above the black line yet. Drag one there on the Matrix Master card.':
    'Belum ada warna di atas garis hitam di {0}. Seret satu ke sana di kartu Matrix Master.',
  'No colour in {0} is recorded as selling on {1}.':
    'Tidak ada warna di {0} yang tercatat dijual di {1}.',
  'Held and discontinued colours are hidden too.':
    'Warna yang ditahan dan dihentikan juga disembunyikan.',
  'Click to see the photo': 'Klik untuk melihat foto',
  'double-click to open {0}': 'klik dua kali untuk membuka {0}',
  'Replace the photo of {0} in {1}': 'Ganti foto {0} dengan warna {1}',
  'Add a photo of {0} in {1}': 'Tambah foto {0} dengan warna {1}',
  'Replace': 'Ganti',
  'Add photo': 'Tambah foto',
  'Double-click to open {0}': 'Klik dua kali untuk membuka {0}',
  'Discontinued for SY': 'Dihentikan untuk SY',
  'Held for SY': 'Ditahan untuk SY',
  'channel not set': 'channel belum diatur',
  'Nothing to shoot': 'Tidak ada yang perlu difoto',
  'Nothing to place': 'Tidak ada yang perlu ditempatkan',
  'Nothing on {0}': 'Tidak ada di {0}',
  'here yet — no styles in': 'di sini — belum ada style di',
  'Nothing to price here yet — no styles in {0}{1}.':
    'Belum ada yang bisa diberi harga — belum ada style di {0}{1}.',
  'Drag a style here to delete it': 'Seret style ke sini untuk menghapusnya',
  'Drag a style onto the bin to delete it': 'Seret style ke tempat sampah untuk menghapusnya',
  'Nobody has written what this means yet': 'Belum ada yang menulis arti tanda ini',
  'Delete {0}?': 'Hapus {0}?',
  'It leaves every sheet and goes to CXL, at the foot of the Matrix, with everything on it. It can be restored from there.':
    'Style ini hilang dari semua sheet dan masuk ke CXL di bagian bawah Matrix, beserta semua datanya. Dari sana bisa dikembalikan.',
  '{0} Restore': '{0} Kembalikan',
  'Restore {0}': 'Kembalikan {0}',
  'Restore {0}?': 'Kembalikan {0}?',
  'It goes back to {0} with everything it had, on every sheet.':
    'Style ini kembali ke {0} dengan semua datanya, di semua sheet.',
  'It goes back to the Matrix with everything it had, on every sheet.':
    'Style ini kembali ke Matrix dengan semua datanya, di semua sheet.',
  'Yes, restore': 'Ya, kembalikan',
  '{0} is restored': '{0} sudah dikembalikan',
  '{0} is restored, except for a few details that no longer fit':
    '{0} sudah dikembalikan, kecuali beberapa detail yang tidak cocok lagi',
  'Could not restore that style': 'Style itu tidak bisa dikembalikan',
  '{0} moved to CXL': '{0} dipindahkan ke CXL',
  'Could not load CXL': 'CXL tidak bisa dimuat',
  '{0} deleted': '{0} dihapus',
  'Delete it': 'Hapus',
  'Make {0} editable?': 'Buka kunci {0}?',
  'Once it is editable, anybody who can edit styles can change or delete its information again.':
    'Setelah dibuka, siapa pun yang boleh mengedit style bisa mengubah atau menghapus isinya lagi.',
  'Yes, make it editable': 'Ya, buka kuncinya',
  'Keep it locked': 'Tetap terkunci',
  '{0} imported from {1} and linked as the same garment':
    '{0} diimpor dari {1} dan dihubungkan sebagai garmen yang sama',

  // pages/Parameter.jsx
  'Saved. {0} is costed with the new figures.':
    'Tersimpan. Biaya {0} dihitung dengan angka baru.',
  '{0} empty {1} filled from {2}. Not saved yet.':
    '{0} {1} kosong diisi dari {2}. Belum disimpan.',
  '{0} has nothing for the empty boxes.': '{0} tidak punya isi untuk kotak yang kosong.',
  'The constants this season’s formulas use. Changing one changes the cost of {0}; other seasons keep their own.{1}':
    'Konstanta yang dipakai rumus season ini. Mengubahnya akan mengubah biaya {0}; season lain tetap memakai miliknya sendiri.{1}',
  'its 1 style': '1 style-nya',
  'all its {0} styles': 'semua {0} style-nya',
  'Only the superadmin account can change them.':
    'Hanya akun superadmin yang bisa mengubahnya.',
  'An operation costs minutes ÷ 60 × labour rate × multiplier':
    'Biaya operasi = menit ÷ 60 × tarif upah × pengali',
  '1 minute = {0}{1}': '1 menit = {0}{1}',
  '26 minutes of LINK = {0}{1}': '26 menit LINK = {0}{1}',
  'box': 'kotak',
  'boxes': 'kotak',
  '{0} empty {1}. Fill from': '{0} {1} kosong. Isi dari',
  'a season…': 'sebuah season…',
  'change': 'perubahan',
  'changes': 'perubahan',
  '{0} {1} not saved': '{0} {1} belum disimpan',
  'Discard': 'Buang',
  'Change {0}?': 'Ubah {0}?',
  '{0}. This changes the cost of {1}.': '{0}. Ini mengubah biaya {1}.',
  'Yes, save': 'Ya, simpan',

  // pages/PhotoStation.jsx
  'Open the downloaded file and drag {0} into {1}.': 'Buka file yang sudah diunduh, lalu seret {0} ke {1}.',
  'Open Photo Station. At the warning, choose {0}.': 'Buka Photo Station. Di peringatan yang muncul, pilih {0}.',
  'Go to {0}, scroll down and click {1}.': 'Buka {0}, gulir ke bawah, lalu klik {1}.',
  'If it asks to read removable volumes, choose {0}. That is the shoot SSD.':
    'Kalau ditanya soal izin membaca removable volumes, pilih {0}. Itu SSD pemotretan.',
  'Open the downloaded file.': 'Buka file yang sudah diunduh.',
  'At “Windows protected your PC”, click {0}, then {1}.': 'Di “Windows protected your PC”, klik {0}, lalu {1}.',
  'Follow the installer. It does not need an administrator.':
    'Ikuti langkah pemasangannya. Tidak perlu administrator.',
  'Names the photos': 'Memberi nama foto',
  'It reads the sticker in each photo and names the file from it.':
    'Stiker di setiap foto dibaca, lalu file diberi nama sesuai stikernya.',
  'Turns RAW into JPEG': 'Mengubah RAW jadi JPEG',
  'No Photoshop or Lightroom needed.': 'Tidak perlu Photoshop atau Lightroom.',
  'Uploads to Dropbox': 'Upload ke Dropbox',
  'Every photo goes into its own style’s folder.': 'Setiap foto masuk ke folder style-nya sendiri.',
  'Brings in repeat styles': 'Memasukkan repeat style',
  'It moves their photos over from the earlier season and renames them.':
    'Fotonya dipindahkan dari season sebelumnya dan diganti namanya.',
  'Sorts the season': 'Merapikan season',
  'It sets apart the photos to edit and the colours that were cancelled.':
    'Foto yang perlu diedit dan warna yang dibatalkan dipisahkan.',
  'Checks with you first': 'Bertanya dulu',
  'You see what will happen before anything changes.': 'Yang akan terjadi terlihat dulu sebelum ada yang berubah.',
  'Could not load the downloads.': 'Daftar unduhan tidak termuat.',
  'The download did not start. Try again.': 'Unduhan tidak mulai. Coba lagi.',
  'Connect this computer?': 'Hubungkan komputer ini?',
  'Photo Station on {0} will be able to read the season’s lists, and to add and move photos in the company’s Dropbox.':
    'Photo Station di {0} akan bisa membaca daftar season, serta menambah dan memindahkan foto di Dropbox perusahaan.',
  'Yes, connect it': 'Ya, hubungkan',
  'Connecting…': 'Menghubungkan…',
  'Say yes only if you just pressed {0} in Photo Station on this computer.':
    'Klik Ya hanya kalau baru saja menekan {0} di Photo Station di komputer ini.',
  'Connect': 'Hubungkan',
  'Guests cannot connect a computer. Sign in with your own account.':
    'Tamu tidak bisa menghubungkan komputer. Masuk dengan akun sendiri.',
  'Not connected': 'Tidak dihubungkan',
  'Nothing was changed. You can close this page.': 'Tidak ada yang diubah. Halaman ini bisa ditutup.',
  'Connect a computer': 'Hubungkan komputer',
  'Open Photo Station on that computer, go to Settings and press {0}. It brings you back here.':
    'Buka Photo Station di komputer itu, masuk ke Pengaturan, lalu klik {0}. Halaman ini akan terbuka lagi.',
  'That did not work. Try again.': 'Belum berhasil. Coba lagi.',
  'Takes a shoot from the SSD to sorted folders in Dropbox, one task at a time.':
    'Membawa hasil pemotretan dari SSD ke folder yang rapi di Dropbox, satu tugas demi satu tugas.',
  'Starting…': 'Memulai…',
  'Download for {0}': 'Unduh untuk {0}',
  'Downloading. Look in your Downloads folder.': 'Sedang diunduh. Lihat di folder Downloads.',
  'Version {0} · {1}': 'Versi {0} · {1}',
  'Not available yet.': 'Belum tersedia.',
  'Install it on {0}': 'Pasang di {0}',
  'You only download it once. When there is a new version, Photo Station tells you: click {0}.':
    'Cukup diunduh sekali. Kalau ada versi baru, Photo Station memberi tahu: klik {0}.',
  'Update now': 'Update sekarang',

  // pages/PlaygroundBoard.jsx
  'Choose a season on the {0}. The board is kept per season, so there is nothing to open without one.':
    'Pilih season di {0}. Papan ini disimpan per season, jadi tidak ada yang bisa dibuka tanpa season.',

  // pages/PrintSheet.jsx
  'Grid, 5 across': 'Kisi, 5 ke samping',
  'One row': 'Satu baris',
  '{0} Back': '{0} Kembali',
  'Page layout': 'Tata letak halaman',
  'Cards per page': 'Kartu per halaman',
  '{0} per page': '{0} per halaman',
  '{0} per page needs {1} rows — about {2}mm each, and the page holds {3}. Try {4} per page.':
    '{0} per halaman butuh {1} baris — masing-masing sekitar {2}mm, dan halaman muat {3}. Coba {4} per halaman.',
  'Estimated from the blocks every card carries; a style with many colourways runs taller still':
    'Diperkirakan dari blok yang ada di setiap kartu; style dengan banyak colorway akan lebih tinggi',
  '{0}mm cards · {1}pt — too small to print':
    'kartu {0}mm · {1}pt — terlalu kecil untuk dicetak',
  'Office printers stop resolving type below about 6pt on plain paper':
    'Printer kantor tidak bisa mencetak jelas huruf di bawah sekitar 6pt di kertas biasa',
  'Put the cards back in their original order': 'Kembalikan kartu ke urutan awal',
  '{0} styles · {1} page{2}': '{0} style · {1} halaman',
  'Details': 'Detail',
  'No sales loaded for this period.': 'Belum ada penjualan yang dimuat untuk periode ini.',
  'Nothing has been fetched for {0} to {1}, so every quantity below is blank — it does not mean these styles sold nothing.':
    'Belum ada data yang diambil untuk {0} sampai {1}, jadi semua jumlah di bawah kosong — bukan berarti style ini tidak terjual.',
  'This sheet has no period, so there is nothing to look up. Add a date range to the report.':
    'Sheet ini tidak punya periode, jadi tidak ada yang bisa dicari. Tambahkan rentang tanggal di report.',
  'Loaded so far: {0}': 'Sudah dimuat: {0}',
  '{0} to {1}': '{0} sampai {1}',
  'No repeat colouring on this sheet.': 'Tidak ada warna repeat di sheet ini.',
  'The report has no SY threshold, so there is no line between “sold enough” and “did not”.':
    'Report tidak punya batas SY, jadi tidak ada garis antara “cukup terjual” dan “tidak”.',
  '{0} has not been imported, so nothing can be marked as repeating into it. Every style would read as “not repeating”, which is not the same as a decision to drop it.':
    '{0} belum diimpor, jadi tidak ada yang bisa ditandai sebagai repeat ke sana. Semua style akan terbaca “tidak repeat”, dan itu bukan keputusan untuk menghentikannya.',
  'Nothing to print for this selection.': 'Tidak ada yang bisa dicetak untuk pilihan ini.',

  // pages/ProtoTap.jsx
  'Only the data entry, checker and superadmin accounts fill in ProtoTap':
    'Hanya akun data entry, checker dan superadmin yang mengisi ProtoTap',
  'Could not load ProtoTap': 'ProtoTap tidak bisa dimuat',
  '{0} New ProtoTap': '{0} ProtoTap baru',
  'No ProtoTap yet': 'Belum ada ProtoTap',
  'Yarn {0}': 'Benang {0}',
  'Ply of yarn {0}': 'Ply benang {0}',
  'Remove yarn {0}': 'Hapus benang {0}',
  'Could not load this ProtoTap': 'ProtoTap ini tidak bisa dimuat',
  'Input into the IM': 'Masukkan ke IM',
  '{0} is in the IM': '{0} sudah masuk IM',
  'That did not save': 'Itu tidak tersimpan',
  '{0} ProtoTap list': '{0} Daftar ProtoTap',
  'New ProtoTap': 'ProtoTap baru',
  'Open style': 'Buka style',
  'Temporary name': 'Nama sementara',
  'Final name': 'Nama final',
  'Test color': 'Warna test',
  'Body': 'Badan',
  '{0} Yarn': '{0} Benang',
  'Input first': 'Input dulu',

  // sections/OtherTags.jsx, and the Other row of a card
  '“{0}” is not added yet. Press Add, or pick a tag.':
    '“{0}” belum ditambahkan. Tekan Tambah, atau pilih tag.',
  'Type a tag': 'Ketik tag',
  'Type a tag, or pick below': 'Ketik tag, atau pilih di bawah',
  'Tags': 'Tag',
  'Other tags of {0}': 'Tag lain untuk {0}',
  'Other tags of {0}: {1}': 'Tag lain untuk {0}: {1}',
  'What the name does not say, like FAIR ISLE or FLAG. The Other filter finds the style by it.':
    'Yang tidak disebut di namanya, seperti FAIR ISLE atau FLAG. Filter Lainnya menemukan style lewat tag ini.',
  'Other': 'Lainnya',
  'Other: {0}': 'Lainnya: {0}',
  '+ Other': '+ Lainnya',
  'Add a tag, like FAIR ISLE or FLAG': 'Tambah tag, seperti FAIR ISLE atau FLAG',

  // sections/SuggestSimilar.jsx
  'Suggest': 'Sarankan',
  'In the list': 'Sudah di daftar',
  'Could not load the suggestions': 'Saran tidak bisa dimuat',
  'Suggested similar styles': 'Saran style yang mirip',
  'The past styles closest to what you entered. Tick any you want, or none.':
    'Style lama yang paling mirip dengan yang Anda isi. Centang yang Anda mau, atau tidak sama sekali.',
  'No past style is close enough yet. Fill in the base body, or the yarn, gauge and armhole, and try again.':
    'Belum ada style lama yang cukup mirip. Isi base body, atau benang, gauge dan armhole, lalu coba lagi.',
  'Input': 'Input',
  'Leave without Input?': 'Keluar tanpa Input?',
  'What you changed here is not in the IM yet.': 'Yang diubah di sini belum masuk ke IM.',
  'Leave': 'Keluar',
  'Stay': 'Tetap di sini',

  // pages/ReleasePlan.jsx
  'Could not load the release plan': 'Release plan tidak bisa dimuat',
  'Release plan synced': 'Release plan sudah disinkronkan',
  'Sync failed': 'Sinkronisasi gagal',
  'Plan': 'Rencana',
  'Releases': 'Rilis',
  'Choose a season on the main menu.': 'Pilih season di menu utama.',
  '· not set up': '· belum diatur',
  '{0} SY-AV, planned on the board': '{0} SY-AV, direncanakan di papan',
  'Shoot photos': 'Foto shoot',
  '· {0} double · {1} repeat colour': '· {0} dobel · {1} warna repeat',
  '· {0} waiting to be copied': '· {0} menunggu disalin',
  '{0} Upload photo': '{0} Unggah foto',
  'Syncing…': 'Menyinkronkan…',
  'Sync': 'Sinkronkan',
  'Last synced {0}': 'Terakhir disinkronkan {0}',
  'Not synced yet': 'Belum pernah disinkronkan',
  '· syncs by itself every {0} min': '· sinkron otomatis setiap {0} menit',
  '· {0} need{1} checking': '· {0} perlu dicek',
  '· Last sync failed: {0}': '· Sinkronisasi terakhir gagal: {0}',
  '{0} Needs checking ({1}){2}': '{0} Perlu dicek ({1}){2}',
  'Cancelled': 'Dibatalkan',
  '{0} style{1}': '{0} style',
  'Nothing planned yet — drag styles onto this release in Plan.':
    'Belum ada rencana — seret style ke rilis ini di Rencana.',
  'Could not save the note': 'Catatan tidak bisa disimpan',
  'Open in the style editor': 'Buka di style editor',
  'Not on SY': 'Tidak di SY',
  'SY colours': 'Warna SY',
  'Show {0}': 'Tampilkan {0}',
  '{0} — no photo': '{0} — tidak ada foto',
  'From the sheet\'s INDEX': 'Dari INDEX di sheet',
  'A note on this style in this release': 'Catatan untuk style ini di rilis ini',
  'Edit the note': 'Ubah catatan',
  '+ Note': '+ Catatan',

  // pages/Report.jsx
  'from {0}': 'dari {0}',
  'up to {0}': 'sampai {0}',
  'Pick a season': 'Pilih season',
  'Historical matrix — {0}': 'Historical matrix — {0}',
  '{0}, all collections': '{0}, semua koleksi',
  'Report created — fetching sales…': 'Report dibuat — mengambil data penjualan…',
  'Sales loaded — {0}{1}': 'Penjualan dimuat — {0}{1}',
  ', {0} unmatched': ', {0} tidak cocok',
  'Report saved, but the fetch failed: {0}':
    'Report tersimpan, tetapi pengambilan data gagal: {0}',
  'Approved by?': 'Disetujui oleh?',
  'Sent back by?': 'Dikembalikan oleh?',
  'Anything to add?': 'Ada tambahan?',
  'Sent for approval': 'Dikirim untuk persetujuan',
  'Approved': 'Disetujui',
  'Sent back': 'Dikembalikan',
  'Reopened': 'Dibuka lagi',
  'Sales period': 'Periode penjualan',
  'SY Threshold': 'Batas SY',
  '000 Wholesale Threshold': 'Batas 000 Wholesale',
  'Prepared by': 'Disiapkan oleh',
  'Fetching sales…': 'Mengambil penjualan…',
  'Run': 'Jalankan',
  'Nothing in {0}{1} yet.': 'Belum ada apa pun di {0}{1}.',
  'These dates have not been pulled yet — press Run.':
    'Tanggal ini belum pernah diambil — tekan Jalankan.',
  'Set a period and press Run for the figures.':
    'Tentukan periode lalu tekan Jalankan untuk melihat angkanya.',
  'No style answers the filter.': 'Tidak ada style yang cocok dengan filter.',
  'Nothing run yet.': 'Belum ada yang dijalankan.',
  'The period this report covers': 'Periode yang dicakup report ini',
  'WHS 000 highlight threshold': 'Batas highlight WHS 000',
  'SY highlight threshold': 'Batas highlight SY',
  'Printable review sheet': 'Sheet review siap cetak',
  'Print {0}': 'Cetak {0}',
  'Export this report as CSV': 'Export report ini sebagai CSV',
  '{0} Submit': '{0} Ajukan',
  '{0} Approve': '{0} Setujui',
  '{0} Send back': '{0} Kembalikan',
  '{0} Reopen': '{0} Buka lagi',
  'Delete report': 'Hapus report',
  'Prepared by {0}': 'Disiapkan oleh {0}',
  'Prepared': 'Disiapkan',
  '· submitted {0}': '· diajukan {0}',
  '· {0} by {1} {2}{3}': '· {0} oleh {1} {2}{3}',
  'someone': 'seseorang',
  'Delete this run?': 'Hapus report ini?',
  '“{0}” will be removed. The styles it covers are not affected.':
    '“{0}” akan dihapus. Style di dalamnya tidak terpengaruh.',
  'Delete': 'Hapus',

  // pages/SalesforceSync.jsx
  '{0} This is the list of styles that would go to Salesforce. The connection is not built, and what is ticked here is not stored. When it is built, a rep sample goes with {1} on the end of its SKU.':
    '{0} Ini daftar style yang akan dikirim ke Salesforce. Koneksinya belum dibuat, dan centang di sini tidak disimpan. Setelah dibuat, sample rep dikirim dengan {1} di akhir SKU-nya.',
  'Nothing is sent anywhere yet.': 'Belum ada yang dikirim ke mana pun.',
  '{0} of {1} style{2} picked': '{0} dari {1} style dipilih',
  '· {0} colour{1} left out': '· {0} warna tidak ikut',
  'Pick only the rep sample colours — the band above the thin black line on the Matrix Master card — and leave everything else out':
    'Pilih hanya warna sample rep — bagian di atas garis hitam tipis pada kartu Matrix Master — dan tinggalkan yang lain',
  'Pick every colour that sells on SY, and leave the rest out':
    'Pilih semua warna yang dijual di SY, tinggalkan sisanya',
  'Pick every colour that sells on 000, and leave the rest out':
    'Pilih semua warna yang dijual di 000, tinggalkan sisanya',
  '{0} Send to Salesforce': '{0} Kirim ke Salesforce',
  'Not connected to Salesforce yet — this is the list, not the link':
    'Belum terhubung ke Salesforce — ini baru daftarnya',
  'The styles could not be loaded — reload the page.':
    'Style tidak bisa dimuat — muat ulang halaman.',
  'No style by that name.': 'Tidak ada style dengan nama itu.',
  'No styles in this season yet.': 'Belum ada style di season ini.',
  'No warehouse': 'Tanpa warehouse',
  'Not sent': 'Tidak dikirim',
  'No colourways yet, so there is nothing of this style to send.':
    'Belum ada colorway, jadi tidak ada yang bisa dikirim dari style ini.',
  'This style is left out, so none of its colours go':
    'Style ini tidak ikut, jadi warnanya juga tidak dikirim',
  '{0} on the Matrix card, so SY-AV leaves it out':
    '{0} di kartu Matrix, jadi tidak masuk SY-AV',
  'No channel': 'Tanpa channel',
  'Rep Sample': 'Sample Rep',
  'The sample the rep carries — the band above the thin black line on the Matrix Master card. Sent as one, its SKU carries -S on the end. Press to {0}.':
    'Sample yang dibawa rep — bagian di atas garis hitam tipis pada kartu Matrix Master. Jika dikirim sebagai sample, SKU-nya berakhiran -S. Tekan untuk {0}.',
  'send it as an ordinary colour instead': 'mengirimnya sebagai warna biasa',
  'send it as the sample': 'mengirimnya sebagai sample',

  // pages/Spec.jsx
  'No sheet yet': 'Belum ada sheet',
  '{0} measurement{1}': '{0} ukuran',
  '{0} pola piece{1}': '{0} potongan pola',
  'Started, still empty': 'Sudah dimulai, masih kosong',
  'One sheet per style: the measurements drawn on the garment, X/S to X/L graded by the Grading St2 standard, the notes, and the pola pieces. Sheets save as you work.':
    'Satu sheet per style: ukuran yang digambar di garmen, X/S sampai X/L menurut standar Grading St2, catatan, dan potongan pola. Sheet tersimpan sambil dikerjakan.',
  'New pola from scratch': 'Pola baru dari awal',
  'Open the worked example': 'Buka contoh jadi',
  'A copy of the AUTUMN LEAF CREW CHUNKY paper spec, to see how a finished sheet looks':
    'Salinan spec kertas AUTUMN LEAF CREW CHUNKY, untuk melihat bentuk sheet yang sudah selesai',
  'Choose a season on the {0} to see its styles.':
    'Pilih season di {0} untuk melihat style-nya.',
  'Find a style, code or collection': 'Cari style, kode atau koleksi',
  'All {0} styles': 'Semua {0} style',
  'With a sheet ({0})': 'Dengan sheet ({0})',
  'Without a sheet ({0})': 'Tanpa sheet ({0})',
  'No style matches.': 'Tidak ada style yang cocok.',
  'Code': 'Kode',
  'On the sheet': 'Di sheet',
  'Last revision': 'Revisi terakhir',
  'Saved': 'Disimpan',
  'Start': 'Mulai',
  'Loose sheets': 'Sheet lepas',
  'Started from scratch, not a style\'s yet.': 'Dimulai dari awal, belum milik style mana pun.',
  'Name': 'Nama',
  'Delete this sheet?': 'Hapus sheet ini?',
  '"{0}" and everything drawn on it will be gone. Export it first to keep a copy.':
    '"{0}" dan semua gambarnya akan hilang. Export dulu kalau ingin menyimpan salinannya.',
  'Saved {0}': 'Tersimpan {0}',
  'Not saved: someone else saved this sheet':
    'Tidak tersimpan: orang lain sudah menyimpan sheet ini',
  'Not saved: {0}': 'Tidak tersimpan: {0}',
  'Started from {0} {1}. Undo brings the empty sheet back.':
    'Dimulai dari {0} {1}. Undo mengembalikan sheet kosong.',
  'Could not open that sheet: {0}': 'Sheet itu tidak bisa dibuka: {0}',
  'Saves with your first change': 'Tersimpan saat ada perubahan pertama',
  'Someone else saved this sheet after you opened it. Your changes are not saved yet.':
    'Orang lain menyimpan sheet ini setelah Anda membukanya. Perubahan Anda belum tersimpan.',
  'Load theirs': 'Muat versi mereka',
  'Save mine over theirs': 'Simpan versi saya',
  'Changes made on this computer at {0} never reached the server.':
    'Perubahan yang dibuat di komputer ini pada {0} tidak sampai ke server.',
  'Unsaved changes brought back': 'Perubahan yang belum tersimpan dikembalikan',
  'Bring them back': 'Kembalikan',
  'All sheets': 'Semua sheet',

  // pages/StyleEditor.jsx
  'The style itself is the operator account’s — its name, season, warehouse, photo and code. Yours fills in the sections.':
    'Data style ini milik akun operator — nama, season, warehouse, foto dan kode. Akun Anda mengisi bagian-bagiannya.',
  'This part is filled in by the data entry and checking accounts. Yours can change everything else on the style.':
    'Bagian ini diisi oleh akun data entry dan checker. Akun Anda bisa mengubah yang lainnya di style ini.',
  'This style is locked, so nothing on it can be changed or deleted. Turn the lock off at the top to edit it.':
    'Style ini terkunci, jadi isinya tidak bisa diubah atau dihapus. Matikan kuncinya di atas untuk mengedit.',
  'Something in this section is waiting for you': 'Ada yang perlu diisi di bagian ini',
  'Pieces per Box': 'Pcs per Box',
  'Packaging': 'Kemasan',
  'The content code is entered by the data entry account and confirmed by the checking one.':
    'Kode content diisi akun data entry dan dikonfirmasi akun checker.',
  'The gauge code is entered by the data entry account.':
    'Kode gauge diisi oleh akun data entry.',
  'The style number is the checking account’s.': 'Nomor style adalah tugas akun checker.',
  'The garment’s photo': 'Foto garmen',
  '{0} and {1}': '{0} dan {1}',
  'Save or discard your changes first, then lock it':
    'Simpan atau buang perubahan dulu, baru kunci',
  'the last change': 'perubahan terakhir',
  'the {0} sizes': 'size {0}',
  'the photo request': 'permintaan foto',
  'taking the photo request off': 'pembatalan permintaan foto',
  'Please enter a style name first': 'Isi nama style dulu',
  'Draft saved': 'Draft tersimpan',
  'Style saved': 'Style tersimpan',
  'Not set': 'Belum diatur',
  'FAF — finishing at factory': 'FAF — finishing di pabrik',
  'FAH — finishing at home': 'FAH — finishing di rumah',
  'Where this garment is finished. It is read off the style wherever the question is asked, so it is worth being sure.':
    'Tempat finishing garmen ini. Dibaca dari style setiap kali dibutuhkan, jadi sebaiknya dipastikan.',
  'Yes, set it': 'Ya, atur',
  '{0} this style on {1}?': '{0} style ini di {1}?',
  'Stop selling': 'Berhenti menjual',
  'The colourways follow the style, so this changes which availability sheets they are on.':
    'Colorway mengikuti style, jadi ini mengubah availability sheet tempat warna-warna itu muncul.',
  'Yes, sell it there': 'Ya, jual di sana',
  'Yes, take it off': 'Ya, lepas',
  'the style name': 'nama style',
  '{0} of {1} colours differ': '{0} dari {1} warna berbeda',
  '{0} colours, none set': '{0} warna, belum ada yang diatur',
  '{0} of {1} colours not set': '{0} dari {1} warna belum diatur',
  'all {0} colours match': 'semua {0} warna sama',
  'the check on {0}': 'pengecekan pada {0}',
  'Locked{0}{1}': 'Terkunci{0}{1}',
  '. Press to make it editable again.': '. Tekan supaya bisa diedit lagi.',
  'Lock this style so nothing on it can be changed or deleted':
    'Kunci style ini supaya tidak bisa diubah atau dihapus',
  'Editable. The operator account can lock it.': 'Bisa diedit. Akun operator bisa menguncinya.',
  'Locked': 'Terkunci',
  'Editable': 'Bisa diedit',
  'Its ProtoTap, marked Final': 'ProtoTap-nya, sudah ditandai Final',
  'Open its ProtoTap': 'Buka ProtoTap-nya',
  'Loading style': 'Memuat style',
  'Show the photo, the warehouse and the rest': 'Tampilkan foto, warehouse dan lainnya',
  'Fold this down to the season and the name': 'Lipat sampai tinggal season dan nama',
  'New style': 'Style baru',
  'Category — the season\'s': 'Kategori — dari season',
  'Season number — the season\'s': 'Nomor season — dari season',
  'Content code': 'Kode content',
  'Confirm the content code is right': 'Konfirmasi kode content sudah benar',
  'Un-confirm the content code': 'Batalkan konfirmasi kode content',
  'Confirm the content code': 'Konfirmasi kode content',
  'Gauge code': 'Kode gauge',
  'Style letter — the season\'s': 'Huruf style — dari season',
  'Style number': 'Nomor style',
  'Style number — the checking account types this': 'Nomor style — diketik oleh akun checker',
  'Typed by hand, and it wins over the parts{0}':
    'Diketik manual, dan dipakai menggantikan bagian-bagiannya{0}',
  '— they make {0}': '— yang membentuk {0}',
  'SKU code': 'Kode SKU',
  'Photo of': 'Foto dari',
  'the garment': 'garmen',
  'Which colour’s photo to show': 'Foto warna mana yang ditampilkan',
  'Style photo': 'Foto style',
  'No photo of {0} yet': 'Belum ada foto {0}',
  'No photo yet': 'Belum ada foto',
  'photo of {0}': 'foto {0}',
  'photo': 'foto',
  'Needs a new photo?': 'Perlu foto baru?',
  'Save the style first — this colour has no row yet':
    'Simpan style dulu — warna ini belum punya baris',
  'Clear NEED NEW PHOTO on {0}': 'Hapus NEED NEW PHOTO pada {0}',
  'the garment’s photo': 'foto garmen',
  'Flag {0} for the photographer': 'Tandai {0} untuk fotografer',
  'Clear': 'Hapus',
  'Mark': 'Tandai',
  'Approximate, from the name': 'Perkiraan, dari namanya',
  'No colour matched': 'Tidak ada warna yang cocok',
  '{0} Show in Matrix': '{0} Lihat di Matrix',
  'Open this style on one of the matrices': 'Buka style ini di salah satu matrix',
  '{0} Show in IM': '{0} Lihat di IM',
  'Open this season\'s IM at this style': 'Buka IM season ini di style ini',
  '{0} Delete style': '{0} Hapus style',
  'Delete this style and everything on it': 'Hapus style ini dan semua isinya',
  'Read only': 'Hanya baca',
  'Looking at the seasons this garment ran in': 'Mencari season tempat garmen ini pernah ada',
  'Ran in {0}, the same half of the year as this one':
    'Ada di {0}, paruh tahun yang sama dengan yang ini',
  'Ran before, most recently in {0}': 'Pernah ada, terakhir di {0}',
  'No earlier season for this garment': 'Tidak ada season sebelumnya untuk garmen ini',
  'Carried over from {0}, the season straight before this one':
    'Lanjutan dari {0}, season tepat sebelum ini',
  'Still to decide: {0}': 'Belum diputuskan: {0}',
  'e.g. MAUI CHUNKY CREW COTTON': 'mis. MAUI CHUNKY CREW COTTON',
  'Different SY name': 'Nama SY berbeda',
  'The name this style is listed under on the web store, when it is not the one above':
    'Nama style ini di web store, kalau tidak sama dengan yang di atas',
  'Not sold on SY — tick SY to set this': 'Tidak dijual di SY — centang SY untuk mengisinya',
  'Different SY name is ticked, so the store name wants typing — or untick it':
    'Nama SY berbeda dicentang, jadi nama di store perlu diketik — atau hapus centangnya',
  'e.g. MAUI CREW': 'mis. MAUI CREW',
  'Must be filled for salesforce purposes': 'Harus diisi untuk keperluan Salesforce',
  'Pick or type new': 'Pilih atau ketik baru',
  'This style sells on SY, so it needs the collection it sits in on the store':
    'Style ini dijual di SY, jadi perlu koleksi tempatnya di store',
  'The collection this style sits in on the web store': 'Koleksi tempat style ini di web store',
  'Every colour has a warehouse of its own, on the BOM below. Setting this one asks first, then sets them all.':
    'Setiap warna punya warehouse sendiri, di BOM di bawah. Mengubah yang ini akan bertanya dulu, lalu mengubah semuanya.',
  'Nobody has said where this garment sells. The colours, the sheets and the prices all follow it.':
    'Belum ada yang menentukan di mana garmen ini dijual. Warna, sheet dan harga semuanya mengikutinya.',
  'What the two boxes beside it add up to — the value the IM and every sheet read':
    'Gabungan dari dua kotak di sebelahnya — nilai yang dibaca IM dan semua sheet',
  'Ticked: this style is made up to X/L. Untick it and it stops at M/L: the X/L size is taken off when you save, and the Pricing Matrix card prints NO X/L.':
    'Dicentang: style ini dibuat sampai X/L. Kalau tidak dicentang, berhenti di M/L: size X/L dihapus saat disimpan, dan kartu Pricing Matrix mencetak NO X/L.',
  'The sizes this style is graded for': 'Size yang dibuat untuk style ini',
  'Select Section': 'Pilih Bagian',
  'Style sections': 'Bagian style',
  '{0} Locked': '{0} Terkunci',
  'The yarn lines are entered by the data entry and checking accounts. You can name a colour, add one and link it to a past one.':
    'Baris benang diisi oleh akun data entry dan checker. Anda bisa memberi nama warna, menambahnya, dan menghubungkannya ke warna lama.',
  'This part is filled in by the data entry and checking accounts.':
    'Bagian ini diisi oleh akun data entry dan checker.',
  'Yarn lines read only': 'Baris benang hanya bisa dibaca',
  'Sections and save': 'Bagian dan simpan',
  'Leave without saving?': 'Keluar tanpa menyimpan?',
  'Everything you changed since the last save will be lost.':
    'Semua yang diubah sejak simpan terakhir akan hilang.',
  'Discard changes': 'Buang perubahan',
  'Save changes': 'Simpan perubahan',
  'Leave it': 'Biarkan',
  'this style': 'style ini',
  'It was locked{0}. Once it is editable, anybody who can edit styles can change or delete its information again.':
    'Style ini dikunci{0}. Setelah dibuka, siapa pun yang boleh mengedit style bisa mengubah atau menghapus isinya lagi.',
  'Photo saved': 'Foto tersimpan',
  '{0} still flagged NEED NEW PHOTO. Take the flag off?':
    '{0} masih ditandai NEED NEW PHOTO. Lepas tandanya?',
  'Leave it up': 'Biarkan tandanya',

  // palette.js
  'The number': 'Nomor',
  '000 only': 'Hanya 000',
  'SY only': 'Hanya SY',
  'Above the photo': 'Di atas foto',
  'Ran in the two previous seasons': 'Ada di dua season sebelumnya',
  'Not sure it is a repeat': 'Belum pasti repeat',
  'Colourway font colour': 'Warna huruf colorway',
  'New colour': 'Warna baru',
  'New colour, 000 only': 'Warna baru, hanya 000',
  'Repeat colour, 000 only': 'Warna repeat, hanya 000',
  'Discontinued colour for SY': 'Warna yang dihentikan untuk SY',
  'Year round colour': 'Warna sepanjang tahun',
  'Hold colour for SY': 'Warna yang ditahan untuk SY',
  'Colourway row': 'Baris colorway',
  'Nothing said about it': 'Belum ada keterangan',
  'Marked by hand — not final': 'Ditandai manual — belum final',
  'Marked by hand': 'Ditandai manual',
  'Green bar': 'Garis hijau',
  'Amber bar': 'Garis kuning',
  'Blue bar': 'Garis biru',
  'Purple band': 'Band ungu',
  'Sales verdicts': 'Penilaian penjualan',
  'Over the threshold, repeating': 'Di atas batas, repeat',
  'Over the threshold, not repeating': 'Di atas batas, tidak repeat',
  'Under the threshold, repeating': 'Di bawah batas, repeat',

  // releasePlan.js
  'No date yet': 'Belum ada tanggal',
  'INDEX row {0}: no style called “{1}” in this season':
    'Baris INDEX {0}: tidak ada style bernama “{1}” di season ini',
  'INDEX row {0}: “{1}” (for {2}) is not a tab in the sheet':
    'Baris INDEX {0}: “{1}” (untuk {2}) bukan tab di sheet',
  'INDEX row {0}: {1} styles are called “{2}”; all are shown':
    'Baris INDEX {0}: ada {1} style bernama “{2}”; semuanya ditampilkan',
  '{0}: the Marketing Calendar has no release on {1}, so it is shown on its own':
    '{0}: Marketing Calendar tidak punya rilis pada {1}, jadi ditampilkan terpisah',
  '{0}: the Marketing Calendar has {1} releases on {2}; its styles went to the first':
    '{0}: Marketing Calendar punya {1} rilis pada {2}; style-nya masuk ke yang pertama',
  'The colour photos could not be listed, so the last list was kept: {0}':
    'Foto warna tidak bisa dibaca, jadi daftar terakhir dipakai: {0}',
  'Dropbox has double photos in “{0}”, and no style of this season is called that':
    'Dropbox punya foto dobel di “{0}”, tetapi tidak ada style season ini dengan nama itu',
  'No date': 'Tanpa tanggal',
  '{0}, with {1}': '{0}, dengan {1}',

  // sections/AddStyle.jsx
  'Collection for the new style': 'Koleksi untuk style baru',
  'Add style': 'Tambah style',

  // sections/AddStyleButton.jsx
  'Only the checker and superadmin accounts add a new style here, for now.':
    'Untuk sekarang, hanya akun checker dan superadmin yang menambah style baru di sini.',
  'Add a new style to IM (Database)': 'Tambah style baru ke IM (Database)',
  'Open a blank style and add it to the database':
    'Buka style kosong dan tambahkan ke database',
  'Add a new style{0}': 'Tambah style baru{0}',
  'to IM (Database)': 'ke IM (Database)',

  // sections/Blueprint.jsx
  'Neck': 'Leher',
  'Collar and neckband': 'Kerah dan neckband',
  'Front and back panels': 'Panel depan dan belakang',
  'Sleeves': 'Lengan',
  'Both sleeves': 'Kedua lengan',
  'Cuffs': 'Manset',
  'Both sleeve ribs': 'Kedua rib lengan',
  'Hem rib': 'Rib bawah',
  'The bottom band': 'Band bagian bawah',
  ', {0} yarn lines': ', {0} baris benang',
  ', no yarns yet': ', belum ada benang',
  'Pullover — pick a part': 'Pullover — pilih satu bagian',

  // sections/BomSection.jsx
  'No colorways yet — a yarn belongs to a colour, so add one on the BOM tab before placing yarns on the drawing.':
    'Belum ada colorway — benang selalu milik satu warna, jadi tambahkan warna di tab BOM sebelum menempatkan benang di gambar.',
  '{0} yarn{1} on this colourway{2} for the whole garment, not a part. They stay on the BOM tab.':
    '{0} benang di colorway ini{2} untuk seluruh garmen, bukan satu bagian. Tetap ada di tab BOM.',
  'No yarn on the {0} yet.': 'Belum ada benang di {0}.',
  'Percentage': 'Persentase',
  'Pick a yarn or type a new one': 'Pilih benang atau ketik yang baru',
  'Remove yarn line': 'Hapus baris benang',
  '+ yarn on the {0}': '+ benang di {0}',
  'No colorways yet — add the first colour combination for this style.':
    'Belum ada colorway — tambahkan kombinasi warna pertama untuk style ini.',
  'Every screen matches this colour by its name, so a colour without one is a colour nothing can find':
    'Setiap layar mencocokkan warna ini dari namanya, jadi warna tanpa nama tidak bisa ditemukan',
  'e.g. BREAKER WHITE/MYKONOS': 'mis. BREAKER WHITE/MYKONOS',
  'Taking a saved colour off takes its yarn lines with it, so it is done by the data entry and checking accounts':
    'Menghapus warna yang sudah tersimpan ikut menghapus baris benangnya, jadi dilakukan oleh akun data entry dan checker',
  '{0} on {1} ({2})': '{0} di {1} ({2})',
  'Linked by hand': 'Dihubungkan manual',
  'Unlink {0} ({1})': 'Lepas hubungan {0} ({1})',
  'Undo this link — {0} goes back to being matched on the name':
    'Lepas hubungan ini — {0} kembali dicocokkan dari namanya',
  'Not the same colour as {0}\'s {1}': 'Bukan warna yang sama dengan {1} milik {0}',
  'Link a past colour': 'Hubungkan warna lama',
  'Which colour is it?': 'Warna yang mana?',
  '{0} Link a past colour': '{0} Hubungkan warna lama',
  'Say this colour ran before under another name, on a season linked above':
    'Tandai bahwa warna ini pernah ada dengan nama lain, di season yang dihubungkan di atas',
  'The colour this garment is shown in — above the black rule on the Matrix card. Drag the row there to change it.':
    'Warna yang dipakai untuk menampilkan garmen ini — di atas garis hitam pada kartu Matrix. Seret barisnya di sana untuk mengubahnya.',
  'Marked on the Matrix card, which takes this colour off SY — the SY-AV sheet drops it too. Change the pen there to put it back.':
    'Ditandai di kartu Matrix, sehingga warna ini keluar dari SY — sheet SY-AV juga tidak memuatnya. Ganti warna penanya di sana untuk mengembalikan.',
  '{0} on the Matrix card, so it is not sold there. Change the pen to put it back.':
    '{0} di kartu Matrix, jadi tidak dijual di sana. Ganti warna penanya untuk mengembalikan.',
  'This style sells through {0} only, so every colour of it does':
    'Style ini hanya dijual lewat {0}, jadi semua warnanya juga',
  'Set by the data entry and checking accounts': 'Diatur oleh akun data entry dan checker',
  'This style does not sell through {0}': 'Style ini tidak dijual lewat {0}',
  'Yarns / BOM (same for every size){0}': 'Benang / BOM (sama untuk semua size){0}',
  'Confirm these yarn lines are right': 'Konfirmasi baris benang ini sudah benar',
  'Part': 'Bagian',
  'Part of the garment': 'Bagian garmen',
  '+ yarn line': '+ baris benang',
  'This colour has no yarn line yet': 'Warna ini belum punya baris benang',
  'Reason': 'Alasan',
  'This colour was substituted, and the sales history keeps the reason':
    'Warna ini diganti, dan riwayat penjualan menyimpan alasannya',
  'e.g. yarn volume short': 'mis. jumlah benang kurang',
  '{0} → {1} · kept for sales history': '{0} → {1} · disimpan untuk riwayat penjualan',
  'This colour': 'Warna ini',
  '+ Add color': '+ Tambah warna',
  'How to read the BOM': 'Cara membaca BOM',

  // sections/CostingInput.jsx
  'Use': 'Pakai',
  'Type in the {0} the costing is using now': 'Isi {0} yang sedang dipakai costing',
  '· {0} right within 10%': '· {0} tepat dalam 10%',
  'Loading the costing…': 'Memuat costing…',
  'Save the style first; its costing starts then.':
    'Simpan style dulu; costing-nya mulai setelah itu.',
  'Costing input': 'Input costing',
  'Preview — not saved': 'Pratinjau — belum disimpan',
  'Working…': 'Menghitung…',
  'Type S/M only — the other sizes follow, as the IM grades them. An empty box is costed on the estimate under it.':
    'Isi S/M saja — size lain mengikuti, sesuai perhitungan IM. Kotak kosong dihitung dengan perkiraan di bawahnya.',
  'Weight S/M': 'Berat S/M',
  'kg, pre-component': 'kg, sebelum komponen',
  'the finished weight on the Matrix is {0}': 'berat jadi di Matrix adalah {0}',
  '· not on the ratios (typed by hand)': '· tidak mengikuti rasio (diketik manual)',
  'X/S as a share of S/M{0}. On the IM, Fall styles mostly use 0.92; in Spring, COTTON and CHUNKY COTTON mostly 0.90, other yarns 0.92.':
    'X/S sebagai bagian dari S/M{0}. Di IM, style Fall kebanyakan memakai 0.92; di Spring, COTTON dan CHUNKY COTTON kebanyakan 0.90, benang lain 0.92.',
  ', as the estimate grades it': ', sesuai perkiraan',
  'weight': 'berat',
  'Material': 'Material',
  'yarn price': 'harga benang',
  'e.g. COTTON ACRYLIC': 'mis. COTTON ACRYLIC',
  'material': 'material',
  'PROD line, this season': 'Lini PROD, season ini',
  'minutes': 'menit',
  '— standard, with {0}': '— standar, dengan {0}',
  '— the standard set': '— set standar',
  'operations': 'operasi',
  'other sizes +2 / −2 / −4': 'size lain +2 / −2 / −4',
  '· packed by hand, not on the steps': '· dikemas manual, tidak mengikuti selisih itu',
  'pieces per box': 'pcs per box',
  'cm, L × D × H': 'cm, P × L × T',
  'The box is set automatically and is not typed in': 'Box diatur otomatis dan tidak diketik',
  '× the season\'s admin base': '× dasar admin season',
  'IDR per piece, finished at home (FAH)': 'IDR per pcs, finishing di rumah (FAH)',
  'category, from the content or the yarn': 'kategori, dari content atau benangnya',
  'Cannot cost M/L yet: missing {0}.': 'Biaya M/L belum bisa dihitung: kurang {0}.',
  'no WHLS price yet': 'belum ada harga WHLS',
  'no retail price yet': 'belum ada harga retail',
  'Targets: WHLS {0}, retail {1}.': 'Target: WHLS {0}, retail {1}.',
  'Save to keep it.': 'Simpan untuk menetapkannya.',

  // sections/CostingSection.jsx
  'Estimated {0}': 'Perkiraan {0}',
  'Save the style to see its costing.': 'Simpan style untuk melihat costing-nya.',
  'No costing yet: the style has no sizes, and nothing like it to estimate from. Add its sizes and weights on the Matrix.':
    'Belum ada costing: style ini tidak punya size, dan tidak ada yang mirip untuk dijadikan perkiraan. Tambahkan size dan beratnya di Matrix.',
  'Weight (distribution, kg)': 'Berat (distribusi, kg)',
  'Finished weight (kg)': 'Berat jadi (kg)',
  'Operation minutes': 'Menit operasi',
  'Pcs per box': 'Pcs per box',
  'Cost (IDR)': 'Biaya (IDR)',
  'Raw material': 'Bahan baku',
  'Knitting': 'Rajut',
  'Total cost (USD)': 'Total biaya (USD)',
  'Take-home finishing': 'Finishing take-home',
  'Embroidery': 'Bordir',
  'Other vendor charges': 'Biaya vendor lain',
  'Vendor price': 'Harga vendor',
  'Labels + tags': 'Label + tag',
  'Box + plastic': 'Box + plastik',
  'Receiving': 'Penerimaan',
  'Customs': 'Bea cukai',
  'DHL freight (volumetric)': 'Freight DHL (volumetrik)',
  'Outgoing freight': 'Freight keluar',
  'Excel landed': 'Landed Excel',
  'IM row {0}{1}{2}': 'Baris IM {0}{1}{2}',
  'SY landed, 1 pc': 'Landed SY, 1 pcs',
  'SY landed, 2 pcs': 'Landed SY, 2 pcs',
  'Operations (minutes)': 'Operasi (menit)',
  'Preview of the changes not saved yet — the figures are what Save would leave.':
    'Pratinjau perubahan yang belum disimpan — angka ini yang akan tersimpan.',
  'Rates from {0}{1} · FX {2} · labour {3} IDR/h · DHL {4}/kg · minutes on {5}':
    'Tarif dari {0}{1} · Kurs {2} · upah {3} IDR/jam · DHL {4}/kg · menit pada {5}',
  'the season': 'season',
  ', read {0}': ', dibaca {0}',
  'Finished at home: no FINISHING operation, the take-home price instead':
    'Finishing di rumah: tanpa operasi FINISHING, memakai harga take-home',
  'Finished at the factory: every operation': 'Finishing di pabrik: semua operasi',
  'Cannot cost {0} yet: missing {1}.': 'Biaya {0} belum bisa dihitung: kurang {1}.',
  'every size': 'semua size',
  'not in the IM — from patterns': 'bukan dari IM — dari pola data',
  'Value': 'Nilai',
  'Right within 10%': 'Tepat dalam 10%',
  'An estimate stands in only where the real value is missing. Type the real one in its section and it takes over. “Right within 10%” is how often the method lands within 10% when it is tried on styles whose value is known.':
    'Perkiraan hanya dipakai kalau nilai aslinya belum ada. Ketik nilai aslinya di bagiannya dan nilai itu yang dipakai. “Tepat dalam 10%” menunjukkan seberapa sering cara ini meleset kurang dari 10% saat dicoba pada style yang nilainya sudah diketahui.',
  'from the IM MASTER': 'dari IM MASTER',
  '— IM row{0} {1}{2}{3}': '— baris IM {1}{2}{3}',

  // sections/CsatBoard.jsx
  'Could not list the pages': 'Daftar halaman tidak bisa dimuat',
  'Could not open the page': 'Halaman tidak bisa dibuka',
  'Could not save the page': 'Halaman tidak bisa disimpan',
  'Opening the table…': 'Membuka tabel…',
  'Page {0}': 'Halaman {0}',
  'Could not add a page': 'Halaman tidak bisa ditambah',
  'Could not delete the page': 'Halaman tidak bisa dihapus',
  'Page 1': 'Halaman 1',
  'New page': 'Halaman baru',
  'Name this page…': 'Beri nama halaman ini…',
  'Page name': 'Nama halaman',
  'Delete page': 'Hapus halaman',
  'Back to the board': 'Kembali ke papan',
  'Add a colour…': 'Tambah warna…',
  'saved {0}': 'tersimpan {0}',
  '{0} colour{1}': '{0} warna',
  'Empty table. Add a colour above, then drag the cards around to compare them — the layout is shared with everyone who opens this page.':
    'Tabel kosong. Tambahkan warna di atas, lalu seret kartunya untuk membandingkan — tata letaknya dilihat bersama oleh semua yang membuka halaman ini.',

  // sections/DoublePhotos.jsx
  '{0}{1} double photo{2}': '{0}{1} foto dobel',
  'Double photo: {0}': 'Foto dobel: {0}',
  'Show them all': 'Tampilkan semuanya',
  'Double photo{0} — {1}': 'Foto dobel{0} — {1}',
  '({0} shoot)': '(shoot {0})',
  'Picked for this release — click to let it choose again':
    'Dipilih untuk rilis ini — klik supaya dipilih otomatis lagi',
  'Show this photo here': 'Tampilkan foto ini di sini',
  '✓ Picked': '✓ Dipilih',
  'Use this': 'Pakai ini',
  'Previous double photo': 'Foto dobel sebelumnya',
  'Next double photo': 'Foto dobel berikutnya',

  // sections/ImportMany.jsx
  'Could not load the seasons.': 'Daftar season tidak bisa dimuat.',
  'Could not load that season.': 'Season itu tidak bisa dimuat.',
  'Could not import those styles': 'Style itu tidak bisa diimpor',
  'Import styles into {0}': 'Impor style ke {0}',
  'Tick the styles, then say what they bring. Each is linked to the season it came from as the same garment.':
    'Centang style-nya, lalu tentukan apa yang dibawa. Masing-masing dihubungkan ke season asalnya sebagai garmen yang sama.',
  'Season to import from': 'Season asal impor',
  'Find a style or a collection': 'Cari style atau koleksi',
  'Collection in {0}': 'Koleksi di {0}',
  '{0}Each in the collection it was in': '{0}Masing-masing di koleksi asalnya',
  '{0}All into': '{0}Semua ke',
  'New collection in {0}': 'Koleksi baru di {0}',
  'Collection in {0} for every style': 'Koleksi di {0} untuk semua style',
  'Choose existing': 'Pilih yang ada',
  '+ New collection': '+ Koleksi baru',
  'Never the Tracking Admin ticks, notes, pen marks or prices — those are {0}’s to decide':
    'Centang Tracking Admin, catatan, tanda pena dan harga tidak ikut — itu ditentukan di {0}',
  '{0} ticked': '{0} dicentang',
  'Nothing ticked yet': 'Belum ada yang dicentang',
  '· {0} with {1} own parts': '· {0} dengan bagian tersendiri',
  'Importing…': 'Mengimpor…',
  'Import {0} {1} into {2}': 'Impor {0} {1} ke {2}',

  // sections/ImportStyle.jsx
  'Could not import that style': 'Style itu tidak bisa diimpor',
  'Into {0}{1}': 'Ke {0}{1}',
  'Search a style from any season': 'Cari style dari season mana pun',
  'Search for the style to import': 'Cari style yang akan diimpor',
  'Name in {0}': 'Nama di {0}',
  'Name for the imported style in {0}': 'Nama style yang diimpor di {0}',
  'Colourways and their yarns, sizes and weights, measurements, trims, minutes, and the attribute block':
    'Colorway dan benangnya, size dan berat, ukuran, trim, menit, dan blok atribut',
  'Linked to {0} as the same garment, keeping its style number':
    'Dihubungkan ke {0} sebagai garmen yang sama, dengan nomor style yang sama',
  'Not the Tracking Admin ticks, notes, pen marks or prices — those are this season’s to decide':
    'Centang Tracking Admin, catatan, tanda pena dan harga tidak ikut — itu ditentukan season ini',
  'Import into {0}': 'Impor ke {0}',
  'Type at least two letters. Any season — the copy lands in {0}.':
    'Ketik minimal dua huruf. Season mana pun — salinannya masuk ke {0}.',
  'Searching…': 'Mencari…',

  // sections/LegendKey.jsx
  'New colour — 000 + SY': 'Warna baru — 000 + SY',
  'Repeat colour — 000 + SY': 'Warna repeat — 000 + SY',
  'Both channels': 'Kedua channel',
  'Repeat, sold 000 last season': 'Repeat, dijual di 000 season lalu',
  'Repeat, sold SY last season': 'Repeat, dijual di SY season lalu',
  'Repeat, but not on that channel': 'Repeat, tetapi tidak di channel itu',
  'No circles: not a repeat': 'Tanpa lingkaran: bukan repeat',
  '1 · Above the black rule — SAMPLE COLOUR': '1 · Di atas garis hitam — SAMPLE COLOUR',
  '2 · Between the two rules': '2 · Di antara dua garis',
  '3 · Below the red rule — SY-ONLY': '3 · Di bawah garis merah — hanya SY',
  'Repeat colour': 'Warna repeat',
  'At the foot': 'Di bagian bawah',
  'Step done': 'Langkah sudah selesai',
  'Step not done yet': 'Langkah belum selesai',
  'Purple star band': 'Band bintang ungu',
  'Green highlight': 'Highlight hijau',
  'Amber highlight': 'Highlight kuning',
  'Blue highlight': 'Highlight biru',
  'Frame round the photo — SY': 'Bingkai foto — SY',
  'Behind the name — WHS 000': 'Di belakang nama — WHS 000',
  'Unmarked: under and not repeating, no threshold, or nothing fetched':
    'Tanpa tanda: di bawah batas dan tidak repeat, tanpa batas, atau data belum diambil',
  'Colourway name': 'Nama colorway',
  'What the marks on a card mean': 'Arti tanda-tanda pada kartu',
  'Back to what the marks mean': 'Kembali ke arti tanda',
  'Adjust these colours': 'Atur warna-warna ini',
  'Put it back to {0}': 'Kembalikan ke {0}',
  'Put {0} back': 'Kembalikan {0}',
  'Put all {0} back': 'Kembalikan semua {0}',
  'Not filled in yet.': 'Belum diisi.',
  'What it means this season': 'Artinya di season ini',
  'What {0} means': 'Arti {0}',
  'Not said yet': 'Belum dijelaskan',

  // sections/MatrixSalesHistory.jsx
  'Keep typing…': 'Terus ketik…',
  'one season': 'satu season',
  '{0} seasons': '{0} season',
  'Open {0}': 'Buka {0}',

  // sections/MeasurementsSection.jsx
  'The body this style is built on — printed on the Matrix sheet':
    'Badan dasar style ini — dicetak di sheet Matrix',
  'Bottom type': 'Jenis bagian bawah',
  'Printed on the Matrix sheet': 'Dicetak di sheet Matrix',
  'Bottom rib': 'Rib bawah',
  'Similar style from past season': 'Style mirip dari season lalu',
  'The garment this one was built from, if there was one':
    'Garmen yang menjadi dasar style ini, kalau ada',
  'Length category': 'Kategori panjang',
  'Point of measure': 'Titik ukur',
  '{0} at {1} — every size is measured, and the Matrix sheet prints them':
    '{0} di {1} — setiap size diukur, dan sheet Matrix mencetaknya',
  'GG (machine)': 'GG (mesin)',
  'Shown on the Yarn screen too': 'Tampil juga di layar Benang',
  'The machine the garment is knitted on — the Matrix sheet prints it and the Yarn screen reads it':
    'Mesin rajut garmen ini — dicetak di sheet Matrix dan dibaca layar Benang',
  'e.g. 3G + 3GP': 'mis. 3G + 3GP',
  'Construction (Matrix)': 'Konstruksi (Matrix)',
  'The stitch pattern — shown on the Matrix sheet': 'Pola rajutan — tampil di sheet Matrix',
  'The stitch pattern the Matrix sheet prints. It is the most filled-in attribute in the book and this style has none.':
    'Pola rajutan yang dicetak sheet Matrix. Atribut ini paling sering diisi, dan style ini belum punya.',
  'e.g. Sido Bolong': 'mis. Sido Bolong',
  'The other sizes are graded from this': 'Size lain dihitung dari sini',
  'Entering it ticks S/M; the other sizes are graded from this':
    'Mengisinya akan mencentang S/M; size lain dihitung dari sini',
  'Every other size is graded from this one, and the costing weighs the yarn on it':
    'Semua size lain dihitung dari sini, dan costing menimbang benang dengan angka ini',
  'Whole number': 'Bilangan bulat',
  'How many ends the yarn is spun to — printed on the Matrix sheet':
    'Berapa ends benangnya — dicetak di sheet Matrix',
  'Which yarn the garment is knitted from — printed on the Matrix sheet':
    'Benang yang dipakai untuk merajut garmen — dicetak di sheet Matrix',
  'e.g. YCA': 'mis. YCA',

  // sections/NameHistory.jsx
  'Previous names': 'Nama sebelumnya',
  '{0} Name history': '{0} Riwayat nama',
  'No renames recorded. Anything renamed from here on is listed, and the old name keeps finding its sales.':
    'Belum ada perubahan nama. Perubahan nama setelah ini akan dicatat, dan nama lama tetap menemukan data penjualannya.',
  'colour': 'warna',
  'became': 'menjadi',

  // sections/NewOrImport.jsx
  '{0} styles imported from {1} into {2}, each linked as the same garment':
    '{0} style diimpor dari {1} ke {2}, masing-masing dihubungkan sebagai garmen yang sama',
  'Start from nothing, or from a style that has run before.':
    'Mulai dari kosong, atau dari style yang pernah ada.',
  'A blank style, filled in by hand.': 'Style kosong, diisi manual.',
  'A style still in development, under a temporary name.':
    'Style yang masih dikembangkan, dengan nama sementara.',
  'Choose a season first — an import has to land in one.':
    'Pilih season dulu — hasil impor harus masuk ke satu season.',
  'Import styles from past seasons': 'Impor style dari season lalu',
  'Tick as many as you need, say what each brings, and they land in {0}.':
    'Centang sebanyak yang perlu, tentukan apa yang dibawa, lalu semuanya masuk ke {0}.',

  // sections/NewSeason.jsx
  'Copying makes styles, and only the checker and superadmin accounts add styles, for now.':
    'Menyalin berarti membuat style, dan untuk sekarang hanya akun checker dan superadmin yang menambah style.',
  'A season code is S or F and two digits, like F29.':
    'Kode season adalah S atau F dan dua angka, seperti F29.',
  '{0} exists already.': '{0} sudah ada.',
  'Could not make that season.': 'Season itu tidak bisa dibuat.',
  'Make {0} and copy {1} from {2} into it?': 'Buat {0} dan salin {1} dari {2} ke dalamnya?',
  'Each in the collection it was in, linked to {0} as the same garment{1}':
    'Masing-masing di koleksi asalnya, dihubungkan ke {0} sebagai garmen yang sama{1}',
  '({0} with {1} own parts)': '({0} dengan bagian tersendiri)',
  '{0}\'s Parameter values and duty categories': 'Nilai Parameter dan kategori duty {0}',
  'Not {0}\'s Parameter values: {1} starts on the newest season\'s':
    'Bukan nilai Parameter {0}: {1} mulai dari nilai season terbaru',
  'Back': 'Kembali',
  'Copying {0}…': 'Menyalin {0}…',
  'Make {0} with {1}': 'Buat {0} dengan {1}',
  'Season code': 'Kode season',
  'New season code': 'Kode season baru',
  'How to start it': 'Cara memulainya',
  'Fresh': 'Kosong',
  'An empty season, on the newest season’s Parameter values.':
    'Season kosong, dengan nilai Parameter season terbaru.',
  'Copy from a past season': 'Salin dari season lalu',
  'Its styles and its Parameter values. Untick what does not run again.':
    'Style dan nilai Parameter-nya. Hapus centang yang tidak dilanjutkan.',
  'Season to copy': 'Season yang disalin',
  'Choose…': 'Pilih…',
  '{0}Also copy {1}’s Parameter values and duty categories':
    '{0}Salin juga nilai Parameter dan kategori duty {1}',
  'its': 'miliknya',
  'No styles ticked: the season and its values only':
    'Tidak ada style yang dicentang: hanya season dan nilainya',
  'Making…': 'Membuat…',
  'Make {0} with {1}…': 'Buat {0} dengan {1}…',
  'Make {0}': 'Buat {0}',

  // sections/OperationsSection.jsx
  'Save the style to set its operation minutes.':
    'Simpan style untuk mengisi menit operasinya.',
  'changed': 'berubah',
  '+ {0} min knitting': '+ {0} menit rajut',
  '{0} min total': 'total {0} menit',
  '{0}, minutes': '{0}, menit',
  '{0} min of operations{1}': '{0} menit operasi{1}',
  'An empty box uses the season standard shown in grey. 0 means the operation is not used on this style. The labour cost on the Pricing screen follows these minutes.':
    'Kotak yang kosong memakai standar season, tampil abu-abu. 0 berarti operasi itu tidak dipakai di style ini. Biaya upah di layar Pricing mengikuti menit ini.',

  // sections/PackagingSection.jsx
  'Dimensions and weight': 'Dimensi dan berat',
  'Pieces per box': 'Pcs per box',
  'Tick the sizes this style comes in to enter pieces per box.':
    'Centang size style ini untuk mengisi pcs per box.',
  'Pieces per box, {0}': 'Pcs per box, {0}',
  'How many {0} fit in the carton — the freight cost is the box measured against this':
    'Berapa {0} yang muat dalam karton — biaya freight dihitung dari box dibagi angka ini',

  // sections/PastSeasons.jsx
  'Linked — these are now one product': 'Dihubungkan — sekarang menjadi satu produk',
  '{0} unlinked — the rest stay linked': '{0} dilepas — yang lain tetap terhubung',
  'This style is its own product now — the others stay linked':
    'Style ini sekarang produk tersendiri — yang lain tetap terhubung',
  'Linked seasons': 'Season yang terhubung',
  'Save the style to link it to earlier seasons.':
    'Simpan style untuk menghubungkannya ke season sebelumnya.',
  'No other season linked. If this style ran before under any name, link it.':
    'Tidak ada season lain yang terhubung. Kalau style ini pernah ada dengan nama apa pun, hubungkan.',
  'Open {0} ({1})': 'Buka {0} ({1})',
  'Last three of the style code': 'Tiga angka terakhir kode style',
  'No style number yet': 'Belum ada nomor style',
  'Unlink {0} — the other seasons stay linked': 'Lepas {0} — season lain tetap terhubung',
  '{0} more season{1}': '{0} season lagi',
  '{0} Link a past style': '{0} Hubungkan style lama',
  '{0} Unlink this style': '{0} Lepas style ini',
  'Take {0} out of the group — the other seasons stay linked to each other':
    'Keluarkan {0} dari kelompok — season lain tetap saling terhubung',
  'Search a style, e.g. {0}': 'Cari style, mis. {0}',

  // sections/Playground.jsx
  'A scratch board. Nothing here changes a sheet or a style.':
    'Papan coret-coret. Tidak ada yang mengubah sheet atau style.',
  'Board is full ({0})': 'Papan penuh ({0})',
  'Add a style…': 'Tambah style…',
  'Find a style to put on the board': 'Cari style untuk ditaruh di papan',
  'No style by that name': 'Tidak ada style dengan nama itu',
  '· on the board': '· sudah di papan',
  'Print the board as it stands': 'Cetak papan seperti yang tampil',
  'Card size': 'Ukuran kartu',
  'Take every card off the board': 'Lepas semua kartu dari papan',
  'Drag a style up from the Matrix Master layout below, or search for one above. Then push the cards into the arrangement you want.':
    'Seret style dari tata letak Matrix Master di bawah, atau cari di atas. Lalu susun kartunya sesuai keinginan.',
  'Drag to move · double-click to open {0}':
    'Seret untuk memindah · klik dua kali untuk membuka {0}',
  'Position {0}': 'Posisi {0}',
  'Take {0} off the board': 'Lepas {0} dari papan',
  'The season\'s Matrix Master layout. Drag a style up onto the board — nothing here changes the sheet.':
    'Tata letak Matrix Master season ini. Seret style ke papan — tidak ada yang mengubah sheet.',
  'Nothing on the layout for this season yet.': 'Belum ada apa pun di tata letak season ini.',
  '{0} is already on the board': '{0} sudah ada di papan',
  'Drag {0} onto the board, or press to add it':
    'Seret {0} ke papan, atau tekan untuk menambahkannya',

  // sections/PriceCard.jsx
  'Replace the photo for {0}': 'Ganti foto {0}',
  'Add a photo for {0}': 'Tambah foto {0}',
  'Uploading…': 'Mengunggah…',
  'Finishing for {0}': 'Finishing untuk {0}',
  '{0} {1} for {2} — {3}': '{0} {1} untuk {2} — {3}',

  // sections/PricingSection.jsx
  'Not sold on SY — tick it to set this price':
    'Tidak dijual di SY — centang untuk mengisi harga ini',
  'no target in the sheet': 'tidak ada target di sheet',
  'The 000 margin is landed cost against this':
    'Margin 000 adalah biaya landed dibanding harga ini',
  'Not sold on 000 — tick it to set a wholesale price':
    'Tidak dijual di 000 — centang untuk mengisi harga wholesale',
  'This style sells on 000, and the 000 margin is landed cost against this price':
    'Style ini dijual di 000, dan margin 000 adalah biaya landed dibanding harga ini',
  'The SY margin is SY landed cost against this':
    'Margin SY adalah biaya landed SY dibanding harga ini',
  'This style sells on SY, and the SY margin is SY landed cost against this price':
    'Style ini dijual di SY, dan margin SY adalah biaya landed SY dibanding harga ini',
  'Sale Price': 'Harga Sale',
  'Sample price': 'Harga sample',
  'What a sample of this garment costs — the rep run is priced off it':
    'Harga satu sample garmen ini — harga untuk rep dihitung dari sini',
  'against the {0} band': 'dibanding rentang {0}',
  'Save the style to see its margin. A style with no sizes and nothing like it to estimate from has no cost yet.':
    'Simpan style untuk melihat marginnya. Style tanpa size dan tanpa style mirip untuk perkiraan belum punya biaya.',
  'Preview of the changes not saved yet — the landed costs are what Save would leave.':
    'Pratinjau perubahan yang belum disimpan — biaya landed ini yang akan tersimpan.',
  'Uses estimated {0}': 'Memakai perkiraan {0}',
  'At M/L: the WHLS target needs {0} ({1}){2}{3}.{4}':
    'Pada M/L: target WHLS butuh {0} ({1}){2}{3}.{4}',
  '; retail at the sheet\'s ×{0} markup would be {1}':
    '; retail dengan markup ×{0} dari sheet menjadi {1}',
  '; the retail target needs {0} ({1})': '; target retail butuh {0} ({1})',
  'Greyed rows are a finishing no channel sells this style with.':
    'Baris abu-abu adalah finishing yang tidak dijual channel mana pun untuk style ini.',

  // sections/ReleaseBoard.jsx
  'Could not load the board': 'Papan tidak bisa dimuat',
  'Could not record the print date': 'Tanggal cetak tidak bisa dicatat',
  'Board filled from INDEX: {0} styles placed': 'Papan diisi dari INDEX: {0} style ditempatkan',
  'Could not fill the board': 'Papan tidak bisa diisi',
  'Planned, no date yet': 'Direncanakan, belum ada tanggal',
  'Style library': 'Daftar style',
  'Search styles': 'Cari style',
  'Colours: {0} repeat colour · {1} new colour · {2} double photo, from Dropbox. Drag a style onto a release; drag it back here, or ×, to take it off.':
    'Warna: {0} warna repeat · {1} warna baru · {2} foto dobel, dari Dropbox. Seret style ke sebuah rilis; seret kembali ke sini, atau ×, untuk melepasnya.',
  '{0}Not planned yet only': '{0}Hanya yang belum direncanakan',
  'Filling…': 'Mengisi…',
  'Fill once from the sheet’s INDEX': 'Isi sekali dari INDEX di sheet',
  'Library width': 'Lebar daftar',
  'Drag to widen the library · double-click to reset':
    'Seret untuk melebarkan daftar · klik dua kali untuk mengembalikan',
  'Key': 'Keterangan',
  'Each style is a block with its SY colours in it. Click a colour’s box to mark it from the key; drag a colour’s cell to another place in its style (or Alt + arrow keys); drag a style’s bar to move it; × takes it off. Notes go under a style and under its double photo.':
    'Setiap style adalah satu blok berisi warna SY-nya. Klik kotak warna untuk menandainya menurut keterangan; seret sel warna ke tempat lain di style-nya (atau Alt + tombol panah); seret bar style untuk memindahnya; × untuk melepasnya. Catatan ditulis di bawah style dan di bawah foto dobelnya.',
  'not printed yet': 'belum dicetak',
  'changed since it was printed': 'berubah sejak dicetak',
  'Print this release, every collection': 'Cetak rilis ini, semua koleksi',
  'Collections of {0}': 'Koleksi {0}',
  'Drop styles here': 'Lepas style di sini',
  'copied from the sheet': 'disalin dari sheet',
  'set on the board': 'diatur di papan',
  'from SY-AV': 'dari SY-AV',
  '{0} · {1} — {2} ({3}). Click to change{4}.':
    '{0} · {1} — {2} ({3}). Klik untuk mengubah{4}.',
  '; Alt + arrow keys move it': '; Alt + tombol panah untuk memindah',
  'Its release is no longer in the calendar': 'Rilisnya sudah tidak ada di kalender',
  'Drag {0} to another release or collection': 'Seret {0} ke rilis atau koleksi lain',
  'Take {0} off': 'Lepas {0}',
  'Take {0} off this release': 'Lepas {0} dari rilis ini',
  'Note on this double photo': 'Catatan untuk foto dobel ini',
  'Drag {0} to another place in {1}': 'Seret {0} ke tempat lain di {1}',
  'Note on {0}': 'Catatan untuk {0}',
  '{0}: {1} — click to change': '{0}: {1} — klik untuk mengubah',
  'Add a {0}': 'Tambah {0}',
  '{0} Add note': '{0} Tambah catatan',
  '{0}Automatic — SY-AV’s repeat / new': '{0}Otomatis — repeat / new dari SY-AV',
  'Drag {0} onto a release': 'Seret {0} ke sebuah rilis',
  'Repeat style{0}': 'Style repeat{0}',
  '{0} release{1}': '{0} rilis',
  'new colour': 'warna baru',
  'repeat colour': 'warna repeat',

  // sections/ReleasePhotoUpload.jsx
  'Photo saved for {0} style{1}': 'Foto tersimpan untuk {0} style',
  'Upload failed': 'Unggah gagal',
  'Upload a photo': 'Unggah foto',
  'required': 'wajib',
  'Styles in the photo {0}': 'Style di dalam foto {0}',
  'Type to add a style — {0} in {1}': 'Ketik untuk menambah style — {0} di {1}',
  'Loading styles…': 'Memuat style…',
  'Add at least one style. Add more if the photo shows more.':
    'Tambahkan minimal satu style. Tambah lagi kalau fotonya menampilkan lebih.',
  'Colour of {0}': 'Warna {0}',
  'Any colour': 'Warna apa saja',
  'Add at least one style first': 'Tambahkan minimal satu style dulu',
  'Upload{0}': 'Unggah{0}',
  'for {0} styles': 'untuk {0} style',
  'JPEG, PNG or WebP. The photo is kept in the season’s release-plan folder and becomes the card photo of every style above; a colour chosen for a style makes it that colour’s photo too. Product photos are not replaced.':
    'JPEG, PNG atau WebP. Foto disimpan di folder release plan season ini dan menjadi foto kartu semua style di atas; kalau warna dipilih, foto itu juga menjadi foto warna tersebut. Foto produk tidak diganti.',

  // sections/SalesforceSyncSection.jsx
  '{0} This is the list that would go: every colour of this style in every size it is graded to. The connection to Salesforce is not built. When it is built, a rep sample goes with {1} on the end of its SKU.':
    '{0} Ini daftar yang akan dikirim: setiap warna style ini di setiap size-nya. Koneksi ke Salesforce belum dibuat. Setelah dibuat, sample rep dikirim dengan {1} di akhir SKU-nya.',
  'This style has no code yet, so its variants have nothing to be called. Fill the SKU in on the style card first.':
    'Style ini belum punya kode, jadi variannya belum bisa diberi nama. Isi SKU di kartu style dulu.',
  'A variant is a colour in a size. This style has{0}{1}{2}, so there is nothing to send. Add them in BOM and on the style card.':
    'Varian adalah satu warna dalam satu size. Style ini{0}{1}{2}, jadi tidak ada yang bisa dikirim. Tambahkan di BOM dan di kartu style.',
  'no colourways': 'tidak punya colorway',
  'and': 'dan',
  'no sizes ticked': 'belum punya size yang dicentang',
  '{0} of {1} variant{2} picked': '{0} dari {1} varian dipilih',
  'Pick only the colours shown above the thin black line on the Matrix Master card — the rep run — and light their marks':
    'Pilih hanya warna di atas garis hitam tipis pada kartu Matrix Master — untuk rep — dan nyalakan tandanya',
  'Send': 'Kirim',
  'Colour': 'Warna',
  'Variant code': 'Kode varian',
  'In Salesforce': 'Di Salesforce',

  // sections/SheetCard.jsx
  'Sells through {0} — click for {1}': 'Dijual lewat {0} — klik untuk {1}',
  'nothing recorded': 'belum dicatat',
  ', sells through {0}': ', dijual lewat {0}',
  'Banded': 'Diberi band',
  'Click to clear this band': 'Klik untuk menghapus band ini',
  'Click to band this style': 'Klik untuk memberi band pada style ini',
  'Band {0}': 'Band {0}',
  'Highlighted {0} — click for the next colour': 'Highlight {0} — klik untuk warna berikutnya',
  'Click to highlight': 'Klik untuk highlight',
  'Highlight {0}': 'Highlight {0}',
  'Repeat of last season — SY: {0}, WHS 000: {1}{2}':
    'Repeat dari season lalu — SY: {0}, WHS 000: {1}{2}',
  '· ran in {0} earlier season{1}': '· ada di {0} season sebelumnya',
  'Last season, {0}: {1}{2}': 'Season lalu, {0}: {1}{2}',
  '— ran in the two previous seasons': '— ada di dua season sebelumnya',
  'No {0} photo yet': 'Belum ada foto {0}',
  'Note: {0}': 'Catatan: {0}',
  'Add a note to {0}': 'Tambah catatan untuk {0}',
  'Note for {0}': 'Catatan untuk {0}',
  'Unlock': 'Buka kunci',
  'Lock': 'Kunci',
  '{0} is locked{1}': '{0} terkunci{1}',
  'Lock {0} so nothing on it can be changed or deleted':
    'Kunci {0} supaya tidak bisa diubah atau dihapus',
  'Open the ProtoTap of {0}': 'Buka ProtoTap {0}',
  '{0} is still in ProtoTap. Open its form.': '{0} masih di ProtoTap. Buka formulirnya.',
  'Join {0} back into one card': 'Gabungkan {0} kembali menjadi satu kartu',
  'Split {0} into two cards, one for each reps\' colour':
    'Pisah {0} menjadi dua kartu, satu untuk setiap warna reps',
  'Join': 'Gabung',
  'Split': 'Pisah',
  'less': 'lebih sedikit',
  'see more': 'lihat lagi',
  'Click to rename {0}': 'Klik untuk mengganti nama {0}',
  'New name for {0}': 'Nama baru untuk {0}',
  'Colourway tag of {0}': 'Tag colorway {0}',
  'How this style’s colourways are named — C1, C1/C2, C1 STRIPE':
    'Cara penamaan colorway style ini — C1, C1/C2, C1 STRIPE',
  'Written in {0} — click for the next pen': 'Ditulis dengan {0} — klik untuk pena berikutnya',
  'Click to colour this name': 'Klik untuk mewarnai nama ini',
  'Pen for {0}': 'Pena untuk {0}',
  'Highlighted {0} — click to switch to {1}': 'Highlight {0} — klik untuk ganti ke {1}',
  'Remove {0} and anything filed under it': 'Hapus {0} beserta semua isinya',
  'New colourway for {0}': 'Colorway baru untuk {0}',
  'Add a colourway to {0}': 'Tambah colorway ke {0}',
  '{0} sells through {1} — a colourway here would be on the other channel':
    '{0} dijual lewat {1} — colorway di sini akan masuk ke channel lain',
  '{0} — done{1}. Press to undo it.': '{0} — selesai{1}. Tekan untuk membatalkan.',
  '{0} — not done yet. Press when it is.': '{0} — belum selesai. Tekan kalau sudah.',
  '{0} — typed in the style editor, Index Matrix':
    '{0} — diketik di style editor, Index Matrix',

  // sections/ShippingSection.jsx
  'The same on every style': 'Sama di semua style',
  'Ship via, set automatically': 'Ship via, diisi otomatis',
  'The same on every style and not typed in': 'Sama di semua style dan tidak diketik',
  'Follows the duty category': 'Mengikuti kategori duty',
  'Waiting for the duty category': 'Menunggu kategori duty',
  'HS code, set by the duty category': 'HS code, diatur oleh kategori duty',
  'The HS code follows the duty category and is not typed in':
    'HS code mengikuti kategori duty dan tidak diketik',
  'Set by the content code, or the yarn if there is none':
    'Diatur oleh kode content, atau oleh benang kalau kodenya belum ada',
  'No rule for {0} yet — enter the content code':
    'Belum ada aturan untuk {0} — isi kode content',
  'Enter the content code or the yarn first': 'Isi kode content atau benangnya dulu',
  'Waiting for the content code': 'Menunggu kode content',
  'Duty category, set by the content code or the yarn':
    'Kategori duty, diatur oleh kode content atau benang',
  'The duty category follows the content code and is not typed in':
    'Kategori duty mengikuti kode content dan tidak diketik',
  'Special customer order instructions, set automatically':
    'Instruksi khusus pesanan customer, diisi otomatis',
  'Set by the season — Spring or Fall': 'Diatur oleh season — Spring atau Fall',
  'Follows the season': 'Mengikuti season',
  'Hang tag, set by the season': 'Hang tag, diatur oleh season',
  'The hang tag follows the season and is not typed in':
    'Hang tag mengikuti season dan tidak diketik',
  'Special customer order instructions': 'Instruksi khusus pesanan customer',
  'Anything the team should know': 'Apa pun yang perlu diketahui tim',

  // sections/SimilarPacking.jsx
  'bottom rib': 'rib bawah',
  'no bottom rib': 'tanpa rib bawah',
  'bottom rib not filled': 'rib bawah belum diisi',
  'Could not load the matches': 'Style yang cocok tidak bisa dimuat',
  'Pieces per box from similar styles': 'Pcs per box dari style yang mirip',
  'Looking for matches…': 'Mencari yang cocok…',
  'Pieces per box from similar styles{0}': 'Pcs per box dari style yang mirip{0}',
  'No matches': 'Tidak ada yang cocok',
  '1 match': '1 cocok',
  '{0} matches': '{0} cocok',
  ', the closest {0} shown': ', ditampilkan {0} yang terdekat',
  'Styles with their boxes filled in, matched on what is saved for this one: {0} · {1} · {2}':
    'Style yang box-nya sudah diisi, dicocokkan dengan data tersimpan style ini: {0} · {1} · {2}',
  'no base body': 'tanpa base body',
  'no construction': 'tanpa konstruksi',
  'The base body, construction or bottom rib has changed. Save to match on the new one.':
    'Base body, konstruksi atau rib bawah sudah berubah. Simpan untuk mencocokkan dengan yang baru.',
  'This style has no base body or construction yet, so nothing can be matched. Fill them in under the Index Matrix.':
    'Style ini belum punya base body atau konstruksi, jadi belum bisa dicocokkan. Isi di Index Matrix.',
  'Tick this style\'s sizes before using a match.':
    'Centang size style ini sebelum memakai yang cocok.',
  'Only matches that share': 'Hanya yang sama dalam',
  'Must share:': 'Harus sama:',
  'No match shares all of those.': 'Tidak ada yang sama dalam semua itu.',
  'Same style, ran before': 'Style yang sama, pernah ada',
  'In the list above': 'Ada di daftar di atas',
  'In the boxes above': 'Ada di kotak di atas',
  'No base body': 'Tanpa base body',
  'Both: bottom rib': 'Keduanya: rib bawah',
  'Both: no bottom rib': 'Keduanya: tanpa rib bawah',
  'One has a bottom rib and the other has not: it changes how the garment folds':
    'Yang satu punya rib bawah dan yang lain tidak: ini mengubah lipatan garmen',
  'Has bottom rib': 'Ada rib bawah',
  'No bottom rib': 'Tanpa rib bawah',
  'This style does not come in this size': 'Style ini tidak dibuat di size ini',
  'No figure for {0}': 'Tidak ada angka untuk {0}',
  'Put {0}\'s pieces per box in this style\'s boxes':
    'Masukkan pcs per box {0} ke kotak style ini',
  'It has no figure for any of this style\'s sizes':
    'Tidak ada angka untuk size mana pun di style ini',
  'Put back the pieces per box this style had before':
    'Kembalikan pcs per box style ini yang sebelumnya',

  // sections/SimilarStyles.jsx
  'Icon: {0}': 'Ikon: {0}',
  'Has {0}': 'Ada {0}',
  'No {0}': 'Tanpa {0}',
  'Similar styles from earlier seasons': 'Style mirip dari season sebelumnya',
  'Similar styles from earlier seasons{0}': 'Style mirip dari season sebelumnya{0}',
  'Matched on what is saved for this style: {0} · {1} · {2}{3}{4}':
    'Dicocokkan dengan data tersimpan style ini: {0} · {1} · {2}{3}{4}',
  'icon {0}': 'ikon {0}',
  'no icon in the name': 'tidak ada ikon di namanya',
  '· zipper': '· ritsleting',
  '· buttons': '· kancing',
  'The name, base body or construction has changed. Save to match on the new one.':
    'Nama, base body atau konstruksi sudah berubah. Simpan untuk mencocokkan dengan yang baru.',
  'This style has no {0} yet, so the matches lean on the {1}.':
    'Style ini belum punya {0}, jadi kecocokan mengandalkan {1}.',
  'name': 'nama',
  'rest': 'sisanya',
  'One of the two has this and the other has not: it moves the price':
    'Yang satu punya ini dan yang lain tidak: ini mempengaruhi harga',
  'Empty the box again': 'Kosongkan kotaknya lagi',

  // sections/StyleChooser.jsx
  '{0} has no styles.': '{0} tidak punya style.',
  'Nothing in {0} matches that.': 'Tidak ada di {0} yang cocok.',
  'Untick all {0}': 'Hapus centang semua {0}',
  'Tick all {0}': 'Centang semua {0}',
  'Untick all': 'Hapus semua centang',
  'Already in {0}{1}': 'Sudah ada di {0}{1}',
  'as {0}': 'sebagai {0}',
  'What this style brings': 'Yang dibawa style ini',
  'Same as the rest': 'Sama dengan yang lain',
  'What they bring': 'Yang dibawa',

  // sections/StyleJump.jsx
  'Go to style…': 'Ke style…',
  'Go to another style': 'Pindah ke style lain',
  'Nothing matches “{0}”': 'Tidak ada yang cocok dengan “{0}”',

  // sections/TbdTray.jsx
  'Styles with no position yet': 'Style yang belum punya posisi',
  'Name of a style with no position yet': 'Nama style yang belum punya posisi',
  '{0} Add': '{0} Tambah',
  'Lands in {0} when you drag it onto a card.': 'Masuk ke {0} saat diseret ke sebuah kartu.',
  'Pick one collection to park styles into.':
    'Pilih satu koleksi untuk menaruh style sementara.',
  'Nothing waiting. Add a style here when you know it exists but not where it goes.':
    'Tidak ada yang menunggu. Tambahkan style di sini kalau style-nya sudah pasti ada tetapi posisinya belum.',
  'Drag {0} onto the card it should sit before': 'Seret {0} ke kartu yang ada setelahnya',
  'Delete {0} for good': 'Hapus {0} selamanya',
  'Confirm deleting {0}': 'Konfirmasi hapus {0}',

  // sections/YarnSection.jsx
  'Knit minutes / pc': 'Menit rajut / pcs',
  'The panels added up': 'Jumlah dari semua panel',
  'Entered before the panels': 'Diisi sebelum ada panel',
  'Worked out from the panels, not typed. Drives the knitting cost':
    'Dihitung dari panel, tidak diketik. Menentukan biaya rajut',
  'Worked out from the panels, not typed': 'Dihitung dari panel, tidak diketik',
  'Minutes to knit it. 0 if the garment has none': 'Menit untuk merajutnya. 0 jika garmen ini tidak punya',
  'Left sleeve panel': 'Panel tangan kiri',
  'Right sleeve panel': 'Panel tangan kanan',
  'Front panel': 'Panel depan',
  'Back panel': 'Panel belakang',
  'Collar placket': 'Plaket kerah',
  'Material (yarn price)': 'Material (harga benang)',
  'Sets the raw-material cost, and with it landed cost and margin':
    'Menentukan biaya bahan baku, lalu biaya landed dan margin',
  'e.g. COTTON ACRYLIC 60/40': 'mis. COTTON ACRYLIC 60/40',
  'From Matrix': 'Dari Matrix',
  'Total ends': 'Total ends',
  'Composition & care label': 'Label komposisi & perawatan',
  'Text printed on the care label': 'Teks yang dicetak di care label',
  'Color sequence': 'Urutan warna',
  'Which colour goes where, e.g. C1/BODY C2/STRIPE':
    'Warna mana di bagian mana, mis. C1/BODY C2/STRIPE',
  'Finished weight per size (kg / item)': 'Berat jadi per size (kg / pcs)',
  'Tick the sizes this style comes in (top panel) to enter weights.':
    'Centang size style ini (panel atas) untuk mengisi berat.',
  'Weight (kg)': 'Berat (kg)',
  'Low tol.': 'Tol. bawah',
  'High tol.': 'Tol. atas',
  'Distribution': 'Distribusi',
  'For pricing': 'Untuk pricing',
  'from Matrix': 'dari Matrix',
  'X/S factor': 'Faktor X/S',
  'S/M is entered under Pieces per Box. M/L and X/L follow it at ×1.1 and ×1.21, and X/S at whichever factor this style uses.{0}{1}':
    'S/M diisi di Pcs per Box. M/L dan X/L mengikutinya dengan ×1.1 dan ×1.21, dan X/S dengan faktor yang dipakai style ini.{0}{1}',
  'Tolerances are ×{0} and ×{1}, distribution adds {2} kg, and the pricing weight is that ×{3} — from {4}\'s rates.':
    'Toleransi ×{0} dan ×{1}, distribusi menambah {2} kg, dan berat pricing adalah itu ×{3} — dari tarif {4}.',
  '{0} has no rates seeded, so the tolerance and distribution columns are blank.':
    '{0} belum punya tarif, jadi kolom toleransi dan distribusi kosong.',
  'This season': 'Season ini',
  'A stored weight does not match these ratios — it was adjusted by hand. Editing S/M will replace it.':
    'Ada berat tersimpan yang tidak mengikuti rasio ini — pernah diubah manual. Mengedit S/M akan menggantinya.',

  // single words (SHOWN_WORDS in frontend/i18n/plugin.mjs)
  'Buttons': 'Kancing',
  'Columns': 'Kolom',
  'Estimated': 'Perkiraan',
  'Everything': 'Semuanya',
  'Guest': 'Tamu',
  'Icon': 'Ikon',
  'Inputs': 'Data',
  'Sell': 'Jual',
  'Unmark': 'Hapus tanda',
  'Zipper': 'Ritsleting',
  'Green': 'Hijau',
  'Yellow': 'Kuning',
  'Grey': 'Abu-abu',
  'Red': 'Merah',
  'Blue': 'Biru',
  'Pink': 'Pink',
  'Black': 'Hitam',
  'Sun': 'Min',
  'Mon': 'Sen',
  'Tue': 'Sel',
  'Wed': 'Rab',
  'Thu': 'Kam',
  'Fri': 'Jum',
  'Sat': 'Sab',
  'Jan': 'Jan',
  'Feb': 'Feb',
  'Mar': 'Mar',
  'Apr': 'Apr',
  'May': 'Mei',
  'Jun': 'Jun',
  'Jul': 'Jul',
  'Aug': 'Agu',
  'Sep': 'Sep',
  'Oct': 'Okt',
  'Nov': 'Nov',
  'Dec': 'Des',

  // home page headings and single words
  'Edit {0}': 'Ubah {0}',
  'Unsorted': 'Belum dikelompokkan',
  'Matrices{0}': 'Matriks{0}',
  'Design{0}': 'Desain{0}',

  // The 29 Dec 2026 checklist: the save check, repeats, Master Data.
  '(empty)': '(kosong)',
  'Saved: {0} is done on {1}': 'Tersimpan: {0} sudah selesai untuk {1}',
  'Saved: {0} is not done on {1}': 'Tersimpan: {0} belum selesai untuk {1}',
  'Are you sure {0} ({1}) is done?': 'Yakin {0} ({1}) sudah selesai?',
  'Are you sure {0} ({1}) is not done?': 'Yakin {0} ({1}) belum selesai?',
  'Are you sure {0} is done?': 'Yakin {0} sudah selesai?',
  'Are you sure {0} is not done?': 'Yakin {0} belum selesai?',
  'Yes': 'Ya',
  'No': 'Tidak',
  'Show the colors as': 'Tampilkan warna sebagai',
  'Images': 'Foto',
  'Text': 'Teks',
  'Pick styles, then repeat, move or delete them': 'Pilih style, lalu ulangi, pindahkan, atau hapus',
  '{0} Bulk edit': '{0} Edit massal',
  'Bulk edit': 'Edit massal',
  'Move to season': 'Pindah ke season',
  'Moving…': 'Memindahkan…',
  'Deleting…': 'Menghapus…',
  'Could not move those styles': 'Style itu tidak bisa dipindahkan',
  'Could not delete those styles': 'Style itu tidak bisa dihapus',
  '1 style moved to {0}': '1 style dipindahkan ke {0}',
  '{0} styles moved to {1}': '{0} style dipindahkan ke {1}',
  '1 style moved to CXL': '1 style dipindahkan ke CXL',
  '{0} styles moved to CXL': '{0} style dipindahkan ke CXL',
  'Move 1 style to another season?': 'Pindahkan 1 style ke season lain?',
  'Move {0} styles to another season?': 'Pindahkan {0} style ke season lain?',
  'Delete 1 style from {0}?': 'Hapus 1 style dari {0}?',
  'Delete {0} styles from {1}?': 'Hapus {0} style dari {1}?',
  'They leave {0} with everything on them, prices, ticks, notes and sales too, and keep their collection. They come off the {1} release plan.': 'Style ini keluar dari {0} beserta semua isinya, termasuk harga, centang, catatan, dan penjualan, dan tetap di koleksinya. Style ini juga dikeluarkan dari rencana rilis {1}.',
  'They leave every sheet and go to CXL, at the foot of the Matrix, with everything on them. They can be restored from there.': 'Style ini hilang dari semua sheet dan masuk ke CXL di bagian bawah Matrix, beserta semua datanya. Dari sana bisa dikembalikan.',
  'Yes, move': 'Ya, pindahkan',
  'Yes, delete': 'Ya, hapus',
  'Locked, so left alone:': 'Terkunci, jadi tidak diubah:',
  'Similar styles': 'Style mirip',
  'Similar styles picked': 'Style mirip yang dipilih',
  'Add a similar style': 'Tambah style mirip',
  'The list is full': 'Daftar sudah penuh',
  'Search past seasons, pick as many as you need': 'Cari di season lalu, pilih sebanyak yang perlu',
  'Type more words to narrow the list': 'Ketik lebih banyak kata untuk mempersempit daftar',
  '“{0}” is not added yet. Press the box again to pick a style, or to add it as typed.':
    '“{0}” belum ditambahkan. Tekan kotaknya lagi untuk memilih style, atau menambahkannya seperti yang diketik.',
  'Photo of {0}': 'Foto {0}',
  'a new photo': 'foto baru',
  'Save these changes to {0}?': 'Simpan perubahan ini ke {0}?',
  '1 change': '1 perubahan',
  '{0} changes': '{0} perubahan',
  'Go back': 'Kembali',
  '1 repeat approved': '1 style ulangan disetujui',
  '{0} repeats approved': '{0} style ulangan disetujui',
  'Could not approve those': 'Tidak bisa menyetujui itu',
  '1 repeat to approve': '1 style ulangan perlu disetujui',
  '{0} repeats to approve': '{0} style ulangan perlu disetujui',
  'Approve these repeats?': 'Setujui style ulangan ini?',
  'The ones ticked stop being yellow.': 'Yang dicentang tidak kuning lagi.',
  'Approve {0}': 'Setujui {0}',
  'Not yet': 'Belum',
  'Edit history': 'Riwayat perubahan',
  '{0} Edit history': '{0} Riwayat perubahan',
  'Could not load the edit history.': 'Riwayat perubahan tidak bisa dimuat.',
  'No changes recorded yet.': 'Belum ada perubahan tercatat.',
  'Unknown': 'Tidak diketahui',
  'none': 'tidak ada',
  '1 style repeated into {0}': '1 style diulangi ke {0}',
  '{0} styles repeated into {1}': '{0} style diulangi ke {1}',
  'Could not repeat those styles': 'Style itu tidak bisa diulangi',
  '1 style picked': '1 style dipilih',
  '{0} styles picked': '{0} style dipilih',
  'Press the cards you want, then choose what to do': 'Tekan kartu yang diinginkan, lalu pilih tindakannya',
  'Into': 'Ke',
  'Repeat': 'Ulangi',
  'Repeat 1 style into another season?': 'Ulangi 1 style ke season lain?',
  'Repeat {0} styles into another season?': 'Ulangi {0} style ke season lain?',
  'Each is copied with its colors, yarns and figures, and stays yellow until it is approved. Prices, ticks and notes are not copied.': 'Setiap style disalin dengan warna, benang, dan angkanya, dan tetap kuning sampai disetujui. Harga, centang, dan catatan tidak disalin.',
  'Already in {0}, so left alone:': 'Sudah ada di {0}, jadi tidak diubah:',
  'Copying…': 'Menyalin…',
  'Yes, repeat': 'Ya, ulangi',
  'Could not read the season': 'Season tidak bisa dibaca',
  '{0} styles of {1} locked': '{0} style {1} dikunci',
  '{0} styles of {1} can be edited again': '{0} style {1} bisa diedit lagi',
  'Lock every style of the season, or open them all': 'Kunci semua style di season ini, atau buka semuanya',
  '{0} Season lock': '{0} Kunci season',
  'Lock {0}?': 'Kunci {0}?',
  'Open {0} again?': 'Buka {0} lagi?',
  'A locked style cannot be changed or deleted until it is unlocked on its card.': 'Style yang terkunci tidak bisa diubah atau dihapus sampai dibuka di kartunya.',
  'Anybody who can edit styles can change them again.': 'Siapa pun yang bisa mengedit style bisa mengubahnya lagi.',
  'Lock {0} styles': 'Kunci {0} style',
  'Open {0} styles': 'Buka {0} style',
  '{0} {1} of {2} styles are locked': '{0} {1} dari {2} style terkunci',
  '{0} {1} have no Tag yet': '{0} {1} belum punya Tag',
  '{0} {1} have something waiting for approval': '{0} {1} masih menunggu persetujuan',
  'Pick {0}': 'Pilih {0}',
  'A repeat, waiting for approval': 'Style ulangan, menunggu persetujuan',
  '(waiting for approval)': '(menunggu persetujuan)',
  'Add "{0}" to the similar styles': 'Tambahkan "{0}" ke style mirip',
  'Take it out again': 'Keluarkan lagi',
  'Could not load the list': 'Daftar tidak bisa dimuat',
  'No season chosen. Pick one on the {0}.': 'Season belum dipilih. Pilih di {0}.',
  // Master Data in two views (31 Dec 2026).
  'The spreadsheet has no {0} tab yet, so this is the app\'s own data.': 'Spreadsheet belum punya tab {0}, jadi ini data dari aplikasi.',
  'The spreadsheet\'s {0} tab has the old layout, so this is the app\'s own data.': 'Tab {0} di spreadsheet masih susunan lama, jadi ini data dari aplikasi.',
  'The spreadsheet could not be read, so this is the app\'s own data.': 'Spreadsheet tidak bisa dibaca, jadi ini data dari aplikasi.',
  'From {0}, {1} tab, read at {2}': 'Dari {0}, tab {1}, dibaca pukul {2}',
  '{0} Refresh': '{0} Muat ulang',
  '{0} Open the spreadsheet': '{0} Buka spreadsheet',
  'The rows and columns on the screen, as Excel or CSV': 'Baris dan kolom yang tampil di layar, sebagai Excel atau CSV',
  '{0} Export {1}': '{0} Ekspor {1}',
  'Spreadsheet': 'Spreadsheet',
  'Advanced': 'Lanjutan',
  'Find a style, a colour, a person': 'Cari style, warna, atau orang',
  'On the site': 'Ada di situs',
  'Coming': 'Akan rilis',
  'No release date': 'Belum ada tanggal rilis',
  'Late work': 'Pekerjaan terlambat',
  'No length or width': 'Tinggi atau lebar belum ada',
  'Not on the site': 'Tidak ada di situs',
  'Video': 'Video',
  'Colour correct': 'Koreksi warna',
  'Full price': 'Harga penuh',
  'Late': 'Terlambat',
  'Going': 'Berjalan',
  'To do': 'Belum',
  'Not needed': 'Tidak perlu',
  'Actual {0}': 'Aktual {0}',
  'Full price {0}': 'Harga penuh {0}',
  'Sale {0}': 'Sale {0}',
  '{0} colour{1}': '{0} warna',
  '{0}: {1} colour{2}': '{0}: {1} warna',
  'Status': 'Status',
  'Release': 'Rilis',
  'Stock': 'Stok',
  'Samples': 'Sampel',
  'Length and width': 'Tinggi dan lebar',
  '{0} Missing': '{0} Belum ada',
  '{0} Filled in': '{0} Sudah diisi',
  'This colour has no photo of its own. The photo is the style\'s.': 'Warna ini belum punya foto sendiri. Ini foto style-nya.',
  'Open the style': 'Buka style',
  'This style is not in the app.': 'Style ini belum ada di aplikasi.',
  'Show only': 'Tampilkan hanya',
  'All colours': 'Semua warna',
  'Colours released each month': 'Warna yang rilis tiap bulan',
  'Group by': 'Kelompokkan',
  'By style': 'Per style',
  'By release date': 'Per tanggal rilis',
  '{0} Show all colours': '{0} Tampilkan semua warna',
  '{0} colour{1} in {2} style{3}': '{0} warna di {2} style',
  '{0} Clear filters and sort': '{0} Hapus filter dan urutan',
  '{0} of {1} rows': '{0} dari {1} baris',
  'Click a cell to read all of it here': 'Klik sel untuk membaca isinya di sini',
  // Shoot Matrix
  'Shoot': 'Shoot',
  'Marks': 'Tanda',
  'Note': 'Catatan',
  'Print': 'Cetak',
  'No colors here yet.': 'Belum ada warna di sini.',
  'Getting the photos…': 'Mengambil foto…',
  'the shoot marks on {0}': 'tanda shoot di {0}',
  'NEED NEW PHOTO on {0}': 'NEED NEW PHOTO di {0}',
  'Could not save the shoot marks': 'Tanda shoot tidak bisa disimpan',
  'Already have image': 'Sudah ada foto',
  'Best for CC': 'Terbaik untuk CC',
  'Video only': 'Video saja',
  'No photos, unless there is extra time': 'Tanpa foto, kecuali ada waktu lebih',
  'Quick shoot': 'Shoot cepat',
  'Regular shoot': 'Shoot biasa',
  'Quick shot': 'Foto cepat',
  'Planning for another season': 'Direncanakan untuk season lain',
  'Another season': 'Season lain',
  'Reshoot': 'Foto ulang',
  'To reshoot': 'Perlu foto ulang',
  'Color correct': 'Koreksi warna (CC)',
  'Plan for AI': 'Rencana pakai AI',
  'Nothing planned yet': 'Belum ada rencana',
  'Repeat in SY': 'Repeat di SY',
  'Repeat in 000': 'Repeat di 000',
  'No repeat in SY / 000': 'Tidak repeat di SY / 000',
  'New color': 'Warna baru',
  'Repeat color': 'Warna repeat',
  '000 new color': 'Warna baru 000',
  '000 repeat color': 'Warna repeat 000',
  'What the marks mean': 'Arti tanda',
  'No color answers the filter.': 'Tidak ada warna yang cocok dengan filter.',
  '{0} color{1} · {2} quick shoot · {3} regular shoot · {4} with nothing planned':
    '{0} warna · {2} shoot cepat · {3} shoot biasa · {4} belum ada rencana',
  'Mark {0} in {1}': 'Tandai {0} warna {1}',
  'Shoot marks of {0} in {1}': 'Tanda shoot {0} warna {1}',
  'See the photo': 'Lihat foto',
  'Need new photo': 'Perlu foto baru',
};

/**
 * What the server says: its messages, and the notes beside the parameters.
 * Matched whole, with {0} standing for any text.
 */
export const SERVER = {
  // Photo Station's download page
  'That installer is not here yet': 'Installer itu belum ada di sini',
  'This download link has expired. Go back and press Download again.':
    'Link unduhan ini sudah kedaluwarsa. Kembali, lalu klik Unduh lagi.',
  'That installer is not here any more': 'Installer itu sudah tidak ada di sini',
  // and connecting one
  'Open this page from Photo Station: press Connect there.':
    'Buka halaman ini dari Photo Station: klik Hubungkan di sana.',
  'This account cannot connect a computer. Sign in with your own.':
    'Akun ini tidak bisa menghubungkan komputer. Masuk dengan akun sendiri.',
  'Connecting is off until this site has its own APP_PASSWORD.':
    'Belum bisa menghubungkan komputer: APP_PASSWORD situs ini belum diganti.',
  // the assistant's
  'Claude did not accept the app\'s API key. Ask a superadmin to check it.':
    'Claude tidak menerima API key aplikasi. Minta superadmin memeriksanya.',
  'Claude is busy right now. Try again in a minute.': 'Claude sedang sibuk. Coba lagi sebentar lagi.',
  'The app has no Claude credit left. Ask a superadmin to add some, or wait for next month\'s.':
    'Kredit Claude untuk aplikasi habis. Minta superadmin menambahnya, atau tunggu kredit bulan depan.',
  'The app cannot reach Claude. Check the internet and try again.':
    'Aplikasi tidak bisa menghubungi Claude. Periksa internet dan coba lagi.',
  'Claude could not answer. Try again.': 'Claude tidak bisa menjawab. Coba lagi.',
  'Something went wrong in the app. Try again.': 'Ada masalah di aplikasi. Coba lagi.',
  'This chat is full. Start a new one to go on.': 'Chat ini penuh. Mulai chat baru untuk lanjut.',
  'That model is not available any more. Choose another one.':
    'Model itu sudah tidak tersedia. Pilih yang lain.',
  'Claude would not answer that. Say it another way, or choose another model.':
    'Claude tidak mau menjawab itu. Coba dengan kata lain, atau pilih model lain.',
  'The answer got too long. Ask for a smaller part of it.':
    'Jawabannya terlalu panjang. Tanyakan sebagian saja.',
  'That took too many steps. Ask for a smaller part of it.':
    'Langkahnya terlalu banyak. Tanyakan sebagian saja.',
  'This chat is being used in another tab. Open it again to go on.':
    'Chat ini dipakai di tab lain. Buka lagi untuk lanjut.',
  'That chat is not there any more': 'Chat itu sudah tidak ada',
  'That list of changes is not there any more': 'Daftar perubahan itu sudah tidak ada',
  'That list was answered already': 'Daftar itu sudah dijawab',
  'Every value is already like this. There is nothing to save.':
    'Semua nilainya sudah seperti ini. Tidak ada yang perlu disimpan.',
  // names that come with the data: checklist steps, parameters and their
  // units, and the IM Sheet's bands
  'PB has chosen the colour': 'PB sudah memilih warna',
  'Hanging swatch — spec / pola': 'Hanging swatch — spec / pola',
  'Hanging swatch — knit': 'Hanging swatch — rajut',
  'Labour rate': 'Tarif upah',
  'Labour multiplier': 'Pengali upah',
  'Exchange rate': 'Kurs',
  'Distribution weight': 'Berat distribusi',
  'Weight for pricing': 'Berat untuk pricing',
  'Low tolerance': 'Toleransi bawah',
  'High tolerance': 'Toleransi atas',
  'Kilograms to pounds': 'Kilogram ke pound',
  'Additional admin': 'Admin tambahan',
  'Labels and tag': 'Label dan tag',
  'Packaging fee': 'Biaya kemasan',
  'Box charge': 'Biaya box',
  'Box charge share': 'Porsi biaya box',
  'Plastic charge': 'Biaya plastik',
  'Plastic weight': 'Berat plastik',
  'DHL air': 'DHL udara',
  'Volumetric divisor': 'Pembagi volumetrik',
  'Outgoing freight': 'Freight keluar',
  'SY shipping, 1 piece': 'Pengiriman SY, 1 pcs',
  'SY shipping, 2 pieces': 'Pengiriman SY, 2 pcs',
  '20\' container': 'Kontainer 20 kaki',
  'Packing volume divisor': 'Pembagi volume kemasan',
  'Disbursement fee': 'Biaya disbursement',
  'Merchandise processing fee': 'Merchandise processing fee (MPF)',
  'Customs': 'Bea cukai',
  'SY duty rate': 'Tarif duty SY',
  '{0} duty rate': 'Tarif duty {0}',
  '{0} declared value': 'Nilai deklarasi {0}',
  'Receiving cost to selling price': 'Receiving cost ke harga jual',
  'Landed cost adjustment': 'Penyesuaian biaya landed',
  'WHLS for reps': 'WHLS untuk reps',
  'Retail markup': 'Markup retail',
  'WHLS margin, target': 'Margin WHLS, target',
  'WHLS margin, lowest': 'Margin WHLS, terendah',
  'WHLS margin, highest': 'Margin WHLS, tertinggi',
  'Retail margin, target': 'Margin retail, target',
  'Retail margin, lowest': 'Margin retail, terendah',
  'Retail margin, highest': 'Margin retail, tertinggi',
  'IDR / hour': 'IDR / jam',
  'USD / container': 'USD / kontainer',
  '% of the duty': '% dari duty',
  '% of the value': '% dari nilai',
  'Weights': 'Berat',
  'Costs': 'Biaya',
  'Yarn, by colour': 'Benang, per warna',
  'Knitting & operations': 'Rajut & operasi',
  'Packing & box': 'Kemasan & box',
  'Duty & freight': 'Duty & freight',
  'Prices & margins': 'Harga & margin',
  'empty': 'kosong',

  // messages and notes
  'Sign in to make changes':
    'Masuk dulu untuk mengubah',
  'Guests can look, but not change anything':
    'Tamu bisa melihat, tetapi tidak bisa mengubah apa pun',
  'This part is filled in by the data entry and checking accounts. Yours can change everything else.':
    'Bagian ini diisi oleh akun data entry dan checker. Akun Anda bisa mengubah yang lainnya.',
  'Only a checking account confirms a figure':
    'Hanya akun checker yang mengonfirmasi angka',
  'Arranging the Matrix — the order, the pens, the bands and the notes — is the operator account\'s. Yours fills in the sections.':
    'Menata Matrix — urutan, pena, band dan catatan — adalah tugas akun operator. Akun Anda mengisi bagian-bagiannya.',
  'The release plan — its dates, notes and board — is the operator account\'s. Yours fills in the sections.':
    'Release plan — tanggal, catatan dan papannya — adalah tugas akun operator. Akun Anda mengisi bagian-bagiannya.',
  'The style itself — its name, season, warehouse, photo and whether it exists — is the operator account\'s. Yours fills in the sections.':
    'Data style — nama, season, warehouse, foto, dan ada tidaknya style — adalah tugas akun operator. Akun Anda mengisi bagian-bagiannya.',
  'A new style is added by the checking account from the front door, or by the operator account on the Matrix. Yours fills in the sections.':
    'Style baru ditambah oleh akun checker dari halaman depan, atau oleh akun operator di Matrix. Akun Anda mengisi bagian-bagiannya.',
  'Only the data entry, checker and superadmin accounts fill in ProtoTap.':
    'Hanya akun data entry, checker dan superadmin yang mengisi ProtoTap.',
  'IM is typed into by the superadmin account. Yours reads it, and enters the same figures on the style\'s own page.':
    'IM diketik oleh akun superadmin. Akun Anda bisa membacanya, dan mengisi angka yang sama di halaman style.',
  'The parameters are changed by the superadmin account. Yours reads them.':
    'Parameter diubah oleh akun superadmin. Akun Anda bisa membacanya.',
  '{0}: write the figure with a point and no thousands separators — 12500.5, not 12,500.5':
    '{0}: tulis angkanya dengan titik desimal dan tanpa pemisah ribuan — 12500.5, bukan 12,500.5',
  '{0} takes a number — {1} is not one':
    '{0} harus angka — {1} bukan angka',
  '{0} cannot be less than nothing':
    '{0} tidak boleh kurang dari nol',
  '{0} takes a whole number':
    '{0} harus bilangan bulat',
  '{0}: {1} is too large to be right':
    '{0}: {1} terlalu besar untuk benar',
  '{0} is not a sell channel — expected one of {1}':
    '{0} bukan sell channel — seharusnya salah satu dari {1}',
  '{0} is not typed on the style':
    '{0} tidak diketik di style',
  '{0} belongs to a size — which one?':
    '{0} milik satu size — size yang mana?',
  'This style does not come in {0}':
    'Style ini tidak dibuat di size {0}',
  '{0} belongs to a colour — which one?':
    '{0} milik satu warna — warna yang mana?',
  'That colour is not one of this style\'s':
    'Warna itu bukan warna style ini',
  '{0} is not a sales channel — expected one of {1}':
    '{0} bukan sales channel — seharusnya salah satu dari {1}',
  'A colour has {0} yarn lines, and {1} is not one of them':
    'Satu warna punya {0} baris benang, dan {1} bukan salah satunya',
  '{0} is a share of the garment — it cannot be more than 100':
    '{0} adalah bagian dari garmen — tidak boleh lebih dari 100',
  'Name the yarn in COLOR{0} first — there is no line to put {1} on':
    'Isi nama benang di COLOR{0} dulu — belum ada baris untuk {1}',
  'There is no operation {0}':
    'Tidak ada operasi {0}',
  '{0} is not typed into the sheet — it is set automatically, worked out by the costing, or belongs to the season':
    '{0} tidak diketik di sheet — diatur otomatis, dihitung oleh costing, atau milik season',
  'No such style':
    'Style itu tidak ada',
  '{0}: that figure is too large to be right':
    '{0}: angka itu terlalu besar untuk benar',
  'Nothing to update':
    'Tidak ada yang perlu diperbarui',
  '{0} cells is more than one import takes ({1}) — split the file':
    '{0} sel melebihi batas satu kali import ({1}) — bagi file-nya',
  'Each change has to say which cell':
    'Setiap perubahan harus menyebut selnya',
  '{0}: which style?':
    '{0}: style yang mana?',
  'Style {0} is not one of {1}\'s':
    'Style {0} bukan milik {1}',
  'One of the figures is too large to be right':
    'Salah satu angka terlalu besar untuk benar',
  '{0} is not one of the heading colours':
    '{0} bukan salah satu warna judul',
  'Which column?':
    'Kolom yang mana?',
  'There is no season {0}':
    'Tidak ada season {0}',
  'No such photo':
    'Foto itu tidak ada',
  '{0} is not a number':
    '{0} bukan angka',
  '{0} is not a parameter':
    '{0} bukan parameter',
  '{0} cannot be empty: the costing needs it':
    '{0} tidak boleh kosong: costing membutuhkannya',
  '{0} cannot be below 0':
    '{0} tidak boleh di bawah 0',
  '{0} has to be above 0':
    '{0} harus di atas 0',
  '{0} has to be below 100%':
    '{0} harus di bawah 100%',
  'Nothing to save':
    'Tidak ada yang perlu disimpan',
  '{0} is too small to be stored':
    '{0} terlalu kecil untuk disimpan',
  '{0} must be a number':
    '{0} harus berupa angka',
  '{0} must be 0 or more':
    '{0} harus 0 atau lebih',
  '{0} is too large':
    '{0} terlalu besar',
  '{0} is not a machine on the list':
    '{0} bukan mesin di daftar',
  'Pick yarn {0}':
    'Pilih benang {0}',
  'The ply of {0} is 1 to {1}':
    'Ply {0} adalah 1 sampai {1}',
  '{0} weighs more after knitting than before':
    '{0} lebih berat setelah dirajut daripada sebelumnya',
  'A style takes up to {0} yarns':
    'Satu style paling banyak {0} benang',
  'The {0} is too long':
    '{0} terlalu panjang',
  '{0} is not a step on ProtoTap':
    '{0} bukan langkah di ProtoTap',
  'No such ProtoTap':
    'ProtoTap itu tidak ada',
  '{0} already has a style called {1}':
    '{0} sudah punya style bernama {1}',
  'Give it a temporary name':
    'Beri nama sementara',
  'Pick a collection':
    'Pilih koleksi',
  'Choose a season':
    'Pilih season',
  'The season is changed in the style editor':
    'Season diubah di style editor',
  '{0} is another colour of this style':
    '{0} adalah warna lain di style ini',
  'Marketing Calendar answered {0}: {1}':
    'Marketing Calendar menjawab {0}: {1}',
  'Marketing Calendar did not answer: {0}':
    'Marketing Calendar tidak menjawab: {0}',
  'Marketing Calendar sent something that is not a plan':
    'Marketing Calendar mengirim sesuatu yang bukan rencana',
  'Dropbox refused the app\'s sign-in ({0}): {1}':
    'Dropbox menolak login aplikasi ({0}): {1}',
  'Dropbox did not answer: {0}':
    'Dropbox tidak menjawab: {0}',
  'Release plan credentials are not set up':
    'Kredensial release plan belum diatur',
  'Google Sheets did not answer: {0}':
    'Google Sheets tidak menjawab: {0}',
  'The {0} board already has styles on it':
    'Papan {0} sudah berisi style',
  'No release-plan sheet for {0} in RELEASE_PLAN_SHEETS':
    'Belum ada sheet release plan untuk {0} di RELEASE_PLAN_SHEETS',
  'Nothing to sync for {0}: set the Marketing Calendar or RELEASE_PLAN_SHEETS':
    'Tidak ada yang bisa disinkronkan untuk {0}: atur Marketing Calendar atau RELEASE_PLAN_SHEETS',
  'A style cannot be linked to itself':
    'Style tidak bisa dihubungkan ke dirinya sendiri',
  'The BOM cannot be imported without the colourways its yarns belong to':
    'BOM tidak bisa diimpor tanpa colorway pemilik benangnya',
  'Pick at least one style to import':
    'Pilih minimal satu style untuk diimpor',
  'At most {0} styles at once; {1} were picked':
    'Paling banyak {0} style sekaligus; {1} dipilih',
  'Style {0} was picked twice':
    'Style {0} dipilih dua kali',
  'A season code is S or F and two digits, like F29.':
    'Kode season adalah S atau F dan dua angka, seperti F29.',
  'A season cannot be copied from itself':
    'Season tidak bisa disalin dari dirinya sendiri',
  '{0} exists already':
    '{0} sudah ada',
  'There is no season {0} to copy':
    'Tidak ada season {0} untuk disalin',
  'no style {0}':
    'tidak ada style {0}',
  '{0} is not a season code':
    '{0} bukan kode season',
  'Style name is required':
    'Nama style harus diisi',
  'Report not found':
    'Report tidak ditemukan',
  'A {0} report cannot become {1}':
    'Report {0} tidak bisa menjadi {1}',
  'A collection belongs to a season — choose one first':
    'Koleksi adalah milik satu season — pilih season dulu',
  '{0} is not in Tracking Admin':
    '{0} tidak ada di Tracking Admin',
  'no season {0}':
    'tidak ada season {0}',
  'weight_sm must be a number of kilograms':
    'Berat S/M harus berupa angka dalam kilogram',
  'A style needs a name':
    'Style perlu nama',
  'That name is too long':
    'Nama itu terlalu panjang',
  'nothing to update':
    'tidak ada yang perlu diperbarui',
  '{0} must be an amount':
    '{0} harus berupa jumlah uang',
  'No such review item':
    'Item itu tidak ada',
  'That question is already {0}':
    'Pertanyaan itu sudah {0}',
  'Pick the yarn this text means':
    'Pilih benang yang dimaksud teks ini',
  'A palette needs a name':
    'Palet perlu nama',
  'No such colour':
    'Warna itu tidak ada',
  'Different yarn type: {0} cannot stand in for {1}':
    'Jenis benang berbeda: {0} tidak bisa menggantikan {1}',
  'Kilos must be a number':
    'Kilo harus berupa angka',
  'Kilos must be between 0 and 100,000':
    'Kilo harus antara 0 dan 100,000',
  'A colour cannot stand in for itself':
    'Warna tidak bisa menggantikan dirinya sendiri',
  'That sub is not open':
    'Pengganti itu tidak terbuka',
  'That colourway does not knit with this colour':
    'Colorway itu tidak memakai warna ini',
  'This colourway already knits with that colour':
    'Colorway ini sudah memakai warna itu',
  'That proposal is not open':
    'Usulan itu tidak terbuka',
  'A page holds at most 300 colours':
    'Satu halaman paling banyak 300 warna',
  'hex must look like #aabbcc':
    'Kode warna harus seperti #aabbcc',
  'Nothing to change':
    'Tidak ada yang perlu diubah',
  '{0} is not a colourway of style {1}':
    '{0} bukan colorway dari style {1}',
  'a colourway needs a name':
    'colorway perlu nama',
  '{0} is already a colourway of this style':
    '{0} sudah menjadi colorway style ini',
  'nothing to arrange':
    'tidak ada yang perlu disusun',
  'Both colours need a name':
    'Kedua warna perlu nama',
  'A colour cannot be linked to its own style':
    'Warna tidak bisa dihubungkan ke style-nya sendiri',
  'No such colour on this style':
    'Warna itu tidak ada di style ini',
  'That username and password do not match':
    'Username dan password tidak cocok',
  'Sign in first':
    'Masuk dulu',
  'A guest has no account to change':
    'Tamu tidak punya akun untuk diubah',
  'This way in has no account of its own. Ask for one before changing a password.':
    'Cara masuk ini tidak punya akun sendiri. Minta akun dulu sebelum mengganti password.',
  'That is not your current password':
    'Itu bukan password Anda sekarang',
  'No such account':
    'Akun itu tidak ada',
  'No season {0}':
    'Tidak ada season {0}',
  'No such season':
    'Season itu tidak ada',
  'Which style?':
    'Style yang mana?',
  'Name is required':
    'Nama harus diisi',
  'Style {0} is not a style of {1}':
    'Style {0} bukan style dari {1}',
  '{0} is not a collection of this release':
    '{0} bukan koleksi rilis ini',
  'That is not one of the style\'s double photos':
    'Itu bukan salah satu foto dobel style ini',
  'No such release in this season':
    'Rilis itu tidak ada di season ini',
  'A note is at most {0} characters':
    'Catatan paling banyak {0} karakter',
  'Choose at least one style':
    'Pilih minimal satu style',
  'Not styles of {0}: {1}':
    'Bukan style dari {0}: {1}',
  'Only JPEG, PNG or WebP images':
    'Hanya gambar JPEG, PNG atau WebP',
  'Image is larger than {0} MB':
    'Gambar lebih besar dari {0} MB',
  'A title is required':
    'Judul harus diisi',
  'fetch failed: {0}':
    'pengambilan data gagal: {0}',
  '{0} is not a colourway of this style':
    '{0} bukan colorway style ini',
  'That photo has changed. Reload the page and try again':
    'Foto itu sudah berubah. Muat ulang halaman lalu coba lagi',
  'The file of that photo is missing': 'File foto itu tidak ada',
  'That photo cannot be read': 'Foto itu tidak bisa dibaca',
  'That crop is too small or too large': 'Crop itu terlalu kecil atau terlalu besar',
  'That file is not a readable image':
    'File itu bukan gambar yang bisa dibaca',
  'The spreadsheet has no sheet in it':
    'Spreadsheet ini tidak punya sheet',
  'The file is empty':
    'File kosong',
  'The file is larger than 15 MB':
    'File lebih besar dari 15 MB',
  'That is the old Excel format (.xls). Save it as .xlsx or .csv and import that':
    'Itu format Excel lama (.xls). Simpan sebagai .xlsx atau .csv lalu impor file itu',
  'The file has more than {0} rows':
    'File punya lebih dari {0} baris',
  'The file could not be read as text':
    'File tidak bisa dibaca sebagai teks',
  'The file is not a spreadsheet Excel can save':
    'File ini bukan spreadsheet yang bisa disimpan Excel',
  'Sheet not found':
    'Sheet tidak ditemukan',
  'The sheet is too big to save (over 2 MB)':
    'Sheet terlalu besar untuk disimpan (lebih dari 2 MB)',
  'Style not found':
    'Style tidak ditemukan',
  'Use at least {0} characters':
    'Pakai minimal {0} karakter',
  'A user needs a name':
    'Akun perlu nama',
  '{0} is locked. Unlock it in the style editor to change it.':
    '{0} terkunci. Buka kuncinya di style editor untuk mengubahnya.',
  'This style is locked.':
    'Style ini terkunci.',
  'This token may only read':
    'Token ini hanya bisa membaca',
  'Minutes into money': 'Menit menjadi biaya',
  'Weight': 'Berat',
  'Admin, labels and packing': 'Admin, label dan kemasan',
  'Duty and customs': 'Duty dan bea cukai',
  'Prices': 'Harga',
  'Margin threshold': 'Batas margin',
  'Below this, the margin turns red on the IM Sheet': 'Di bawah angka ini, margin menjadi merah di IM Sheet',
  'In the IM MASTER: monthly wage ÷ 173 hours × 1.6': 'Di IM MASTER: upah bulanan ÷ 173 jam × 1.6',
  'Every operation and the knitting are multiplied by this': 'Semua operasi dan rajut dikalikan angka ini',
  'Turns every rupiah cost into dollars': 'Mengubah semua biaya rupiah menjadi dolar',
  'Added to the pre-component weight': 'Ditambahkan ke berat sebelum komponen',
  'Distribution weight times this': 'Berat distribusi dikali angka ini',
  '0.96 in the IM MASTER': '0.96 di IM MASTER',
  '1.04 in the IM MASTER': '1.04 di IM MASTER',
  '2.2046 in the IM MASTER': '2.2046 di IM MASTER',
  'Times the style\'s admin %': 'Dikali admin % style',
  'Added to every piece': 'Ditambahkan ke setiap pcs',
  'Per piece': 'Per pcs',
  'The EXTRA CHARGES – BOXES column': 'Kolom EXTRA CHARGES – BOXES',
  'Pieces per box × this × the box charge (0.25 is the sheet\'s ÷ 4)': 'Pcs per box × angka ini × box charge (0.25 adalah ÷ 4 di sheet)',
  'Per box, shared by its pieces': 'Per box, dibagi ke pcs di dalamnya',
  'Per piece, in the gross weight': 'Per pcs, dalam berat kotor',
  'Box length × depth × height ÷ this': 'Panjang × lebar × tinggi box ÷ angka ini',
  'In the SY landed cost': 'Masuk biaya landed SY',
  'Per piece, when two go together': 'Per pcs, kalau dikirim dua sekaligus',
  'For the sea freight columns': 'Untuk kolom sea freight',
  'For the packing volume entered in Salesforce': 'Untuk volume kemasan yang diisi di Salesforce',
  'In place of the category\'s rate on SY': 'Menggantikan tarif kategori di SY',
  'As this season\'s IM MASTER has it': 'Sesuai IM MASTER season ini',
  '0.88 in the S27 IM MASTER': '0.88 di IM MASTER S27',
  'WHLS price × this': 'Harga WHLS × angka ini',
  'Duty category {0}': 'Kategori duty {0}',
};

/**
 * Left in English on purpose, so `npm run i18n` does not ask for them:
 * screen names, IM and Matrix headings, printed sheets, names that are saved
 * ("Lebar / Width" is what a measurement is stored under), and a few styles.
 */
export const KEEP = [
  // Photo Station's page: the app's name, and the computer's own buttons.
  'Photo Station',
  'HD Automations{0}',
  'Applications',
  'System Settings › Privacy & Security',
  'Open Anyway',
  'Allow',
  'More info',
  'Run anyway',
  '{0} MB',
  '{0} Excel',
  '{0} CSV',
  'STYLE CODE',
  'LENGTH S/M (CM)',
  'WIDTH S/M (CM)',
  'TAG: {0}',
  'CXL (Cancel)',
  'SY-AV',
  'Pricing',
  'Rep Color',
  'Placement',
  'Line Sheet',
  'Shoot Matrix',
  '– Shoot Matrix',
  'HOLLY',
  'ILENE',
  'MIEKE',
  'ANASTASIA',
  'CC',
  'AI',
  'Aa',
  'e.g. CC FROM MINK',
  'Historical',
  'Summary',
  'Playground',
  'Margins',
  'Salesforce Sync',
  'IM',
  'Parameter',
  'Base Bodies',
  'Armhole',
  'FAIR ISLE',
  'ProtoTap',
  'Release Plan',
  'Master Data',
  'Graph',
  'IM{0}',
  'Tracking Admin',
  'SY ONLY',
  'SHOPIFY ONLY',
  'WAREHOUSE 000 ONLY',
  'SY - Only',
  '000 - Only',
  'SY - AV',
  '000 - AV',
  'CARDIGANS',
  'CREWNECKS',
  'V-NECKS',
  'T-NECKS & MOCK NECKS',
  'TEES, TANKS & SHORT SLEEVES',
  'VESTS',
  'ROLLNECKS',
  'HOODIES',
  'COLLARS, POLOS & HALF ZIPS',
  'BUTTON',
  'FULL ZIP',
  '000 ONLY',
  'error',
  'PT In Fashion',
  'DEV DASHBOARD',
  'MACHINE KNIT',
  'LIHAT POLA',
  'MIX BULK PACKING',
  'PCS PER BAG STICKER ONLY',
  'LGHT VAC PACK',
  'BARCODED SHIPPING LABEL',
  '#1 PALM OR #2 BEACH + XSMALL WHITE TAG',
  '#3 HORSE OR #4 DESERT + XSMALL WHITE TAG',
  'BOM',
  'Index Matrix',
  'WHS {0}',
  'what it is',
  'Colorway',
  'SKU',
  'Warehouse',
  'Finishing',
  'Content',
  'Gauge',
  'Style #',
  'WT KG',
  'PCS / box',
  'WHLS',
  'Retail',
  'Sale',
  'Sample',
  'DHL vol.',
  'Landed',
  'HS code',
  'Ship via',
  'Packing',
  'Style',
  '{0} Export CSV',
  'DRAFT',
  'Size',
  'Misc.',
  '· {0} end{1}',
  '{0} Browse',
  '{0} Historical',
  '{0} Color Table',
  'Color Sequence',
  '{0} Color Sequence',
  'Overstock',
  'Open color',
  'Obsolete',
  'Core',
  'Core GD',
  'Regular',
  'Sell out',
  '{0} {1} {2} kg',
  '{0} kg',
  '· {0} kg',
  '{0} Tracking Admin',
  'Color Table',
  'palette',
  'season',
  '{0} CSAT',
  'Swatch{0}',
  '#aabbcc',
  'kg',
  '({0}{1} kg)',
  'translate({0}px, {1}px) translate(-50%, -50%)',
  'C{0} PLY',
  'trim',
  'TAG COLOR',
  'Color Sequence & Diagram',
  '{0} Reset',
  'Export',
  'Excel {0}',
  '.xlsx',
  'CSV {0}',
  '.csv',
  'Import',
  'is',
  'are',
  'was',
  'were',
  'Username',
  'Password',
  'Wholesale',
  'SY landed',
  'Target {0}',
  'Margin',
  'FAF?',
  'Styles',
  'No collection',
  'Matrix Master',
  'Pricing Matrix',
  'SY-AV Matrix',
  'Season…',
  'NEED NEW PHOTO',
  'Line sheet: {0}',
  'success',
  '{0} IDR',
  'KEEP REPEATING',
  'Repeating into {0}, and sold at or over the threshold.',
  'Selling well and already carried over. Nothing to decide.',
  'SHOULD REPEAT',
  'Sold at or over the threshold, but not repeating into {0}.',
  'Earned its place and is about to be dropped. Worth a second look.',
  'SHOULD NOT REPEAT',
  'Repeating into {0}, but sold under the threshold.',
  'Carried over without the sales to justify it.',
  'Frame around the photo',
  'Highlight behind the name',
  'WHS 000',
  'Wholesale only. Not sold on the SY web store, so an empty SY column is expected, not a gap.',
  'SY web store only. Not sold through wholesale, so an empty 000 column is expected.',
  // The collections of the season summary: names, the same in both.
  'ESSENTIALS COTTON',
  'WINTER BEACH',
  'AMERICANA FALL',
  'ESSENTIALS GRASSY',
  'GAME DAY',
  'FALL BABE',
  'CHRISTMAS GRASSY',
  'CHRISTMAS COTTON',
  'SKI & SNOW',
  'SPRING ONE',
  'FRESH START',
  'SPRING DAYS',
  'SPRING TWO',
  'SAIL AWAY',
  'ALL SEASONS',
  '— HISTORICAL MATRIX',
  'PAGE {0} OF {1}',
  'Printed {0}',
  'KEY',
  '{0} Both are totalled across every colourway for the period.',
  '{0}{1} — {2} quantity sold{3}',
  'against a threshold of {0}.',
  ', not marked: no threshold set.',
  'Unmarked: not repeating into {0} and sold under the threshold — the sales agree with the decision, so there is nothing to flag. A blank quantity means nothing was fetched, not that nothing sold, and is never marked. The two surfaces are judged separately, so a style can be framed and not highlighted, or the other way round.',
  'CHANNEL — on the number',
  'No colour: BOTH, or the workbook did not say which.',
  'Final',
  'Ply',
  '{0} (cm)',
  '{0}, cm',
  '{0} Time Recording{1}',
  'Base body',
  'plan',
  'releases',
  '{0} Marketing Calendar{1}',
  '{0} Dropbox{1}{2}{3}',
  '· Dropbox: {0}',
  'TBD',
  'sales history',
  'SY ≥ {0}',
  'Export {0}',
  'approved',
  'sent back',
  'Spec & Pola',
  'Spec & Pola{0}',
  'Costing',
  'BREAKER WHITE',
  'PURE SNOW',
  'ALMOND BUTTER',
  'FRIGID GRAY',
  'DARKEST INDIGO',
  'ALASKA NIGHT',
  'PINK WHIM',
  'button:not([disabled]), input:not([disabled])',
  'input:not([type="checkbox"]):not([type="file"]):not([disabled]):not([readonly]), select:not([disabled])',
  'SEA OR AIR OK',
  'AS USUAL. NOTHING SPECIAL',
  'Finishing: {0}?',
  '{0} ProtoTap',
  'Cat',
  '{0} NEED NEW PHOTO',
  'EXACT REPEAT · {0}',
  'NEW',
  'REPEAT',
  'ROLLOVER · {0}',
  'Style-000',
  'Style-SY',
  'Collection-000',
  'Collection-SY',
  'Warehouse{0}',
  'SY',
  'BOTH',
  'ALREADY RELEASED',
  'FUTURE RELEASE',
  'SAME RELEASE DATE BUT DIFFERENT COLLECTION',
  'O4 STYLES/COLORS (#PCS OF POSSIBLE)',
  'REPEAT COLOR',
  'NEW COLOR',
  'Colourway',
  'Colorway {0}',
  'Ends',
  'sy',
  'whs',
  'Whole garment',
  'bom',
  'blueprint',
  'Blueprint',
  '{0} IDR / kg',
  'DEV',
  'Pcs / box S/M',
  'Box',
  'Box {0}',
  'Take-home',
  'Duty',
  'Landed M/L{0}',
  'WHLS {0}{1} → {2}',
  'SY landed M/L{0}',
  'retail {0}{1} → {2}',
  'Box (cm)',
  'Admin',
  'Landed (USD)',
  'Offset',
  '{0} landed',
  'no',
  'Misc',
  '{0} cw',
  'Lebar / Width',
  'Tinggi / Length',
  'YCA, YST, YAC…',
  'style',
  'Target',
  'FAF / FAH',
  'WHS',
  'NO X/L',
  'Wholesale (WHLS)',
  'Margin {0}',
  'WHLS target {0} · retail target {1}{2}',
  '· retail = WHLS × {0}',
  'WHLS margin',
  'Retail margin',
  '2 pcs',
  'SY-AV · {0}',
  'Styles {0}',
  'LAST UPDATE:',
  'PRINT DATE:',
  'NO DATE',
  '{0} - RELEASE PLAN - {1} - {2}',
  'File {0}',
  '{0}{1} band',
  '{0}{1} highlight',
  'Construction',
  'Printed',
  '{0} Ply',
  'sheet-next-dot {0}{1}{2}',
  'TOTAL',
  'EXACT REPEAT',
  'TAG:',
  'Colourway of {0}',
  'Hang tag',
  'base body',
  'Undo',
  '· draft',
  '{0} PLY',
  '1 PLY',
];
