'use client';

import { useState } from 'react';

/** Plays the video without a way to save it. The link in src stops working after two minutes. */
export function VideoPlayer({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) {
    return (
      <p className="missing" role="alert">
        The video did not play. Reload the page for a new link. If it still does not, decline with
        “The video did not arrive or did not play”.
      </p>
    );
  }
  return (
    <video
      src={src}
      controls
      autoPlay
      muted
      loop
      playsInline
      controlsList="nodownload noremoteplayback"
      disablePictureInPicture
      disableRemotePlayback
      onContextMenu={(event) => event.preventDefault()}
      onError={() => setBroken(true)}
    />
  );
}
