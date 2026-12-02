/* Aplikasi Invoice - kode tampilan (dimuat oleh Index.html di Apps Script) */
const $ = id => document.getElementById(id);
const rp = n => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID');
const esc = t => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const tglIndo = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', {day:'numeric', month:'long', year:'numeric'}) : '';
const hariIni = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const ada = typeof google !== 'undefined' && google.script && google.script.run;
const MM = 96 / 25.4;
const LEBAR_HP = 100; // mm
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const normal = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/* true = tombol Salin di PDF membuka halaman salin nomor rekening */
const SALIN_LEWAT_LINK = true;
const KUNCI = 'invoice_pengaturan_v2';

const WARNA_PRESET = [['Merah bata','#B23A27'],['Biru','#1F5FAD'],['Hijau','#1E7A4C'],['Oranye','#D4691E'],['Ungu','#6B3FA0'],['Toska','#0F7C80'],['Coklat','#7A4B2A'],['Hitam','#2B2B2B']];
const FONT = [['Poppins','Modern dan bulat'],['Inter','Rapi dan jelas'],['Montserrat','Tegas, cocok untuk toko'],['Nunito','Lembut dan ramah'],['Roboto','Netral, mudah dibaca'],['Lora','Klasik (berkait)'],['Playfair Display','Elegan (berkait)']];
const WARNA_STEMPEL = ['#1d4fb8','#B23A27','#5b2a86','#1e7a3c','#2b2b2b'];

/* ================= Pengaturan ================= */
function bawaan() {
  return {
    versi: 2, diubah: 0,
    toko: [], tokoAktif: '',
    rekening: [],
    ttd: [], ttdAktif: '',
    stempel: {tampil: true, mode: 'otomatis', warna: '#1d4fb8', gambar: ''},
    tampilan: {warna: '#B23A27', font: 'Poppins'},
    format: window.innerWidth < 700 ? 'hp' : 'a5',
    catatan: ''
  };
}
function tokoBaru(nama) { return {id: uid(), nama: nama || '', alamat: '', hp: '', logo: 'bata', logoImg: '', tampilNama: true}; }
function normalisasi(o) {
  const s = Object.assign(bawaan(), o || {});
  s.stempel = Object.assign(bawaan().stempel, s.stempel || {});
  s.tampilan = Object.assign(bawaan().tampilan, s.tampilan || {});
  ['toko','rekening','ttd'].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
  if (!s.toko.length) s.toko.push(tokoBaru(''));
  if (!s.toko.some(t => t.id === s.tokoAktif)) s.tokoAktif = s.toko[0].id;
  if (!s.ttd.some(t => t.id === s.ttdAktif)) s.ttdAktif = s.ttd.length ? s.ttd[0].id : '';
  return s;
}
function migrasi(o) {
  const s = bawaan();
  const t = tokoBaru(o.toko || '');
  t.logo = o.logo === false ? 'tanpa' : 'bata';
  s.toko = [t]; s.tokoAktif = t.id;
  if (o.bank || o.noRek || o.namaRek) s.rekening = [{id: uid(), bank: o.bank || '', noRek: o.noRek || '', namaRek: o.namaRek || '', otomatis: true}];
  if (o.ttdNama || o.ttd) { const g = {id: uid(), nama: o.ttdNama || '', gambar: o.ttd || ''}; s.ttd = [g]; s.ttdAktif = g.id; }
  s.stempel.tampil = o.stempel !== false;
  s.catatan = o.catatan || '';
  if (o.format === 'hp' || o.format === 'a5') s.format = o.format;
  return s;
}
function muatLokal() {
  try {
    const baru = localStorage.getItem(KUNCI);
    if (baru) return normalisasi(JSON.parse(baru));
    const lama = localStorage.getItem('invoice_set');
    if (lama) { const s = normalisasi(migrasi(JSON.parse(lama))); s.diubah = 1; return s; }
  } catch (e) {}
  return normalisasi(null);
}
let S = muatLokal();

function infoSet(t, err) { document.querySelectorAll('.info-set').forEach(el => { el.textContent = t; el.classList.toggle('err', !!err); }); }
function simpanLokal() {
  try { localStorage.setItem(KUNCI, JSON.stringify(S)); return true; }
  catch (e) { infoSet('Memori perangkat penuh. Pakai gambar logo/tanda tangan yang lebih kecil.', true); return false; }
}
let timerServer = null;
function simpanS() {
  S.diubah = Date.now();
  simpanLokal();
  if (!ada) { infoSet('Tersimpan di perangkat ini.'); return; }
  infoSet('Menyimpan...');
  clearTimeout(timerServer);
  timerServer = setTimeout(kirimServer, 1200);
}
function kirimServer() {
  google.script.run
    .withSuccessHandler(() => infoSet('Tersimpan. Pengaturan sama di semua perangkat.'))
    .withFailureHandler(e => infoSet('Tersimpan di perangkat, gagal ke Google Drive: ' + e.message, true))
    .simpanPengaturanServer(JSON.stringify(S));
}
function sinkronServer() {
  if (!ada) return;
  google.script.run.withSuccessHandler(txt => {
    let srv = null;
    try { srv = txt ? JSON.parse(txt) : null; } catch (e) { srv = null; }
    if (srv && (srv.diubah || 0) > (S.diubah || 0)) {
      S = normalisasi(srv); simpanLokal(); pilihBawaan(); terapkanSemua();
    } else if ((S.diubah || 0) > (srv ? srv.diubah || 0 : 0)) {
      kirimServer();
    }
  }).ambilPengaturan();
}

/* ================= Pilihan untuk invoice yang sedang dibuat ================= */
let pilih = {toko: '', rek: [], ttd: '', stempel: true};
function pilihBawaan() {
  pilih = {
    toko: S.tokoAktif,
    rek: S.rekening.filter(r => r.otomatis !== false).map(r => r.id),
    ttd: S.ttdAktif,
    stempel: S.stempel.tampil !== false
  };
}
function rapikanPilihan() {
  if (!S.toko.some(t => t.id === pilih.toko)) pilih.toko = S.tokoAktif;
  pilih.rek = pilih.rek.filter(id => S.rekening.some(r => r.id === id));
  if (!S.ttd.some(g => g.id === pilih.ttd)) pilih.ttd = S.ttdAktif;
}
const tokoTerpilih = () => S.toko.find(t => t.id === pilih.toko) || S.toko[0];
const rekTerpilih = () => S.rekening.filter(r => pilih.rek.indexOf(r.id) !== -1);
const ttdTerpilih = () => S.ttd.find(g => g.id === pilih.ttd) || null;

function isiPilihanInvoice() {
  rapikanPilihan();
  $('pilihToko').innerHTML = S.toko.map((t, i) => `<option value="${t.id}"${t.id === pilih.toko ? ' selected' : ''}>${esc(t.nama || 'Toko ' + (i + 1))}</option>`).join('');
  $('pilihRek').innerHTML = S.rekening.length
    ? S.rekening.map(r => `<label class="centang"><input type="checkbox" data-rek="${r.id}"${pilih.rek.indexOf(r.id) !== -1 ? ' checked' : ''}><span><b>${esc(r.bank || 'Bank')}</b> ${esc(r.noRek)}<small>${r.namaRek ? 'a.n. ' + esc(r.namaRek) : ''}</small></span></label>`).join('')
    : '<div class="kosong-info">Belum ada rekening. Tambahkan di tab <b>Rekening</b>.</div>';
  $('pilihTtd').innerHTML = S.ttd.length
    ? S.ttd.map((g, i) => `<option value="${g.id}"${g.id === pilih.ttd ? ' selected' : ''}>${esc(g.nama || 'Penandatangan ' + (i + 1))}</option>`).join('')
    : '<option value="">Belum ada, tambahkan di tab TTD</option>';
  $('pakaiStempel').checked = pilih.stempel;
}
$('pilihToko').onchange = e => { pilih.toko = e.target.value; render(); };
$('pilihTtd').onchange = e => { pilih.ttd = e.target.value; render(); };
$('pakaiStempel').onchange = e => { pilih.stempel = e.target.checked; render(); };
$('pilihRek').addEventListener('change', () => {
  const dicentang = [].slice.call($('pilihRek').querySelectorAll('input:checked')).map(x => x.dataset.rek);
  pilih.rek = S.rekening.filter(r => dicentang.indexOf(r.id) !== -1).map(r => r.id);
  render();
});
$('catatan').addEventListener('input', () => { S.catatan = $('catatan').value; simpanS(); });

/* ================= Tab ================= */
function bukaTab(nama) {
  document.querySelectorAll('.tabs [data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === nama)));
  document.querySelectorAll('.panel').forEach(p => { p.hidden = p.dataset.panel !== nama; });
  const f = $('form').getBoundingClientRect();
  if (f.top < 0) $('form').scrollIntoView({block: 'start'});
}
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) bukaTab(b.dataset.tab); });
document.addEventListener('click', e => { const b = e.target.closest('[data-buka]'); if (b) bukaTab(b.dataset.buka); });

/* ================= Gambar: baca, kecilkan, buang latar putih ================= */
function putihJadiBening(g, w, h) {
  const data = g.getImageData(0, 0, w, h), p = data.data;
  for (let i = 0; i < p.length; i += 4) {
    const terang = Math.min(p[i], p[i + 1], p[i + 2]);
    if (terang > 225) p[i + 3] = 0;
    else if (terang > 170) p[i + 3] = Math.min(p[i + 3], (225 - terang) * 4.6);
  }
  g.putImageData(data, 0, 0);
}
function bacaGambar(file, maks, bening) {
  return new Promise((ok, gagal) => {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const sk = Math.min(1, maks / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.width * sk)); c.height = Math.max(1, Math.round(im.height * sk));
        const g = c.getContext('2d');
        g.drawImage(im, 0, 0, c.width, c.height);
        if (bening) putihJadiBening(g, c.width, c.height);
        ok(c.toDataURL('image/png'));
      };
      im.onerror = () => gagal(new Error('Gambar tidak bisa dibaca'));
      im.src = fr.result;
    };
    fr.onerror = () => gagal(new Error('File tidak bisa dibaca'));
    fr.readAsDataURL(file);
  });
}

/* ================= Tab Toko ================= */
const LABEL_LOGO = {bata: 'Logo bata', gambar: 'Unggah logo', tanpa: 'Tanpa logo'};
function gambarToko() {
  $('daftarToko').innerHTML = S.toko.map((t, i) => `
    <div class="kartu" data-koleksi="toko" data-id="${t.id}">
      <div class="kartu-h"><b>Toko ${i + 1}</b>
        ${t.id === S.tokoAktif ? '<span class="lencana">Utama</span>' : '<button type="button" class="btn sekunder kecil" data-aksi="utama">Jadikan utama</button>'}
        ${S.toko.length > 1 ? '<button type="button" class="btn sekunder kecil bahaya" data-aksi="hapus">Hapus</button>' : ''}
      </div>
      <label>Nama toko <input data-k="nama" value="${esc(t.nama)}" placeholder="Toko Bangunan UBJ JAYA" autocomplete="off"></label>
      <label>Alamat <textarea data-k="alamat" style="min-height:58px" placeholder="Jl. Raya Landungsari No. 10, Dau, Malang">${esc(t.alamat)}</textarea></label>
      <label>No. HP / WhatsApp <input data-k="hp" value="${esc(t.hp)}" inputmode="tel" placeholder="0812 3456 7890" autocomplete="off"></label>
      <div class="sublabel">Logo</div>
      <div class="seg">${['bata','gambar','tanpa'].map(m => `<button type="button" data-aksi="logo" data-nilai="${m}" aria-pressed="${t.logo === m}">${LABEL_LOGO[m]}</button>`).join('')}</div>
      ${t.logo === 'gambar' ? `<div class="unggah">${t.logoImg ? `<img src="${t.logoImg}" alt="Logo">` : '<span>Belum ada gambar logo</span>'}
        <label class="btn sekunder kecil">Pilih gambar<input type="file" accept="image/*" data-aksi="fileLogo" hidden></label></div>` : ''}
      <label class="centang"><input type="checkbox" data-k="tampilNama"${t.tampilNama !== false ? ' checked' : ''}>Tulis nama toko di bawah logo</label>
    </div>`).join('');
}
$('tambahToko').onclick = () => {
  const t = tokoBaru(''); S.toko.push(t); simpanS(); gambarToko(); isiPilihanInvoice();
  const x = $('daftarToko').querySelectorAll('[data-k=nama]'); x[x.length - 1].focus();
};

/* ================= Tab Rekening ================= */
function gambarRek() {
  $('daftarRek').innerHTML = S.rekening.length ? S.rekening.map((r, i) => `
    <div class="kartu" data-koleksi="rekening" data-id="${r.id}">
      <div class="kartu-h"><b>Rekening ${i + 1}</b><button type="button" class="btn sekunder kecil bahaya" data-aksi="hapus">Hapus</button></div>
      <label>Nama bank / e-wallet <input data-k="bank" list="daftarBank" value="${esc(r.bank)}" placeholder="BCA" autocomplete="off"></label>
      <label>Nomor rekening <input data-k="noRek" value="${esc(r.noRek)}" inputmode="numeric" placeholder="1234567890" autocomplete="off"></label>
      <label>Atas nama <input data-k="namaRek" value="${esc(r.namaRek)}" placeholder="AGUNG SETIAWAN" autocomplete="off"></label>
      <label class="centang"><input type="checkbox" data-k="otomatis"${r.otomatis !== false ? ' checked' : ''}>Otomatis tampil di invoice baru</label>
    </div>`).join('') : '<div class="kosong-info">Belum ada rekening.</div>';
}
$('tambahRek').onclick = () => {
  const r = {id: uid(), bank: '', noRek: '', namaRek: '', otomatis: true};
  S.rekening.push(r); pilih.rek.push(r.id); simpanS(); gambarRek(); isiPilihanInvoice(); render();
  const x = $('daftarRek').querySelectorAll('[data-k=bank]'); x[x.length - 1].focus();
};

/* ================= Tab Tanda tangan ================= */
function gambarTtd() {
  $('daftarTtd').innerHTML = S.ttd.length ? S.ttd.map((g, i) => `
    <div class="kartu" data-koleksi="ttd" data-id="${g.id}">
      <div class="kartu-h"><b>Penandatangan ${i + 1}</b>
        ${g.id === S.ttdAktif ? '<span class="lencana">Utama</span>' : '<button type="button" class="btn sekunder kecil" data-aksi="utama">Jadikan utama</button>'}
        <button type="button" class="btn sekunder kecil bahaya" data-aksi="hapus">Hapus</button>
      </div>
      <label>Nama <input data-k="nama" value="${esc(g.nama)}" placeholder="Nama pemilik atau kasir" autocomplete="off"></label>
      <div class="ttd-box"><canvas class="pad" data-id="${g.id}" width="500" height="170" aria-label="Area tanda tangan"></canvas></div>
      <div class="ttd-aksi">
        <button type="button" class="btn sekunder kecil" data-aksi="bersihTtd">Hapus coretan</button>
        <label class="btn sekunder kecil">Unggah foto<input type="file" accept="image/*" data-aksi="fileTtd" hidden></label>
      </div>
    </div>`).join('') : '<div class="kosong-info">Belum ada penandatangan.</div>';
  $('daftarTtd').querySelectorAll('canvas.pad').forEach(c => {
    const g = S.ttd.find(x => x.id === c.dataset.id);
    if (!g || !g.gambar) return;
    const im = new Image();
    im.onload = () => c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    im.src = g.gambar;
  });
}
$('tambahTtd').onclick = () => {
  const g = {id: uid(), nama: '', gambar: ''};
  S.ttd.push(g); if (!S.ttdAktif) S.ttdAktif = g.id; if (!pilih.ttd) pilih.ttd = g.id;
  simpanS(); gambarTtd(); isiPilihanInvoice(); render();
};
let padAktif = null;
const titik = (c, e) => { const r = c.getBoundingClientRect(); return {x: (e.clientX - r.left) * c.width / r.width, y: (e.clientY - r.top) * c.height / r.height}; };
$('daftarTtd').addEventListener('pointerdown', e => {
  const c = e.target.closest('canvas.pad'); if (!c) return;
  e.preventDefault();
  const g = c.getContext('2d');
  g.lineWidth = 2.8; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#1d1d1d';
  padAktif = {c: c, g: g, id: c.dataset.id};
  c.setPointerCapture(e.pointerId);
  const p = titik(c, e); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + .1, p.y + .1); g.stroke();
});
$('daftarTtd').addEventListener('pointermove', e => {
  if (!padAktif || e.target !== padAktif.c) return;
  const p = titik(padAktif.c, e); padAktif.g.lineTo(p.x, p.y); padAktif.g.stroke();
});
function selesaiCoret() {
  if (!padAktif) return;
  const it = S.ttd.find(x => x.id === padAktif.id);
  if (it) { it.gambar = padAktif.c.toDataURL('image/png'); simpanS(); render(); }
  padAktif = null;
}
$('daftarTtd').addEventListener('pointerup', selesaiCoret);
$('daftarTtd').addEventListener('pointercancel', selesaiCoret);

/* ================= Aksi umum di kartu pengaturan ================= */
function itemKartu(el) {
  const k = el.closest('.kartu'); if (!k) return null;
  const arr = S[k.dataset.koleksi]; if (!arr) return null;
  return {kartu: k, kol: k.dataset.koleksi, arr: arr, it: arr.find(x => x.id === k.dataset.id)};
}
function ubahKartu(e) {
  const el = e.target; if (!el.dataset || !el.dataset.k) return;
  const x = itemKartu(el); if (!x || !x.it) return;
  x.it[el.dataset.k] = el.type === 'checkbox' ? el.checked : el.value;
  if (x.kol === 'rekening' && el.dataset.k === 'otomatis') {
    const sudah = pilih.rek.indexOf(x.it.id) !== -1;
    if (el.checked && !sudah) pilih.rek.push(x.it.id);
    if (!el.checked && sudah) pilih.rek.splice(pilih.rek.indexOf(x.it.id), 1);
  }
  simpanS(); isiPilihanInvoice(); render();
  if (x.kol === 'toko' && el.dataset.k === 'nama') $('contohStempel').innerHTML = htmlStempel(tokoTerpilih(), 'contoh-stempel');
}
$('form').addEventListener('input', ubahKartu);
$('form').addEventListener('change', e => { if (e.target.type === 'checkbox') ubahKartu(e); });
$('form').addEventListener('click', e => {
  const b = e.target.closest('[data-aksi]');
  if (!b || b.tagName === 'INPUT') return;
  const x = itemKartu(b); if (!x || !x.it) return;
  const a = b.dataset.aksi;
  if (a === 'utama') {
    if (x.kol === 'toko') { S.tokoAktif = x.it.id; pilih.toko = x.it.id; }
    if (x.kol === 'ttd') { S.ttdAktif = x.it.id; pilih.ttd = x.it.id; }
  } else if (a === 'hapus') {
    const nama = x.it.nama || x.it.bank || 'item ini';
    if (!confirm('Hapus ' + nama + '?')) return;
    x.arr.splice(x.arr.indexOf(x.it), 1);
    S = normalisasi(S);
  } else if (a === 'logo') {
    x.it.logo = b.dataset.nilai;
  } else if (a === 'bersihTtd') {
    x.it.gambar = '';
  } else return;
  simpanS(); gambarPengaturan(); isiPilihanInvoice(); render();
});
$('form').addEventListener('change', async e => {
  const el = e.target;
  if (el.type !== 'file' || !el.dataset.aksi) return;
  const f = el.files[0]; el.value = ''; if (!f) return;
  const x = itemKartu(el); if (!x || !x.it) return;
  try {
    if (el.dataset.aksi === 'fileLogo') {
      x.it.logoImg = await bacaGambar(f, 600, false);
      gambarToko();
    } else if (el.dataset.aksi === 'fileTtd') {
      const url = await bacaGambar(f, 1000, true);
      const im = new Image();
      await new Promise(ok => { im.onload = ok; im.src = url; });
      const c = x.kartu.querySelector('canvas.pad'), g = c.getContext('2d');
      g.clearRect(0, 0, c.width, c.height);
      const sk = Math.min(c.width / im.width, c.height / im.height);
      g.drawImage(im, (c.width - im.width * sk) / 2, (c.height - im.height * sk) / 2, im.width * sk, im.height * sk);
      x.it.gambar = c.toDataURL('image/png');
    }
    simpanS(); render();
  } catch (err) { infoSet(err.message, true); }
});

/* ================= Stempel ================= */
function gambarStempelPanel() {
  const st = S.stempel;
  $('stTampil').checked = st.tampil !== false;
  document.querySelectorAll('#segStempel [data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === st.mode)));
  $('blokStOtomatis').hidden = st.mode !== 'otomatis';
  $('blokStGambar').hidden = st.mode !== 'gambar';
  $('warnaStempel').innerHTML = WARNA_STEMPEL.map(w => `<button type="button" class="bulat" data-warna="${w}" style="background:${w}" aria-pressed="${w.toLowerCase() === String(st.warna).toLowerCase()}" aria-label="Warna ${w}"></button>`).join('') +
    `<input type="color" id="warnaStempelKustom" value="${esc(st.warna)}" aria-label="Warna stempel sendiri">`;
  $('stGambar').hidden = !st.gambar; if (st.gambar) $('stGambar').src = st.gambar;
  $('stKosong').hidden = !!st.gambar;
  $('hapusStempel').hidden = !st.gambar;
  $('contohStempel').innerHTML = htmlStempel(tokoTerpilih(), 'contoh-stempel');
}
$('stTampil').onchange = e => { S.stempel.tampil = e.target.checked; pilih.stempel = e.target.checked; $('pakaiStempel').checked = pilih.stempel; simpanS(); render(); };
$('segStempel').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (!b) return; S.stempel.mode = b.dataset.mode; simpanS(); gambarStempelPanel(); render(); });
$('warnaStempel').addEventListener('click', e => { const b = e.target.closest('[data-warna]'); if (!b) return; S.stempel.warna = b.dataset.warna; simpanS(); gambarStempelPanel(); render(); });
$('warnaStempel').addEventListener('input', e => { if (e.target.id !== 'warnaStempelKustom') return; S.stempel.warna = e.target.value; simpanS(); $('contohStempel').innerHTML = htmlStempel(tokoTerpilih(), 'contoh-stempel'); render(); });
$('fileStempel').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { S.stempel.gambar = await bacaGambar(f, 500, true); simpanS(); gambarStempelPanel(); render(); }
  catch (err) { infoSet(err.message, true); }
};
$('hapusStempel').onclick = () => { S.stempel.gambar = ''; simpanS(); gambarStempelPanel(); render(); };

/* ================= Tampilan ================= */
const hexKe = h => { h = String(h).replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) || 0); };
const campur = (a, b, t) => { const x = hexKe(a), y = hexKe(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function terapkanTampilan() {
  const w = S.tampilan.warna || '#B23A27', root = document.documentElement.style, c = hexKe(w);
  root.setProperty('--merah', w);
  root.setProperty('--merah-tua', campur(w, '#000000', .22));
  root.setProperty('--tint', campur(w, '#ffffff', .93));
  root.setProperty('--cincin', 'rgba(' + c.join(',') + ',.16)');
  root.setProperty('--font', "'" + (S.tampilan.font || 'Poppins') + "',system-ui,sans-serif");
  $('swatch').innerHTML = WARNA_PRESET.map(p => `<button type="button" data-warna="${p[1]}" aria-pressed="${p[1].toLowerCase() === w.toLowerCase()}"><i style="background:${p[1]}"></i>${p[0]}</button>`).join('');
  $('warnaKustom').value = w;
  $('daftarFont').innerHTML = FONT.map(f => `<button type="button" data-font="${f[0]}" style="font-family:'${f[0]}',sans-serif" aria-pressed="${f[0] === S.tampilan.font}">${f[0]}<small>${f[1]} - Rp 7.500.000</small></button>`).join('');
}
$('swatch').addEventListener('click', e => { const b = e.target.closest('[data-warna]'); if (!b) return; S.tampilan.warna = b.dataset.warna; simpanS(); terapkanTampilan(); render(); });
$('warnaKustom').addEventListener('input', e => { S.tampilan.warna = e.target.value; simpanS(); terapkanTampilan(); render(); });
$('daftarFont').addEventListener('click', e => {
  const b = e.target.closest('[data-font]'); if (!b) return;
  S.tampilan.font = b.dataset.font; simpanS(); terapkanTampilan(); render();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
});

function gambarPengaturan() { gambarToko(); gambarRek(); gambarTtd(); gambarStempelPanel(); }
function terapkanSemua() { terapkanTampilan(); syncFormat(); gambarPengaturan(); isiPilihanInvoice(); $('catatan').value = bersihCatatan(S.catatan); render(); }

/* ================= Item invoice ================= */
let items = [{u:'', q:1, h:0}];
let statusBayar = '';
let urlApp = '', urlPdf = '', pdfTerakhir = null;
const IKON_HAPUS = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function gambarItem() {
  $('daftar').innerHTML = items.map((it, i) => `
    <div class="item">
      <input class="uraian" data-i="${i}" data-f="u" placeholder="Uraian barang atau jasa" value="${esc(it.u)}" aria-label="Uraian item ${i + 1}">
      <input data-i="${i}" data-f="q" type="number" min="0" step="any" value="${it.q}" inputmode="decimal" aria-label="Jumlah">
      <input data-i="${i}" data-f="s" list="daftarSatuan" value="${esc(it.s || '')}" placeholder="Satuan" autocomplete="off" aria-label="Satuan">
      <input data-i="${i}" data-f="h" type="number" min="0" step="any" value="${it.h || ''}" placeholder="Harga satuan" inputmode="decimal" aria-label="Harga satuan">
      <button type="button" class="hapus" data-hapus="${i}" aria-label="Hapus item ${i + 1}">${IKON_HAPUS}</button>
      <span class="jml">Jumlah <b>${rp((it.q || 0) * (it.h || 0))}</b></span>
      <div class="rh-slot" data-rh="${i}"></div>
    </div>`).join('');
}
$('daftar').addEventListener('input', e => {
  const i = e.target.dataset.i, k = e.target.dataset.f;
  if (i == null) return;
  items[i][k] = (k === 'u' || k === 's') ? e.target.value : parseFloat(e.target.value) || 0;
  if (k === 'u') saranBarang(e.target);
  e.target.closest('.item').querySelector('.jml b').textContent = rp((items[i].q || 0) * (items[i].h || 0));
  render();
});
$('daftar').addEventListener('click', e => {
  const t = e.target.closest('[data-hapus]');
  if (!t) return;
  items.splice(+t.dataset.hapus, 1);
  if (!items.length) items.push({u:'', q:1, h:0});
  gambarItem(); render();
});
$('tambah').onclick = () => {
  items.push({u:'', q:1, h:0, s:''}); gambarItem(); render();
  const x = $('daftar').querySelectorAll('.uraian'); x[x.length - 1].focus();
};

/* ================= Catatan: buang baris yang mengulang data rekening ================= */
function bersihCatatan(teks) {
  const daftar = S.rekening;
  return String(teks || '').split('\n').filter(baris => {
    const angka = baris.replace(/[^0-9]/g, '');
    const tanpaAn = normal(baris.replace(/^\s*(a\.?\s*n\.?|atas\s+nama)\s*:?\s*/i, ''));
    return !daftar.some(r => {
      const no = String(r.noRek || '').replace(/[^0-9]/g, '');
      if (no.length >= 5 && angka.indexOf(no) !== -1) return true;
      if (r.namaRek && tanpaAn === normal(r.namaRek)) return true;
      if (r.bank && normal(baris) === normal(r.bank)) return true;
      return false;
    });
  }).join('\n').trim();
}

/* ================= Pratinjau ================= */
function hitung() {
  const sub = items.reduce((a, it) => a + (it.q || 0) * (it.h || 0), 0);
  const d = parseFloat($('diskon').value) || 0;
  const disk = $('tipe').value === 'persen' ? sub * Math.min(d, 100) / 100 : Math.min(d, sub);
  return {sub, disk, total: sub - disk, d};
}
function piramida(warna) {
  return '<svg viewBox="26 3 112 40" aria-hidden="true"><rect x="64" y="3" width="36" height="12" fill="#2b2b2b"/><g fill="' + warna + '"><rect x="45" y="17" width="36" height="12"/><rect x="83" y="17" width="36" height="12"/><rect x="26" y="31" width="36" height="12"/><rect x="64" y="31" width="36" height="12"/><rect x="102" y="31" width="36" height="12"/></g></svg>';
}
function logoToko(t) {
  const nama = (t.nama || '').trim();
  let utama = nama, sub = '';
  const m = nama.match(/^toko bangunan\s+(.+)$/i);
  if (m) { utama = m[1]; sub = 'Toko Bangunan'; }
  const gbr = t.logo === 'bata' ? piramida(S.tampilan.warna) : (t.logo === 'gambar' && t.logoImg ? `<img class="logo-img" src="${t.logoImg}" alt="">` : '');
  const teks = (t.tampilNama !== false || !gbr)
    ? `<div class="nm">${nama ? esc(utama) : '<span class="kosong">Nama toko</span>'}</div>${sub ? `<i></i><div class="sub">${sub}</div>` : ''}`
    : '';
  return `<div class="lockup">${gbr}${teks}</div>`;
}
function linkSalin(r, total) {
  const digit = String(r.noRek || '').replace(/[^0-9]/g, '');
  if (!urlApp || !digit) return '';
  return urlApp + (urlApp.indexOf('?') === -1 ? '?' : '&') + 'salin=' + digit +
    (r.bank ? '&bank=' + encodeURIComponent(r.bank) : '') +
    (r.namaRek ? '&an=' + encodeURIComponent(r.namaRek) : '') +
    (total > 0 ? '&total=' + Math.round(total) : '');
}
function tombolSalin(r, total) {
  if (!r.noRek) return '';
  const link = SALIN_LEWAT_LINK ? linkSalin(r, total) : '';
  return link
    ? `<a class="salin" href="${esc(link)}" target="_blank" rel="noopener" data-salin="${esc(r.noRek)}">Salin</a>`
    : `<button type="button" class="salin" data-salin="${esc(r.noRek)}">Salin</button>`;
}
function htmlStempel(t, kelas) {
  const st = S.stempel;
  if (st.mode === 'gambar') return st.gambar ? `<img class="${kelas}" src="${st.gambar}" alt="">` : '';
  const nama = (t && t.nama || '').trim() || 'Nama toko';
  const m = nama.match(/^toko bangunan\s+(.+)$/i);
  const atas = (m ? m[1] : nama).toUpperCase();
  const bawah = m ? 'TOKO BANGUNAN' : '';
  const uk = Math.max(4.6, Math.min(10, 84 / (atas.length * 0.8)));
  const w = st.warna || '#1d4fb8';
  const f = (S.tampilan.font || 'Poppins').replace(/'/g, '');
  return `<svg class="${kelas}" viewBox="0 0 100 100" aria-hidden="true">
    <defs><path id="stA" d="M19,50 A31,31 0 0 1 81,50"/><path id="stB" d="M12,50 A38,38 0 0 0 88,50"/></defs>
    <g fill="none" stroke="${w}"><circle cx="50" cy="50" r="47" stroke-width="2.6"/><circle cx="50" cy="50" r="43.5" stroke-width=".9"/><circle cx="50" cy="50" r="26" stroke-width="1"/></g>
    <g fill="${w}" font-family="${f},sans-serif" font-weight="700" text-anchor="middle">
      <text font-size="${uk}" letter-spacing=".5"><textPath href="#stA" startOffset="50%">${esc(atas)}</textPath></text>
      ${bawah ? `<text font-size="6.4" letter-spacing="1"><textPath href="#stB" startOffset="50%">${bawah}</textPath></text>` : ''}
      <circle cx="15" cy="50" r="1.4"/><circle cx="85" cy="50" r="1.4"/>
      <g transform="translate(36 45) scale(.25) translate(-26 -3)"><rect x="64" y="3" width="36" height="12"/><rect x="45" y="17" width="36" height="12"/><rect x="83" y="17" width="36" height="12"/><rect x="26" y="31" width="36" height="12"/><rect x="64" y="31" width="36" height="12"/><rect x="102" y="31" width="36" height="12"/></g>
    </g></svg>`;
}
function kotakStatus() {
  if (!statusBayar) return '';
  const lunas = statusBayar === 'lunas';
  return '<div class="status-bayar ' + statusBayar + '"><small>Status pembayaran</small><b>' + (lunas ? 'Lunas' : 'Belum bayar') + '</b></div>';
}
function render() {
  const hp = S.format === 'hp';
  const h = hitung();
  const t = tokoTerpilih(), R = rekTerpilih(), g = ttdTerpilih();
  const baris = items.filter(it => it.u || it.h);
  const qty = q => String(q).replace('.', ',');
  const qs = it => qty(it.q) + (it.s ? ' ' + esc(it.s) : '');

  let tabel;
  if (hp) {
    const isi = baris.length
      ? baris.map(it => `<tr><td><div class="u">${esc(it.u) || '-'}</div><div class="qh">${qs(it)} &times; ${rp(it.h)}</div></td><td class="n">${rp((it.q || 0) * (it.h || 0))}</td></tr>`).join('')
      : `<tr><td colspan="2" class="kosong">Belum ada item</td></tr>`;
    tabel = `<table><thead><tr><th>Uraian</th><th class="n">Jumlah</th></tr></thead><tbody>${isi}</tbody></table>`;
  } else {
    const isi = baris.length
      ? baris.map(it => `<tr><td>${esc(it.u)}</td><td class="n">${qs(it)}</td><td class="n">${rp(it.h)}</td><td class="n">${rp((it.q || 0) * (it.h || 0))}</td></tr>`).join('')
      : `<tr><td colspan="4" class="kosong">Belum ada item</td></tr>`;
    tabel = `<table><thead><tr><th>Uraian</th><th class="n">Jml</th><th class="n">Harga</th><th class="n">Jumlah</th></tr></thead><tbody>${isi}</tbody></table>`;
  }

  const labelDiskon = $('tipe').value === 'persen' ? `Diskon (${String(h.d).replace('.', ',')}%)` : 'Diskon';
  const cat = bersihCatatan($('catatan').value);
  let rekHtml = '';
  if (R.length === 1) {
    const r = R[0];
    rekHtml = `<dl>${r.bank ? `<dt>Bank</dt><dd>${esc(r.bank)}</dd>` : ''}${r.noRek ? `<dt>No. rekening</dt><dd><span class="rek">${esc(r.noRek)}</span>${tombolSalin(r, h.total)}</dd>` : ''}${r.namaRek ? `<dt>Nama rekening</dt><dd>${esc(r.namaRek)}</dd>` : ''}</dl>`;
  } else if (R.length > 1) {
    rekHtml = R.map(r => `<div class="rk"><div class="rk-a">${r.bank ? `<span class="bk">${esc(r.bank)}</span>` : ''}<span class="rek">${esc(r.noRek)}</span>${tombolSalin(r, h.total)}</div>${r.namaRek ? `<div class="rk-b">a.n. ${esc(r.namaRek)}</div>` : ''}</div>`).join('');
  }
  const bayarHtml = (rekHtml || cat)
    ? rekHtml + (cat ? `<div class="cat"${rekHtml ? '' : ' style="border-top:0;margin-top:0;padding-top:0"'}>${esc(cat)}</div>` : '')
    : '<span class="kosong">-</span>';

  const alamatToko = (t.alamat || '').trim(), hpToko = (t.hp || '').trim();
  const alamatSatuBaris = alamatToko.split('\n').map(x => x.trim()).filter(Boolean).join(', ');
  let identA5 = '', identHP = '';
  if (alamatToko || hpToko) {
    identA5 = '<div class="identitas">' + esc(alamatToko) + (hpToko ? (alamatToko ? '<br>' : '') + '<b>HP/WA</b> ' + esc(hpToko) : '') + '</div>';
    identHP = '<div class="identitas-hp">' + esc(alamatSatuBaris) + (alamatToko && hpToko ? ' &middot; ' : '') + (hpToko ? '<b>HP/WA</b> ' + esc(hpToko) : '') + '</div>';
  }

  const kep = $('kepada').value.split('\n');
  const nama = kep[0].trim();
  const alamat = kep.slice(1).join('\n').trim();
  const stempelOn = pilih.stempel && (S.stempel.mode !== 'gambar' || S.stempel.gambar);
  const k = $('kertas');
  k.className = 'kertas ' + (hp ? 'hp' : 'a5');
  k.innerHTML = `
    <div class="kop">
      <div class="kop-kiri">${logoToko(t)}${identA5}</div>
      <div class="judul">Invoice</div>
    </div>
    ${identHP}
    <div class="baris-kepada">
      <div class="kep"><small>Kepada</small>
        <div class="kn">${nama ? esc(nama) : '<span class="kosong">Nama pelanggan</span>'}</div>
        ${alamat ? `<div class="ka">${esc(alamat)}</div>` : ''}
      </div>
      <div class="meta"><b>${esc($('nomor').value)}</b><span>${tglIndo($('tanggal').value)}</span></div>
    </div>
    ${tabel}
    <div class="ringkas">
      <div class="total">
        <div><span>Subtotal</span><span>${rp(h.sub)}</span></div>
        ${h.disk > 0 ? `<div><span>${labelDiskon}</span><span>- ${rp(h.disk)}</span></div>` : ''}
        <div class="akhir"><span>Total</span><span>${rp(h.total)}</span></div>
      </div>
    </div>
    <div class="kaki">
      <div class="bayar"><h4>Metode pembayaran</h4>${bayarHtml}</div>
      <div class="pengesahan">
        <div class="tt"><small>Hormat kami</small>
          <div class="gbr${stempelOn ? ' ada-stempel' : ''}">${g && g.gambar ? `<img class="ttd" src="${g.gambar}" alt="Tanda tangan">` : ''}${stempelOn ? htmlStempel(t, 'stempel') : ''}</div>
          <div class="garis">${esc(g ? g.nama : '')}</div>
        </div>
        ${kotakStatus()}
      </div>
    </div>`;
  fit();
  perbaruiRiwayatHarga();
}
function fit() {
  const k = $('kertas'), sk = $('skala'), st = $('stage');
  const cs = getComputedStyle(st);
  const avail = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const lebar = k.offsetWidth;
  const s = Math.min(1, avail / lebar);
  k.style.transform = 'scale(' + s + ')';
  sk.style.width = lebar * s + 'px';
  sk.style.height = k.offsetHeight * s + 'px';
  const el = $('halaman');
  if (S.format === 'hp') {
    const tinggi = Math.ceil(k.offsetHeight / MM);
    $('infoUkuran').textContent = 'Versi HP, ' + LEBAR_HP + ' x ' + tinggi + ' mm';
    el.textContent = '1 halaman'; el.className = '';
    $('gayaHalaman').textContent = '@page{size:' + LEBAR_HP + 'mm ' + (tinggi + 1) + 'mm;margin:0}';
  } else {
    const hal = Math.max(1, Math.ceil((k.offsetHeight - 2) / (148 * MM)));
    $('infoUkuran').textContent = 'A5 landscape, 210 x 148 mm';
    el.textContent = hal + (hal === 1 ? ' halaman' : ' halaman (item terlalu banyak untuk 1 lembar)');
    el.className = hal > 1 ? 'lebih' : '';
    $('gayaHalaman').textContent = '@page{size:A5 landscape;margin:0}';
  }
}
window.addEventListener('resize', fit);
['nomor','tanggal','kepada','diskon','tipe','catatan'].forEach(id => $(id).addEventListener('input', render));

/* ================= Format & status ================= */
function syncFormat() { document.querySelectorAll('#segFormat [data-format]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.format === S.format))); }
$('segFormat').addEventListener('click', e => { const b = e.target.closest('[data-format]'); if (!b) return; S.format = b.dataset.format; syncFormat(); simpanS(); render(); });
function syncStatus() { document.querySelectorAll('#segStatus [data-status]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.status === statusBayar))); }
$('segStatus').addEventListener('click', e => { const b = e.target.closest('[data-status]'); if (!b) return; statusBayar = b.dataset.status; syncStatus(); render(); });

/* ================= Simpan, cetak, riwayat ================= */
function pesan(t, err) { const s = $('status'); s.textContent = t; s.className = err ? 'err' : ''; }
function pesanHtml(html) { const s = $('status'); s.innerHTML = html; s.className = ''; }
function kumpulkan() {
  const t = tokoTerpilih(), R = rekTerpilih(), g = ttdTerpilih();
  const cat = bersihCatatan($('catatan').value);
  const bayar = R.map(r => [r.bank, r.noRek, r.namaRek ? 'a.n. ' + r.namaRek : ''].filter(Boolean).join(' ')).concat(cat ? [cat] : []).join(' | ');
  return {
    toko: (t.nama || '').trim(), tokoId: t.id, alamatToko: t.alamat || '', hpToko: t.hp || '',
    nomor: $('nomor').value.trim(), tanggal: $('tanggal').value,
    kepada: $('kepada').value.trim(), items: items.filter(it => it.u || it.h),
    diskon: parseFloat($('diskon').value) || 0, tipe: $('tipe').value,
    bank: R[0] ? R[0].bank : '', noRek: R[0] ? R[0].noRek : '', namaRek: R[0] ? R[0].namaRek : '',
    rekening: R.map(r => ({bank: r.bank, noRek: r.noRek, namaRek: r.namaRek})), rekeningIds: R.map(r => r.id),
    catatan: cat, bayar: bayar,
    ttdNama: g ? g.nama : '', ttdId: g ? g.id : '', stempel: pilih.stempel, status: statusBayar,
    pelangganId: pelangganId, simpanPelanggan: $('simpanKePlg').checked, simpanBarang: $('simpanKeBrg').checked
  };
}
$('simpan').onclick = () => {
  const d = kumpulkan();
  const beda = itemHargaBeda();
  if (beda.length && !confirm('Peringatan harga untuk ' + d.kepada.split('\n')[0] + ':\n\n' + beda.map(x => '- ' + x.it.u + ': sekarang ' + rp(x.it.h) + ', terakhir ' + rp(x.lalu.harga) + ' (' + tglPendek(x.lalu.tanggal) + ')').join('\n') + '\n\nTetap simpan dengan harga sekarang?')) return;
  if (!d.toko) { bukaTab('toko'); return pesan('Isi nama toko dulu di tab Toko.', true); }
  if (!d.kepada) return pesan('Isi kolom Kepada dulu.', true);
  if (!d.items.length) return pesan('Tambahkan minimal satu item.', true);
  if (!ada) return pesan('Simpan hanya berjalan di Web App Apps Script.', true);
  $('simpan').disabled = true; pesan('Menyimpan...');
  google.script.run
    .withSuccessHandler(r => {
      $('simpan').disabled = false; $('nomor').value = r.nomor; render();
      if (r.pelanggan) { pelangganId = r.pelanggan.id; masukkanPlg(r.pelanggan); muatPelanggan(); }
      if (d.simpanBarang) muatBarang();
      delete HR[normal(d.kepada.split('\n')[0])]; cekRiwayatHarga(true);
      pesan('Tersimpan: ' + r.nomor + (r.pelanggan ? ' (pelanggan ' + r.pelanggan.nama + ' tercatat)' : ''));
    })
    .withFailureHandler(e => { $('simpan').disabled = false; pesan('Gagal menyimpan: ' + e.message, true); })
    .simpanInvoice(d);
};
document.querySelectorAll('.js-cetak').forEach(b => b.onclick = () => {
  fit();
  pesan(S.format === 'hp'
    ? 'Di jendela cetak, aktifkan "Background graphics" lalu pilih "Simpan sebagai PDF". Ukuran halaman versi HP diatur otomatis.'
    : 'Di jendela cetak, pilih ukuran A5, landscape, dan aktifkan "Background graphics". Untuk file, pilih "Simpan sebagai PDF".');
  window.print();
});
$('lihat').onclick = () => $('stage').scrollIntoView({behavior: 'smooth', block: 'start'});

function nomorBaru() {
  if (!ada) return;
  google.script.run.withSuccessHandler(n => { $('nomor').value = n; render(); }).nomorBerikutnya();
}
$('baru').onclick = () => {
  items = [{u:'', q:1, h:0}]; $('kepada').value = ''; pelangganId = ''; $('diskon').value = 0; $('nomor').value = ''; statusBayar = ''; syncStatus();
  pilihBawaan(); isiPilihanInvoice(); $('catatan').value = bersihCatatan(S.catatan);
  $('tanggal').value = hariIni(); gambarItem(); render(); nomorBaru(); pesan(''); bukaTab('invoice');
};

$('riwayat').onclick = () => {
  if (!ada) return pesan('Riwayat hanya berjalan di Web App Apps Script.', true);
  $('dlgIsi').innerHTML = '<p>Memuat...</p>'; $('dlg').showModal();
  google.script.run
    .withSuccessHandler(list => {
      $('dlgIsi').innerHTML = list.length
        ? list.map(r => `<button type="button" class="rw" data-no="${esc(r.nomor)}"><span>${esc(r.nomor)}<small>${esc(r.kepada.split('\n')[0])} &middot; ${esc(r.tanggal)}</small></span><b>${rp(r.total)}</b></button>`).join('')
        : '<p>Belum ada invoice tersimpan.</p>';
    })
    .withFailureHandler(e => { $('dlgIsi').innerHTML = '<p>Gagal memuat: ' + esc(e.message) + '</p>'; })
    .daftarRiwayat();
};
$('dlgIsi').addEventListener('click', e => {
  const b = e.target.closest('[data-no]'); if (!b) return;
  google.script.run.withSuccessHandler(d => {
    if (!d) return pesan('Data invoice tidak ditemukan.', true);
    const tk = S.toko.find(t => t.id === d.tokoId) || S.toko.find(t => normal(t.nama) === normal(d.toko));
    if (tk) pilih.toko = tk.id;
    const ids = (d.rekeningIds || []).filter(id => S.rekening.some(r => r.id === id));
    const daftarLama = d.rekening || (d.noRek ? [{noRek: d.noRek}] : []);
    pilih.rek = ids.length ? ids : S.rekening.filter(r => daftarLama.some(x => x.noRek && normal(x.noRek) === normal(r.noRek))).map(r => r.id);
    const gg = S.ttd.find(x => x.id === d.ttdId) || S.ttd.find(x => d.ttdNama && normal(x.nama) === normal(d.ttdNama));
    if (gg) pilih.ttd = gg.id;
    if (typeof d.stempel === 'boolean') pilih.stempel = d.stempel;
    $('nomor').value = d.nomor; $('tanggal').value = d.tanggal;
    $('kepada').value = d.kepada || ''; pelangganId = d.pelangganId || ''; items = d.items && d.items.length ? d.items : [{u:'', q:1, h:0}];
    $('diskon').value = d.diskon || 0; $('tipe').value = d.tipe || 'persen';
    $('catatan').value = bersihCatatan(d.catatan || ((d.bank || d.noRek || d.namaRek) ? '' : (d.bayar || '')));
    statusBayar = d.status || ''; syncStatus();
    isiPilihanInvoice(); gambarItem(); render(); cekRiwayatHarga(true); $('dlg').close(); bukaTab('invoice'); pesan('Membuka ' + d.nomor);
  }).bukaInvoice(b.dataset.no);
});
$('tutup').onclick = () => $('dlg').close();

/* ================= Salin nomor rekening (di layar) ================= */
function salin(teks, tombol) {
  const v = /^[\d\s.-]+$/.test(teks) ? teks.replace(/[\s.-]/g, '') : teks;
  const sukses = () => {
    if (tombol) { tombol.textContent = 'Tersalin'; setTimeout(() => { tombol.textContent = 'Salin'; }, 1500); }
    pesan('Nomor rekening disalin: ' + v);
  };
  const cadangan = () => {
    const a = document.createElement('textarea');
    a.value = v; a.style.position = 'fixed'; a.style.opacity = '0';
    document.body.appendChild(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) {}
    a.remove();
    ok ? sukses() : pesan('Tidak bisa menyalin otomatis. Salin manual: ' + v, true);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(sukses).catch(cadangan);
  else cadangan();
}
$('kertas').addEventListener('click', e => {
  const b = e.target.closest('[data-salin]');
  if (b) { e.preventDefault(); salin(b.dataset.salin, b); }
});

/* ================= Unduh PDF ================= */
function muatScript(src) {
  return new Promise((ok, gagal) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => gagal(new Error('Gagal memuat pustaka PDF. Periksa koneksi internet.'));
    document.head.appendChild(s);
  });
}
let janjiPustaka = null;
function siapPdf() {
  if (!janjiPustaka) {
    janjiPustaka = (async () => {
      if (!window.html2canvas) await muatScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      if (!(window.jspdf && window.jspdf.jsPDF)) await muatScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    })().catch(e => { janjiPustaka = null; throw e; });
  }
  return janjiPustaka;
}
function namaFile() {
  const bersih = s => s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
  const no = bersih($('nomor').value.trim());
  const nm = bersih(($('kepada').value.split('\n')[0] || '').trim());
  return ['Invoice', no, nm].filter(Boolean).join(' ') + '.pdf';
}
async function unduhPdf() {
  const tombol = document.querySelectorAll('.js-pdf');
  tombol.forEach(b => b.disabled = true);
  pesan('Menyiapkan PDF...');
  try {
    await siapPdf();
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    render();
    const k = $('kertas');
    const pxW = k.offsetWidth, pxH = k.offsetHeight;
    let skala = 3;
    const MAKS = 14e6;
    if (pxW * pxH * skala * skala > MAKS) skala = Math.sqrt(MAKS / (pxW * pxH));
    const area = [];
    const kanvas = await html2canvas(k, {
      scale: skala, backgroundColor: '#ffffff', useCORS: true, logging: false,
      onclone: doc => {
        const st = doc.getElementById('stage'); if (st) { st.style.position = 'static'; st.style.overflow = 'visible'; }
        const sk = doc.getElementById('skala'); if (sk) sk.style.overflow = 'visible';
        doc.documentElement.style.overflow = 'visible'; doc.body.style.overflow = 'visible';
        const c = doc.getElementById('kertas');
        c.style.transform = 'none'; c.style.boxShadow = 'none'; c.classList.add('mode-pdf');
        doc.querySelectorAll('.stempel').forEach(s => { s.style.mixBlendMode = 'normal'; });
        const kr = c.getBoundingClientRect();
        c.querySelectorAll('a.salin').forEach(a => {
          const r = (a.closest('dd, .rk-a') || a).getBoundingClientRect();
          area.push({x: r.left - kr.left, y: r.top - kr.top, w: r.width, h: r.height, url: a.getAttribute('href')});
        });
      }
    });
    const wMm = pxW / MM, hMm = pxH / MM;
    const tinggiHal = S.format === 'hp' ? hMm : Math.max(148, hMm);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({unit: 'mm', format: [wMm, tinggiHal], orientation: wMm > tinggiHal ? 'landscape' : 'portrait', compress: true});
    pdf.addImage(kanvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wMm, hMm);
    area.forEach(a => pdf.link(a.x / MM - 1, a.y / MM - 1, a.w / MM + 2, a.h / MM + 2, {url: a.url}));
    const nama = namaFile();
    pdf.setProperties({title: nama.replace(/\.pdf$/, '')});
    const blob = pdf.output('blob');
    if (urlPdf) URL.revokeObjectURL(urlPdf);
    urlPdf = URL.createObjectURL(blob);
    pdfTerakhir = {blob, nama};
    const a = document.createElement('a');
    a.href = urlPdf; a.download = nama; a.target = '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    pesanHtml(`PDF siap: <b>${esc(nama)}</b>. Belum terunduh? <a href="${urlPdf}" download="${esc(nama)}" target="_blank" rel="noopener">Ketuk di sini</a>` +
      (ada ? ` atau <a href="#" id="keDrive">simpan ke Google Drive</a>` : '') + '.');
  } catch (e) {
    pesan('Gagal membuat PDF: ' + (e && e.message ? e.message : e), true);
  } finally {
    tombol.forEach(b => b.disabled = false);
  }
}
document.querySelectorAll('.js-pdf').forEach(b => b.onclick = unduhPdf);
$('status').addEventListener('click', e => {
  if (e.target.id !== 'keDrive' || !pdfTerakhir) return;
  e.preventDefault();
  pesan('Mengunggah PDF ke Google Drive...');
  const fr = new FileReader();
  fr.onload = () => {
    const b64 = String(fr.result).split(',')[1];
    google.script.run
      .withSuccessHandler(r => pesanHtml(`Tersimpan di folder "Invoice PDF": <a href="${esc(r.url)}" target="_blank" rel="noopener">Buka ${esc(r.nama)}</a>`))
      .withFailureHandler(err => pesan('Gagal menyimpan ke Drive: ' + err.message, true))
      .simpanPdf(b64, pdfTerakhir.nama);
  };
  fr.readAsDataURL(pdfTerakhir.blob);
});

/* ================= Database pelanggan ================= */
const KUNCI_PLG = 'invoice_pelanggan';
let P = [];
try { P = JSON.parse(localStorage.getItem(KUNCI_PLG) || '[]'); } catch (e) { P = []; }
let pelangganId = '';
let idEdit = '';
function cacheP() { try { localStorage.setItem(KUNCI_PLG, JSON.stringify(P)); } catch (e) {} }
function masukkanPlg(o) {
  const i = P.findIndex(x => x.id === o.id);
  if (i === -1) P.push(Object.assign({jumlah: 0, total: 0, terakhir: ''}, o));
  else P[i] = Object.assign({}, P[i], o);
  cacheP(); gambarPlg();
}
function muatPelanggan() {
  if (!ada) { gambarPlg(); return; }
  google.script.run
    .withSuccessHandler(list => { P = list || []; cacheP(); gambarPlg(); })
    .withFailureHandler(e => infoSet('Gagal memuat pelanggan: ' + e.message, true))
    .daftarPelanggan();
}
function cariPlg(q) {
  const kata = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return P.filter(p => {
    const teks = [p.nama, p.alamat, p.hp, p.catatan].join(' ').toLowerCase();
    const angka = teks.replace(/[^0-9]/g, '');
    return kata.every(k => teks.indexOf(k) !== -1 || (/^[0-9]+$/.test(k) && angka.indexOf(k) !== -1));
  });
}
const tglPendek = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'}) : '';
const satuBaris = t => String(t || '').split('\n').map(x => x.trim()).filter(Boolean).join(', ');
function linkWa(hp) {
  let d = String(hp || '').replace(/[^0-9]/g, '');
  if (!d) return '';
  if (d.charAt(0) === '0') d = '62' + d.slice(1);
  else if (d.charAt(0) === '8') d = '62' + d;
  return 'https://wa.me/' + d;
}
function gambarPlg() {
  const daftar = cariPlg($('cariPlg').value).sort((a, b) => (b.terakhir || '').localeCompare(a.terakhir || '') || a.nama.localeCompare(b.nama, 'id'));
  $('jumlahPlg').textContent = P.length ? (daftar.length === P.length ? P.length + ' pelanggan' : daftar.length + ' dari ' + P.length + ' pelanggan') : '';
  $('daftarPlg').innerHTML = daftar.length ? daftar.map(p => `
    <div class="plg" data-plg="${esc(p.id)}">
      <b>${esc(p.nama)}</b>
      ${p.alamat ? `<small>${esc(satuBaris(p.alamat))}</small>` : ''}
      ${p.hp ? `<small>HP/WA ${esc(p.hp)}</small>` : ''}
      ${p.catatan ? `<small>${esc(p.catatan)}</small>` : ''}
      ${p.jumlah ? `<span class="stat">${p.jumlah} invoice &middot; ${rp(p.total)}${p.terakhir ? ' &middot; terakhir ' + tglPendek(p.terakhir) : ''}</span>` : ''}
      <div class="plg-aksi">
        <button type="button" class="btn kecil" data-plg-aksi="pakai">Pakai di invoice</button>
        <button type="button" class="btn sekunder kecil" data-plg-aksi="ubah">Ubah</button>
        ${p.hp ? `<a class="btn sekunder kecil" href="${esc(linkWa(p.hp))}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
      </div>
    </div>`).join('')
    : '<div class="kosong-info">' + (P.length ? 'Tidak ada pelanggan yang cocok.' : 'Belum ada pelanggan. Simpan invoice atau ketuk + Tambah.') + '</div>';
}
function pakaiPelanggan(p) {
  $('kepada').value = p.nama + (p.alamat ? '\n' + p.alamat : '');
  pelangganId = p.id;
  render();
  cekRiwayatHarga(true);
}
function bukaEditor(p) {
  idEdit = p ? p.id : '';
  $('judulPlg').textContent = p ? 'Ubah pelanggan' : 'Pelanggan baru';
  $('plgNama').value = p ? p.nama : '';
  $('plgAlamat').value = p ? p.alamat : '';
  $('plgHp').value = p ? p.hp : '';
  $('plgCatatan').value = p ? p.catatan : '';
  $('hapusPlg').hidden = !p;
  $('editorPlg').hidden = false;
  $('editorPlg').scrollIntoView({block: 'nearest'});
  $('plgNama').focus();
}
function tutupEditor() { $('editorPlg').hidden = true; idEdit = ''; }
$('tambahPlg').onclick = () => bukaEditor(null);
$('batalPlg').onclick = tutupEditor;
$('cariPlg').addEventListener('input', gambarPlg);
$('simpanPlg').onclick = () => {
  const o = {id: idEdit, nama: $('plgNama').value.trim(), alamat: $('plgAlamat').value.trim(), hp: $('plgHp').value.trim(), catatan: $('plgCatatan').value.trim()};
  if (!o.nama) { infoSet('Isi nama pelanggan dulu.', true); $('plgNama').focus(); return; }
  const kembar = P.find(x => x.id !== o.id && normal(x.nama) === normal(o.nama));
  if (kembar && !confirm('Sudah ada pelanggan bernama ' + kembar.nama + '. Tetap simpan sebagai pelanggan terpisah?')) return;
  if (!ada) { if (!o.id) o.id = uid(); masukkanPlg(o); tutupEditor(); infoSet('Tersimpan di perangkat ini.'); return; }
  $('simpanPlg').disabled = true; infoSet('Menyimpan pelanggan...');
  google.script.run
    .withSuccessHandler(hasil => { $('simpanPlg').disabled = false; masukkanPlg(hasil); tutupEditor(); infoSet('Pelanggan tersimpan.'); })
    .withFailureHandler(e => { $('simpanPlg').disabled = false; infoSet('Gagal menyimpan: ' + e.message, true); })
    .simpanPelanggan(o);
};
$('hapusPlg').onclick = () => {
  const p = P.find(x => x.id === idEdit); if (!p) return;
  if (!confirm('Hapus pelanggan ' + p.nama + '? Riwayat invoice-nya tidak ikut terhapus.')) return;
  const selesai = () => { P = P.filter(x => x.id !== p.id); if (pelangganId === p.id) pelangganId = ''; cacheP(); tutupEditor(); gambarPlg(); infoSet('Pelanggan dihapus.'); };
  if (!ada) return selesai();
  google.script.run.withSuccessHandler(selesai).withFailureHandler(e => infoSet('Gagal menghapus: ' + e.message, true)).hapusPelanggan(p.id);
};
$('daftarPlg').addEventListener('click', e => {
  const b = e.target.closest('[data-plg-aksi]'); if (!b) return;
  const p = P.find(x => x.id === b.closest('[data-plg]').dataset.plg); if (!p) return;
  if (b.dataset.plgAksi === 'pakai') { pakaiPelanggan(p); bukaTab('invoice'); pesan('Pelanggan dipilih: ' + p.nama); }
  else bukaEditor(p);
});

/* Saran pelanggan di kolom Kepada */
function tampilSaran() {
  const q = $('cariKepada').value.trim();
  const ql = q.toLowerCase();
  const skor = p => (p.nama.toLowerCase().indexOf(ql) === 0 ? 0 : p.nama.toLowerCase().indexOf(ql) !== -1 ? 1 : 2);
  const hasil = (q ? cariPlg(q).sort((a, b) => skor(a) - skor(b) || a.nama.localeCompare(b.nama, 'id')) : P.slice().sort((a, b) => (b.terakhir || '').localeCompare(a.terakhir || ''))).slice(0, 8);
  $('saranPlg').innerHTML = hasil.length
    ? hasil.map(p => `<button type="button" data-saran="${esc(p.id)}">${esc(p.nama)}<small>${esc([satuBaris(p.alamat), p.hp].filter(Boolean).join(' - ')) || '&nbsp;'}</small></button>`).join('')
    : '<p>' + (P.length ? 'Tidak ditemukan. Ketik langsung di kolom di bawah.' : 'Belum ada data pelanggan.') + '</p>';
  $('saranPlg').hidden = false;
}
$('cariKepada').addEventListener('input', tampilSaran);
$('cariKepada').addEventListener('focus', tampilSaran);
$('cariKepada').addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); const b = $('saranPlg').querySelector('[data-saran]'); if (b) b.click(); }
  if (e.key === 'Escape') $('saranPlg').hidden = true;
});
$('saranPlg').addEventListener('click', e => {
  const b = e.target.closest('[data-saran]'); if (!b) return;
  const p = P.find(x => x.id === b.dataset.saran); if (!p) return;
  pakaiPelanggan(p); $('cariKepada').value = ''; $('saranPlg').hidden = true;
});
document.addEventListener('click', e => { if (!e.target.closest('.cari-wrap')) $('saranPlg').hidden = true; });
$('kepada').addEventListener('input', () => {
  const p = P.find(x => x.id === pelangganId);
  if (p && normal($('kepada').value.split('\n')[0]) !== normal(p.nama)) pelangganId = '';
});

/* ================= Database barang & harga ================= */
const KUNCI_BRG = 'invoice_barang';
let B = [];
try { B = JSON.parse(localStorage.getItem(KUNCI_BRG) || '[]'); } catch (e) { B = []; }
let idEditBrg = '', kategoriAktif = '';
function cacheB() { try { localStorage.setItem(KUNCI_BRG, JSON.stringify(B)); } catch (e) {} }
function masukkanBrg(o) {
  const i = B.findIndex(x => x.id === o.id);
  if (i === -1) B.push(o); else B[i] = o;
  cacheB(); gambarBrg();
}
function muatBarang() {
  if (!ada) { gambarBrg(); return; }
  google.script.run
    .withSuccessHandler(list => { B = list || []; cacheB(); gambarBrg(); })
    .withFailureHandler(e => infoSet('Gagal memuat barang: ' + e.message, true))
    .daftarBarang();
}
function cariBrg(q) {
  const kata = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return B.filter(b => { const t = [b.nama, b.kategori, b.satuan].join(' ').toLowerCase(); return kata.every(k => t.indexOf(k) !== -1); });
}
const hargaTeks = b => rp(b.harga) + (b.satuan ? ' / ' + esc(b.satuan) : '');
function gambarBrg() {
  const kat = Array.from(new Set(B.map(b => (b.kategori || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));
  if (kategoriAktif && kat.indexOf(kategoriAktif) === -1) kategoriAktif = '';
  $('daftarKategori').innerHTML = kat.map(k => `<option value="${esc(k)}">`).join('');
  $('chipKategori').innerHTML = kat.length ? ['', ...kat].map(k => `<button type="button" data-kat="${esc(k)}" aria-pressed="${k === kategoriAktif}">${k ? esc(k) : 'Semua'}</button>`).join('') : '';
  const daftar = cariBrg($('cariBrg').value).filter(b => !kategoriAktif || b.kategori === kategoriAktif).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  $('jumlahBrg').textContent = B.length ? (daftar.length === B.length ? B.length + ' barang' : daftar.length + ' dari ' + B.length + ' barang') : '';
  $('daftarBrg').innerHTML = daftar.length ? daftar.map(b => `
    <div class="plg" data-brg-id="${esc(b.id)}">
      <span class="harga">${hargaTeks(b)}</span>
      <b>${esc(b.nama)}</b>
      ${b.kategori ? `<small>${esc(b.kategori)}</small>` : ''}
      ${b.catatan ? `<small>${esc(b.catatan)}</small>` : ''}
      <div class="plg-aksi">
        <button type="button" class="btn kecil" data-brg-aksi="pakai">Tambah ke invoice</button>
        <button type="button" class="btn sekunder kecil" data-brg-aksi="ubah">Ubah</button>
      </div>
    </div>`).join('')
    : '<div class="kosong-info">' + (B.length ? 'Tidak ada barang yang cocok.' : 'Belum ada barang. Barang otomatis masuk ke sini saat invoice disimpan, atau ketuk + Tambah.') + '</div>';
}
function bukaEditorBrg(b) {
  idEditBrg = b ? b.id : '';
  $('judulBrg').textContent = b ? 'Ubah barang' : 'Barang baru';
  $('brgNama').value = b ? b.nama : '';
  $('brgHarga').value = b && b.harga ? b.harga : '';
  $('brgSatuan').value = b ? b.satuan : '';
  $('brgKategori').value = b ? b.kategori : (kategoriAktif || '');
  $('brgCatatan').value = b ? b.catatan : '';
  $('hapusBrg').hidden = !b;
  $('editorBrg').hidden = false;
  $('editorBrg').scrollIntoView({block: 'nearest'});
  $('brgNama').focus();
}
function tutupEditorBrg() { $('editorBrg').hidden = true; idEditBrg = ''; }
$('tambahBrg').onclick = () => bukaEditorBrg(null);
$('batalBrg').onclick = tutupEditorBrg;
$('cariBrg').addEventListener('input', gambarBrg);
$('chipKategori').addEventListener('click', e => { const c = e.target.closest('[data-kat]'); if (!c) return; kategoriAktif = c.dataset.kat; gambarBrg(); });
$('simpanBrg').onclick = () => {
  const o = {id: idEditBrg, nama: $('brgNama').value.trim(), harga: parseFloat($('brgHarga').value) || 0, satuan: $('brgSatuan').value.trim(), kategori: $('brgKategori').value.trim(), catatan: $('brgCatatan').value.trim()};
  if (!o.nama) { infoSet('Isi nama barang dulu.', true); $('brgNama').focus(); return; }
  const kembar = B.find(x => x.id !== o.id && normal(x.nama) === normal(o.nama));
  if (kembar && !confirm('Barang ' + kembar.nama + ' sudah ada. Tetap simpan sebagai barang terpisah?')) return;
  if (!ada) { if (!o.id) o.id = uid(); masukkanBrg(o); tutupEditorBrg(); infoSet('Tersimpan di perangkat ini.'); return; }
  $('simpanBrg').disabled = true; infoSet('Menyimpan barang...');
  google.script.run
    .withSuccessHandler(hasil => { $('simpanBrg').disabled = false; masukkanBrg(hasil); tutupEditorBrg(); infoSet('Barang tersimpan.'); })
    .withFailureHandler(e => { $('simpanBrg').disabled = false; infoSet('Gagal menyimpan: ' + e.message, true); })
    .simpanBarang(o);
};
$('hapusBrg').onclick = () => {
  const b = B.find(x => x.id === idEditBrg); if (!b) return;
  if (!confirm('Hapus barang ' + b.nama + '?')) return;
  const selesai = () => { B = B.filter(x => x.id !== b.id); cacheB(); tutupEditorBrg(); gambarBrg(); infoSet('Barang dihapus.'); };
  if (!ada) return selesai();
  google.script.run.withSuccessHandler(selesai).withFailureHandler(e => infoSet('Gagal menghapus: ' + e.message, true)).hapusBarang(b.id);
};
function isiItemDariBarang(i, b) {
  items[i] = {u: b.nama, q: items[i] && items[i].q ? items[i].q : 1, h: b.harga, s: b.satuan || ''};
  gambarItem(); render();
}
$('daftarBrg').addEventListener('click', e => {
  const t = e.target.closest('[data-brg-aksi]'); if (!t) return;
  const b = B.find(x => x.id === t.closest('[data-brg-id]').dataset.brgId); if (!b) return;
  if (t.dataset.brgAksi === 'ubah') return bukaEditorBrg(b);
  const akhir = items[items.length - 1];
  const i = (akhir && !akhir.u && !akhir.h) ? items.length - 1 : items.push({u: '', q: 1, h: 0, s: ''}) - 1;
  isiItemDariBarang(i, b);
  bukaTab('invoice');
  pesan(b.nama + ' ditambahkan ke invoice.');
  const q = $('daftar').querySelectorAll('[data-f=q]')[i]; if (q) q.focus();
});

/* Saran barang saat mengetik uraian item */
function tutupSaranBrg() { const x = $('saranBrg'); if (x) x.remove(); }
function saranBarang(input) {
  const q = input.value.trim();
  if (!q || !B.length) return tutupSaranBrg();
  const ql = q.toLowerCase();
  const skor = b => (b.nama.toLowerCase().indexOf(ql) === 0 ? 0 : b.nama.toLowerCase().indexOf(ql) !== -1 ? 1 : 2);
  const hasil = cariBrg(q).sort((a, b) => skor(a) - skor(b) || a.nama.localeCompare(b.nama, 'id')).slice(0, 8);
  if (!hasil.length || (hasil.length === 1 && hasil[0].nama === q)) return tutupSaranBrg();
  let box = $('saranBrg');
  if (!box) { box = document.createElement('div'); box.id = 'saranBrg'; box.className = 'saran'; }
  input.closest('.item').appendChild(box);
  box.style.top = (input.offsetTop + input.offsetHeight) + 'px';
  box.dataset.i = input.dataset.i;
  box.innerHTML = hasil.map(b => `<button type="button" data-pilih-brg="${esc(b.id)}">${esc(b.nama)}<small>${hargaTeks(b)}${b.kategori ? ' - ' + esc(b.kategori) : ''}</small></button>`).join('');
}
$('daftar').addEventListener('click', e => {
  const t = e.target.closest('[data-pilih-brg]'); if (!t) return;
  const i = +$('saranBrg').dataset.i;
  const b = B.find(x => x.id === t.dataset.pilihBrg); if (!b) return;
  tutupSaranBrg(); isiItemDariBarang(i, b);
  const q = $('daftar').querySelectorAll('[data-f=q]')[i]; if (q) { q.focus(); q.select(); }
});
$('daftar').addEventListener('keydown', e => {
  if (e.target.dataset.f !== 'u') return;
  const box = $('saranBrg');
  if (e.key === 'Enter' && box) { e.preventDefault(); const b = box.querySelector('[data-pilih-brg]'); if (b) b.click(); }
  if (e.key === 'Escape') tutupSaranBrg();
});
$('daftar').addEventListener('focusin', e => { if (e.target.dataset.f === 'u') saranBarang(e.target); });
document.addEventListener('click', e => { if (!e.target.closest('#saranBrg') && !(e.target.dataset && e.target.dataset.f === 'u')) tutupSaranBrg(); });

/* ================= Pengingat riwayat harga ke pelanggan yang sama ================= */
const HR = {};
let timerHR = null;
const kunciPelanggan = () => normal($('kepada').value.split('\n')[0]);
const HRaktif = () => HR[kunciPelanggan()] || null;
function cekRiwayatHarga(segera) {
  clearTimeout(timerHR);
  timerHR = setTimeout(() => {
    const k = kunciPelanggan();
    if (!k || !ada) { perbaruiRiwayatHarga(); return; }
    if (HR[k]) { perbaruiRiwayatHarga(); return; }
    const nama = $('kepada').value.split('\n')[0].trim();
    google.script.run
      .withSuccessHandler(h => { HR[k] = h || {nomor: [], items: {}}; if (kunciPelanggan() === k) perbaruiRiwayatHarga(); })
      .withFailureHandler(() => {})
      .riwayatHargaPelanggan(nama);
  }, segera ? 0 : 700);
}
$('kepada').addEventListener('input', () => cekRiwayatHarga(false));
function riwayatItem(it) {
  const h = HRaktif();
  if (!h || !it || !String(it.u || '').trim()) return [];
  const sekarang = $('nomor').value.trim();
  return (h.items[normal(it.u)] || []).filter(x => x.nomor !== sekarang);
}
function itemHargaBeda() {
  return items.map(it => ({it: it, lalu: riwayatItem(it)[0]}))
    .filter(x => x.lalu && x.it.h && x.lalu.harga && Math.round(x.it.h) !== Math.round(x.lalu.harga));
}
function catatanHarga(i) {
  const it = items[i], list = riwayatItem(it);
  if (!list.length) return '';
  const lalu = list[0];
  const sat = lalu.s ? ' / ' + esc(lalu.s) : '';
  const kapan = tglPendek(lalu.tanggal);
  let kelas, isi, tombol = '';
  if (!it.h) {
    kelas = 'info';
    isi = `Terakhir ke pelanggan ini: <b>${rp(lalu.harga)}${sat}</b> (${kapan}).`;
    tombol = `<button type="button" class="btn sekunder kecil" data-harga-lama="${i}" data-nilai="${lalu.harga}">Pakai ${rp(lalu.harga)}</button>`;
  } else if (Math.round(it.h) !== Math.round(lalu.harga)) {
    const selisih = it.h - lalu.harga;
    kelas = 'beda';
    isi = `<b>Harga beda dari sebelumnya.</b> Terakhir ke pelanggan ini <b>${rp(lalu.harga)}${sat}</b> (${kapan}, ${esc(lalu.nomor)}). Sekarang ${selisih > 0 ? 'lebih mahal' : 'lebih murah'} <b>${rp(Math.abs(selisih))}</b>.`;
    tombol = `<button type="button" class="btn sekunder kecil" data-harga-lama="${i}" data-nilai="${lalu.harga}">Pakai harga lama ${rp(lalu.harga)}</button>`;
  } else {
    kelas = 'sama';
    isi = `Sama dengan harga terakhir ke pelanggan ini (${kapan}).`;
  }
  const rinci = list.length > 1
    ? `<details><summary>Riwayat harga (${list.length}x)</summary><ul>${list.slice(0, 5).map(x => `<li>${tglPendek(x.tanggal)}: ${rp(x.harga)}${x.s ? ' / ' + esc(x.s) : ''}, ${String(x.q).replace('.', ',')} ${esc(x.s)} (${esc(x.nomor)})</li>`).join('')}</ul></details>`
    : '';
  return `<div class="rh ${kelas}">${isi}${rinci}${tombol}</div>`;
}
function perbaruiRiwayatHarga() {
  document.querySelectorAll('#daftar [data-rh]').forEach(el => {
    const html = catatanHarga(+el.dataset.rh);
    if (el.innerHTML !== html) el.innerHTML = html;
  });
  const h = HRaktif(), info = $('infoPlg');
  const sekarang = $('nomor').value.trim();
  const jumlah = h ? h.nomor.filter(n => n !== sekarang).length : 0;
  if (!jumlah) { info.hidden = true; return; }
  const beda = itemHargaBeda().length;
  info.className = 'info-plg' + (beda ? ' beda' : '');
  info.innerHTML = `Pelanggan lama: <b>${jumlah} invoice</b> sebelumnya. ` +
    (beda ? `<b>${beda} item</b> harganya berbeda dari yang pernah diberikan. Cek tanda kuning di Uraian.` : 'Harga item otomatis dibandingkan dengan harga sebelumnya.');
  info.hidden = false;
}
$('daftar').addEventListener('click', e => {
  const b = e.target.closest('[data-harga-lama]'); if (!b) return;
  const i = +b.dataset.hargaLama;
  items[i].h = parseFloat(b.dataset.nilai) || 0;
  gambarItem(); render();
});

/* ================= Mulai ================= */
pilihBawaan();
$('tanggal').value = hariIni();
syncStatus(); gambarItem();
terapkanSemua();
if (S.diubah === 1) simpanS(); // hasil pindahan dari versi lama
nomorBaru();
if (ada) google.script.run.withSuccessHandler(u => { urlApp = u || ''; render(); }).urlApp();
sinkronServer();
gambarPlg(); muatPelanggan();
gambarBrg(); muatBarang();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
setTimeout(() => siapPdf().catch(() => {}), 1500);
