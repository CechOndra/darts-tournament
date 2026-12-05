import { Download, Info } from 'lucide-react';
import { useState } from 'react';
import { Button, Modal } from '../../components/ui.tsx';

const link = (file: string, label: string) => (
  <a className="inline-flex min-h-9 items-center gap-2 underline" href={`${import.meta.env.BASE_URL}templates/${file}`} download>
    <Download size={16} aria-hidden /> {label}
  </a>
);

/** "How should my pictures look?" with downloadable guide templates (see docs/ASSET-SPEC.md). */
export function PhotoHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" variant="ghost" icon={Info} onClick={() => setOpen(true)}>
        Photo guide
      </Button>
      {open && (
        <Modal title="Photo and logo guide" onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <section>
              <h3 className="font-semibold">Player photo (the only one you need)</h3>
              <ul className="list-disc pl-5">
                <li>Head and shoulders, 1070 x 1000 px (ratio 1.07 : 1).</li>
                <li>Face centred, eyes about 35 % from the top, shoulders to the side and bottom edges.</li>
                <li>Best as a PNG with transparent background. A normal JPG works too and shows as a rectangle.</li>
                <li>The round profile picture is cut from it automatically. For a different one use "Separate profile picture" in the library (square, 1024 x 1024 px).</li>
                <li>File names do not matter.</li>
              </ul>
              {link('player-photo-template.png', 'Download player template')}
            </section>
            <section>
              <h3 className="font-semibold">Team logo</h3>
              <ul className="list-disc pl-5">
                <li>Square, 512 x 512 px or larger, PNG with transparent background, a little space around it.</li>
                <li>Wide or non-round logos are fine: nothing is cropped.</li>
              </ul>
              {link('team-logo-template.png', 'Download logo template')}
            </section>
            <section>
              <h3 className="font-semibold">File size</h3>
              <p>Up to 25 MB per file. The app shrinks every picture before saving it, so big files do not slow it down.</p>
            </section>
            <section>
              <h3 className="font-semibold">In Canva</h3>
              <p>Make a custom size (1070 x 1000 or 512 x 512), put the template at the bottom, fit your photo over the silhouette, remove the background, delete the template and download as PNG with transparent background.</p>
            </section>
          </div>
        </Modal>
      )}
    </>
  );
}
