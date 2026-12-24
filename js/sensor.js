// GPS, kompas, dan kemiringan dari browser. Semua butuh HTTPS.
import { poseDariSensor, selisihSudut, norm360 } from './geo.js';

export class Sensor {
  constructor() { this.gps = null; this.pose = null; this.kompas = false; this.galat = {}; }

  // Panggil langsung dari tap: iPhone menolak permintaan izin yang datang belakangan.
  async mulai() {
    this.hidup = true;
    let izin = Promise.resolve('granted');
    const DOE = window.DeviceOrientationEvent;
    if (typeof DOE?.requestPermission === 'function') izin = DOE.requestPermission().catch(() => 'denied');
    this.mulaiGps();
    if (await izin !== 'granted') { this.galat.gerak = 'ditolak'; return; }
    if (!this.hidup) return;
    this.nama = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    this.dengar ??= e => this.terima(e);
    window.addEventListener(this.nama, this.dengar);
  }
  mulaiGps() {
    if (!navigator.geolocation || this.pantau != null) return;
    this.pantau = navigator.geolocation.watchPosition(
      p => { this.gps = { lat: p.coords.latitude, lon: p.coords.longitude, akurasi: p.coords.accuracy, waktu: Date.now() }; delete this.galat.gps; },
      e => { this.galat.gps = e.code === 1 ? 'ditolak' : 'belum dapat'; },
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  }
  terima(e) {
    if (e.alpha == null || e.beta == null) return;
    const p = poseDariSensor(e.alpha, e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0);
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
      // iPhone: alpha tidak berpatokan ke utara, jadi dikoreksi pelan-pelan dengan kompasnya.
      const beda = selisihSudut(e.webkitCompassHeading, p.arah);
      this.koreksi = this.koreksi == null ? beda : this.koreksi + 0.05 * selisihSudut(beda, this.koreksi);
      p.arah = norm360(p.arah + this.koreksi);
      this.kompas = true;
    } else this.kompas = e.absolute === true || this.nama === 'deviceorientationabsolute';
    const l = this.pose;
    this.pose = l ? { arah: norm360(l.arah + 0.35 * selisihSudut(p.arah, l.arah)), dongak: l.dongak + 0.35 * (p.dongak - l.dongak), miring: l.miring + 0.35 * selisihSudut(p.miring, l.miring) } : p;
  }
  henti() {
    this.hidup = false;
    if (this.pantau != null) navigator.geolocation.clearWatch(this.pantau);
    this.pantau = null; this.koreksi = null; this.pose = null;
    if (this.nama) window.removeEventListener(this.nama, this.dengar);
  }
}
export const posisiSekali = () => new Promise((ya, tidak) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => ya({ lat: p.coords.latitude, lon: p.coords.longitude, akurasi: p.coords.accuracy }), tidak, { enableHighAccuracy: true, timeout: 20000, maximumAge: 10000 })
  : tidak(new Error('GPS tidak ada')));
