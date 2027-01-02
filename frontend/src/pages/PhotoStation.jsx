import { useEffect, useState } from 'react';
import {
  CloudUpload, FileImage, FolderCheck, Repeat, ScanText, ShieldCheck,
} from 'lucide-react';
import Wordmark from '../components/Wordmark.jsx';
import BandRight from '../components/BandRight.jsx';
import { api } from '../api.js';

/**
 * Photo Station, to download.
 *
 * It lived on GitHub, behind an account most of the company does not have
 * and a page written for programmers. This is the same two files, a button
 * each with this computer's first, then what the app is for, the steps the
 * first opening takes: neither app is signed, so both systems stop it once
 * with a warning that looks like a refusal.
 */
const COMPUTERS = [
  { key: 'mac', name: 'Mac',
    steps: [
      <>Open the downloaded file and drag <b>Photo Station</b> into <b>Applications</b>.</>,
      <>Open Photo Station. At the warning, choose <b translate="no">Done</b>.</>,
      <>Go to <b>System Settings › Privacy &amp; Security</b>, scroll down and click <b>Open Anyway</b>.</>,
      <>If it asks to read removable volumes, choose <b>Allow</b>. That is the shoot SSD.</>,
    ] },
  { key: 'windows', name: 'Windows',
    steps: [
      <>Open the downloaded file.</>,
      <>At &ldquo;Windows protected your PC&rdquo;, click <b>More info</b>, then <b>Run anyway</b>.</>,
      <>Follow the installer. It does not need an administrator.</>,
    ] },
];

const JOBS = [
  { icon: ScanText, name: 'Names the photos',
    text: 'It reads the sticker in each photo and names the file from it.' },
  { icon: FileImage, name: 'Turns RAW into JPEG',
    text: 'No Photoshop or Lightroom needed.' },
  { icon: CloudUpload, name: 'Uploads to Dropbox',
    text: 'Every photo goes into its own style’s folder.' },
  { icon: Repeat, name: 'Brings in repeat styles',
    text: 'It moves their photos over from the earlier season and renames them.' },
  { icon: FolderCheck, name: 'Sorts the season',
    text: 'It sets apart the photos to edit and the colours that were cancelled.' },
  { icon: ShieldCheck, name: 'Checks with you first',
    text: 'You see what will happen before anything changes.' },
];

/** The app's own mark, as it looks in the Dock and the taskbar. */
const AppIcon = () => (
  <svg className="ps-icon" viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="15" fill="#1b1a18" />
    <circle cx="32" cy="33" r="14.5" fill="none" stroke="#fff" strokeWidth="5" />
    <circle cx="32" cy="33" r="5" fill="#86a4ff" />
    <rect x="40" y="12" width="10" height="5" rx="2.5" fill="#fff" opacity=".85" />
  </svg>
);

/** Whose computer a button is for. Drawn here: lucide has no brand marks. */
const LOGOS = {
  mac: 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701',
  windows: 'M2 2h9.5v9.5H2zM12.5 2H22v9.5h-9.5zM2 12.5h9.5V22H2zM12.5 12.5H22V22h-9.5z',
};
const Logo = ({ of }) => (
  <svg className={`ps-logo ${of}`} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d={LOGOS[of]} />
  </svg>
);

// Which one this is, or null for a phone, a tablet or anything else, where
// neither is the likelier. An iPad says it is a Mac; it is the one with a touch screen.
const thisComputer = () => {
  const ua = navigator.userAgent;
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints < 2) return 'mac';
  return null;
};

const megabytes = (bytes) => `${Math.round(bytes / 1e6)} MB`;

export default function PhotoStation() {
  const [offered, setOffered] = useState(null);   // null while it is coming
  const [problem, setProblem] = useState('');
  const [asking, setAsking] = useState('');       // whose link is being fetched
  const [started, setStarted] = useState('');     // whose download has begun
  const [here] = useState(thisComputer);

  useEffect(() => {
    api.photoStation().then(setOffered)
      .catch((err) => setProblem(err.message || 'Could not load the downloads.'));
  }, []);

  // The link is asked for on the click and not with the page: it lasts a few
  // minutes, and a page can stay open all day.
  const download = async (key) => {
    setAsking(key); setProblem(''); setStarted('');
    try {
      const { url } = await api.photoStationLink(key);
      window.location.assign(url);   // a file to save, so the page stays
      setStarted(key);
    } catch (err) {
      setProblem(err.message || 'The download did not start. Try again.');
    } finally {
      setAsking('');
    }
  };

  // This computer's first, in the buttons and in the install steps alike.
  const computers = [...COMPUTERS].sort((a, b) => (b.key === here) - (a.key === here));

  return (
    <>
      <header className="band">
        <div className="band-row">
          <Wordmark />
          <BandRight />
        </div>
      </header>
      <main className="page ps-page">
        <section className="ps-hero">
          <AppIcon />
          <h1>Photo Station</h1>
          <p className="ps-lead">Takes a shoot from the SSD to sorted folders in Dropbox,
            one task at a time.</p>

          <div className="ps-gets">
            {computers.map(({ key, name }) => {
              const file = offered?.[key];
              return (
                <div key={key} className="ps-get">
                  <button type="button"
                    className={`btn ${here && here !== key ? 'ps-second' : 'btn-save'}`}
                    disabled={!file || asking === key} onClick={() => download(key)}>
                    <Logo of={key} />
                    {asking === key ? 'Starting…' : `Download for ${name}`}
                  </button>
                  <p role="status">
                    {started === key ? 'Downloading. Look in your Downloads folder.'
                      : file ? `Version ${file.version} · ${megabytes(file.size)}`
                        : offered ? 'Not available yet.' : problem ? '' : 'Loading…'}
                  </p>
                </div>
              );
            })}
          </div>
          {problem && <p className="ps-problem" role="alert">{problem}</p>}
        </section>

        <section className="card card-pad ps-card" aria-labelledby="ps-for">
          <h2 id="ps-for">What it is for</h2>
          <ul className="ps-jobs">
            {JOBS.map(({ icon: Icon, name, text }) => (
              <li key={name}>
                <Icon size={22} strokeWidth={1.8} aria-hidden="true" />
                <div><b>{name}</b><span>{text}</span></div>
              </li>
            ))}
          </ul>
        </section>

        {computers.map(({ key, name, steps }) => (
          <section key={key} className="card card-pad ps-card" aria-labelledby={`ps-${key}`}>
            <h2 id={`ps-${key}`}>Install it on {name}</h2>
            <ol className="ps-steps">{steps.map((step, i) => <li key={i}>{step}</li>)}</ol>
          </section>
        ))}

        <p className="ps-updates">You only download it once. When there is a new version, Photo Station
          tells you: click <b>Update now</b>.</p>
      </main>
    </>
  );
}
